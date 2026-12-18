const COOKIE = "__Host-control-center";
const LIFETIME = 30 * 24 * 60 * 60;
const MAX_BODY = 4096;
const MONTHS_PATH = "/api/airbnb-months";
const TIMERS_PATH = "/api/ai-timers";
const AI_PROVIDERS = new Set(["claude", "codex", "antigravity", "cursor"]);
const AI_STATUSES = new Set(["ready", "limited", "watch"]);
const MAX_EPOCH_MS = 4_102_444_800_000;
const encoder = new TextEncoder();

function cookie(value, seconds) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;
}

function redirect(location, setCookie) {
  const headers = new Headers({ Location: location });
  if (setCookie) headers.set("Set-Cookie", setCookie);
  return new Response(null, { status: 303, headers });
}

function form(status = 200, error = "", logout = false) {
  const title = logout ? "Sign out" : "Sign in";
  return new Response(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${error ? "Error · " : ""}${title} · Control Center</title>
<style>
  * { box-sizing:border-box }
  body { margin:0; min-height:100svh; display:grid; place-items:center; padding:1.25rem;
    background:#f5f5ee; color:#1d2b24; font:1rem/1.5 system-ui,sans-serif }
  main { width:min(100%,26rem); padding:clamp(1.35rem,5vw,2.25rem); background:#fffefa;
    border:1px solid #dedfd6; border-radius:1rem; box-shadow:0 12px 32px #1d2b240d }
  .brand { display:flex; align-items:center; gap:.55rem; margin:0 0 1.35rem;
    font-size:.9rem; font-weight:750; color:#20553f }
  .brand-mark { width:.7rem; height:.7rem; border-radius:.18rem; background:#20553f }
  h1 { margin:0 0 1.25rem; font-size:clamp(1.75rem,7vw,2.1rem); line-height:1.14; letter-spacing:-.04em }
  form { display:grid; gap:.6rem }
  label { font-size:.9rem; font-weight:650 }
  input,button { width:100%; min-height:2.85rem; padding:.6rem .8rem; font:inherit;
    border:1px solid #879488; border-radius:.5rem }
  input { color:#1d2b24; background:#fffefa }
  button { margin-top:.3rem; background:#20553f; border-color:#20553f; color:white; cursor:pointer; font-weight:700 }
  button:hover { background:#173f2e }
  :focus-visible { outline:3px solid #34796c; outline-offset:3px }
  [role=alert] { margin:0 0 .9rem; color:#8d2923 }
</style></head>
<body><main><p class="brand"><span class="brand-mark" aria-hidden="true"></span>Control Center</p><h1>${title}</h1>
${error ? `<p id="error" role="alert">${error}</p>` : ""}
<form method="post" action="${logout ? "/logout" : "/login"}">
${logout ? "" : `<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" required
  ${error ? 'aria-describedby="error"' : ""} ${status === 401 ? 'aria-invalid="true"' : ""}>`}
<button type="submit">${title}</button>
</form></main></body></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

function importKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

// Bind sessions to the site and invalidate them on either secret's rotation.
function sessionData(origin, expiry, password) {
  return encoder.encode(JSON.stringify(["session", origin, expiry, password]));
}

async function validSession(request, env, origin) {
  const entries = (request.headers.get("Cookie") || "").split(";")
    .map(part => part.trim()).filter(part => part.startsWith(COOKIE + "="));
  if (entries.length !== 1) return false;
  const match = /^(\d{10})\.([0-9a-f]{64})$/.exec(entries[0].slice(COOKIE.length + 1));
  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return false;
  const signature = Uint8Array.from(match[2].match(/../g), pair => parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", await importKey(env.SESSION_SECRET), signature,
    sessionData(origin, match[1], env.SITE_PASSWORD));
}

function mediaType(request) {
  return request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
}

async function readBoundedBody(request) {
  if (Number(request.headers.get("Content-Length")) > MAX_BODY) return null;
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  const buffer = new Uint8Array(MAX_BODY);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.byteLength > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    buffer.set(value, length);
    length += value.byteLength;
  }
  return buffer.subarray(0, length);
}

async function readPassword(request) {
  if (mediaType(request) !== "application/x-www-form-urlencoded") return form(415, "Use the sign-in form.");
  const body = await readBoundedBody(request);
  if (!body) return form(413, "The sign-in request is too large.");
  const fields = new URLSearchParams(new TextDecoder().decode(body));
  const passwords = fields.getAll("password");
  if (passwords.length !== 1 || !passwords[0]) return form(400, "Enter your password.");
  return passwords[0];
}

async function login(request, env, origin) {
  const key = request.headers.get("CF-Connecting-IP");
  if (!key) return unavailable();
  const result = await env.LOGIN_LIMITER.limit({ key });
  if (result?.success === false) return form(429, "Too many attempts. Try again later.");
  if (result?.success !== true) return unavailable();

  const password = await readPassword(request);
  if (password instanceof Response) return password;
  // Compare via Web Crypto without a short-circuiting string comparison.
  const signingKey = await importKey(env.SESSION_SECRET);
  const expected = await crypto.subtle.sign("HMAC", signingKey, encoder.encode("password:" + env.SITE_PASSWORD));
  if (!await crypto.subtle.verify("HMAC", signingKey, expected, encoder.encode("password:" + password))) {
    return form(401, "Incorrect password. Try again.");
  }

  const expiry = String(Math.floor(Date.now() / 1000) + LIFETIME);
  const signature = await crypto.subtle.sign("HMAC", signingKey, sessionData(origin, expiry, env.SITE_PASSWORD));
  const hex = Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
  return redirect("/", cookie(`${expiry}.${hex}`, LIFETIME));
}

function apiError(status, error, headers) {
  return Response.json({ error }, { status, headers });
}

function validOverride(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 4) return false;
  const { year, month, metric, cents } = value;
  return Number.isInteger(year) && year >= 2023 && year <= 2099 &&
    Number.isInteger(month) && month >= 1 && month <= 12 &&
    (metric === "income" || metric === "expense") &&
    (cents === null || (Number.isSafeInteger(cents) && Math.abs(cents) <= 99_999_999_999));
}

async function airbnbMonths(request, db, origin) {
  if (request.method === "GET") {
    const result = await db.prepare(
      "SELECT year, month, metric, cents FROM airbnb_months ORDER BY year, month, metric"
    ).all();
    if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
    return Response.json({ overrides: result.results });
  }
  if (request.method !== "POST") return apiError(405, "Method not allowed.", { Allow: "GET, POST" });
  if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
  if (mediaType(request) !== "application/json") return apiError(415, "Expected JSON.");
  const body = await readBoundedBody(request);
  if (!body) return apiError(413, "Request too large.");
  let value;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return apiError(400, "Invalid JSON.");
  }
  if (!validOverride(value)) return apiError(400, "Invalid override.");

  // Keep the April-start reporting year paired with the calendar month as supplied.
  const { year, month, metric, cents } = value;
  const statement = cents === null
    ? db.prepare("DELETE FROM airbnb_months WHERE year = ? AND month = ? AND metric = ?")
      .bind(year, month, metric)
    : db.prepare(`INSERT INTO airbnb_months (year, month, metric, cents) VALUES (?, ?, ?, ?)
        ON CONFLICT (year, month, metric) DO UPDATE SET cents = excluded.cents`)
      .bind(year, month, metric, cents);
  const result = await statement.run();
  if (result?.success !== true) return unavailable(true);
  return Response.json({ year, month, metric, cents });
}

function validAiTimer(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 5) return false;
  const { provider, status, reset_at, window_hours, note } = value;
  return typeof provider === "string" && AI_PROVIDERS.has(provider) &&
    typeof status === "string" && AI_STATUSES.has(status) &&
    (reset_at === null || (Number.isSafeInteger(reset_at) && reset_at >= 0 && reset_at <= MAX_EPOCH_MS)) &&
    Number.isInteger(window_hours) && window_hours >= 1 && window_hours <= 744 &&
    typeof note === "string" && note.length <= 160;
}

async function aiTimers(request, db, origin) {
  if (request.method === "GET") {
    const result = await db.prepare(
      "SELECT provider, status, reset_at, window_hours, note, updated_at FROM ai_timers ORDER BY provider"
    ).all();
    if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
    return Response.json({ timers: result.results });
  }
  if (request.method !== "POST") return apiError(405, "Method not allowed.", { Allow: "GET, POST" });
  if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
  if (mediaType(request) !== "application/json") return apiError(415, "Expected JSON.");
  const body = await readBoundedBody(request);
  if (!body) return apiError(413, "Request too large.");
  let value;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return apiError(400, "Invalid JSON.");
  }
  if (!validAiTimer(value)) return apiError(400, "Invalid timer.");

  const { provider, status, reset_at, window_hours } = value;
  const note = value.note.trim();
  const updated_at = Date.now();
  const result = await db.prepare(`INSERT INTO ai_timers (provider, status, reset_at, window_hours, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (provider) DO UPDATE SET
        status = excluded.status,
        reset_at = excluded.reset_at,
        window_hours = excluded.window_hours,
        note = excluded.note,
        updated_at = excluded.updated_at`)
    .bind(provider, status, reset_at, window_hours, note, updated_at)
    .run();
  if (result?.success !== true) return unavailable(true);
  return Response.json({ provider, status, reset_at, window_hours, note, updated_at });
}

function unavailable(api = false) {
  if (api) return apiError(503, "Service unavailable.");
  return new Response("Service unavailable.", { status: 503 });
}

function isApiPath(pathname) {
  return pathname === MONTHS_PATH || pathname === TIMERS_PATH;
}

async function route(request, env, { pathname, origin, protocol }) {
  const api = isApiPath(pathname);
  if (protocol !== "https:") return api ? apiError(403, "HTTPS required.") : new Response("HTTPS required.", { status: 403 });
  const logout = pathname === "/logout";
  const authRoute = logout || pathname === "/login";
  const read = request.method === "GET" || request.method === "HEAD";
  if (!read && !api) {
    if (!authRoute || request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: authRoute ? "GET, HEAD, POST" : "GET, HEAD" } });
    }
    if (request.headers.get("Origin") !== origin) return new Response("Forbidden.", { status: 403 });
  }
  if (logout) return read ? form(200, "", true) : redirect("/login", cookie("", 0));
  if (typeof env.SITE_PASSWORD !== "string" || !env.SITE_PASSWORD.trim() ||
      typeof env.SESSION_SECRET !== "string" || env.SESSION_SECRET.trim().length < 32) {
    return unavailable(api);
  }
  if (authRoute) return read ? form() : login(request, env, origin);
  if (!await validSession(request, env, origin)) {
    return api ? apiError(401, "Authentication required.") : redirect("/login");
  }
  if (pathname === MONTHS_PATH) return airbnbMonths(request, env.AIRBNB_DB, origin);
  if (pathname === TIMERS_PATH) return aiTimers(request, env.AIRBNB_DB, origin);
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let response;
    try {
      response = await route(request, env, url);
    } catch {
      response = unavailable(isApiPath(url.pathname));
    }
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("Referrer-Policy", "same-origin");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(request.method === "HEAD" ? null : response.body, {
      status: response.status, headers,
    });
  },
};
