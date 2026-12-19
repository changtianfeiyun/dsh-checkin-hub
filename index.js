/**
 * Host half of the check-in hub bundle.
 *
 * The hub itself is a pure UI aggregator: it renders a sidebar panel in the Web
 * GUI and talks to the already-installed connect plugins over their loopback
 * HTTP routes (/plugins/dsh-connect-workbuddy/..., /plugins/dsh-connect-trae/...,
 * /plugins/dsh-connect-qoder/...). It owns no credentials and no upstream clients.
 *
 * This host half additionally owns the DAILY AUTO CHECK-IN scheduler:
 *   - once the configured local time (default 10:00 Asia/Shanghai) has passed,
 *     it claims the daily credits on all three platforms;
 *   - a run missed while the app was closed is caught up on the next mount;
 *   - the panel reads GET /plugins/dsh-checkin-hub/schedule, changes the time or
 *     pauses it with POST .../schedule/settings, and triggers a run with
 *     POST .../schedule/run.
 */
import { appendFileSync } from "node:fs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const API_BASE = "/plugins/dsh-checkin-hub";
const DEFAULT_TIME = "10:00";
const DEFAULT_TIMEZONE = "Asia/Shanghai";
const TICK_MS = 60000;

/* Loomy (iFlytek) — the desktop app keeps its session token in the Electron
 * localStorage leveldb; reuse it so no extra login is needed. */
const LOOMY_API_BASE = "https://loomyad.xunfei.cn/api/v1";
const LOOMY_OK_CODE = "000000";
const LOOMY_LEVELDB = join(
  process.env.APPDATA || join(homedir(), "AppData", "Roaming"),
  "Loomy", "Local Storage", "leveldb",
);

/** The claim routes, in the order the panel lists them. */
const PROVIDERS = [
  { key: "trae", label: "Trae", path: "/plugins/dsh-connect-trae/pool?action=checkin&region=cn" },
  { key: "trae-global", label: "Trae 国际版", path: "/plugins/dsh-connect-trae/pool?action=checkin&region=ai" },
  { key: "workbuddy", label: "WorkBuddy", path: "/plugins/dsh-connect-workbuddy/pool?action=checkin&region=cn" },
  { key: "workbuddy-global", label: "WorkBuddy 国际版", path: "/plugins/dsh-connect-workbuddy/pool?action=checkin&region=global" },
  { key: "qoder", label: "Qoder", path: "/plugins/dsh-connect-qoder/checkin?region=qoder-cn" },
  { key: "qoder-global", label: "Qoder 国际版", path: "/plugins/dsh-connect-qoder/checkin?region=qoder" },
  { key: "minimax", label: "MiniMax Code", path: "/plugins/dsh-connect-minimax/api/checkin" },
  { key: "loomy", label: "Loomy", path: API_BASE + "/loomy/checkin" },
  { key: "codearts", label: "华为 CodeArts", path: API_BASE + "/codearts/checkin" },
];

/* ------------------------------------------------------------------ */
/* Loopback credential for the hub's own inner calls                     */
/* ------------------------------------------------------------------ */
/* Every DSH WebServer route answers with the `required` authentication
 * policy unless it declares `auth: "anonymous"`, so the hub's own
 * credential-less call to a connect plugin's loopback route is refused with
 * HTTP 401 before that route's handler ever runs. The hub therefore
 * registers its own Connection credential provider — the same registry the
 * browser login uses — and presents a per-process secret on every inner
 * call. The secret never leaves this process: it is not written to disk and
 * never sent to the browser. */
const LOOPBACK_TOKEN_HEADER = "x-dsh-checkin-hub-token";
const LOOPBACK_TOKEN = randomBytes(32).toString("base64url");
const LOOPBACK_ALLOWED_PREFIXES = [
  "/api/codearts/",
  "/plugins/dsh-connect-trae/",
  "/plugins/dsh-connect-workbuddy/",
  "/plugins/dsh-connect-qoder/",
  "/plugins/dsh-connect-minimax/",
];

