import { spawn } from "node:child_process";
import { unlinkSync } from "node:fs";
import { chmod, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve } from "node:path";

const SITE = process.env.CONTROLCENTER_URL || "https://controlcenter.mavrommatis.workers.dev";
const PRIVATE = resolve(homedir(), "Control Center Private");
const ENV_FILE = process.env.CONTROLCENTER_SYNC_ENV || resolve(PRIVATE, "ai-usage-sync.env");
const COOKIE_FILE = resolve(PRIVATE, "ai-usage-session");
const LOCK_FILE = resolve(PRIVATE, "ai-usage-sync.lock");
const CACHE_DIR = resolve(homedir(), ".t3", "caches");
const BIN = {
  agy: resolve(homedir(), ".local", "bin", "agy"),
  claude: resolve(homedir(), ".local", "bin", "claude"),
  codex: resolve(homedir(), ".local", "bin", "codex"),
};
const PROVIDERS = [
  { provider: "claude", file: "claudeAgent.json" },
  { provider: "codex", file: "codex.json" },
  { provider: "antigravity", file: "antigravity.json" },
  { provider: "cursor", file: "cursor.json" },
];
const KINDS = new Set(["session", "weekly", "monthly", "other"]);
const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};
const ANTIGRAVITY_WINDOWS = {
  "gemini-5h": { kind: "session", label: "Gemini Models · 5-hour", minutes: 300 },
  "gemini-weekly": { kind: "weekly", label: "Gemini Models · Weekly", minutes: 10080 },
  "3p-5h": { kind: "session", label: "Claude and GPT models · 5-hour", minutes: 300 },
  "3p-weekly": { kind: "weekly", label: "Claude and GPT models · Weekly", minutes: 10080 },
};

function parseEnv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 1) continue;
    values[trimmed.slice(0, index)] = trimmed.slice(index + 1);
  }
  return values;
}

function checkedAtMs(value, fallback) {
  const parsed = Date.parse(value);
  return Number.isSafeInteger(parsed) ? parsed : fallback;
}

function epochMs(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const ms = number < 1e12 ? Math.round(number * 1000) : Math.round(number);
  return Number.isSafeInteger(ms) ? ms : null;
}

function windowFromCache(window) {
  if (!window || typeof window !== "object") return null;
  const id = typeof window.id === "string" ? window.id.slice(0, 40) : "";
  const label = typeof window.label === "string" ? window.label.slice(0, 60) : "";
  const kind = KINDS.has(window.kind) ? window.kind : "other";
  const used = Number(window.usedPercent);
  if (!id || !label || !Number.isFinite(used) || used < 0) return null;
  const resets = window.resetsAt ? Date.parse(window.resetsAt) : NaN;
  const minutes = Number(window.windowDurationMins);
  return {
    id,
    kind,
    label,
    used_percent: Math.min(200, used),
    resets_at: Number.isSafeInteger(resets) ? resets : null,
    window_minutes: Number.isInteger(minutes) && minutes >= 1 && minutes <= 44640 ? minutes : null,
  };
}

function run(command, args, { input, timeoutMs = 25000 } = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd: homedir(),
      env: { ...process.env, PATH: `${resolve(homedir(), ".local", "bin")}:/opt/homebrew/bin:/usr/bin:/bin` },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2000).unref();
      reject(new Error(`${command} timed out`));
    }, timeoutMs);
    child.stdout.on("data", chunk => { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", chunk => { stderr += chunk.toString("utf8"); });
    child.on("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (code === 0) resolvePromise(stdout);
      else reject(new Error(`${command} exited ${code}${stderr ? `: ${stderr.slice(0, 160)}` : ""}`));
    });
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

function zonedLocalToUtc(year, month, day, hour, minute, timeZone) {
  let utc = Date.UTC(year, month, day, hour, minute, 0);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(utc)).map(part => [part.type, part.value]));
    const shown = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    utc += Date.UTC(year, month, day, hour, minute) - shown;
  }
  return utc;
}

function parseClaudeReset(text, now = new Date()) {
  const match = /resets\s+([A-Za-z]{3})\s+(\d{1,2})\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*\(([^)]+)\)/i.exec(text);
  if (!match) return null;
  const month = MONTHS[match[1].slice(0, 3).toLowerCase()];
  if (month == null) return null;
  let hour = Number(match[3]) % 12;
  if (match[5].toLowerCase() === "pm") hour += 12;
  const minute = match[4] ? Number(match[4]) : 0;
  let year = now.getFullYear();
  let stamp = zonedLocalToUtc(year, month, Number(match[2]), hour, minute, match[6]);
  if (stamp < now.getTime() - 2 * 86400000) {
    stamp = zonedLocalToUtc(year + 1, month, Number(match[2]), hour, minute, match[6]);
  }
  return Number.isSafeInteger(stamp) ? stamp : null;
}

