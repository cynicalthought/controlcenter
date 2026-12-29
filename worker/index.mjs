const COOKIE = "__Host-control-center";
const LIFETIME = 30 * 24 * 60 * 60;
const MAX_BODY = 4096;
const MAX_VAULT_BODY = 8192;
const MONTHS_PATH = "/api/airbnb-months";
const TIMERS_PATH = "/api/ai-timers";
const USAGE_PATH = "/api/ai-usage";
const PASSWORDS_PATH = "/api/passwords";
const PURCHASES_PATH = "/api/purchases";
const PURCHASE_SYNC_PATH = "/api/purchase-sync";
const PURCHASE_SOURCES = new Set(["amazon_uk", "amazon_de", "ebay", "skroutz"]);
const VAULT_KINDS = new Set(["api_key", "password"]);
const VAULT_FIELDS = new Set(["label", "kind", "service", "username", "secret", "notes"]);
const PURCHASE_STORES = new Set(["amazon", "ebay", "skroutz", "other"]);
const PURCHASE_STATUSES = new Set(["ordered", "shipped", "in_transit", "out_for_delivery", "delivered", "returned", "cancelled"]);
const PURCHASE_CURRENCIES = new Set(["EUR", "GBP", "USD"]);
const PURCHASE_FIELDS = new Set([
  "item", "store", "store_other", "status", "cost_cents", "currency",
  "order_date", "expected_date", "order_number", "tracking_number",
  "tracking_url", "order_url", "notes",
]);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const AI_PROVIDERS = new Set(["claude", "codex", "antigravity", "cursor"]);
const AI_STATUSES = new Set(["ready", "limited", "watch"]);
const AI_WINDOW_KINDS = new Set(["session", "weekly", "monthly", "other"]);
const MAX_EPOCH_MS = 4_102_444_800_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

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
    background:#f4f4ee; color:#16231d; font:1rem/1.5 system-ui,sans-serif }
  main { width:min(100%,24.5rem); padding:clamp(1.5rem,5vw,2.1rem); background:#fff;
    border:1px solid #e2e4dc; border-radius:18px; box-shadow:0 12px 32px #16231d0d }
  .brand { display:flex; align-items:center; justify-content:center; gap:.55rem; margin:0 0 1.2rem;
    font-size:.95rem; font-weight:750; color:#1c4d3a }
  .brand-mark { width:.7rem; height:.7rem; border-radius:.18rem; background:#1c4d3a }
  h1 { margin:0 0 1.25rem; font:400 clamp(1.85rem,7vw,2.2rem)/1.12 Georgia,serif; letter-spacing:-.03em; text-align:center }
  form { display:grid; gap:.65rem }
  label { font-size:.9rem; font-weight:650 }
  input,button { width:100%; min-height:2.75rem; padding:.6rem .8rem; font:inherit;
    border:1px solid #bac6bb; border-radius:10px }
  input { color:#16231d; background:#fff }
  button { margin-top:.25rem; background:#1c4d3a; border-color:#1c4d3a; color:white; cursor:pointer; font-weight:700 }
  button:hover { background:#143b2c }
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

async function readBoundedBody(request, maxBytes = MAX_BODY) {
  if (Number(request.headers.get("Content-Length")) > maxBytes) return null;
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.byteLength > maxBytes) {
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

function validUsageWindow(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  const allowed = new Set(["id", "kind", "label", "used_percent", "resets_at", "window_minutes"]);
  if (keys.length < 4 || keys.length > 6 || keys.some(key => !allowed.has(key))) return false;
  const { id, kind, label, used_percent, resets_at, window_minutes } = value;
  return typeof id === "string" && id.length >= 1 && id.length <= 40 &&
    typeof kind === "string" && AI_WINDOW_KINDS.has(kind) &&
    typeof label === "string" && label.length >= 1 && label.length <= 60 &&
    typeof used_percent === "number" && Number.isFinite(used_percent) && used_percent >= 0 && used_percent <= 200 &&
    (resets_at === undefined || resets_at === null ||
      (Number.isSafeInteger(resets_at) && resets_at >= 0 && resets_at <= MAX_EPOCH_MS)) &&
    (window_minutes === undefined || window_minutes === null ||
      (Number.isInteger(window_minutes) && window_minutes >= 1 && window_minutes <= 44640));
}

function validUsageSnapshot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1) return false;
  if (!Array.isArray(value.providers) || value.providers.length < 1 || value.providers.length > 4) return false;
  const seen = new Set();
  for (const row of value.providers) {
    if (!row || typeof row !== "object" || Array.isArray(row) || Object.keys(row).length !== 3) return false;
    if (typeof row.provider !== "string" || !AI_PROVIDERS.has(row.provider) || seen.has(row.provider)) return false;
    if (!Number.isSafeInteger(row.checked_at) || row.checked_at < 0 || row.checked_at > MAX_EPOCH_MS) return false;
    if (!Array.isArray(row.windows) || row.windows.length < 1 || row.windows.length > 8) return false;
    if (!row.windows.every(validUsageWindow)) return false;
    seen.add(row.provider);
  }
  return true;
}

function parseUsageRow(row) {
  let windows;
  try {
    windows = JSON.parse(row.windows_json);
  } catch {
    return null;
  }
  if (!Array.isArray(windows) || !windows.every(validUsageWindow)) return null;
  return { provider: row.provider, checked_at: row.checked_at, windows, updated_at: row.updated_at };
}

async function readAiUsage(db) {
  const result = await db.prepare(
    "SELECT provider, checked_at, windows_json, updated_at FROM ai_usage ORDER BY provider"
  ).all();
  if (result?.success !== true || !Array.isArray(result.results)) return null;
  const usage = [];
  for (const row of result.results) {
    const parsed = parseUsageRow(row);
    if (!parsed) return null;
    usage.push(parsed);
  }
  return usage;
}

async function aiTimers(request, db, origin) {
  if (request.method === "GET") {
    const result = await db.prepare(
      "SELECT provider, status, reset_at, window_hours, note, updated_at FROM ai_timers ORDER BY provider"
    ).all();
    if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
    const usage = await readAiUsage(db);
    if (!usage) return unavailable(true);
    return Response.json({ timers: result.results, usage });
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

async function aiUsage(request, db, origin) {
  if (request.method === "GET") {
    const usage = await readAiUsage(db);
    if (!usage) return unavailable(true);
    return Response.json({ usage });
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
  if (!validUsageSnapshot(value)) return apiError(400, "Invalid usage snapshot.");

  const updated_at = Date.now();
  for (const row of value.providers) {
    const windows = row.windows.map(window => ({
      id: window.id,
      kind: window.kind,
      label: window.label,
      used_percent: window.used_percent,
      resets_at: window.resets_at ?? null,
      window_minutes: window.window_minutes ?? null,
    }));
    const result = await db.prepare(`INSERT INTO ai_usage (provider, checked_at, windows_json, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT (provider) DO UPDATE SET
          checked_at = excluded.checked_at,
          windows_json = excluded.windows_json,
          updated_at = excluded.updated_at`)
      .bind(row.provider, row.checked_at, JSON.stringify(windows), updated_at)
      .run();
    if (result?.success !== true) return unavailable(true);
  }
  const usage = await readAiUsage(db);
  if (!usage) return unavailable(true);
  return Response.json({ usage });
}

function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function importVaultKey(secret) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode("vault-key:" + secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptVaultSecret(plaintext, secret) {
  const key = await importVaultKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(plaintext));
  return `v1:${toBase64(iv)}:${toBase64(new Uint8Array(encrypted))}`;
}

async function decryptVaultSecret(encoded, secret) {
  if (typeof encoded !== "string") throw new Error("Invalid secret encoding.");
  const parts = encoded.split(":");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("Unsupported secret version.");
  const iv = fromBase64(parts[1]);
  const ciphertext = fromBase64(parts[2]);
  const key = await importVaultKey(secret);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return decoder.decode(plaintext);
}

function parseVaultEntry(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.some(k => !VAULT_FIELDS.has(k))) return null;
  const { label, kind, service = "", username = "", secret, notes = "" } = value;
  if (typeof label !== "string" || typeof kind !== "string" || typeof secret !== "string" ||
      typeof service !== "string" || typeof username !== "string" || typeof notes !== "string") {
    return null;
  }
  const cleanLabel = label.trim();
  const cleanService = service.trim();
  const cleanUsername = username.trim();
  const cleanNotes = notes.trim();
  if (!cleanLabel || cleanLabel.length > 120) return null;
  if (!VAULT_KINDS.has(kind)) return null;
  if (cleanService.length > 120 || cleanUsername.length > 160 || cleanNotes.length > 500) return null;
  if (!secret || secret.length > 2048) return null;
  return {
    label: cleanLabel,
    kind,
    service: cleanService,
    username: cleanUsername,
    secret,
    notes: cleanNotes,
  };
}

function passwordIdFromPath(pathname) {
  const match = /^\/api\/passwords\/([1-9]\d*)$/.exec(pathname);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) ? id : null;
}

function purchaseIdFromPath(pathname) {
  const match = /^\/api\/purchases\/([1-9]\d*)$/.exec(pathname);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) ? id : null;
}

function validOptionalUrl(text) {
  if (!text) return true;
  if (text.length > 500) return false;
  try {
    const u = new URL(text);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function parsePurchase(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (Object.keys(value).some(k => !PURCHASE_FIELDS.has(k))) return null;
  const {
    item,
    store,
    store_other = "",
    status = "ordered",
    cost_cents = 0,
    currency = "EUR",
    order_date = "",
    expected_date = "",
    order_number = "",
    tracking_number = "",
    tracking_url = "",
    order_url = "",
    notes = "",
  } = value;
  if (typeof item !== "string" || typeof store !== "string" || typeof store_other !== "string" ||
      typeof status !== "string" || typeof currency !== "string" || typeof order_date !== "string" ||
      typeof expected_date !== "string" || typeof order_number !== "string" ||
      typeof tracking_number !== "string" || typeof tracking_url !== "string" ||
      typeof order_url !== "string" || typeof notes !== "string") {
    return null;
  }
  const cleanItem = item.trim();
  const cleanOther = store === "other" ? store_other.trim() : "";
  const cleanOrderDate = order_date.trim();
  const cleanExpectedDate = expected_date.trim();
  const cleanOrderNum = order_number.trim();
  const cleanTrackingNum = tracking_number.trim();
  const cleanTrackingUrl = tracking_url.trim();
  const cleanOrderUrl = order_url.trim();
  const cleanNotes = notes.trim();

  if (!cleanItem || cleanItem.length > 160) return null;
  if (!PURCHASE_STORES.has(store)) return null;
  if (cleanOther.length > 80) return null;
  if (!PURCHASE_STATUSES.has(status)) return null;
  if (!Number.isSafeInteger(cost_cents) || cost_cents < 0 || cost_cents > 99_999_999) return null;
  if (!PURCHASE_CURRENCIES.has(currency)) return null;
  if (cleanOrderDate && !ISO_DATE.test(cleanOrderDate)) return null;
  if (cleanExpectedDate && !ISO_DATE.test(cleanExpectedDate)) return null;
  if (cleanOrderNum.length > 80 || cleanTrackingNum.length > 120 || cleanNotes.length > 500) return null;
  if (!validOptionalUrl(cleanTrackingUrl) || !validOptionalUrl(cleanOrderUrl)) return null;

  return {
    item: cleanItem,
    store,
    store_other: cleanOther,
    status,
    cost_cents,
    currency,
    order_date: cleanOrderDate,
    expected_date: cleanExpectedDate,
    order_number: cleanOrderNum,
    tracking_number: cleanTrackingNum,
    tracking_url: cleanTrackingUrl,
    order_url: cleanOrderUrl,
    notes: cleanNotes,
  };
}

async function purchaseEntries(request, env, origin, id) {
  const db = env.AIRBNB_DB;
  if (id === null) {
    if (request.method === "GET") {
      const result = await db.prepare(
        `SELECT id, item, store, store_other, status, cost_cents, currency,
                order_date, expected_date, order_number, tracking_number,
                tracking_url, order_url, notes, created_at, updated_at
         FROM purchases
         ORDER BY CASE WHEN status IN ('delivered', 'returned', 'cancelled') THEN 1 ELSE 0 END,
                  order_date DESC, updated_at DESC, id DESC`
      ).all();
      if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
      return Response.json({ purchases: result.results });
    }
    if (request.method !== "POST") return apiError(405, "Method not allowed.", { Allow: "GET, POST" });
    if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
    if (mediaType(request) !== "application/json") return apiError(415, "Expected JSON.");
    const body = await readBoundedBody(request, MAX_VAULT_BODY);
    if (!body) return apiError(413, "Request too large.");
    let value;
    try {
      value = JSON.parse(decoder.decode(body));
    } catch {
      return apiError(400, "Invalid JSON.");
    }
    const parsed = parsePurchase(value);
    if (!parsed) return apiError(400, "Invalid purchase.");

    const now = Date.now();
    const result = await db.prepare(
      `INSERT INTO purchases (
         item, store, store_other, status, cost_cents, currency,
         order_date, expected_date, order_number, tracking_number,
         tracking_url, order_url, notes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, item, store, store_other, status, cost_cents, currency,
                 order_date, expected_date, order_number, tracking_number,
                 tracking_url, order_url, notes, created_at, updated_at`
    ).bind(
      parsed.item, parsed.store, parsed.store_other, parsed.status,
      parsed.cost_cents, parsed.currency, parsed.order_date, parsed.expected_date,
      parsed.order_number, parsed.tracking_number, parsed.tracking_url,
      parsed.order_url, parsed.notes, now, now
    ).all();
    if (result?.success !== true || !Array.isArray(result.results) || result.results.length !== 1) {
      return unavailable(true);
    }
    return Response.json({ purchase: result.results[0] }, { status: 201 });
  }

  if (request.method === "DELETE") {
    if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
    const result = await db.prepare("DELETE FROM purchases WHERE id = ? RETURNING id").bind(id).all();
    if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
    if (result.results.length === 0) return apiError(404, "Purchase not found.");
    return Response.json({ deleted: id });
  }
  if (request.method !== "PUT") return apiError(405, "Method not allowed.", { Allow: "PUT, DELETE" });
  if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
  if (mediaType(request) !== "application/json") return apiError(415, "Expected JSON.");
  const body = await readBoundedBody(request, MAX_VAULT_BODY);
  if (!body) return apiError(413, "Request too large.");
  let value;
  try {
    value = JSON.parse(decoder.decode(body));
  } catch {
    return apiError(400, "Invalid JSON.");
  }
  const parsed = parsePurchase(value);
  if (!parsed) return apiError(400, "Invalid purchase.");

  const now = Date.now();
  const result = await db.prepare(
    `UPDATE purchases
     SET item = ?, store = ?, store_other = ?, status = ?, cost_cents = ?, currency = ?,
         order_date = ?, expected_date = ?, order_number = ?, tracking_number = ?,
         tracking_url = ?, order_url = ?, notes = ?, updated_at = ?
     WHERE id = ?
     RETURNING id, item, store, store_other, status, cost_cents, currency,
               order_date, expected_date, order_number, tracking_number,
               tracking_url, order_url, notes, created_at, updated_at`
  ).bind(
    parsed.item, parsed.store, parsed.store_other, parsed.status,
    parsed.cost_cents, parsed.currency, parsed.order_date, parsed.expected_date,
    parsed.order_number, parsed.tracking_number, parsed.tracking_url,
    parsed.order_url, parsed.notes, now, id
  ).all();
  if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
  if (result.results.length === 0) return apiError(404, "Purchase not found.");
  return Response.json({ purchase: result.results[0] });
}

// Records when each store was last checked, so a store that needs a new sign-in is visible.
async function purchaseSync(request, db, origin) {
  if (request.method === "GET") {
    const result = await db.prepare("SELECT source, ok, checked_at, last_ok_at FROM purchase_sync ORDER BY source").all();
    if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
    return Response.json({ sources: result.results });
  }
  if (request.method !== "POST") return apiError(405, "Method not allowed.", { Allow: "GET, POST" });
  if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
  if (mediaType(request) !== "application/json") return apiError(415, "Expected JSON.");
  const body = await readBoundedBody(request);
  if (!body) return apiError(413, "Request too large.");
  let value;
  try {
    value = JSON.parse(decoder.decode(body));
  } catch {
    return apiError(400, "Invalid JSON.");
  }
  if (!value || typeof value !== "object" || Object.keys(value).length !== 2 ||
      !PURCHASE_SOURCES.has(value.source) || typeof value.ok !== "boolean") return apiError(400, "Invalid check.");
  const now = Date.now();
  const result = await db.prepare(`INSERT INTO purchase_sync (source, ok, checked_at, last_ok_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (source) DO UPDATE SET ok = excluded.ok, checked_at = excluded.checked_at,
        last_ok_at = COALESCE(excluded.last_ok_at, purchase_sync.last_ok_at)`)
    .bind(value.source, value.ok ? 1 : 0, now, value.ok ? now : null).run();
  return result?.success === true ? Response.json({ source: value.source, ok: value.ok, checked_at: now }) : unavailable(true);
}

async function vaultEntries(request, env, origin, id) {
  const db = env.AIRBNB_DB;
  if (id === null) {
    if (request.method === "GET") {
      const result = await db.prepare(
        "SELECT id, label, kind, service, username, secret_enc, notes, created_at, updated_at FROM vault_entries ORDER BY updated_at DESC, id DESC"
      ).all();
      if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
      const entries = [];
      for (const row of result.results) {
        const secret = await decryptVaultSecret(row.secret_enc, env.SESSION_SECRET);
        entries.push({
          id: row.id,
          label: row.label,
          kind: row.kind,
          service: row.service,
          username: row.username,
          secret,
          notes: row.notes,
          created_at: row.created_at,
          updated_at: row.updated_at,
        });
      }
      return Response.json({ entries });
    }
    if (request.method !== "POST") return apiError(405, "Method not allowed.", { Allow: "GET, POST" });
    if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
    if (mediaType(request) !== "application/json") return apiError(415, "Expected JSON.");
    const body = await readBoundedBody(request, MAX_VAULT_BODY);
    if (!body) return apiError(413, "Request too large.");
    let value;
    try {
      value = JSON.parse(decoder.decode(body));
    } catch {
      return apiError(400, "Invalid JSON.");
    }
    const parsed = parseVaultEntry(value);
    if (!parsed) return apiError(400, "Invalid entry.");

    const now = Date.now();
    const secretEnc = await encryptVaultSecret(parsed.secret, env.SESSION_SECRET);
    const result = await db.prepare(
      `INSERT INTO vault_entries (label, kind, service, username, secret_enc, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, label, kind, service, username, notes, created_at, updated_at`
    ).bind(
      parsed.label, parsed.kind, parsed.service, parsed.username,
      secretEnc, parsed.notes, now, now
    ).all();
    if (result?.success !== true || !Array.isArray(result.results) || result.results.length !== 1) {
      return unavailable(true);
    }
    const row = result.results[0];
    return Response.json({ entry: { ...row, secret: parsed.secret } }, { status: 201 });
  }

  if (request.method === "DELETE") {
    if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
    const result = await db.prepare("DELETE FROM vault_entries WHERE id = ? RETURNING id").bind(id).all();
    if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
    if (result.results.length === 0) return apiError(404, "Entry not found.");
    return Response.json({ deleted: id });
  }
  if (request.method !== "PUT") return apiError(405, "Method not allowed.", { Allow: "PUT, DELETE" });
  if (request.headers.get("Origin") !== origin) return apiError(403, "Forbidden.");
  if (mediaType(request) !== "application/json") return apiError(415, "Expected JSON.");
  const body = await readBoundedBody(request, MAX_VAULT_BODY);
  if (!body) return apiError(413, "Request too large.");
  let value;
  try {
    value = JSON.parse(decoder.decode(body));
  } catch {
    return apiError(400, "Invalid JSON.");
  }
  const parsed = parseVaultEntry(value);
  if (!parsed) return apiError(400, "Invalid entry.");

  const now = Date.now();
  const secretEnc = await encryptVaultSecret(parsed.secret, env.SESSION_SECRET);
  const result = await db.prepare(
    `UPDATE vault_entries
     SET label = ?, kind = ?, service = ?, username = ?, secret_enc = ?, notes = ?, updated_at = ?
     WHERE id = ?
     RETURNING id, label, kind, service, username, notes, created_at, updated_at`
  ).bind(
    parsed.label, parsed.kind, parsed.service, parsed.username,
    secretEnc, parsed.notes, now, id
  ).all();
  if (result?.success !== true || !Array.isArray(result.results)) return unavailable(true);
  if (result.results.length === 0) return apiError(404, "Entry not found.");
  const row = result.results[0];
  return Response.json({ entry: { ...row, secret: parsed.secret } });
}

function unavailable(api = false) {
  if (api) return apiError(503, "Service unavailable.");
  return new Response("Service unavailable.", { status: 503 });
}

function isApiPath(pathname) {
  return pathname === MONTHS_PATH || pathname === TIMERS_PATH || pathname === USAGE_PATH ||
    pathname === PASSWORDS_PATH || passwordIdFromPath(pathname) !== null ||
    pathname === PURCHASE_SYNC_PATH || pathname === PURCHASES_PATH || purchaseIdFromPath(pathname) !== null;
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
  if (pathname === USAGE_PATH) return aiUsage(request, env.AIRBNB_DB, origin);
  if (pathname === PASSWORDS_PATH) return vaultEntries(request, env, origin, null);
  const passwordId = passwordIdFromPath(pathname);
  if (passwordId !== null) return vaultEntries(request, env, origin, passwordId);
  if (pathname === PURCHASE_SYNC_PATH) return purchaseSync(request, env.AIRBNB_DB, origin);
  if (pathname === PURCHASES_PATH) return purchaseEntries(request, env, origin, null);
  const purchaseId = purchaseIdFromPath(pathname);
  if (purchaseId !== null) return purchaseEntries(request, env, origin, purchaseId);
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