/** Headers every inner call presents to the host's credential providers. */
function loopbackAuthHeaders(extra) {
  return { ...(extra ?? {}), [LOOPBACK_TOKEN_HEADER]: LOOPBACK_TOKEN };
}

/** The hub may only speak for the routes it actually calls. */
function loopbackPathAllowed(url) {
  if (url === undefined || url === null) return false;
  const href = typeof url === "string" ? url : (typeof url.href === "string" ? url.href : undefined);
  if (href === undefined) return false;
  let pathname;
  if (href.startsWith("/")) pathname = href.split("?")[0];
  else {
    try {
      pathname = new URL(href).pathname;
    } catch {
      return false;
    }
  }
  return LOOPBACK_ALLOWED_PREFIXES.some((prefix) => pathname === prefix.slice(0, -1) || pathname.startsWith(prefix));
}

function dataDir() {
  const override = process.env.DSH_CHECKIN_HUB_DATA_DIR;
  if (typeof override === "string" && override.trim().length > 0) return override.trim();
  return join(homedir(), ".dsh", "daily-checkin");
}

function statePath() {
  return join(dataDir(), "scheduler.json");
}

/** One JSON line of evidence per inner call: status only, never a token. */
function logInnerCall(entry) {
  try {
    appendFileSync(join(dataDir(), "inner-calls.log"), JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n", "utf8");
  } catch {
    /* evidence is best effort, never fatal for the check-in flow */
  }
}

function minutesOf(time) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? "").trim());
  if (match === null) return Number.POSITIVE_INFINITY;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return Number.POSITIVE_INFINITY;
  return hours * 60 + minutes;
}

/** Local wall clock of the configured zone: day key, minutes since midnight, HH:MM. */
function clockOf(timezone) {
  const now = new Date();
  let parts = null;
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
  } catch {
    parts = null;
  }
  if (parts === null) {
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    const iso = local.toISOString();
    return {
      day: iso.slice(0, 10),
      minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
      localTime: iso.slice(11, 16),
    };
  }
  const pick = (type) => {
    const found = parts.find((part) => part.type === type);
    return found === undefined ? "" : found.value;
  };
  const hour = Number(pick("hour"));
  const minute = Number(pick("minute"));
  return {
    day: pick("year") + "-" + pick("month") + "-" + pick("day"),
    minutes: hour * 60 + minute,
    localTime: String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0"),
  };
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1000000) return;
      chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (text.length === 0) return resolve({});
      try {
        const parsed = JSON.parse(text);
        resolve(parsed !== null && typeof parsed === "object" ? parsed : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

/* ------------------------------------------------------------------ */
/* Loomy (iFlytek) — read the desktop session + talk to the points API    */
/* ------------------------------------------------------------------ */

/** YYYY-MM-DD of the current UTC+8 day (Loomy daily cycle uses Beijing date). */
function loomyToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * The Loomy Electron app stores `loomy-auth-session` =
 * {"phone","maskedPhone","session","userid","loggedInAt"} in its localStorage
 * leveldb. Values may be single-byte ASCII or UTF-16 (NUL-interleaved), and
 * the log rotates, so scan every .log/.ldb (newest first) and take the LAST
 * occurrence of the key with a session string.
 */
async function readLoomyCredential() {
  let names;
  try {
    names = (await readdir(LOOMY_LEVELDB)).filter((name) => /\.(log|ldb)$/.test(name));
  } catch {
    return null;
  }
  const withStat = [];
  for (const name of names) {
    try {
      const info = await stat(join(LOOMY_LEVELDB, name));
      withStat.push({ name, mtime: info.mtimeMs });
    } catch {
      /* ignore a file that disappeared between readdir and stat */
    }
  }
  withStat.sort((a, b) => b.mtime - a.mtime);
  for (const { name } of withStat) {
    let raw;
    try {
      raw = (await readFile(join(LOOMY_LEVELDB, name))).toString("latin1");
    } catch {
      continue;
    }
    for (const text of [raw, raw.replace(/\x00/g, "")]) {
      const positions = [];
      const re = /loomy-auth-session/g;
      let match;
      while ((match = re.exec(text)) !== null) positions.push(match.index);
      for (let i = positions.length - 1; i >= 0; i--) {
        const tail = text.slice(positions[i], positions[i] + 1500);
        const session = /"session"\s*:\s*"([^"]+)"/.exec(tail);
        if (!session || !session[1]) continue;
        const userid = /"userid"\s*:\s*"([^"]+)"/.exec(tail);
        const phone = /"phone"\s*:\s*"([^"]+)"/.exec(tail);
        return { token: session[1], userid: userid ? userid[1] : "", phone: phone ? phone[1] : "" };
      }
    }
  }
  return null;
}

