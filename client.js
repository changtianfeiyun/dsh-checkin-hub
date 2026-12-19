/**
 * Client half of the check-in hub.
 *
 * A single sidebar panel that aggregates the daily check-in and credit state of
 * the three agent tools the user runs locally:
 *
 *   WorkBuddy  -> /plugins/dsh-connect-workbuddy/...
 *   Trae       -> /plugins/dsh-connect-trae/...
 *   Qoder      -> /plugins/dsh-connect-qoder/...
 *
 * All reads and writes go through the loopback HTTP routes owned by the
 * installed connect plugins. This bundle stores no credential and never talks to
 * a platform API directly.
 */
window.__ModuleLoader__.load({
  id: "dsh-checkin-hub",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback } = React;

    /* ------------------------------------------------------------------ */
    /* styles                                                              */
    /* ------------------------------------------------------------------ */

    const CSS_ID = "dsh-checkin-hub/client.css";

    const HUB_CSS = `
.dshck-page{box-sizing:border-box;height:100%;width:100%;display:flex;flex-direction:column;gap:18px;padding:26px clamp(20px,3.4vw,44px) 44px;overflow:auto;color:var(--dsw-alias-label-primary,#e6e6e6)}
.dshck-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
.dshck-head-main{display:flex;flex-direction:column;gap:6px;min-width:0}
.dshck-back{appearance:none;font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-radius:8px;padding:5px 12px;display:inline-flex;align-items:center;gap:6px;align-self:flex-start;font-size:13px;line-height:20px}
.dshck-back:hover{color:var(--dsw-alias-label-primary)}
.dshck-back-caret{width:7px;height:7px;border-left:1.6px solid currentColor;border-bottom:1.6px solid currentColor;transform:rotate(45deg)}
.dshck-title{margin:0;font-size:22px;line-height:30px;font-weight:600;letter-spacing:-.3px}
.dshck-desc{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dshck-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshck-btn{appearance:none;font:inherit;cursor:pointer;border-radius:8px;padding:7px 14px;font-size:13px;line-height:20px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);display:inline-flex;align-items:center;gap:6px}
.dshck-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary)}
.dshck-btn:disabled{opacity:.55;cursor:default}
.dshck-btn-primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:600}
.dshck-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}
.dshck-btn-ghost{background:transparent}
.dshck-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.dshck-btn-sm{padding:3px 9px;font-size:12px;line-height:18px;border-radius:6px}
.dshck-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:0.5px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1);overflow:hidden;flex:none}
.dshck-stat{display:flex;flex-direction:column;gap:2px;padding:12px 14px;min-width:0}
.dshck-stat + .dshck-stat{border-left:0.5px solid var(--dsw-alias-border-l2)}
.dshck-stat-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshck-stat-value{font-size:19px;line-height:26px;font-weight:650;font-variant-numeric:tabular-nums}
.dshck-stat-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);opacity:.85}
.dshck-auto{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshck-auto-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--dsw-alias-state-success-primary)}
.dshck-auto-dot.off{background:var(--dsw-alias-label-secondary);opacity:.6}
.dshck-auto-text{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 260px}
.dshck-auto-title{font-size:13px;line-height:19px;font-weight:600;color:var(--dsw-alias-label-primary)}
.dshck-auto-sub{font-size:11px;line-height:16px}
.dshck-auto-actions{display:flex;align-items:center;gap:6px;margin-left:auto;flex:none}
.dshck-auto-actions .dshck-btn{white-space:nowrap;flex:none}
.dshck-auto-time{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dshck-auto-input{flex:0 0 auto;width:112px;padding:3px 8px;font-size:12px;line-height:18px;border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.dshck-auto-input::-webkit-calendar-picker-indicator{opacity:.7;cursor:pointer}
.dshck-cards{display:flex;flex-direction:column;gap:14px}
.dshck-card{border:0.5px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;overflow:hidden}
.dshck-card-head{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:0.5px solid var(--dsw-alias-border-l2);flex-wrap:wrap}
.dshck-brand{width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:#fff;flex:none;letter-spacing:.2px}
.dshck-brand-wb{background:linear-gradient(135deg,#3D7BF7,#5B4BE8)}
.dshck-brand-trae{background:linear-gradient(135deg,#12141A,#3B4252)}
.dshck-brand-qoder{background:linear-gradient(135deg,#0EA5A0,#1F7AE0)}
.dshck-brand-mm{background:linear-gradient(135deg,#F2545B,#7A3BFF)}
    .dshck-brand-loomy{background:linear-gradient(135deg,#1182E4,#0B5FD0)}
.dshck-brand-codearts{background:linear-gradient(135deg,#C8102E,#F22E3E)}
.dshck-card-titles{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 180px}
.dshck-card-name{font-size:15px;line-height:22px;font-weight:600;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshck-card-sub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshck-card-metrics{display:flex;align-items:baseline;gap:6px;font-variant-numeric:tabular-nums}
.dshck-metric-value{font-size:20px;line-height:26px;font-weight:650}
.dshck-metric-unit{font-size:11px;color:var(--dsw-alias-label-secondary)}
.dshck-card-body{display:flex;flex-direction:column}
.dshck-empty{padding:16px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);display:flex;flex-direction:column;gap:6px}
.dshck-rows{display:flex;flex-direction:column}
.dshck-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:10px;padding:10px 16px;border-top:0.5px solid var(--dsw-alias-border-l2)}
.dshck-row:first-child{border-top:0}
.dshck-row-main{display:flex;flex-direction:column;gap:3px;min-width:0}
.dshck-row-name{font-size:13px;line-height:19px;font-weight:550;display:flex;align-items:center;gap:6px;min-width:0}
.dshck-row-name-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshck-row-meta{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);display:flex;gap:8px;flex-wrap:wrap}
.dshck-row-credits{font-size:14px;line-height:20px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.dshck-row-side{display:flex;align-items:center;gap:6px}
.dshck-badge{font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;border:0.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dshck-badge-ok{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}
.dshck-badge-warn{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.dshck-badge-brand{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.dshck-badge-mute{opacity:.75}
.dshck-foot{display:flex;align-items:center;gap:8px;padding:10px 16px;border-top:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);flex-wrap:wrap;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshck-packs{display:flex;flex-direction:column;gap:0;border-top:0.5px solid var(--dsw-alias-border-l2)}
.dshck-pack{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;padding:6px 16px;font-size:11px;line-height:17px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dshck-pack-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshck-notices{display:flex;flex-direction:column;gap:6px}
.dshck-notice{font-size:12px;line-height:18px;padding:7px 12px;border-radius:8px;border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);display:flex;gap:8px;align-items:flex-start}
.dshck-notice-ok{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.dshck-notice-err{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.dshck-notice-warn{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.dshck-form{display:flex;flex-direction:column;gap:8px;padding:12px 16px;border-top:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
.dshck-form-row{display:flex;gap:8px;flex-wrap:wrap}
.dshck-input{flex:1 1 200px;min-width:0;font:inherit;font-size:13px;line-height:20px;padding:6px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-sizing:border-box}
.dshck-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.dshck-hint{font-size:11px;line-height:17px;color:var(--dsw-alias-label-secondary)}
.dshck-diag{padding:8px 16px 0;font-size:11px;line-height:17px;color:var(--dsw-alias-label-secondary);opacity:.85}
.dshck-loading{padding:16px;font-size:13px;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;gap:8px}
.dshck-spinner{width:12px;height:12px;border-radius:50%;border:1.6px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);animation:dshck-spin .8s linear infinite}
@keyframes dshck-spin{to{transform:rotate(360deg)}}
.dshck-icon{width:18px;height:18px;display:block}
@media (max-width:640px){.dshck-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.dshck-stat:nth-child(3){border-left:0}}
`;

    if (typeof document !== "undefined") {
      if (!document.querySelector('style[data-plugin-css="' + CSS_ID + '"]')) {
        const styleTag = document.createElement("style");
        styleTag.dataset.plugin = "dsh-checkin-hub";
        styleTag.dataset.pluginCss = CSS_ID;
        styleTag.textContent = HUB_CSS;
        document.head.appendChild(styleTag);
      }
    }

    /* ------------------------------------------------------------------ */
    /* copy                                                                */
    /* ------------------------------------------------------------------ */

    const zh = {
      "nav.panel": "积分签到",
      "page.title": "积分签到中心",
      "page.desc": "一键为 WorkBuddy、Trae、Qoder（含国际版）、MiniMax Code、Loomy、华为 CodeArts 的全部账号签到，并查看积分余额与使用情况。",
      "page.refresh": "刷新",
      "page.checkinAll": "一键全部签到",
      "page.checking": "签到中…",
      "page.back": "返回对话",
      "summary.balance": "可用积分合计",
      "summary.balanceHint": "各平台合计",
      "summary.accounts": "账号总数",
      "summary.checkedIn": "今日已签到",
      "summary.pending": "待签到账号",
      "summary.credits": "积分",
      "platform.workbuddy": "WorkBuddy",
      "platform.workbuddyDesc": "CodeBuddy 个人版 · 每日签到 100 积分",
      "platform.workbuddyGlobal": "WorkBuddy 国际版",
      "platform.workbuddyGlobalDesc": "国际版账号 · 每日签到领取积分",
      "platform.trae": "Trae",
      "platform.traeDesc": "国内版 · 每日签到领取通用积分",
      "platform.traeGlobal": "Trae 国际版",
      "platform.traeGlobalDesc": "国际版（ai）账号 · 每日签到入口",
      "platform.qoder": "Qoder",
      "platform.qoderDesc": "使用 PAT 添加账号 · 每日签到大模型积分",
      "platform.qoderGlobal": "Qoder 国际版",
      "platform.qoderGlobalDesc": "国际版账号 · 每日签到大模型积分（需 umid 机器身份）",
      "platform.minimax": "MiniMax Code",
      "platform.minimaxDesc": "本机登录账号 · 每日签到领取积分",
      "platform.loomy": "Loomy",
      "platform.loomyDesc": "讯飞 · 桌面端登录账号 · 每日额度积分",
      "platform.codearts": "华为 CodeArts",
      "platform.codeartsDesc": "华为云 · 体验版账号 · 每日签到 100 积分",
      "diag.workbuddy": "排查：依赖连接插件 dsh-connect-workbuddy（路由 /plugins/dsh-connect-workbuddy/*）。提示未安装或 404 时，先在插件中心启用该插件；已启用仍 404 则重启 DSH 桌面端让路由重新注册。",
      "diag.workbuddyGlobal": "排查：国际版走 dsh-connect-workbuddy 的 region=global 路由（/plugins/dsh-connect-workbuddy/*?region=global）。需在连接插件里登录国际版账号；已启用仍 404 则重启 DSH 桌面端让路由重新注册。",
      "diag.trae": "排查：依赖连接插件 dsh-connect-trae（路由 /plugins/dsh-connect-trae/*）。提示未安装或 404 时，先在插件中心启用该插件；已启用仍 404 则重启 DSH 桌面端让路由重新注册。",
      "diag.traeGlobal": "排查：国际版走 dsh-connect-trae 的 region=ai 面板（/plugins/dsh-connect-trae/pool?action=checkin&region=ai）。注意该连接插件当前对 ai 面板声明 checkinSupported=false，签到入口会返回「该区域不支持每日签到」。",
      "diag.qoder": "排查：依赖连接插件 dsh-connect-qoder（路由 /plugins/dsh-connect-qoder/*）。提示未安装或 404 时，先在插件中心启用该插件；已启用仍 404 则重启 DSH 桌面端让路由重新注册。",
      "diag.qoderGlobal": "排查：国际版走 dsh-connect-qoder 的 region=qoder 路由（/plugins/dsh-connect-qoder/checkin?region=qoder）。国际版签到行需 umid 机器身份，否则 campaigns 端点只回 VIEW_DETAILS。",
      "diag.minimax": "排查：依赖连接插件 dsh-connect-minimax（路由 /plugins/dsh-connect-minimax/api/*）。提示未安装或 404 时，先在插件中心启用该插件；已启用仍 404 多半是插件依赖链接失效（重装/更新插件后需重建依赖链接），重启 DSH 桌面端后重试。",
      "diag.loomy": "排查：数据由签到中心自身提供（路由 /plugins/dsh-checkin-hub/loomy/*），读取 Loomy 桌面端本地登录态。读取失败请确认 Loomy 桌面端已登录，并在插件更新后重启 DSH 桌面端。",
      "diag.codearts": "排查：数据由签到中心自身提供（路由 /plugins/dsh-checkin-hub/codearts/*）。读取失败请确认华为 CodeArts 体验版账号可用，并在插件更新后重启 DSH 桌面端。",
      "state.signedOut": "未登录",
      "state.notInstalled": "连接插件未安装，请先在插件中心启用",
      "state.loading": "正在读取…",
      "state.error": "读取失败",
      "state.outOfPool": "未加入号池",
      "state.current": "当前账号",
      "action.checkin": "签到",
      "action.checkinOne": "单独签到",
      "action.refresh": "刷新",
      "action.remove": "移除",
      "action.confirmRemove": "确认移除",
      "action.cancel": "取消",
      "action.addAccount": "添加账号",
      "action.details": "积分明细",
      "action.hideDetails": "收起明细",
      "account.done": "今日已签到",
      "account.pending": "今日未签到",
      "account.expiring": "{n} 积分即将过期",
      "account.expireIn": "{n} 天后过期",
      "credits.consumed": "已用 {n}",
      "credits.available": "可用 {n}",
      "credits.empty": "暂无积分数据",
      "credits.total": "余额 {n}",
      "credits.weekClaimed": "本周已领 {n}",
      "credits.accountCount": "{n} 个账号",
      "checkin.streak": "连续签到 {n} 天",
      "checkin.daily": "每日 +{n}",
      "add.pat": "Qoder PAT",
      "add.patPlaceholder": "粘贴 Qoder Personal Access Token",
      "add.name": "备注名（可选）",
      "add.namePlaceholder": "例如：主号",
      "add.submit": "添加",
      "add.traeHint": "Trae 账号请先在 Trae 连接插件中登录，登录后会出现在这里。",
      "add.qoderHint": "在下方粘贴 Qoder PAT 即可添加账号，支持添加多个。",
      "add.wbHint": "点击下方按钮将通过浏览器登录 WorkBuddy，登录成功后账号会自动加入。",
      "add.wbButton": "浏览器登录 WorkBuddy",
      "add.wbWaiting": "等待浏览器授权…",
      "add.opening": "已打开授权页面，请在新窗口完成登录…",
      "add.qoderDeviceHint": "点击下方按钮在浏览器中批准设备码，无需安装 Qoder 桌面端；登录成功后账号会自动加入。",
      "add.qoderDeviceButton": "浏览器登录 Qoder（设备码）",
      "add.qoderDeviceWaiting": "等待设备码授权…",
      "add.qoderDeviceExpired": "设备码已过期，请重新发起登录",
      "add.qoderDeviceFailed": "设备登录失败：{reason}",
      "notice.qoderDeviceDone": "Qoder 账号已添加",
      "notice.checkinNone": "没有可签到的账号",
      "notice.checkinUnsupported": "该区域不支持每日签到",
      "notice.checkinSummary": "{name}：{claimed} 个账号领取成功，{already} 个今日已签到",
      "notice.checkinFailed": "{name}：{n} 个账号签到失败",
      "notice.removed": "已移除 {name}",
      "notice.added": "已添加 {name}",
      "notice.error": "{name}：{message}",
      "notice.wbDone": "WorkBuddy 新账号已加入：{name}",
      "auto.title": "自动签到",
      "auto.on": "已开启 · 每天 {time} 后自动签到",
      "auto.off": "已暂停",
      "auto.last": "上次自动签到：{when}",
      "auto.never": "今天还没到自动签到时间",
      "auto.done": "今天已自动签到",
      "auto.runNow": "立即运行",
      "auto.running": "签到中…",
      "auto.pause": "暂停",
      "auto.enable": "开启",
      "auto.timeLabel": "时间",
      "auto.timeSaved": "自动签到时间已改为 {time}",
      "auto.runDone": "自动签到已执行",
    };

    const en = {
      "nav.panel": "Check-in Hub",
      "page.title": "Check-in Hub",
      "page.desc": "Claim daily credits for every WorkBuddy, Trae, Qoder (including international editions), MiniMax Code, Loomy and Huawei CodeArts account, then review balances and usage.",
      "page.refresh": "Refresh",
      "page.checkinAll": "Check in everywhere",
      "page.checking": "Checking in…",
      "page.back": "Back to chat",
      "summary.balance": "Total credits",
      "summary.balanceHint": "All platforms",
      "summary.accounts": "Accounts",
      "summary.checkedIn": "Checked in today",
      "summary.pending": "Still pending",
      "summary.credits": "credits",
      "platform.workbuddy": "WorkBuddy",
      "platform.workbuddyDesc": "CodeBuddy personal · 100 credits per day",
      "platform.workbuddyGlobal": "WorkBuddy Global",
      "platform.workbuddyGlobalDesc": "International account · daily credit claim",
      "platform.trae": "Trae",
      "platform.traeDesc": "CN edition · daily general-credit claim",
      "platform.traeGlobal": "Trae Global",
      "platform.traeGlobalDesc": "International (ai) account · daily check-in entry",
      "platform.qoder": "Qoder",
      "platform.qoderDesc": "PAT sign-in · daily model credits",
      "platform.qoderGlobal": "Qoder Global",
      "platform.qoderGlobalDesc": "International account · daily model credits (needs umid machine identity)",
      "platform.minimax": "MiniMax Code",
      "platform.minimaxDesc": "Local login account · daily sign-in credits",
      "platform.loomy": "Loomy",
      "platform.loomyDesc": "iFlytek · desktop login · daily quota credits",
      "platform.codearts": "Huawei CodeArts",
      "platform.codeartsDesc": "Huawei Cloud · trial account · 100 credits per day",
      "diag.workbuddy": "Troubleshoot: needs connector plugin dsh-connect-workbuddy (routes /plugins/dsh-connect-workbuddy/*). If it shows not-installed or 404, enable the plugin in the plugin center first; if already enabled but still 404, restart the DSH desktop so routes re-register.",
      "diag.workbuddyGlobal": "Troubleshoot: the international edition uses dsh-connect-workbuddy's region=global route (/plugins/dsh-connect-workbuddy/*?region=global). Sign in to the global account in the connector; if already enabled but still 404, restart the DSH desktop so routes re-register.",
      "diag.trae": "Troubleshoot: needs connector plugin dsh-connect-trae (routes /plugins/dsh-connect-trae/*). If it shows not-installed or 404, enable the plugin in the plugin center first; if already enabled but still 404, restart the DSH desktop so routes re-register.",
      "diag.traeGlobal": "Troubleshoot: the international edition uses dsh-connect-trae's region=ai panel (/plugins/dsh-connect-trae/pool?action=checkin&region=ai). Note the connector currently reports checkinSupported=false for the ai panel, so the entry returns 'check-in not supported for this region'.",
      "diag.qoder": "Troubleshoot: needs connector plugin dsh-connect-qoder (routes /plugins/dsh-connect-qoder/*). If it shows not-installed or 404, enable the plugin in the plugin center first; if already enabled but still 404, restart the DSH desktop so routes re-register.",
      "diag.qoderGlobal": "Troubleshoot: the international edition uses dsh-connect-qoder's region=qoder route (/plugins/dsh-connect-qoder/checkin?region=qoder). International check-in rows need a umid machine identity; otherwise the campaigns endpoint only returns VIEW_DETAILS.",
      "diag.minimax": "Troubleshoot: needs connector plugin dsh-connect-minimax (routes /plugins/dsh-connect-minimax/api/*). If it shows not-installed or 404, enable the plugin first; if already enabled but still 404, the plugin's dependency link is likely broken (reinstall/update needs the dependency link rebuilt) — restart the DSH desktop and retry.",
      "diag.loomy": "Troubleshoot: served by the hub itself (routes /plugins/dsh-checkin-hub/loomy/*), reading Loomy desktop local sign-in. If it fails, confirm Loomy desktop is signed in and restart the DSH desktop after plugin updates.",
      "diag.codearts": "Troubleshoot: served by the hub itself (routes /plugins/dsh-checkin-hub/codearts/*). If it fails, confirm the Huawei CodeArts trial account is available and restart the DSH desktop after plugin updates.",
      "state.signedOut": "Not signed in",
      "state.notInstalled": "Connect plugin is not installed — enable it in Settings → Plugins",
      "state.loading": "Loading…",
      "state.error": "Failed to load",
      "state.outOfPool": "Not in pool",
      "state.current": "Current",
      "action.checkin": "Check in",
      "action.checkinOne": "Check in",
      "action.refresh": "Refresh",
      "action.remove": "Remove",
      "action.confirmRemove": "Confirm",
      "action.cancel": "Cancel",
      "action.addAccount": "Add account",
      "action.details": "Credit breakdown",
      "action.hideDetails": "Hide breakdown",
      "account.done": "Checked in",
      "account.pending": "Not checked in",
      "account.expiring": "{n} credits expiring",
      "account.expireIn": "Expires in {n} d",
      "credits.consumed": "{n} used",
      "credits.available": "{n} available",
      "credits.empty": "No credit data yet",
      "credits.total": "balance {n}",
      "credits.weekClaimed": "{n} claimed this week",
      "credits.accountCount": "{n} accounts",
      "checkin.streak": "{n}-day streak",
      "checkin.daily": "+{n} per day",
      "add.pat": "Qoder PAT",
      "add.patPlaceholder": "Paste a Qoder personal access token",
      "add.name": "Label (optional)",
      "add.namePlaceholder": "e.g. main",
      "add.submit": "Add",
      "add.traeHint": "Sign in to Trae through the Trae connect plugin first; the account then shows up here.",
      "add.qoderHint": "Paste a Qoder PAT below to add an account — any number of accounts is supported.",
      "add.wbHint": "Sign in through the browser; the account is added automatically when it succeeds.",
      "add.wbButton": "Sign in to WorkBuddy",
      "add.wbWaiting": "Waiting for browser approval…",
      "add.opening": "Authorization page opened — finish signing in there.",
      "add.qoderDeviceHint": "Approve a device code in your browser — no Qoder desktop app needed. The account is added automatically when it succeeds.",
      "add.qoderDeviceButton": "Sign in to Qoder (device code)",
      "add.qoderDeviceWaiting": "Waiting for device-code approval…",
      "add.qoderDeviceExpired": "Device code expired — please start again",
      "add.qoderDeviceFailed": "Device sign-in failed: {reason}",
      "notice.qoderDeviceDone": "Qoder account added",
      "notice.checkinNone": "No account is eligible for check-in",
      "notice.checkinUnsupported": "Daily check-in is not supported for this region",
      "notice.checkinSummary": "{name}: {claimed} claimed, {already} already done",
      "notice.checkinFailed": "{name}: {n} failed",
      "notice.removed": "Removed {name}",
      "notice.added": "Added {name}",
      "notice.error": "{name}: {message}",
      "notice.wbDone": "WorkBuddy account added: {name}",
      "auto.title": "Auto check-in",
      "auto.on": "On · runs daily after {time}",
      "auto.off": "Paused",
      "auto.last": "Last auto run: {when}",
      "auto.never": "Not due yet today",
      "auto.done": "Auto check-in done today",
      "auto.runNow": "Run now",
      "auto.running": "Checking in…",
      "auto.pause": "Pause",
      "auto.enable": "Enable",
      "auto.timeLabel": "Time",
      "auto.timeSaved": "Auto check-in time set to {time}",
      "auto.runDone": "Auto check-in ran",
    };

    function fill(template, vars) {
      return String(template).replace(/\{(\w+)\}/g, (whole, key) => (vars && vars[key] !== undefined ? String(vars[key]) : whole));
    }

    /* ------------------------------------------------------------------ */
    /* platform plumbing                                                   */
    /* ------------------------------------------------------------------ */

    const PANEL_ID = "dsh-checkin-hub";
    const NAMESPACE = "plugin.dsh-checkin-hub";
    const REGION = "cn";
    const QODER_REGION = "qoder-cn"; /* connector 0.7.x only accepts its region ids */
    const GLOBAL_REGION = "global"; /* WorkBuddy international edition */
    const TRAE_GLOBAL_REGION = "ai"; /* Trae international panel */
    const QODER_GLOBAL_REGION = "qoder"; /* Qoder international edition */

    const PLATFORMS = [
      {
        key: "workbuddy",
        nameKey: "platform.workbuddy",
        descKey: "platform.workbuddyDesc",
        diagKey: "diag.workbuddy",
        brand: "WB",
        brandClass: "dshck-brand-wb",
        usage: `/plugins/dsh-connect-workbuddy/usage?region=${REGION}`,
        poolCheckin: `/plugins/dsh-connect-workbuddy/pool?action=checkin&region=${REGION}`,
        addable: "oauth",
        removable: (id) => `/plugins/dsh-connect-workbuddy/pool?action=remove&region=${REGION}&accountId=${encodeURIComponent(id)}`,
      },
      {
        key: "workbuddy-global",
        nameKey: "platform.workbuddyGlobal",
        descKey: "platform.workbuddyGlobalDesc",
        diagKey: "diag.workbuddyGlobal",
        brand: "WG",
        brandClass: "dshck-brand-wb",
        usage: `/plugins/dsh-connect-workbuddy/usage?region=${GLOBAL_REGION}`,
        poolCheckin: `/plugins/dsh-connect-workbuddy/pool?action=checkin&region=${GLOBAL_REGION}`,
        addable: "oauth",
        removable: (id) => `/plugins/dsh-connect-workbuddy/pool?action=remove&region=${GLOBAL_REGION}&accountId=${encodeURIComponent(id)}`,
      },
      {
        key: "trae",
        nameKey: "platform.trae",
        descKey: "platform.traeDesc",
        diagKey: "diag.trae",
        brand: "TR",
        brandClass: "dshck-brand-trae",
        usage: `/plugins/dsh-connect-trae/usage?region=${REGION}`,
        poolCheckin: `/plugins/dsh-connect-trae/pool?action=checkin&region=${REGION}`,
        singleCheckin: `/plugins/dsh-connect-trae/checkin`,
        addable: "hint",
        removable: (id) => `/plugins/dsh-connect-trae/pool?action=delete&region=${REGION}&accountId=${encodeURIComponent(id)}`,
      },
      {
        key: "trae-global",
        nameKey: "platform.traeGlobal",
        descKey: "platform.traeGlobalDesc",
        diagKey: "diag.traeGlobal",
        brand: "TG",
        brandClass: "dshck-brand-trae",
        usage: `/plugins/dsh-connect-trae/usage?region=${TRAE_GLOBAL_REGION}`,
        poolCheckin: `/plugins/dsh-connect-trae/pool?action=checkin&region=${TRAE_GLOBAL_REGION}`,
        addable: "hint",
        removable: (id) => `/plugins/dsh-connect-trae/pool?action=delete&region=${TRAE_GLOBAL_REGION}&accountId=${encodeURIComponent(id)}`,
      },
      {
        key: "qoder",
        nameKey: "platform.qoder",
        descKey: "platform.qoderDesc",
        diagKey: "diag.qoder",
        brand: "QD",
        brandClass: "dshck-brand-qoder",
        addable: "device",
        usage: `/plugins/dsh-connect-qoder/usage?region=${QODER_REGION}`,
        accountUrl: `/plugins/dsh-connect-qoder/account?region=${QODER_REGION}`,
        poolCheckin: `/plugins/dsh-connect-qoder/checkin?region=${QODER_REGION}`,
      },
      {
        key: "qoder-global",
        nameKey: "platform.qoderGlobal",
        descKey: "platform.qoderGlobalDesc",
        diagKey: "diag.qoderGlobal",
        brand: "QG",
        brandClass: "dshck-brand-qoder",
        addable: "device",
        usage: `/plugins/dsh-connect-qoder/usage?region=${QODER_GLOBAL_REGION}`,
        accountUrl: `/plugins/dsh-connect-qoder/account?region=${QODER_GLOBAL_REGION}`,
        poolCheckin: `/plugins/dsh-connect-qoder/checkin?region=${QODER_GLOBAL_REGION}`,
      },
      {
        key: "minimax",
        nameKey: "platform.minimax",
        descKey: "platform.minimaxDesc",
        diagKey: "diag.minimax",
        brand: "MM",
        brandClass: "dshck-brand-mm",
        usage: "/plugins/dsh-connect-minimax/api/signin",
        poolCheckin: "/plugins/dsh-connect-minimax/api/checkin",
      },
      {
        key: "loomy",
        nameKey: "platform.loomy",
        descKey: "platform.loomyDesc",
        diagKey: "diag.loomy",
        brand: "LY",
        brandClass: "dshck-brand-loomy",
        usage: "/plugins/dsh-checkin-hub/loomy",
        poolCheckin: "/plugins/dsh-checkin-hub/loomy/checkin",
      },
      {
        key: "codearts",
        nameKey: "platform.codearts",
        descKey: "platform.codeartsDesc",
        diagKey: "diag.codearts",
        brand: "CA",
        brandClass: "dshck-brand-codearts",
        usage: "/plugins/dsh-checkin-hub/codearts",
        poolCheckin: "/plugins/dsh-checkin-hub/codearts/checkin",
      },
    ];

    const SCHEDULE_URL = "/plugins/dsh-checkin-hub/schedule";
    const SCHEDULE_RUN_URL = SCHEDULE_URL + "/run";
    const SCHEDULE_SETTINGS_URL = SCHEDULE_URL + "/settings";

    function fmtWhen(iso) {
      if (!iso) return null;
      const at = new Date(iso);
      if (Number.isNaN(at.getTime())) return null;
      const hh = String(at.getHours()).padStart(2, "0");
      const mm = String(at.getMinutes()).padStart(2, "0");
      return hh + ":" + mm;
    }

    async function requestJson(url, init) {
      const options = Object.assign({ credentials: "same-origin" }, init || {});
      const res = await fetch(url, options);
      const text = await res.text();
      let body = null;
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          body = text;
        }
      }
      if (!res.ok) {
        const detail = body && typeof body === "object" ? body.error || body.message || body.reason || body.code : body;
        const error = new Error(typeof detail === "string" && detail ? detail : `HTTP ${res.status}`);
        error.status = res.status;
        error.body = body;
        throw error;
      }
      return body;
    }

    function postJson(url, payload) {
      return requestJson(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload === undefined ? {} : payload),
      });
    }

    function fmt(n) {
      if (typeof n !== "number" || !isFinite(n)) return "—";
      const abs = Math.abs(n);
      if (abs >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
      if (abs >= 100) return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
      return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
    }

    function daysUntil(ms) {
      if (typeof ms !== "number" || !isFinite(ms)) return null;
      return Math.ceil((ms - Date.now()) / 86400000);
    }

    function sumBy(list, pick) {
      let total = 0;
      let seen = false;
      for (const item of list || []) {
        const value = pick(item);
        if (typeof value === "number" && isFinite(value)) {
          total += value;
          seen = true;
        }
      }
      return seen ? total : null;
    }

    function packagesOf(list, nameOf) {
      return (list || [])
        .map((item) => ({
          name: nameOf(item) || "—",
          remain: typeof item.remain === "number" ? item.remain : null,
          size: typeof item.size === "number" ? item.size : null,
          expiresAtMs: typeof item.expiresAtMs === "number" ? item.expiresAtMs : null,
        }))
        .sort((a, b) => (b.remain ?? 0) - (a.remain ?? 0))
        .slice(0, 6);
    }

    function viewOfWorkbuddy(payload) {
      const rows = payload?.pool?.accounts ?? [];
      /* connector 5.x omits the per-row checkedInToday when the account pool is
       * switched off (pool.enabled === false): checkedInToday() returns {} early
       * in that case, while the account-level checkin.todayCheckedIn still knows
       * the truth. Fall back to it for the single/current account so a disabled
       * pool does not paint "今日未签到" on an account that already claimed. */
      const todayChecked = payload?.checkin?.todayCheckedIn === true;
      const rowCheckedIn = (row) =>
        row.checkedInToday === true ||
        (row.checkedInToday === void 0 && todayChecked && (row.current === true || rows.length === 1));
      const accounts = rows.map((row) => ({
        id: row.accountId,
        name: row.accountName || row.accountId,
        credits: typeof row.credits === "number" ? row.credits : null,
        checkedInToday: rowCheckedIn(row),
        member: row.member !== false,
        current: row.current === true,
        expiringSoon: typeof row.expiringSoon === "number" ? row.expiringSoon : 0,
        nearestExpiryMs: row.nearestExpiryMs,
        outOfPool: false,
      }));
      const known = new Set(accounts.map((a) => a.id));
      for (const account of payload?.accounts ?? []) {
        if (!account || known.has(account.id)) continue;
        accounts.push({
          id: account.id,
          name: account.accountName || account.id,
          credits: null,
          checkedInToday: todayChecked && (account.selected === true || (payload?.accounts ?? []).length === 1),
          member: false,
          current: account.selected === true,
          expiringSoon: 0,
          nearestExpiryMs: null,
          outOfPool: true,
        });
      }
      const rowBalance = sumBy(accounts, (account) => account.credits);
      return {
        signedIn: payload?.status === "signed-in",
        balance: rowBalance !== null ? rowBalance : typeof payload?.credits?.total === "number" ? payload.credits.total : null,
        consumed: null,
        available: null,
        checkedInToday: payload?.checkin?.todayCheckedIn === true,
        checkinActive: payload?.checkin?.active !== false,
        streakDays: payload?.checkin?.streakDays,
        dailyCredit: payload?.checkin?.dailyCredit,
        accounts,
        packs: packagesOf(payload?.credits?.packages, (item) => item.packageName),
        expiringSoon: typeof payload?.credits?.expiringSoon === "number" ? payload.credits.expiringSoon : null,
        checkinSupported: payload?.pool?.checkinSupported !== false,
        message: payload?.message,
      };
    }

    function viewOfTrae(payload) {
      const rows = payload?.pool?.accounts ?? [];
      const accounts = rows.map((row) => ({
        id: row.accountId,
        name: row.accountName || row.accountId,
        credits: typeof row.generalAvailable === "number" ? row.generalAvailable : typeof row.credits === "number" ? row.credits : null,
        checkedInToday: row.checkedInToday === true,
        member: row.member !== false,
        current: row.current === true,
        expiringSoon: typeof row.expiringSoon === "number" ? row.expiringSoon : 0,
        nearestExpiryMs: null,
        reachable: row.reachable !== false,
        outOfPool: false,
      }));
      const balance = sumBy(accounts, (a) => a.credits);
      return {
        signedIn: payload?.status === "signed-in",
        balance,
        consumed: typeof payload?.credits?.consumed === "number" ? payload.credits.consumed : null,
        available: typeof payload?.credits?.available === "number" ? payload.credits.available : null,
        checkedInToday: payload?.checkin?.checkedIn === true,
        checkinActive: payload?.checkin?.enabled !== false,
        streakDays: null,
        dailyCredit: typeof payload?.checkin?.credits === "number" ? payload.checkin.credits : null,
        accounts,
        packs: packagesOf(payload?.credits?.accounts, (item) => item.displayDesc),
        expiringSoon: typeof payload?.credits?.expiry?.within7d?.total === "number" ? payload.credits.expiry.within7d.total : null,
        checkinSupported: payload?.pool?.checkinSupported !== false,
        message: payload?.message,
      };
    }

    function viewOfMinimax(payload) {
      // connector dsh-connect-minimax answers with the mcode sign-in panel:
      // { ok, signedIn, account:{name,realUserID}, checkin:{ todayCheckedIn, amount, streakDays, weekPoints, claimedDays, days } }
      const checkin = payload?.checkin ?? {};
      const signedIn = payload?.ok === true && payload?.signedIn === true;
      const name = payload?.account?.name || "MiniMax Code";
      /* The balance lives on the usage route (/minimax-cloud/api/v1/credit/details),
       * which the connector now folds into payload.credits. Older connector builds
       * omit it, so fall back to "—" rather than inventing a number. */
      const walletTotal = typeof payload?.credits?.total === "number" ? payload.credits.total : null;
      const nearestExpiryMs = typeof payload?.credits?.nearestExpiryMs === "number" ? payload.credits.nearestExpiryMs : null;
      const accounts = signedIn
        ? [
            {
              id: "minimax-code",
              name,
              credits: walletTotal,
              checkedInToday: checkin.todayCheckedIn === true,
              member: true,
              current: true,
              expiringSoon: 0,
              nearestExpiryMs,
              outOfPool: false,
            },
          ]
        : [];
      return {
        signedIn,
        balance: walletTotal,
        consumed: null,
        available: null,
        checkedInToday: checkin.todayCheckedIn === true,
        checkinActive: checkin.active !== false,
        streakDays: typeof checkin.streakDays === "number" ? checkin.streakDays : null,
        dailyCredit: typeof checkin.amount === "number" ? checkin.amount : null,
        weekPoints: typeof checkin.weekPoints === "number" ? checkin.weekPoints : null,
        accounts,
        packs: packagesOf(payload?.credits?.packages, (item) => item.packageName),
        expiringSoon: null,
        checkinSupported: payload?.ok !== false,
        message: payload?.error,
      };
    }

    function viewOfQoder(payload) {
      // connector @eghrhegpe/dsh-connect-qoder 0.7.x answers with { regions: [...] }
      // (desktop credential state per region), not { status, pool: { accounts } }.
      const regionRows = Array.isArray(payload?.regions) ? payload.regions : [];
      const accounts = [];
      for (const region of regionRows) {
        if (!region) continue;
        // Only genuinely signed-in Qoder regions count as accounts. A
        // presentation-only / available-but-unlogged region (state "signed-out")
        // must not inflate the account total. A device-code login is a real
        // login too: the account route reports it via device/credentialKind,
        // not via state (which only reflects desktop-app credentials).
        const deviceSignedIn = region.credentialKind === "device" && region.device?.state === "ok";
        if (region.state !== "ok" && !deviceSignedIn) continue;
        const quota = region.addOnQuota || {};
        const checkin = region.checkin || {};
        accounts.push({
          id: region.region || region.regionName || "qoder",
          name: region.identity?.name || region.regionName || region.region || "Qoder",
          credits: typeof quota.remaining === "number" ? quota.remaining : typeof quota.total === "number" ? quota.total : null,
          checkedInToday: checkin.todayCheckedIn === true,
          member: true,
          current: true,
          expiringSoon: 0,
          nearestExpiryMs: region.identity?.expiresAt ?? null,
          outOfPool: false,
        });
      }
      const rowBalance = sumBy(accounts, (account) => account.credits);
      return {
        signedIn: payload?.status === "signed-in" || accounts.length > 0,
        balance: rowBalance !== null ? rowBalance : typeof payload?.credits?.total === "number" ? payload.credits.total : null,
        consumed: null,
        available: null,
        checkedInToday: accounts.some((a) => a.checkedInToday) || regionRows.some((r) => r?.checkin?.todayCheckedIn === true),
        checkinActive: true,
        streakDays: null,
        dailyCredit: (() => {
          const ok = regionRows.find((region) => (region?.state === "ok" || region?.available === true) && region?.checkin?.active === true);
          return typeof ok?.checkin?.amount === "number" ? ok.checkin.amount : null;
        })(),
        accounts,
        packs: packagesOf(payload?.dedicatedPackages, (item) => item.packageName),
        expiringSoon: typeof payload?.credits?.expiringSoon === "number" ? payload.credits.expiringSoon : null,
        checkinSupported: true,
        message: payload?.message,
      };
    }

    function viewOfLoomy(payload) {
      // host route /plugins/dsh-checkin-hub/loomy answers with a miniMax-like shape
      const ok = payload?.ok === true;
      const signedIn = ok && payload?.signedIn === true;
      const checkin = payload?.checkin ?? {};
      const credits = payload?.credits ?? {};
      const name = payload?.account?.name || "Loomy";
      const accounts = signedIn
        ? [
            {
              id: "loomy-desktop",
              name,
              credits: typeof credits.total === "number" ? credits.total : null,
              checkedInToday: checkin.todayCheckedIn === true,
              member: true,
              current: true,
              expiringSoon: 0,
              nearestExpiryMs: null,
              outOfPool: false,
            },
          ]
        : [];
      return {
        signedIn,
        balance: typeof credits.total === "number" ? credits.total : null,
        consumed: null,
        available: null,
        checkedInToday: checkin.todayCheckedIn === true,
        checkinActive: checkin.active !== false,
        streakDays: null,
        dailyCredit: typeof checkin.amount === "number" ? checkin.amount : null,
        accounts,
        packs: packagesOf(credits.packages, (item) => item.packageName),
        expiringSoon: null,
        checkinSupported: signedIn && ok,
        message: payload?.message,
      };
    }

    function viewOfCodearts(payload) {
      // The host proxy returns the same miniMax-like shape as Loomy; only the
      // synthetic account id differs so React keys / detail rows stay distinct.
      const view = viewOfLoomy(payload);
      return {
        ...view,
        accounts: view.accounts.map((account) => ({ ...account, id: "codearts-trial" })),
      };
    }

    /* Qoder's usage route answers with every registered region; keep the
     * international card scoped to its own region so the two cards don't
     * mirror each other. */
    const viewOfQoderGlobal = (payload) =>
      viewOfQoder({ ...(payload ?? {}), regions: (payload?.regions ?? []).filter((r) => r?.region === "qoder") });
    const VIEWS = {
      workbuddy: viewOfWorkbuddy,
      "workbuddy-global": viewOfWorkbuddy,
      trae: viewOfTrae,
      "trae-global": viewOfTrae,
      qoder: viewOfQoder,
      "qoder-global": viewOfQoderGlobal,
      minimax: viewOfMinimax,
      loomy: viewOfLoomy,
      codearts: viewOfCodearts,
    };

    /* ------------------------------------------------------------------ */
    /* components                                                          */
    /* ------------------------------------------------------------------ */

    function Spinner() {
      return h("span", { className: "dshck-spinner", "aria-hidden": "true" });
    }

    function Badge(props) {
      return h("span", { className: "dshck-badge" + (props.tone ? " dshck-badge-" + props.tone : "") }, props.children);
    }

    function AccountRow(props) {
      const row = props.account;
      const t = props.t;
      const state = props.stateOf;
      const confirm = props.confirm === row.id;
      const meta = [];
      if (!row.member) meta.push(t("state.outOfPool"));
      if (row.current) meta.push(t("state.current"));
      if (row.expiringSoon) meta.push(fill(t("account.expiring"), { n: fmt(row.expiringSoon) }));
      if (!row.expiringSoon && row.nearestExpiryMs) {
        const days = daysUntil(row.nearestExpiryMs);
        if (days !== null && days >= 0 && days <= 30) meta.push(fill(t("account.expireIn"), { n: days }));
      }
      return h(
        "div",
        { className: "dshck-row" },
        h(
          "div",
          { className: "dshck-row-main" },
          h(
            "div",
            { className: "dshck-row-name" },
            h("span", { className: "dshck-row-name-text", title: row.name }, row.name),
            row.checkedInToday
              ? h(Badge, { tone: "ok" }, t("account.done"))
              : h(Badge, { tone: "warn" }, t("account.pending")),
          ),
          meta.length ? h("div", { className: "dshck-row-meta" }, meta.join(" · ")) : null,
        ),
        h("div", { className: "dshck-row-credits" }, row.credits === null ? "—" : fmt(row.credits)),
        h(
          "div",
          { className: "dshck-row-side" },
          props.canCheckinOne && !row.checkedInToday
            ? h(
                "button",
                {
                  type: "button",
                  className: "dshck-btn dshck-btn-sm",
                  disabled: props.busy,
                  onClick: () => props.onCheckinOne(row),
                },
                t("action.checkinOne"),
              )
            : null,
          props.canRemove
            ? h(
                "button",
                {
                  type: "button",
                  className: "dshck-btn dshck-btn-sm" + (confirm ? " dshck-btn-danger" : " dshck-btn-ghost"),
                  disabled: props.busy,
                  title: t("action.remove"),
                  onClick: () => (confirm ? props.onRemove(row) : props.onAskRemove(row.id)),
                },
                confirm ? t("action.confirmRemove") : t("action.remove"),
              )
            : null,
        ),
      );
    }

    function PlatformCard(props) {
      const item = props.platform;
      const t = props.t;
      const state = props.state ?? { loading: true, view: null, error: null, status: 0 };
      const view = state.view;
      const [showPacks, setShowPacks] = useState(false);
      const [showAdd, setShowAdd] = useState(false);
      const [pat, setPat] = useState("");
      const [patName, setPatName] = useState("");
      const [adding, setAdding] = useState(false);
      const [wbLogin, setWbLogin] = useState(null);
      const [qLogin, setQLogin] = useState(null);

      useEffect(() => {
        if (!wbLogin?.loginId) return undefined;
        let cancelled = false;
        const timer = setInterval(async () => {
          try {
            const answer = await postJson(`/plugins/dsh-connect-workbuddy/oauth?action=poll&region=${REGION}`, {
              loginId: wbLogin.loginId,
            });
            if (cancelled) return;
            if (answer?.done === true) {
              clearInterval(timer);
              setWbLogin(null);
              setShowAdd(false);
              if (answer.error) {
                props.notify("err", props.name + ": " + answer.error);
              } else {
                const label = answer.account?.accountName || answer.account?.id || "";
                props.notify("ok", fill(t("notice.wbDone"), { name: label }));
                props.reload();
              }
            }
          } catch {
            /* keep polling: transient poll failures are expected */
          }
        }, 3000);
        return () => {
          cancelled = true;
          clearInterval(timer);
        };
      }, [wbLogin?.loginId]);

      useEffect(() => {
        if (!qLogin) return undefined;
        let cancelled = false;
        const timer = setInterval(async () => {
          try {
            const answer = await requestJson(`/plugins/dsh-connect-qoder/device-login/poll?region=${encodeURIComponent(qLogin.region)}`);
            if (cancelled) return;
            const st = answer?.state;
            if (st === "authorized") {
              clearInterval(timer);
              setQLogin(null);
              setShowAdd(false);
              props.notify("ok", t("notice.qoderDeviceDone"));
              props.reload();
            } else if (st === "failed") {
              clearInterval(timer);
              setQLogin(null);
              props.notify("err", fill(t("add.qoderDeviceFailed"), { reason: answer?.reason || "" }));
            } else if (st === "expired") {
              clearInterval(timer);
              setQLogin(null);
              props.notify("warn", t("add.qoderDeviceExpired"));
            }
          } catch {
            /* keep polling: transient poll failures are expected */
          }
        }, 2000);
        return () => {
          cancelled = true;
          clearInterval(timer);
        };
      }, [qLogin]);

      const accounts = view?.accounts ?? [];
      const canRemove = item.removable !== undefined;
      const busy = props.busy || state.loading;

      const head = h(
        "div",
        { className: "dshck-card-head" },
        h("div", { className: "dshck-brand " + item.brandClass, "aria-hidden": "true" }, item.brand),
        h(
          "div",
          { className: "dshck-card-titles" },
          h(
            "div",
            { className: "dshck-card-name" },
            t(item.nameKey),
            view?.signedIn ? null : h(Badge, { tone: "mute" }, t("state.signedOut")),
            view?.checkedInToday ? h(Badge, { tone: "ok" }, t("account.done")) : null,
            typeof view?.streakDays === "number" && view.streakDays > 0
              ? h(Badge, null, fill(t("checkin.streak"), { n: view.streakDays }))
              : null,
          ),
          h(
            "div",
            { className: "dshck-card-sub", title: t(item.descKey) },
            view?.signedIn
              ? [t(item.descKey), typeof view.dailyCredit === "number" ? fill(t("checkin.daily"), { n: fmt(view.dailyCredit) }) : null]
                  .filter(Boolean)
                  .join(" · ")
              : t(item.descKey),
          ),
        ),
        h(
          "div",
          { className: "dshck-card-metrics" },
          view && view.signedIn === false
            ? null
            : [
                h("span", { className: "dshck-metric-value", key: "value" }, fmt(view?.balance)),
                h("span", { className: "dshck-metric-unit", key: "unit" }, t("summary.credits")),
              ],
        ),
        h(
          "div",
          { className: "dshck-row-side" },
          h(
            "button",
            {
              type: "button",
              className: "dshck-btn dshck-btn-sm",
              disabled: busy || !view?.signedIn || !view?.checkinSupported,
              onClick: () => props.onCheckin(item.key),
            },
            props.busy ? t("page.checking") : t("action.checkin"),
          ),
          h(
            "button",
            {
              type: "button",
              className: "dshck-btn dshck-btn-sm dshck-btn-ghost",
              disabled: state.loading,
              onClick: () => props.onReload(item.key),
            },
            t("action.refresh"),
          ),
        ),
      );

      let body;
      if (state.loading && !view) {
        body = h("div", { className: "dshck-loading" }, h(Spinner), t("state.loading"));
      } else if (state.error) {
        body = h(
          "div",
          { className: "dshck-empty" },
          h("div", null, t("state.error") + ": " + state.error),
          state.status === 404
            ? h(
                "div",
                { className: "dshck-hint" },
                t("state.notInstalled"),
                item.diagKey ? h("div", null, t(item.diagKey)) : null,
              )
            : null,
        );
      } else if (!view || accounts.length === 0) {
        body = h(
          "div",
          { className: "dshck-empty" },
          h("div", null, view?.signedIn ? t("credits.empty") : view?.message || t("state.signedOut")),
          item.addable === "pat"
            ? h("div", { className: "dshck-hint" }, t("add.qoderHint"))
            : null,
        );
      } else {
        body = h(
          "div",
          { className: "dshck-rows" },
          accounts.map((account) =>
            h(AccountRow, {
              key: account.id,
              account,
              t,
              busy,
              canRemove,
              canCheckinOne: Boolean(item.singleCheckin),
              confirm: props.confirmRemove?.key === item.key && props.confirmRemove?.id === account.id,
              onAskRemove: (id) => props.onAskRemove(item.key, id),
              onRemove: (row) => props.onRemove(item.key, row),
              onCheckinOne: (row) => props.onCheckinOne(item, row),
            }),
          ),
        );
      }

      const usageBits = [];
      if (view) {
        if (typeof view.consumed === "number") usageBits.push(fill(t("credits.consumed"), { n: fmt(view.consumed) }));
        if (typeof view.available === "number") usageBits.push(fill(t("credits.available"), { n: fmt(view.available) }));
        if (typeof view.expiringSoon === "number" && view.expiringSoon > 0)
          usageBits.push(fill(t("account.expiring"), { n: fmt(view.expiringSoon) }));
        if (typeof view.weekPoints === "number" && view.weekPoints > 0)
          usageBits.push(fill(t("credits.weekClaimed"), { n: fmt(view.weekPoints) }));
        if (usageBits.length === 0 && typeof view.balance === "number") {
          usageBits.push(fill(t("credits.total"), { n: fmt(view.balance) }));
          if (view.accounts.length > 0) usageBits.push(fill(t("credits.accountCount"), { n: view.accounts.length }));
        }
      }

      const packs = view?.packs ?? [];
      const foot = h(
        "div",
        { className: "dshck-foot" },
        usageBits.length ? h("span", null, usageBits.join(" · ")) : null,
        packs.length
          ? h(
              "button",
              { type: "button", className: "dshck-btn dshck-btn-sm dshck-btn-ghost", onClick: () => setShowPacks((v) => !v) },
              showPacks ? t("action.hideDetails") : t("action.details"),
            )
          : null,
        props.addableUi
          ? h(
              "button",
              {
                type: "button",
                className: "dshck-btn dshck-btn-sm dshck-btn-ghost",
                onClick: () => setShowAdd((v) => !v),
              },
              t("action.addAccount"),
            )
          : null,
      );

      const details =
        showPacks && packs.length
          ? h(
              "div",
              { className: "dshck-packs" },
              packs.map((pack, index) =>
                h(
                  "div",
                  { className: "dshck-pack", key: pack.name + "-" + index },
                  h("span", { className: "dshck-pack-name", title: pack.name }, pack.name),
                  h("span", null, (pack.remain === null ? "—" : fmt(pack.remain)) + (pack.size ? " / " + fmt(pack.size) : "")),
                  h("span", null, pack.expiresAtMs ? `${Math.max(0, daysUntil(pack.expiresAtMs) ?? 0)} d` : ""),
                ),
              ),
            )
          : null;

      let addUi = null;
      if (showAdd && item.addable === "pat") {
        addUi = h(
          "div",
          { className: "dshck-form" },
          h(
            "div",
            { className: "dshck-form-row" },
            h("input", {
              className: "dshck-input",
              placeholder: t("add.patPlaceholder"),
              value: pat,
              spellCheck: false,
              autoComplete: "off",
              onChange: (event) => setPat(event.target.value),
            }),
          ),
          h(
            "div",
            { className: "dshck-form-row" },
            h("input", {
              className: "dshck-input",
              placeholder: t("add.namePlaceholder"),
              value: patName,
              onChange: (event) => setPatName(event.target.value),
            }),
            h(
              "button",
              {
                type: "button",
                className: "dshck-btn",
                disabled: adding || pat.trim() === "",
                onClick: async () => {
                  setAdding(true);
                  try {
                    const payload = { pat: pat.trim() };
                    if (patName.trim()) payload.name = patName.trim();
                    const answer = await postJson(item.addPath, payload);
                    props.notify("ok", fill(t("notice.added"), { name: answer?.accountName || patName.trim() || "" }));
                    setPat("");
                    setPatName("");
                    setShowAdd(false);
                    props.reload();
                  } catch (error) {
                    props.notify("err", props.name + ": " + (error?.message || String(error)));
                  } finally {
                    setAdding(false);
                  }
                },
              },
              adding ? t("state.loading") : t("add.submit"),
            ),
          ),
        );
      } else if (showAdd && item.addable === "oauth") {
        addUi = h(
          "div",
          { className: "dshck-form" },
          h("div", { className: "dshck-hint" }, wbLogin ? t("add.wbWaiting") : t("add.wbHint")),
          h(
            "div",
            { className: "dshck-form-row" },
            h(
              "button",
              {
                type: "button",
                className: "dshck-btn",
                disabled: Boolean(wbLogin),
                onClick: async () => {
                  try {
                    const answer = await postJson(`/plugins/dsh-connect-workbuddy/oauth?action=start&region=${REGION}`, {});
                    const url = answer?.verificationUri || answer?.url;
                    if (url && typeof window !== "undefined") window.open(url, "_blank", "noopener,noreferrer");
                    if (answer?.loginId) {
                      setWbLogin({ loginId: answer.loginId });
                      props.notify("warn", t("add.opening"));
                    } else {
                      props.notify("err", props.name + ": " + (answer?.error || "no loginId"));
                    }
                  } catch (error) {
                    props.notify("err", props.name + ": " + (error?.message || String(error)));
                  }
                },
              },
              wbLogin ? t("add.wbWaiting") : t("add.wbButton"),
            ),
            wbLogin
              ? h(
                  "button",
                  { type: "button", className: "dshck-btn dshck-btn-ghost", onClick: () => setWbLogin(null) },
                  t("action.cancel"),
                )
              : null,
          ),
        );
      } else if (showAdd && item.addable === "device") {
        addUi = h(
          "div",
          { className: "dshck-form" },
          h("div", { className: "dshck-hint" }, t("add.qoderDeviceHint")),
          h(
            "div",
            { className: "dshck-form-row" },
            h(
              "button",
              {
                type: "button",
                className: "dshck-btn",
                disabled: Boolean(qLogin),
                onClick: async () => {
                  try {
                    const answer = await postJson(`/plugins/dsh-connect-qoder/device-login/start`, { region: QODER_REGION });
                    const url = answer?.authUrl;
                    if (url && typeof window !== "undefined") window.open(url, "_blank", "noopener,noreferrer");
                    setQLogin({ region: answer?.region || QODER_REGION });
                    props.notify("warn", t("add.opening"));
                  } catch (error) {
                    props.notify("err", props.name + ": " + (error?.message || String(error)));
                  }
                },
              },
              qLogin ? t("add.qoderDeviceWaiting") : t("add.qoderDeviceButton"),
            ),
            qLogin
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "dshck-btn dshck-btn-ghost",
                    onClick: async () => {
                      setQLogin(null);
                      try {
                        await postJson(`/plugins/dsh-connect-qoder/device-login/cancel`, { region: QODER_REGION });
                      } catch {
                        /* cancel is best-effort; local polling is already stopped */
                      }
                    },
                  },
                  t("action.cancel"),
                )
              : null,
          ),
        );
      } else if (showAdd && item.addable === "hint") {
        addUi = h("div", { className: "dshck-form" }, h("div", { className: "dshck-hint" }, t("add.traeHint")));
      }

      return h(
        "section",
        { className: "dshck-card" },
        head,
        item.diagKey ? h("div", { className: "dshck-diag" }, t(item.diagKey)) : null,
        h("div", { className: "dshck-card-body" }, body),
        addUi,
        details,
        foot,
      );
    }

    function AutoBar(props) {
      const { state, busy, t, onRun, onToggle, onTime } = props;
      const enabled = state?.enabled !== false;
      const time = state?.time || "10:00";
      const [draft, setDraft] = useState(time);
      const [editing, setEditing] = useState(false);
      useEffect(() => {
        if (!editing) setDraft(time);
      }, [time, editing]);
      const commit = () => {
        setEditing(false);
        const next = String(draft || "").trim();
        if (/^\d{1,2}:\d{2}$/.test(next) && next !== time) onTime(next);
        else setDraft(time);
      };
      const last = fmtWhen(state?.lastRunAt);
      const lastDay = state?.lastRunDay || null;
      const today = state?.localDay || null;
      const doneToday = Boolean(state?.doneToday) || Boolean(lastDay && today && lastDay === today);
      const summary = doneToday ? t("auto.done") : last ? fill(t("auto.last"), { when: last }) : t("auto.never");
      const dotClass = "dshck-auto-dot" + (enabled ? "" : " off");
      return h(
        "div",
        { className: "dshck-auto" },
        h("span", { className: dotClass, "aria-hidden": "true" }),
        h(
          "div",
          { className: "dshck-auto-text" },
          h("span", { className: "dshck-auto-title" }, t("auto.title")),
          h(
            "span",
            { className: "dshck-auto-sub" },
            enabled ? fill(t("auto.on"), { time }) : t("auto.off"),
            " · ",
            summary,
          ),
        ),
        h(
          "div",
          { className: "dshck-auto-actions" },
          h("label", { className: "dshck-auto-time" }, t("auto.timeLabel")),
          h("input", {
            type: "time",
            className: "dshck-input dshck-auto-input",
            value: draft,
            disabled: busy,
            "aria-label": t("auto.timeLabel"),
            onFocus: () => setEditing(true),
            onChange: (event) => setDraft(event.target.value),
            onBlur: commit,
            onKeyDown: (event) => {
              if (event.key === "Enter") commit();
              if (event.key === "Escape") {
                setDraft(time);
                setEditing(false);
              }
            },
          }),
          h(
            "button",
            { type: "button", className: "dshck-btn dshck-btn-sm", disabled: busy, onClick: onRun },
            busy ? t("auto.running") : t("auto.runNow"),
          ),
          h(
            "button",
            { type: "button", className: "dshck-btn dshck-btn-sm dshck-btn-ghost", disabled: busy, onClick: onToggle },
            enabled ? t("auto.pause") : t("auto.enable"),
          ),
        ),
      );
    }

    function HubPanel(props) {
      const t = typeof props.t === "function" ? props.t : (key) => key;
      const [states, setStates] = useState(() => {
        // derive from PLATFORMS so adding a platform never leaves a hole here
        // (a missing entry made PlatformCard read state.view of undefined and
        // blanked the whole panel when minimax was appended).
        const seed = {};
        for (const item of PLATFORMS) seed[item.key] = { loading: true, view: null, error: null, status: 0 };
        return seed;
      });
      const [busyAll, setBusyAll] = useState(false);
      const [schedule, setSchedule] = useState(null);
      const [autoBusy, setAutoBusy] = useState(false);
      const [busyOf, setBusyOf] = useState({});
      const [notices, setNotices] = useState([]);
      const [confirmRemove, setConfirmRemove] = useState(null);
      const aliveRef = useRef(true);
      const noticesRef = useRef([]);

      useEffect(() => {
        aliveRef.current = true;
        return () => {
          aliveRef.current = false;
        };
      }, []);

      const pushNotice = useCallback((tone, text) => {
        const entry = { id: Date.now() + Math.random(), tone, text };
        noticesRef.current = [entry, ...noticesRef.current].slice(0, 6);
        setNotices(noticesRef.current);
      }, []);

      const load = useCallback(
        async (key, silent) => {
          const item = PLATFORMS.find((candidate) => candidate.key === key);
          setStates((prev) => ({ ...prev, [key]: { ...prev[key], loading: true } }));
          try {
            const payload = await requestJson(item.usage, { method: "GET" });
            if (item.accountUrl && payload && Array.isArray(payload.regions)) {
              try {
                const acct = await requestJson(item.accountUrl, { method: "GET" });
                for (const row of (acct && Array.isArray(acct.regions)) ? acct.regions : []) {
                  if (!row) continue;
                  const target = payload.regions.find((r) => r && r.region === row.region);
                  if (target) {
                    if (row.state) target.state = row.state;
                    if (row.identity) target.identity = row.identity;
                    if (row.device) target.device = row.device;
                    if (row.credentialKind) target.credentialKind = row.credentialKind;
                  }
                }
              } catch (_e) {}
            }
            if (!aliveRef.current) return;
            setStates((prev) => ({
              ...prev,
              [key]: { loading: false, view: VIEWS[key](payload), error: null, status: 200 },
            }));
          } catch (error) {
            if (!aliveRef.current) return;
            setStates((prev) => ({
              ...prev,
              [key]: {
                loading: false,
                view: prev[key].view,
                error: error?.message || String(error),
                status: error?.status || 0,
              },
            }));
            if (!silent) {
              const label = t(item.nameKey);
              pushNotice("err", fill(t("notice.error"), { name: label, message: error?.message || String(error) }));
            }
          }
        },
        [pushNotice, t],
      );

      const loadAll = useCallback(
        (silent) => {
          for (const item of PLATFORMS) load(item.key, silent);
        },
        [load],
      );

      const loadSchedule = useCallback(async () => {
        try {
          const payload = await requestJson(SCHEDULE_URL, { method: "GET" });
          if (!aliveRef.current) return;
          if (payload && typeof payload === "object") setSchedule(payload);
        } catch (_error) {
          if (!aliveRef.current) return;
          setSchedule((prev) => prev);
        }
      }, []);

      const saveSchedule = useCallback(
        async (patch, okKey) => {
          setAutoBusy(true);
          try {
            const payload = await postJson(SCHEDULE_SETTINGS_URL, patch);
            if (aliveRef.current && payload && typeof payload === "object") setSchedule(payload);
            if (okKey) pushNotice("ok", okKey);
          } catch (error) {
            pushNotice("err", fill(t("notice.error"), { name: t("auto.title"), message: error?.message || String(error) }));
          } finally {
            if (aliveRef.current) setAutoBusy(false);
          }
        },
        [pushNotice, t],
      );

      const runScheduleNow = useCallback(async () => {
        setAutoBusy(true);
        try {
          await postJson(SCHEDULE_RUN_URL, {});
          await loadSchedule();
          loadAll(true);
          pushNotice("ok", t("auto.runDone"));
        } catch (error) {
          pushNotice("err", fill(t("notice.error"), { name: t("auto.title"), message: error?.message || String(error) }));
        } finally {
          if (aliveRef.current) setAutoBusy(false);
        }
      }, [loadAll, loadSchedule, pushNotice, t]);
      useEffect(() => {
        loadAll(true);
        loadSchedule();
        const timer = setInterval(() => loadAll(true), 300000);
        const scheduleTimer = setInterval(() => loadSchedule(), 60000);
        return () => {
          clearInterval(timer);
          clearInterval(scheduleTimer);
        };
      }, [loadAll, loadSchedule]);


      const runPoolCheckin = useCallback(
        async (item) => {
          setBusyOf((prev) => ({ ...prev, [item.key]: true }));
          try {
            const answer = await postJson(item.poolCheckin, {});
            let rows = Array.isArray(answer?.rows) ? answer.rows : [];
            if (rows.length === 0 && answer && (answer.claimed === true || answer.alreadyClaimed === true)) {
              rows = [{ status: answer.alreadyClaimed === true ? "already" : "claimed" }];
            }
            const claimed = rows.filter((row) => row.status === "claimed").length;
            const already = rows.filter((row) => row.status === "already").length;
            const failed = rows.filter((row) => row.status === "failed").length;
            const label = t(item.nameKey);
            if (rows.length === 0) pushNotice("warn", label + ": " + t("notice.checkinNone"));
            else pushNotice(failed > 0 || claimed === 0 ? "warn" : "ok", fill(t("notice.checkinSummary"), { name: label, claimed, already }));
            if (failed > 0) pushNotice("err", fill(t("notice.checkinFailed"), { name: label, n: failed }));
            await load(item.key, true);
            return { claimed, already, failed, rows };
          } catch (error) {
            const label = t(item.nameKey);
            const message = error?.message || String(error);
            const reason =
              error?.body?.reason === "no-members" || error?.body?.reason === "no-live-members"
                ? t("notice.checkinNone")
                : error?.body?.reason === "checkin-unsupported"
                  ? t("notice.checkinUnsupported")
                  : message;
            pushNotice("err", fill(t("notice.error"), { name: label, message: reason }));
            return { claimed: 0, already: 0, failed: 0, rows: [] };
          } finally {
            if (aliveRef.current) setBusyOf((prev) => ({ ...prev, [item.key]: false }));
          }
        },
        [load, pushNotice, t],
      );

      const checkinOne = useCallback(
        async (item, row) => {
          setBusyOf((prev) => ({ ...prev, [item.key]: true }));
          try {
            if (item.singleCheckin) {
              const answer = await postJson(item.singleCheckin, { accountId: row.id });
              const label = item.nameKey === "platform.trae" ? t("platform.trae") : t(item.nameKey);
              if (answer?.alreadyCheckedIn) pushNotice("warn", label + ": " + t("account.done"));
              else pushNotice("ok", fill(t("notice.checkinSummary"), { name: label, claimed: 1, already: 0 }));
            } else {
              await runPoolCheckin(item);
              return;
            }
            await load(item.key, true);
          } catch (error) {
            pushNotice("err", fill(t("notice.error"), { name: t(item.nameKey), message: error?.message || String(error) }));
          } finally {
            if (aliveRef.current) setBusyOf((prev) => ({ ...prev, [item.key]: false }));
          }
        },
        [load, pushNotice, runPoolCheckin, t],
      );

      const checkinAll = useCallback(async () => {
        setBusyAll(true);
        try {
          for (const item of PLATFORMS) {
            const state = states[item.key];
            if (state?.view && state.view.signedIn === false) continue;
            await runPoolCheckin(item);
          }
        } finally {
          if (aliveRef.current) setBusyAll(false);
        }
      }, [pushNotice, runPoolCheckin, states, t]);

      const removeAccount = useCallback(
        async (key, row) => {
          const item = PLATFORMS.find((candidate) => candidate.key === key);
          setConfirmRemove(null);
          try {
            await postJson(item.removable(row.id), {});
            pushNotice("ok", fill(t("notice.removed"), { name: row.name }));
            await load(key, true);
          } catch (error) {
            pushNotice("err", fill(t("notice.error"), { name: t(item.nameKey), message: error?.message || String(error) }));
          }
        },
        [load, pushNotice, t],
      );

      const views = PLATFORMS.map((item) => states[item.key].view).filter(Boolean);
      const totalBalance = sumBy(
        views,
        (view) => view.balance,
      );
      const totalAccounts = views.reduce((count, view) => count + (view.accounts?.length ?? 0), 0);
      const checkedInCount = views.reduce(
        (count, view) => count + (view.accounts ?? []).filter((account) => account.checkedInToday).length,
        0,
      );
      const pending = Math.max(0, totalAccounts - checkedInCount);
      const anyBusy = busyAll || Object.values(busyOf).some(Boolean);
      const backToConversation = typeof props.closePanel === "function" ? props.closePanel : null;

      return h(
        "div",
        { className: "dshck-page" },
        h(
          "div",
          { className: "dshck-head" },
          h(
            "div",
            { className: "dshck-head-main" },
            backToConversation
              ? h(
                  "button",
                  { type: "button", className: "dshck-back", onClick: backToConversation },
                  h("span", { className: "dshck-back-caret", "aria-hidden": "true" }),
                  t("page.back"),
                )
              : null,
            h("h1", { className: "dshck-title" }, t("page.title")),
            h("p", { className: "dshck-desc" }, t("page.desc")),
          ),
          h(
            "div",
            { className: "dshck-actions" },
            h(
              "button",
              {
                type: "button",
                className: "dshck-btn",
                disabled: anyBusy,
                onClick: () => loadAll(false),
              },
              t("page.refresh"),
            ),
            h(
              "button",
              {
                type: "button",
                className: "dshck-btn dshck-btn-primary",
                disabled: anyBusy,
                onClick: checkinAll,
              },
              anyBusy ? t("page.checking") : t("page.checkinAll"),
            ),
          ),
        ),
        h(AutoBar, {
          state: schedule,
          busy: autoBusy,
          t,
          onRun: runScheduleNow,
          onToggle: () => saveSchedule({ enabled: schedule?.enabled === false }),
          onTime: (next) =>
            saveSchedule({ time: next }, fill(t("auto.timeSaved"), { time: next })),
        }),
        h(
          "div",
          { className: "dshck-summary" },
          h(
            "div",
            { className: "dshck-stat" },
            h("span", { className: "dshck-stat-label" }, t("summary.balance")),
            h("span", { className: "dshck-stat-value" }, fmt(totalBalance)),
            h("span", { className: "dshck-stat-hint" }, t("summary.balanceHint")),
          ),
          h(
            "div",
            { className: "dshck-stat" },
            h("span", { className: "dshck-stat-label" }, t("summary.accounts")),
            h("span", { className: "dshck-stat-value" }, String(totalAccounts)),
          ),
          h(
            "div",
            { className: "dshck-stat" },
            h("span", { className: "dshck-stat-label" }, t("summary.checkedIn")),
            h("span", { className: "dshck-stat-value" }, String(checkedInCount)),
          ),
          h(
            "div",
            { className: "dshck-stat" },
            h("span", { className: "dshck-stat-label" }, t("summary.pending")),
            h("span", { className: "dshck-stat-value" }, String(pending)),
          ),
        ),
        notices.length
          ? h(
              "div",
              { className: "dshck-notices" },
              notices.map((notice) =>
                h("div", { key: notice.id, className: "dshck-notice dshck-notice-" + notice.tone }, notice.text),
              ),
            )
          : null,
        h(
          "div",
          { className: "dshck-cards" },
          PLATFORMS.map((item) =>
            h(PlatformCard, {
              key: item.key,
              platform: item,
              name: t(item.nameKey),
              state: states[item.key],
              busy: Boolean(busyOf[item.key]) || busyAll,
              addableUi: item.addable !== undefined,
              confirmRemove,
              t,
              notify: pushNotice,
              reload: () => load(item.key, false),
              onReload: (key) => load(key, false),
              onCheckin: () => runPoolCheckin(PLATFORMS.find((candidate) => candidate.key === item.key)),
              onCheckinOne: checkinOne,
              onAskRemove: (key, id) => setConfirmRemove({ key, id }),
              onRemove: (key, row) => removeAccount(key, row),
            }),
          ),
        ),
      );
    }

    /* ------------------------------------------------------------------ */
    /* slot registration                                                   */
    /* ------------------------------------------------------------------ */

    const liveSlotEntries = new Map();

    function releaseSlotEntry(identity, entryOnly) {
      const held = liveSlotEntries.get(identity);
      if (held === undefined) return;
      liveSlotEntries.delete(identity);
      if (held.disposeEntry !== undefined) {
        try {
          held.disposeEntry();
        } catch {
          /* the host already dropped it */
        }
      }
      if (!entryOnly && held.disposeInject !== undefined) {
        try {
          held.disposeInject();
        } catch {
          /* the slot itself is gone */
        }
      }
    }

    function registerSlotEntry(ctx, identity, slotKey, register, describe) {
      const hold = {};
      const fail = (error) => {
        console.error("[dsh-checkin-hub] " + describe + " failed to register (host provider unaffected):", error);
      };
      const run = () => {
        releaseSlotEntry(identity, true);
        try {
          const disposeEntry = register();
          hold.disposeEntry = disposeEntry;
          const current = liveSlotEntries.get(identity);
          if (current === undefined) liveSlotEntries.set(identity, hold);
          else current.disposeEntry = disposeEntry;
          return disposeEntry;
        } catch (error) {
          fail(error);
          return () => {};
        }
      };
      try {
        const disposeInject = ctx.slots.inject(slotKey, () => {
          try {
            return run();
          } catch (error) {
            fail(error);
            return () => {};
          }
        });
        hold.disposeInject = disposeInject;
        const current = liveSlotEntries.get(identity);
        if (current === undefined) liveSlotEntries.set(identity, hold);
        else current.disposeInject = disposeInject;
        return () => releaseSlotEntry(identity);
      } catch (error) {
        releaseSlotEntry(identity);
        fail(error);
        return () => {};
      }
    }

    function HubIcon(props) {
      const edge = typeof props?.size === "number" && props.size > 0 ? props.size : 16;
      return h(
        "svg",
        {
          className: "dshck-icon",
          viewBox: "0 0 64 64",
          width: edge,
          height: edge,
          "aria-hidden": "true",
          focusable: "false",
        },
        h(
          "defs",
          null,
          h(
            "linearGradient",
            { id: "dshckHubGradient", x1: "8", y1: "6", x2: "56", y2: "58", gradientUnits: "userSpaceOnUse" },
            h("stop", { offset: "0", stopColor: "#7C6CF5" }),
            h("stop", { offset: "1", stopColor: "#4F8DF7" }),
          ),
        ),
        h("rect", { x: "4", y: "4", width: "56", height: "56", rx: "16", fill: "url(#dshckHubGradient)" }),
        h("path", {
          d: "M20 34.2 28.1 42 44 24",
          fill: "none",
          stroke: "#FFFFFF",
          strokeWidth: "5.2",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }),
        h("circle", { cx: "46", cy: "45", r: "7", fill: "#FFFFFF", opacity: "0.92" }),
        h("path", {
          d: "M46 41.6v4.2M46 48.2v.4",
          stroke: "#4F8DF7",
          strokeWidth: "2.1",
          strokeLinecap: "round",
        }),
      );
    }

    function apply(ctx) {
      const locale = ctx.locale;
      ctx.effect(() => locale.register(NAMESPACE, { zh, en }), "dsh-checkin-hub: settings copy");
      const bound = locale.bind(NAMESPACE);
      const t = (key, vars) => {
        let text = key;
        try {
          const resolved = bound(key);
          text = typeof resolved === "string" && resolved !== key ? resolved : zh[key] ?? key;
        } catch {
          text = zh[key] ?? key;
        }
        return vars ? fill(text, vars) : text;
      };

      const softGet = (name) => {
        try {
          return ctx.get(name);
        } catch {
          return undefined;
        }
      };

      const closePanel = () => {
        const layout = softGet("layout");
        if (layout !== undefined && typeof layout.selectPanel === "function") layout.selectPanel(null);
      };

      registerSlotEntry(
        ctx,
        "sidebar.panellist#" + PANEL_ID,
        "sidebar.panellist",
        () =>
          ctx.slots.register(
            { name: "sidebar.panellist", id: PANEL_ID, order: 5, label: () => t("nav.panel"), locale: NAMESPACE },
            HubIcon,
          ),
        "sidebar panel row",
      );

      registerSlotEntry(
        ctx,
        "main#" + PANEL_ID,
        "main",
        () =>
          ctx.slots.register(
            { name: "main", key: PANEL_ID, locale: NAMESPACE, inject: () => ({ t, surface: "page", closePanel }) },
            HubPanel,
          ),
        "sidebar panel page",
      );
    }

    return { name: "dsh-checkin-hub", inject: ["slots", "locale"], apply };
  },
});