async function readClaudeUsage() {
  // Background launchd runs of this local read can take about 50 seconds.
  const stdout = await run(BIN.claude, ["-p", "/usage", "--output-format", "json", "--no-session-persistence", "--safe-mode"], { timeoutMs: 75000 });
  const payload = JSON.parse(stdout);
  if (payload?.is_error || payload?.total_cost_usd !== 0 || payload?.num_turns !== 0 || typeof payload?.result !== "string") {
    throw new Error("Claude usage command did not return a local reading.");
  }
  const windows = [];
  for (const line of payload.result.split(/\r?\n/)) {
    const session = /^Current session:\s+(\d+(?:\.\d+)?)%\s+used(.*)$/i.exec(line.trim());
    const weekly = /^Current week \(all models\):\s+(\d+(?:\.\d+)?)%\s+used(.*)$/i.exec(line.trim());
    if (session) {
      windows.push({
        id: "five_hour",
        kind: "session",
        label: "Session",
        used_percent: Number(session[1]),
        resets_at: parseClaudeReset(session[2]),
        window_minutes: 300,
      });
    } else if (weekly) {
      windows.push({
        id: "seven_day",
        kind: "weekly",
        label: "Weekly",
        used_percent: Number(weekly[1]),
        resets_at: parseClaudeReset(weekly[2]),
        window_minutes: 10080,
      });
    }
  }
  if (windows.length < 2) throw new Error("Claude usage text was incomplete.");
  return { provider: "claude", checked_at: Date.now(), windows };
}

function readCodexUsage() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(BIN.codex, ["app-server"], {
      cwd: homedir(),
      env: { ...process.env, PATH: `${resolve(homedir(), ".local", "bin")}:/opt/homebrew/bin:/usr/bin:/bin` },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let buf = "";
    const pending = new Map();
    let nextId = 1;
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Codex usage read timed out"));
    }, 45000);
    function send(method, params) {
      const id = nextId++;
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      return new Promise((res, rej) => pending.set(id, { res, rej }));
    }
    child.stdout.on("data", chunk => {
      buf += chunk.toString("utf8");
      let index;
      while ((index = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, index).trim();
        buf = buf.slice(index + 1);
        if (!line) continue;
        let message;
        try { message = JSON.parse(line); } catch { continue; }
        if (message.id != null && pending.has(message.id)) {
          const wait = pending.get(message.id);
          pending.delete(message.id);
          if (message.error) wait.rej(new Error(message.error.message || "Codex usage read failed"));
          else wait.res(message.result);
        }
      }
    });
    child.on("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    (async () => {
      try {
        await send("initialize", { clientInfo: { name: "control-center-usage", version: "1.0.0" }, capabilities: {} });
        child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "initialized" }) + "\n");
        const result = await send("account/rateLimits/read", null);
        const limits = result?.rateLimits || {};
        const windows = [];
        if (limits.primary && Number.isFinite(Number(limits.primary.usedPercent))) {
          windows.push({
            id: "primary",
            kind: "session",
            label: "Session",
            used_percent: Number(limits.primary.usedPercent),
            resets_at: epochMs(limits.primary.resetsAt),
            window_minutes: Number(limits.primary.windowDurationMins) || 300,
          });
        }
        if (limits.secondary && Number.isFinite(Number(limits.secondary.usedPercent))) {
          windows.push({
            id: "secondary",
            kind: "weekly",
            label: "Weekly",
            used_percent: Number(limits.secondary.usedPercent),
            resets_at: epochMs(limits.secondary.resetsAt),
            window_minutes: Number(limits.secondary.windowDurationMins) || 10080,
          });
        }
        if (!windows.length) throw new Error("Codex returned no usage windows.");
        clearTimeout(timer);
        child.kill("SIGTERM");
        resolvePromise({ provider: "codex", checked_at: Date.now(), windows });
      } catch (error) {
        clearTimeout(timer);
        child.kill("SIGTERM");
        reject(error);
      }
    })();
  });
}

async function readAntigravityUsage() {
  const stdout = await run(BIN.agy, ["usage", "--json"], { timeoutMs: 45000 });
  const payload = JSON.parse(stdout);
  const groups = payload?.command?.data?.groups;
  if (!Array.isArray(groups)) throw new Error("Antigravity usage JSON was incomplete.");
  const windows = [];
  for (const group of groups) {
    for (const bucket of group?.buckets || []) {
      const meta = ANTIGRAVITY_WINDOWS[bucket?.id];
      const remaining = Number(bucket?.remaining_fraction);
      if (!meta || !Number.isFinite(remaining)) continue;
      const resets = bucket.reset_time ? Date.parse(bucket.reset_time) : NaN;
      windows.push({
        id: bucket.id,
        kind: meta.kind,
        label: meta.label,
        used_percent: Math.max(0, Math.min(200, (1 - remaining) * 100)),
        resets_at: Number.isSafeInteger(resets) ? resets : null,
        window_minutes: meta.minutes,
      });
    }
  }
  if (windows.length < 2) throw new Error("Antigravity usage JSON had too few windows.");
  return { provider: "antigravity", checked_at: Date.now(), windows };
}