async function loomyFetch(path2, init, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const headers = { Accept: "application/json", token };
    const options = { method: (init && init.method) || "GET", headers, signal: controller.signal };
    if (init && init.body !== undefined) {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(init.body);
    }
    const response = await fetch(LOOMY_API_BASE + path2, options);
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error("Loomy HTTP " + response.status);
    if (!payload || payload.code !== LOOMY_OK_CODE) {
      throw new Error(payload && (payload.desc || payload.message) ? (payload.desc || payload.message) : "Loomy error " + (payload && payload.code ? payload.code : "?"));
    }
    return (payload.data && typeof payload.data === "object") ? payload.data : {};
  } finally {
    clearTimeout(timer);
  }
}

/** Read-only usage payload consumed by viewOfLoomy(client.js). */
async function loomyUsage(token, cred) {
  const records = await loomyFetch("/points/records?pageNo=1&pageSize=20&recordType=all", null, token).catch(() => null);
  const balance = records === null
    ? await loomyFetch("/points/balance", null, token).catch(() => null)
    : null;
  const info = records || balance || {};
  const permanent = Number(info.balance) || 0;
  const daily = Number(info.dailyBalance) || 0;
  const total = Number(info.availableBalance) || permanent + daily;
  const list = Array.isArray(records && records.list) ? records.list : [];
  const today = loomyToday();
  let cycleDate = "";
  for (const row of list) {
    const d = String((row && row.dailyCycleDate) || "");
    if (d > cycleDate) cycleDate = d;
  }
  const todayCheckedIn = cycleDate.length > 0 && cycleDate.startsWith(today);
  const amount = (() => {
    const hit = list.find((row) => String((row && row.dailyCycleDate) || "").startsWith(today) && Number(row && row.pointsActual) > 0);
    return hit ? Number(hit.pointsActual) : (daily || null);
  })();
  return {
    ok: true,
    signedIn: true,
    account: { name: cred.phone || cred.userid || "Loomy", userid: cred.userid, phone: cred.phone },
    credits: {
      total,
      permanent,
      daily,
      packages: [
        { packageName: "永久积分", remain: permanent },
        { packageName: "每日赠送积分", remain: daily },
      ],
    },
    checkin: {
      active: true,
      todayCheckedIn,
      amount,
      todayCredit: todayCheckedIn ? daily : 0,
      streakDays: 0,
      dailyCycleDate: cycleDate,
    },
  };
}

/** Claim today's daily quota; answer shape fits both claimOne and runPoolCheckin. */
async function loomyCheckin(token, cred) {
  const data = await loomyFetch("/points/first-login", { method: "POST", body: {} }, token);
  const already = data && data.alreadyProcessed === true;
  const quota = Number(data && data.dailyQuota) || 0;
  const consumed = Number(data && data.dailyConsumed) || 0;
  const credit = already ? 0 : Math.max(0, quota - consumed) || quota;
  return {
    ok: true,
    rows: [{ accountName: cred.phone || cred.userid || "Loomy", status: already ? "already" : "claimed", credit }],
  };
}

/* ------------------------------------------------------------------ */
/* Huawei CodeArts — proxy the already-installed dsh-codearts plugin      */
/* ------------------------------------------------------------------ */

const CODEARTS_STATUS_PATH = "/api/codearts/status";
const CODEARTS_CLAIM_PATH = "/api/codearts/claim";

/**
 * Read-only usage payload consumed by viewOfLoomy(client.js).
 * dsh-codearts owns the credentials (HMAC/DPoP/refresh); this host half only
 * forwards its loopback routes so the hub stores no secret at all.
 */
async function codeartsUsage(origin) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let payload;
  try {
    const response = await fetch(origin + CODEARTS_STATUS_PATH, {
      headers: loopbackAuthHeaders({ Accept: "application/json" }),
      signal: controller.signal,
    });
    logInnerCall({ call: "codearts-status", status: response.status });
    if (!response.ok) {
      return {
        ok: false,
        signedIn: false,
        error: "codearts-status-http",
        message: "CodeArts 状态接口 HTTP " + response.status,
      };
    }
    payload = await response.json().catch(() => null);
  } catch (error) {
    return {
      ok: false,
      signedIn: false,
      error: "codearts-status-failed",
      message: "CodeArts 插件未就绪：" + (error?.message ?? String(error)),
    };
  } finally {
    clearTimeout(timer);
  }
  if (!payload || typeof payload !== "object") {
    return { ok: false, signedIn: false, error: "codearts-empty", message: "CodeArts 状态为空" };
  }
  const signedIn = payload.status === "signed-in";
  const accounts = Array.isArray(payload.accounts) ? payload.accounts : [];
  const name = accounts.find((a) => a && (a.userName || a.id))?.userName
    || accounts[0]?.id || "CodeArts";
  const credits = payload.credits && typeof payload.credits === "object" ? payload.credits : {};
  const wallet = credits.credits && typeof credits.credits === "object" ? credits.credits : {};
  const welfare = credits.welfare && typeof credits.welfare === "object" ? credits.welfare : {};
  const total = typeof wallet.total?.remain === "number" ? wallet.total.remain : null;
  const basic = typeof wallet.basic?.remain === "number" ? wallet.basic.remain : null;
  const bonus = typeof wallet.bonus?.remain === "number" ? wallet.bonus.remain : null;
  const packages = [
    { packageName: "基础积分包", remain: basic },
    { packageName: "赠送积分包", remain: bonus },
  ].filter((item) => item.remain !== null);
  if (total !== null && packages.length === 0) {
    packages.push({ packageName: "积分余额", remain: total });
  }
  return {
    ok: true,
    signedIn,
    account: { name, id: accounts[0]?.id || name },
    credits: { total, packages },
    checkin: {
      active: wallet.isCreditPackage !== false,
      todayCheckedIn: welfare.claimedToday === true,
      amount: typeof welfare.amount === "number" ? welfare.amount : null,
    },
    planName: wallet.planName || null,
    message: signedIn ? undefined : (payload.label || "CodeArts 未登录或凭据已过期"),
  };
}

async function codeartsClaim(origin) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let answer;
  try {
    const response = await fetch(origin + CODEARTS_CLAIM_PATH, {
      method: "POST",
      headers: loopbackAuthHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
      body: "{}",
      signal: controller.signal,
    });
    logInnerCall({ call: "codearts-claim", status: response.status });
    if (!response.ok) {
      return {
        ok: false,
        rows: [{ status: "failed", credit: 0 }],
        message: "CodeArts 签到接口 HTTP " + response.status,
      };
    }
    answer = await response.json().catch(() => null);
  } catch (error) {
    return {
      ok: false,
      rows: [{ status: "failed", credit: 0 }],
      message: "CodeArts 插件未就绪：" + (error?.message ?? String(error)),
    };
  } finally {
    clearTimeout(timer);
  }
  const rows = Array.isArray(answer?.results) && answer.results.length > 0
    ? answer.results
    : [{ state: answer?.state, amount: answer?.amount, ok: answer?.ok }];
  const mapped = rows.map((item) => {
    const state = String(item?.state || "");
    let status = "failed";
    if (state === "claimed" || item?.claimed === true) status = "claimed";
    else if (state === "already" || state === "unavailable" && answer?.ok === true) status = "already";
    const credit = status === "claimed" ? (Number(item?.amount) || Number(answer?.amount) || 0) : 0;
    return { accountName: "CodeArts", status, credit };
  });
  return {
    ok: mapped.every((row) => row.status !== "failed"),
    rows: mapped,
    message: answer?.message || undefined,
  };
}