async function readCache(item) {
  const raw = JSON.parse(await readFile(resolve(CACHE_DIR, item.file), "utf8"));
  const limits = raw?.usageLimits;
  if (!limits || !Array.isArray(limits.windows) || !limits.windows.length) return null;
  const windows = limits.windows.map(windowFromCache).filter(Boolean).slice(0, 8);
  if (!windows.length) return null;
  return {
    provider: item.provider,
    checked_at: checkedAtMs(limits.checkedAt, Date.now()),
    windows,
  };
}

async function readSnapshot() {
  const liveReaders = {
    claude: readClaudeUsage,
    codex: readCodexUsage,
    antigravity: readAntigravityUsage,
  };
  const results = await Promise.all(PROVIDERS.map(async item => {
    if (liveReaders[item.provider]) {
      try {
        return { snapshot: await liveReaders[item.provider](), source: `${item.provider}:local` };
      } catch (error) {
        console.error(`${item.provider} local read failed: ${error.message}`);
        return { snapshot: null, source: `${item.provider}:kept` };
      }
    }
    try {
      const snapshot = await readCache(item);
      return { snapshot, source: snapshot ? `${item.provider}:cache` : `${item.provider}:missing` };
    } catch {
      return { snapshot: null, source: `${item.provider}:missing` };
    }
  }));
  const providers = results.map(result => result.snapshot).filter(Boolean);
  const sources = results.map(result => result.source);
  if (!providers.length) throw new Error("No local AI usage snapshots were found.");
  return { snapshot: { providers }, sources };
}

async function claimLock() {
  try {
    const existing = Number((await readFile(LOCK_FILE, "utf8")).trim());
    if (Number.isInteger(existing) && existing > 0 && existing !== process.pid) {
      try {
        process.kill(existing, 0);
        return false;
      } catch {}
    }
  } catch {}
  await writeFile(LOCK_FILE, `${process.pid}\n`, { mode: 0o600 });
  return true;
}

function cookieFrom(response) {
  const header = response.headers.get("set-cookie") || "";
  const match = /(?:^|,\s*)(__Host-control-center=[^;]+)/.exec(header);
  return match ? match[1] : "";
}

async function login(password) {
  const response = await fetch(new URL("/login", SITE), {
    method: "POST",
    headers: {
      Origin: SITE,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ password }),
    redirect: "manual",
  });
  const cookie = cookieFrom(response);
  if (response.status !== 303 || !cookie) throw new Error("Could not sign in to Control Center.");
  await writeFile(COOKIE_FILE, cookie + "\n", { mode: 0o600 });
  await chmod(COOKIE_FILE, 0o600);
  return cookie;
}

async function postUsage(cookie, snapshot) {
  return fetch(new URL("/api/ai-usage", SITE), {
    method: "POST",
    headers: {
      Origin: SITE,
      Cookie: cookie,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(snapshot),
  });
}

if (!await claimLock()) {
  console.log("Skipped usage sync because another refresh is already running.");
  process.exit(0);
}
process.on("exit", () => {
  try { unlinkSync(LOCK_FILE); } catch {}
});

const env = parseEnv(await readFile(ENV_FILE, "utf8"));
const password = process.env.CONTROLCENTER_PASSWORD || env.SITE_PASSWORD;
if (!password) throw new Error("Missing SITE_PASSWORD in the private sync file.");
const site = env.SITE_URL || SITE;
if (site !== SITE) throw new Error("SITE_URL must match the Control Center origin.");

const { snapshot, sources } = await readSnapshot();
let cookie = "";
try {
  cookie = (await readFile(COOKIE_FILE, "utf8")).trim();
} catch {}

let response = cookie ? await postUsage(cookie, snapshot) : { status: 401 };
if (response.status === 401) {
  cookie = await login(password);
  response = await postUsage(cookie, snapshot);
}
if (!response.ok) {
  const detail = await response.text();
  throw new Error(`Usage sync failed (${response.status}): ${detail.slice(0, 180)}`);
}
const payload = await response.json();
const names = (payload.usage || []).map(row => row.provider).join(", ");
console.log(`Synced usage for ${names || "no providers"} (${sources.join(", ")}).`);