/**
 * Claim one platform. Both answer shapes are normalised to counts:
 * { rows: [{ status }] } for the pool platforms and
 * { claimed, alreadyClaimed } for the single-account Qoder route.
 */
async function claimOne(origin, provider) {
  const row = {
    provider: provider.key,
    label: provider.label,
    ok: false,
    httpStatus: 0,
    claimed: 0,
    already: 0,
    failed: 0,
  };
  let response;
  try {
    response = await fetch(origin + provider.path, {
      method: "POST",
      headers: loopbackAuthHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
      body: "{}",
    });
    logInnerCall({ call: "claim:" + provider.key, status: response.status });
  } catch (error) {
    row.failed = 1;
    row.message = error?.message ?? String(error);
    return row;
  }
  row.httpStatus = response.status;
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    row.failed = 1;
    row.message = payload?.message ?? payload?.error ?? "HTTP " + response.status;
    return row;
  }
  const rows = Array.isArray(payload?.rows) ? payload.rows : null;
  if (rows !== null) {
    for (const item of rows) {
      const status = item?.status;
      if (status === "claimed") row.claimed += 1;
      else if (status === "already") row.already += 1;
      else row.failed += 1;
    }
    row.raw = rows.map((item) => ({
      accountName: item?.accountName,
      status: item?.status,
      credit: item?.credit,
    }));
    row.ok = row.failed === 0;
    return row;
  }
  if (payload?.claimed === true) row.claimed = 1;
  else if (payload?.alreadyClaimed === true) row.already = 1;
  else row.failed = 1;
  row.ok = row.claimed + row.already > 0;
  return row;
}

function createScheduler(ctx) {
  let config = { enabled: true, time: DEFAULT_TIME, timezone: DEFAULT_TIMEZONE };
  let lastRunDay = null;
  let lastRunAt = null;
  let lastResult = [];
  let lastSummary = null;
  let running = false;
  let timer = null;
  let bootTimer = null;
  let disposed = false;

  const snapshot = () => {
    const clock = clockOf(config.timezone);
    return {
      version: "1.1.0",
      enabled: config.enabled,
      time: config.time,
      timezone: config.timezone,
      localTime: clock.localTime,
      localDay: clock.day,
      due: config.enabled && clock.minutes >= minutesOf(config.time),
      doneToday: lastRunDay === clock.day,
      running,
      lastRunDay,
      lastRunAt,
      lastResult,
      lastSummary,
      providers: PROVIDERS.map((provider) => ({ key: provider.key, label: provider.label })),
      statePath: statePath(),
    };
  };

  const persist = async () => {
    const body = {
      enabled: config.enabled,
      time: config.time,
      timezone: config.timezone,
      lastRunDay,
      lastRunAt,
      lastResult,
      lastSummary,
    };
    try {
      await mkdir(dataDir(), { recursive: true });
      await writeFile(statePath(), JSON.stringify(body, null, 2) + "\n", "utf8");
    } catch (error) {
      ctx.logger?.warn?.(
        "dsh-checkin-hub: cannot persist scheduler state: " + (error?.message ?? String(error)),
      );
    }
  };

  const load = async () => {
    let stored = null;
    try {
      stored = JSON.parse(await readFile(statePath(), "utf8"));
    } catch {
      stored = null;
    }
    if (stored === null || typeof stored !== "object") return;
    if (typeof stored.enabled === "boolean") config.enabled = stored.enabled;
    if (/^\d{1,2}:\d{2}$/.test(String(stored.time ?? ""))) config.time = String(stored.time);
    if (typeof stored.timezone === "string" && stored.timezone.length > 0) config.timezone = stored.timezone;
    if (typeof stored.lastRunDay === "string") lastRunDay = stored.lastRunDay;
    if (typeof stored.lastRunAt === "string") lastRunAt = stored.lastRunAt;
    if (Array.isArray(stored.lastResult)) lastResult = stored.lastResult;
    if (stored.lastSummary !== null && typeof stored.lastSummary === "object") lastSummary = stored.lastSummary;
  };

  const run = async (manual) => {
    if (running) return { ok: false, reason: "running", schedule: snapshot() };
    running = true;
    const clock = clockOf(config.timezone);
    try {
      const origin = ctx.webServer.getOrigin();
      const results = [];
      for (const provider of PROVIDERS) results.push(await claimOne(origin, provider));
      const summary = { claimed: 0, already: 0, failed: 0 };
      for (const row of results) {
        summary.claimed += row.claimed;
        summary.already += row.already;
        summary.failed += row.failed;
      }
      lastResult = results;
      lastSummary = summary;
      lastRunAt = new Date().toISOString();
      // A manual run BEFORE the configured time must not consume today's slot:
      // the scheduled run still has to happen at the configured time.
      const counts = clock.minutes >= minutesOf(config.time) || manual !== true;
      if (counts) lastRunDay = clock.day;
      await persist();
      return { ok: true, manual, counted: counts, schedule: snapshot(), summary, results };
    } catch (error) {
      const message = error?.message ?? String(error);
      ctx.logger?.warn?.("dsh-checkin-hub: scheduled check-in failed: " + message);
      return { ok: false, reason: message, schedule: snapshot() };
    } finally {
      running = false;
    }
  };

  const tick = async () => {
    if (disposed || running || !config.enabled) return;
    const clock = clockOf(config.timezone);
    if (clock.minutes < minutesOf(config.time)) return;
    if (lastRunDay === clock.day) return;
    await run(false);
  };

  const saveSettings = async (patch) => {
    if (typeof patch?.enabled === "boolean") config.enabled = patch.enabled;
    if (typeof patch?.time === "string" && /^\d{1,2}:\d{2}$/.test(patch.time.trim())) {
      config.time = patch.time.trim();
    }
    if (typeof patch?.timezone === "string" && patch.timezone.trim().length > 0) {
      config.timezone = patch.timezone.trim();
    }
    await persist();
    return snapshot();
  };

  const start = () => {
    timer = setInterval(() => {
      void tick();
    }, TICK_MS);
    if (timer !== null && typeof timer.unref === "function") timer.unref();
    bootTimer = setTimeout(() => {
      void tick();
    }, 5000);
    if (bootTimer !== null && typeof bootTimer.unref === "function") bootTimer.unref();
  };

  const stop = () => {
    disposed = true;
    if (timer !== null) clearInterval(timer);
    if (bootTimer !== null) clearTimeout(bootTimer);
    timer = null;
    bootTimer = null;
  };

  return { snapshot, run, tick, saveSettings, start, stop, load };
}

export function apply(ctx) {
  /* Present the hub's per-process secret to the host's credential registry so
   * the inner calls above are admitted as an owner Peer. The provider only
   * answers for the routes the hub actually calls. */
  ctx.inject(["connection", "connection.authentication"], (connCtx) => {
    const peer = connCtx.connection.createPeer({ principal: { kind: "owner" } });
    connCtx.connection.authentication.register({
      authenticate(request) {
        const headers = request.headers;
        const raw = headers instanceof Headers
          ? headers.get(LOOPBACK_TOKEN_HEADER)
          : headers[LOOPBACK_TOKEN_HEADER];
        const presented = Array.isArray(raw) ? raw[0] : raw;
        if (typeof presented !== "string" || presented.length !== LOOPBACK_TOKEN.length) return undefined;
        if (!timingSafeEqual(Buffer.from(presented, "ascii"), Buffer.from(LOOPBACK_TOKEN, "ascii"))) return undefined;
        if (!loopbackPathAllowed(request.url)) return undefined;
        return peer;
      },
    });
  });

  ctx.inject(["webServer"], (webCtx) => {
    const scheduler = createScheduler(webCtx);
    const ready = scheduler.load().then(() => {
      scheduler.start();
    });

    const disposeSchedule = webCtx.webServer.register({
      kind: "exact",
      path: API_BASE + "/schedule",
      handler: async (req, res) => {
        if (req.method !== "GET") return json(res, 405, { error: "method not allowed" });
        await ready;
        json(res, 200, scheduler.snapshot());
      },
    });

    const disposeRun = webCtx.webServer.register({
      kind: "exact",
      path: API_BASE + "/schedule/run",
      handler: async (req, res) => {
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        await ready;
        const answer = await scheduler.run(true);
        json(res, answer.ok ? 200 : 409, answer);
      },
    });

    const disposeSettings = webCtx.webServer.register({
      kind: "exact",
      path: API_BASE + "/schedule/settings",
      handler: async (req, res) => {
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        await ready;
        const patch = await readBody(req);
        json(res, 200, await scheduler.saveSettings(patch));
      },
    });

    /* Loomy: read usage / claim daily quota directly from the desktop
     * session token. Both routes are served by this same host so the client
     * needs no extra connector plugin. */
    const disposeLoomyUsage = webCtx.webServer.register({
      kind: "exact",
      path: API_BASE + "/loomy",
      handler: async (req, res) => {
        if (req.method !== "GET") return json(res, 405, { error: "method not allowed" });
        try {
          const cred = await readLoomyCredential();
          if (!cred || !cred.token) {
            return json(res, 200, { ok: false, signedIn: false, error: "loomy-not-signed-in", message: "Loomy 桌面端未登录" });
          }
          const payload = await loomyUsage(cred.token, cred);
          json(res, 200, payload);
        } catch (error) {
          json(res, 200, { ok: false, signedIn: false, error: "loomy-read-failed", message: error?.message ?? String(error) });
        }
      },
    });

    const disposeLoomyCheckin = webCtx.webServer.register({
      kind: "exact",
      path: API_BASE + "/loomy/checkin",
      handler: async (req, res) => {
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        try {
          const cred = await readLoomyCredential();
          if (!cred || !cred.token) {
            return json(res, 200, { ok: false, rows: [{ status: "failed" }], message: "Loomy 桌面端未登录" });
          }
          const answer = await loomyCheckin(cred.token, cred);
          json(res, 200, answer);
        } catch (error) {
          json(res, 200, { ok: false, rows: [{ status: "failed" }], message: error?.message ?? String(error) });
        }
      },
    });

    /* Huawei CodeArts: forward usage / claim through dsh-codearts' own
     * loopback routes. The hub never touches AK/SK/DPoP credentials. */
    const originOf = () => {
      try {
        return webCtx.webServer.getOrigin();
      } catch {
        return "";
      }
    };

    const disposeCodeartsUsage = webCtx.webServer.register({
      kind: "exact",
      path: API_BASE + "/codearts",
      handler: async (req, res) => {
        if (req.method !== "GET") return json(res, 405, { error: "method not allowed" });
        try {
          const payload = await codeartsUsage(originOf());
          json(res, 200, payload);
        } catch (error) {
          json(res, 200, { ok: false, signedIn: false, error: "codearts-read-failed", message: error?.message ?? String(error) });
        }
      },
    });

    const disposeCodeartsCheckin = webCtx.webServer.register({
      kind: "exact",
      path: API_BASE + "/codearts/checkin",
      handler: async (req, res) => {
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        try {
          const answer = await codeartsClaim(originOf());
          json(res, 200, answer);
        } catch (error) {
          json(res, 200, { ok: false, rows: [{ status: "failed", credit: 0 }], message: error?.message ?? String(error) });
        }
      },
    });

    webCtx.effect(() => () => {
      disposeSchedule();
      disposeRun();
      disposeSettings();
      disposeLoomyUsage();
      disposeLoomyCheckin();
      disposeCodeartsUsage();
      disposeCodeartsCheckin();
      scheduler.stop();
    });

    ctx.logger?.info?.("dsh-checkin-hub: daily auto check-in scheduler mounted");
  });

  ctx.effect(() => {
    ctx.logger?.info?.("dsh-checkin-hub: panel served by dsh-checkin-hub/client.js");
  }, "dsh-checkin-hub: announce mount");
}
