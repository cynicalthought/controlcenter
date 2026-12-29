import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "./index.mjs";

const origin = "https://example.test";
const ip = "192.0.2.10";
const password = "test only +&=% 🔑";
const post = { method: "POST", headers: { Origin: origin, "CF-Connecting-IP": ip } };

function fixture(overrides = {}) {
  const assets = [];
  const attempts = [];
  const env = {
    SITE_PASSWORD: password,
    SESSION_SECRET: crypto.randomUUID(),
    LOGIN_LIMITER: {
      async limit({ key }) {
        attempts.push(key);
        return { success: true };
      },
    },
    ASSETS: {
      async fetch(request) {
        assets.push(request.url);
        return new Response("protected", { headers: { "Cache-Control": "public", ETag: '"v1"' } });
      },
    },
    ...overrides,
  };
  async function send(path, options) {
    const response = await worker.fetch(new Request(new URL(path, origin), options), env);
    assert.match(response.headers.get("Cache-Control"), /no-store/);
    return response;
  }
  function login(value = password) {
    return send("/login?next=//evil.test", { ...post, body: new URLSearchParams({ password: value }) });
  }
  return { send, login, assets, attempts, env };
}

const withCookie = Cookie => ({ headers: { Cookie } });
const session = response => response.headers.get("Set-Cookie").split(";")[0];

test("direct pages, subresources, unknown routes and HEAD all require a session", async () => {
  const { send, assets } = fixture();
  for (const path of ["/", "/index.html", "/bundle.js", "/data.json?x=1", "/missing", "/login/"]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await send(path, { method });
      assert.equal(response.status, 303);
      assert.equal(response.headers.get("Location"), "/login");
      assert.equal(await response.text(), "");
    }
  }
  assert.deepEqual(assets, []);
});

test("login form and accessible error do not echo the submitted password", async () => {
  const { send, login, attempts, assets } = fixture();
  const page = await send("/login");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<form method="post" action="\/login">/);
  const response = await login("wrong-password");
  assert.equal(response.status, 401);
  assert.equal(response.headers.has("Set-Cookie"), false);
  const html = await response.text();
  assert.match(html, /id="error" role="alert"/);
  assert.match(html, /aria-describedby="error"/);
  assert.match(html, /aria-invalid="true"/);
  assert.doesNotMatch(html, /wrong-password/);
  assert.deepEqual(attempts, [ip]);
  assert.deepEqual(assets, []);
});

test("correct login issues a 30-day host-only cookie and serves verified GET and HEAD", async t => {
  const { login, send, assets, attempts } = fixture();
  const now = Date.UTC(2026, 0, 1);
  t.mock.timers.enable({ apis: ["Date"], now });
  const result = await login();
  assert.equal(result.status, 303);
  assert.equal(result.headers.get("Location"), "/");
  assert.deepEqual(attempts, [ip]);
  assert.match(result.headers.get("Set-Cookie"),
    /^__Host-[^=]+=\d+\.[0-9a-f]{64}; Path=\/; Max-Age=2592000; Secure; HttpOnly; SameSite=Lax$/);
  const options = withCookie("other=1; " + session(result));
  t.mock.timers.setTime(now + 2592000000 - 1);
  const asset = await send("/bundle.js?v=1", options);
  assert.equal(await asset.text(), "protected");
  assert.equal(asset.headers.get("ETag"), '"v1"');
  const head = await send("/", { ...options, method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  t.mock.timers.setTime(now + 2592000000);
  assert.equal((await send("/", options)).status, 303);
  assert.deepEqual(assets, [origin + "/bundle.js?v=1", origin + "/"]);
});

test("forged, malformed, duplicate, cross-host and rotated sessions fail closed", async () => {
  const { login, send, assets, env } = fixture();
  const cookie = session(await login());
  const badMac = cookie.slice(0, -1) + (cookie.endsWith("0") ? "1" : "0");
  for (const invalid of [badMac, cookie.replace(/=\d+\./, "=9999999999."), cookie + "x",
    cookie.split(".")[0], "x" + cookie, cookie + "; " + cookie]) {
    assert.equal((await send("/", withCookie(invalid))).status, 303);
  }
  const options = withCookie(cookie);
  assert.equal((await send("https://other.test/", options)).status, 303);
  env.SITE_PASSWORD = "another dummy password";
  assert.equal((await send("/", options)).status, 303);
  env.SITE_PASSWORD = password;
  env.SESSION_SECRET = crypto.randomUUID();
  assert.equal((await send("/", options)).status, 303);
  assert.deepEqual(assets, []);
});

test("logout requires a same-origin POST to clear the session", async () => {
  const { send, login, assets } = fixture();
  const Cookie = session(await login());
  const page = await send("/logout", withCookie(Cookie));
  assert.equal(page.headers.has("Set-Cookie"), false);
  assert.match(await page.text(), /action="\/logout"/);
  const result = await send("/logout?next=https://evil.test", { ...post, headers: { ...post.headers, Cookie } });
  assert.equal(result.status, 303);
  assert.equal(result.headers.get("Location"), "/login");
  assert.equal(result.headers.get("Set-Cookie"), Cookie.split("=")[0] + "=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax");
  assert.deepEqual(assets, []);
});

test("limiter denies correct and incorrect credentials and fails closed on errors", async () => {
  for (const [limiter, status] of [
    [{ limit: () => ({ success: false }) }, 429],
    [{ limit: () => ({ success: "true" }) }, 503],
    [{ limit: async () => { throw new Error("internal failure"); } }, 503],
    [undefined, 503],
  ]) {
    const { login, assets } = fixture({ LOGIN_LIMITER: limiter });
    for (const value of [password, "wrong"]) {
      const result = await login(value);
      assert.equal(result.status, status);
      assert.equal(result.headers.has("Set-Cookie"), false);
      assert.doesNotMatch(await result.text(), /internal failure/);
    }
    assert.deepEqual(assets, []);
  }
  const { send, attempts } = fixture();
  const result = await send("/login", { method: "POST", headers: { Origin: origin }, body: new URLSearchParams({ password }) });
  assert.equal(result.status, 503);
  assert.deepEqual(attempts, []);
});

test("missing or weak configuration blocks login and existing sessions", async () => {
  for (const change of [{ SITE_PASSWORD: undefined }, { SITE_PASSWORD: " " },
    { SESSION_SECRET: undefined }, { SESSION_SECRET: "short" }]) {
    const { send, login, env, assets } = fixture();
    const cookie = session(await login());
    Object.assign(env, change);
    assert.equal((await login()).status, 503);
    assert.equal((await send("/", withCookie(cookie))).status, 503);
    assert.deepEqual(assets, []);
  }
});

test("rejects foreign or missing origins, insecure transport and unsupported methods", async () => {
  const { send, attempts, assets } = fixture();
  for (const path of ["/login", "/logout"]) {
    for (const headers of [{}, { Origin: "https://other.test" }, { Origin: "null" }]) {
      const response = await send(path, { method: "POST", headers });
      assert.equal(response.status, 403);
      assert.equal(response.headers.has("Set-Cookie"), false);
    }
    assert.equal((await send(path, { method: "PUT" })).status, 405);
  }
  assert.equal((await send("http://example.test/login")).status, 403);
  assert.equal((await send("/index.html", post)).status, 405);
  assert.deepEqual(attempts, []);
  assert.deepEqual(assets, []);
});

test("bounds streamed input without relying on Content-Length and rejects invalid forms", async () => {
  const { send } = fixture();
  const submit = body => send("/login", { ...post, body });
  assert.equal((await submit("password=wrong")).status, 415);
  assert.equal((await submit(new URLSearchParams("password=a&password=b"))).status, 400);
  assert.equal((await submit(new URLSearchParams("password="))).status, 400);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(4096));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const response = await send("/login", {
    ...post, headers: { ...post.headers, "Content-Type": "application/x-www-form-urlencoded" },
    body: stream, duplex: "half",
  });
  assert.equal(response.status, 413);
});

const monthsPath = "/api/airbnb-months";
const override = { year: 2023, month: 1, metric: "income", cents: 100 };
const jsonPost = (Cookie, value = override) => ({
  method: "POST",
  headers: { Cookie, Origin: origin, "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(value),
});

test("monthly overrides require a valid session before checking POST origin or accessing D1", async () => {
  const { send, login, assets } = fixture();
  const cookie = session(await login());
  for (const options of [{}, withCookie(cookie + "x"), { method: "POST" }, jsonPost(cookie + "x")]) {
    const response = await send(monthsPath, options);
    assert.equal(response.status, 401);
    assert.equal(response.headers.has("Location"), false);
    assert.match(response.headers.get("Content-Type"), /application\/json/);
    assert.deepEqual(await response.json(), { error: "Authentication required." });
  }
  for (const value of [undefined, "null", "https://other.test"]) {
    const options = jsonPost(cookie);
    if (value) options.headers.Origin = value;
    else delete options.headers.Origin;
    assert.equal((await send(monthsPath, options)).status, 403);
  }
  const denied = await send(monthsPath, { ...withCookie(cookie), method: "DELETE" });
  assert.equal(denied.status, 405);
  assert.equal(denied.headers.get("Allow"), "GET, POST");
  assert.deepEqual(assets, []);
});

test("monthly overrides persist independently, replace a single value and reset idempotently", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("./migrations/0001_airbnb_months.sql", import.meta.url), "utf8"));
  // Exercise the real statements and migration through the subset of D1 used by the Worker.
  const AIRBNB_DB = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        all: async () => ({ success: true, results: statement.all() }),
        bind: (...args) => ({
          async run() {
            statement.run(...args);
            return { success: true };
          },
        }),
      };
    },
  };
  const { send, login, assets } = fixture({ AIRBNB_DB });
  const cookie = session(await login());
  async function check(overrides) {
    const response = await send(monthsPath, withCookie(cookie));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { overrides });
  }
  async function save(value) {
    const response = await send(monthsPath, jsonPost(cookie, value));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), value);
  }
  const expense = { ...override, metric: "expense", cents: -99_999_999_999 };
  const december = { ...override, month: 12, cents: 99_999_999_999 };
  const later = { ...override, year: 2099 };
  const zero = { ...override, cents: 0 };
  await check([]);
  for (const row of [override, expense, december, later]) await save(row);
  await check([expense, override, december, later]);
  await save(zero);
  await check([expense, zero, december, later]);
  await save({ ...override, cents: null });
  await save({ ...override, cents: null });
  await check([expense, december, later]);
  assert.deepEqual(assets, []);
});

test("monthly override validation rejects malformed, noncanonical and oversized input before D1", async () => {
  const { send, login } = fixture();
  const options = jsonPost(session(await login()));
  const submit = body => send(monthsPath, { ...options, body, duplex: "half" });
  for (const change of [
    { year: "2023" }, { year: 2022 }, { year: 2100 }, { year: 2024.5 },
    { month: 0 }, { month: 13 }, { month: 1.5 }, { month: "1" },
    { metric: "profit" }, { metric: ["income"] }, { extra: true },
    { cents: undefined }, { cents: "0" }, { cents: false }, { cents: 1.1 },
    { cents: -100_000_000_000 }, { cents: 100_000_000_000 },
  ]) {
    assert.equal((await submit(JSON.stringify({ ...override, ...change }))).status, 400);
  }
  for (const body of ["", "{", "null", "[]", new Uint8Array([255])]) {
    assert.equal((await submit(body)).status, 400);
  }
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(options.body));
      controller.enqueue(new Uint8Array(4096).fill(32));
      controller.close();
    },
  });
  assert.equal((await submit(stream)).status, 413);
  options.headers["Content-Length"] = "4097";
  assert.equal((await submit(options.body)).status, 413);
  options.headers["Content-Type"] = "text/plain";
  assert.equal((await submit(options.body)).status, 415);
});

test("monthly overrides fail closed without leaking configuration or D1 errors", async () => {
  const { send, login, env, assets } = fixture();
  const cookie = session(await login());
  const failure = { success: false, error: "internal failure", results: [override] };
  for (const db of [undefined, { prepare() { throw new Error("internal failure"); } }, {
    prepare: () => ({ all: () => failure, bind: () => ({ run: () => failure }) }),
  }]) {
    env.AIRBNB_DB = db;
    for (const options of [withCookie(cookie), jsonPost(cookie)]) {
      const response = await send(monthsPath, options);
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { error: "Service unavailable." });
    }
  }
  env.SESSION_SECRET = "";
  assert.equal((await send(monthsPath, withCookie(cookie))).status, 503);
  assert.deepEqual(assets, []);
});

const timersPath = "/api/ai-timers";
const sampleTimer = {
  provider: "codex",
  status: "limited",
  reset_at: Date.UTC(2026, 11, 18, 21, 58, 0),
  window_hours: 5,
  note: "5-hour usage cap",
};

test("AI timers require authentication, same-origin POST, and valid methods", async () => {
  const { send, login, assets } = fixture();
  const cookie = session(await login());
  for (const options of [{}, withCookie(cookie + "x"), { method: "POST" }, jsonPost(cookie + "x", sampleTimer)]) {
    const response = await send(timersPath, options);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Authentication required." });
  }
  for (const value of [undefined, "null", "https://other.test"]) {
    const options = jsonPost(cookie, sampleTimer);
    if (value) options.headers.Origin = value;
    else delete options.headers.Origin;
    assert.equal((await send(timersPath, options)).status, 403);
  }
  const denied = await send(timersPath, { ...withCookie(cookie), method: "DELETE" });
  assert.equal(denied.status, 405);
  assert.equal(denied.headers.get("Allow"), "GET, POST");
  assert.deepEqual(assets, []);
});

test("AI timers persist and update across all four subscriptions", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("./migrations/0002_ai_timers.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("./migrations/0003_ai_usage.sql", import.meta.url), "utf8"));
  const AIRBNB_DB = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        all: async () => ({ success: true, results: statement.all() }),
        bind: (...args) => ({
          async run() {
            statement.run(...args);
            return { success: true };
          },
        }),
      };
    },
  };
  const now = Date.UTC(2026, 11, 18, 18, 30, 0);
  t.mock.timers.enable({ apis: ["Date"], now });
  const { send, login, assets } = fixture({ AIRBNB_DB });
  const cookie = session(await login());

  const initial = await send(timersPath, withCookie(cookie));
  assert.equal(initial.status, 200);
  assert.deepEqual(await initial.json(), { timers: [], usage: [] });

  const saved = await send(timersPath, jsonPost(cookie, sampleTimer));
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { ...sampleTimer, updated_at: now });

  const cleared = { provider: "codex", status: "ready", reset_at: null, window_hours: 5, note: "  " };
  const updated = await send(timersPath, jsonPost(cookie, cleared));
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { ...cleared, note: "", updated_at: now });

  const after = await send(timersPath, withCookie(cookie));
  assert.equal(after.status, 200);
  assert.deepEqual(await after.json(), { timers: [{ ...cleared, note: "", updated_at: now }], usage: [] });
  assert.deepEqual(assets, []);
});

test("AI timer validation rejects unknown providers, invalid bounds and extra keys", async () => {
  const { send, login } = fixture();
  const options = jsonPost(session(await login()), sampleTimer);
  const submit = body => send(timersPath, { ...options, body, duplex: "half" });
  for (const change of [
    { provider: "unknown" },
    { status: "paused" },
    { reset_at: -1 },
    { reset_at: 4_102_444_800_001 },
    { reset_at: "2026-12-18" },
    { window_hours: 0 },
    { window_hours: 745 },
    { window_hours: 5.5 },
    { note: "x".repeat(161) },
    { note: 123 },
    { extra: true },
  ]) {
    assert.equal((await submit(JSON.stringify({ ...sampleTimer, ...change }))).status, 400);
  }
  assert.equal((await submit("{")).status, 400);
  options.headers["Content-Type"] = "text/plain";
  assert.equal((await submit(options.body)).status, 415);
});

const usagePath = "/api/ai-usage";
const sampleUsage = {
  providers: [{
    provider: "claude",
    checked_at: Date.UTC(2026, 11, 18, 18, 37, 2),
    windows: [
      { id: "five_hour", kind: "session", label: "Session", used_percent: 0, resets_at: null, window_minutes: 300 },
      { id: "seven_day", kind: "weekly", label: "Weekly", used_percent: 100, resets_at: Date.UTC(2026, 11, 22, 9, 0, 0), window_minutes: 10080 },
    ],
  }],
};

function usageDb(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("./migrations/0002_ai_timers.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("./migrations/0003_ai_usage.sql", import.meta.url), "utf8"));
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        all: async () => ({ success: true, results: statement.all() }),
        bind: (...args) => ({
          async run() {
            statement.run(...args);
            return { success: true };
          },
        }),
      };
    },
  };
}

test("AI usage snapshots require authentication, same-origin POST, and valid methods", async () => {
  const { send, login, assets } = fixture();
  const cookie = session(await login());
  for (const options of [{}, withCookie(cookie + "x"), { method: "POST" }, jsonPost(cookie + "x", sampleUsage)]) {
    const response = await send(usagePath, options);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Authentication required." });
  }
  for (const value of [undefined, "null", "https://other.test"]) {
    const options = jsonPost(cookie, sampleUsage);
    if (value) options.headers.Origin = value;
    else delete options.headers.Origin;
    assert.equal((await send(usagePath, options)).status, 403);
  }
  const denied = await send(usagePath, { ...withCookie(cookie), method: "DELETE" });
  assert.equal(denied.status, 405);
  assert.equal(denied.headers.get("Allow"), "GET, POST");
  assert.deepEqual(assets, []);
});

test("AI usage snapshots persist the live windows for each subscription", async t => {
  const now = Date.UTC(2026, 11, 18, 18, 40, 0);
  t.mock.timers.enable({ apis: ["Date"], now });
  const { send, login, assets } = fixture({ AIRBNB_DB: usageDb(t) });
  const cookie = session(await login());

  const initial = await send(usagePath, withCookie(cookie));
  assert.equal(initial.status, 200);
  assert.deepEqual(await initial.json(), { usage: [] });

  const saved = await send(usagePath, jsonPost(cookie, sampleUsage));
  assert.equal(saved.status, 200);
  const payload = await saved.json();
  assert.equal(payload.usage.length, 1);
  assert.deepEqual(payload.usage[0], { ...sampleUsage.providers[0], updated_at: now });

  const timers = await send(timersPath, withCookie(cookie));
  assert.equal(timers.status, 200);
  assert.deepEqual(await timers.json(), { timers: [], usage: payload.usage });
  assert.deepEqual(assets, []);
});

test("AI usage validation rejects unknown providers, bad windows and extra keys", async () => {
  const { send, login } = fixture();
  const options = jsonPost(session(await login()), sampleUsage);
  const submit = body => send(usagePath, { ...options, body, duplex: "half" });
  const window = sampleUsage.providers[0].windows[1];
  for (const body of [
    { providers: [{ ...sampleUsage.providers[0], provider: "unknown" }] },
    { providers: [{ ...sampleUsage.providers[0], windows: [] }] },
    { providers: [{ ...sampleUsage.providers[0], extra: true }] },
    { providers: [{ ...sampleUsage.providers[0], windows: [{ ...window, used_percent: -1 }] }] },
    { providers: [{ ...sampleUsage.providers[0], windows: [{ ...window, used_percent: 201 }] }] },
    { providers: [{ ...sampleUsage.providers[0], windows: [{ ...window, kind: "hourly" }] }] },
    { providers: [{ ...sampleUsage.providers[0], windows: [{ ...window, label: "" }] }] },
    { providers: [{ ...sampleUsage.providers[0], windows: [{ ...window, resets_at: "soon" }] }] },
    { providers: [{ ...sampleUsage.providers[0], windows: [{ ...window, extra: true }] }] },
    { providers: [sampleUsage.providers[0], sampleUsage.providers[0]] },
    { extra: true, providers: sampleUsage.providers },
  ]) {
    assert.equal((await submit(JSON.stringify(body))).status, 400);
  }
  assert.equal((await submit("{")).status, 400);
  options.headers["Content-Type"] = "text/plain";
  assert.equal((await submit(options.body)).status, 415);
});

const passwordsPath = "/api/passwords";
const sampleVaultEntry = {
  label: "Demo Δοκιμή Key",
  kind: "api_key",
  service: "Demo Service",
  username: "demo@example.test",
  secret: "dummy_test_secret_1234567890",
  notes: "Test note",
};

function vaultDb(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("./migrations/0005_vault_entries.sql", import.meta.url), "utf8"));
  return {
    raw: db,
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        all: async () => ({ success: true, results: statement.all() }),
        bind: (...args) => ({
          all: async () => ({ success: true, results: statement.all(...args) }),
          async run() {
            statement.run(...args);
            return { success: true };
          },
        }),
      };
    },
  };
}

test("passwords API requires authentication, same-origin mutations, and valid methods", async () => {
  const { send, login, assets } = fixture();
  const cookie = session(await login());
  for (const path of [passwordsPath, `${passwordsPath}/1`]) {
    for (const options of [{}, withCookie(cookie + "x"), { method: "POST" }, jsonPost(cookie + "x", sampleVaultEntry)]) {
      const response = await send(path, options);
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: "Authentication required." });
    }
  }
  for (const value of [undefined, "null", "https://other.test"]) {
    const options = jsonPost(cookie, sampleVaultEntry);
    if (value) options.headers.Origin = value;
    else delete options.headers.Origin;
    assert.equal((await send(passwordsPath, options)).status, 403);
    assert.equal((await send(`${passwordsPath}/1`, { ...options, method: "PUT" })).status, 403);
    const delHeaders = { Cookie: cookie };
    if (value) delHeaders.Origin = value;
    assert.equal((await send(`${passwordsPath}/1`, { method: "DELETE", headers: delHeaders })).status, 403);
  }
  const deniedRoot = await send(passwordsPath, { ...withCookie(cookie), method: "DELETE" });
  assert.equal(deniedRoot.status, 405);
  assert.equal(deniedRoot.headers.get("Allow"), "GET, POST");
  const deniedItem = await send(`${passwordsPath}/1`, { ...withCookie(cookie), method: "GET" });
  assert.equal(deniedItem.status, 405);
  assert.equal(deniedItem.headers.get("Allow"), "PUT, DELETE");
  assert.deepEqual(assets, []);
});

test("passwords API encrypts secrets at rest and supports create, list, update, and delete", async t => {
  const now = Date.UTC(2026, 11, 22, 0, 30, 0);
  t.mock.timers.enable({ apis: ["Date"], now });
  const db = vaultDb(t);
  const { send, login, assets } = fixture({ AIRBNB_DB: db });
  const cookie = session(await login());

  const initial = await send(passwordsPath, withCookie(cookie));
  assert.equal(initial.status, 200);
  assert.deepEqual(await initial.json(), { entries: [] });

  const created = await send(passwordsPath, jsonPost(cookie, sampleVaultEntry));
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.entry.id, 1);
  assert.equal(createdBody.entry.label, sampleVaultEntry.label);
  assert.equal(createdBody.entry.secret, sampleVaultEntry.secret);
  assert.equal(createdBody.entry.created_at, now);
  assert.equal(createdBody.entry.updated_at, now);

  // Verify the stored database value is encrypted and does not contain plaintext.
  const stored = db.raw.prepare("SELECT secret_enc FROM vault_entries WHERE id = 1").get();
  assert.match(stored.secret_enc, /^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
  assert.equal(stored.secret_enc.includes(sampleVaultEntry.secret), false);

  const listed = await send(passwordsPath, withCookie(cookie));
  assert.equal(listed.status, 200);
  assert.deepEqual(await listed.json(), { entries: [createdBody.entry] });

  t.mock.timers.setTime(now + 60_000);
  const updatedPayload = { ...sampleVaultEntry, kind: "password", secret: "rotated_dummy_secret_987654" };
  const updated = await send(`${passwordsPath}/1`, { ...jsonPost(cookie, updatedPayload), method: "PUT" });
  assert.equal(updated.status, 200);
  const updatedBody = await updated.json();
  assert.equal(updatedBody.entry.kind, "password");
  assert.equal(updatedBody.entry.secret, updatedPayload.secret);
  assert.equal(updatedBody.entry.created_at, now);
  assert.equal(updatedBody.entry.updated_at, now + 60_000);

  const missingUpdate = await send(`${passwordsPath}/999`, { ...jsonPost(cookie, updatedPayload), method: "PUT" });
  assert.equal(missingUpdate.status, 404);

  const deleted = await send(`${passwordsPath}/1`, { method: "DELETE", headers: { Cookie: cookie, Origin: origin } });
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { deleted: 1 });

  const missingDelete = await send(`${passwordsPath}/1`, { method: "DELETE", headers: { Cookie: cookie, Origin: origin } });
  assert.equal(missingDelete.status, 404);

  const after = await send(passwordsPath, withCookie(cookie));
  assert.equal(after.status, 200);
  assert.deepEqual(await after.json(), { entries: [] });
  assert.deepEqual(assets, []);
});

test("passwords API validation rejects invalid fields, oversized strings and unknown keys", async t => {
  const { send, login } = fixture({ AIRBNB_DB: vaultDb(t) });
  const options = jsonPost(session(await login()), sampleVaultEntry);
  const submit = body => send(passwordsPath, { ...options, body, duplex: "half" });
  for (const change of [
    { label: "" },
    { label: "   " },
    { label: "x".repeat(121) },
    { kind: "token" },
    { service: "x".repeat(121) },
    { username: "x".repeat(161) },
    { secret: "" },
    { secret: "x".repeat(2049) },
    { notes: "x".repeat(501) },
    { extra: true },
  ]) {
    assert.equal((await submit(JSON.stringify({ ...sampleVaultEntry, ...change }))).status, 400);
  }
  assert.equal((await submit("{")).status, 400);
  options.headers["Content-Type"] = "text/plain";
  assert.equal((await submit(options.body)).status, 415);
});

const purchasesPath = "/api/purchases";
const samplePurchase = {
  item: "USB-C Dock",
  store: "skroutz",
  store_other: "",
  status: "shipped",
  cost_cents: 4990,
  currency: "EUR",
  order_date: "2026-12-28",
  expected_date: "2026-12-31",
  order_number: "SKR-998877",
  tracking_number: "ACS123456789GR",
  tracking_url: "https://www.acscourier.net/track/ACS123456789GR",
  order_url: "https://www.skroutz.gr/account/orders/998877",
  notes: "Box Now locker",
};

function purchasesDb(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("./migrations/0006_purchases.sql", import.meta.url), "utf8"));
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        all: async () => ({ success: true, results: statement.all() }),
        bind: (...args) => ({
          all: async () => ({ success: true, results: statement.all(...args) }),
          async run() {
            statement.run(...args);
            return { success: true };
          },
        }),
      };
    },
  };
}

test("purchases API requires authentication, same-origin mutations, and valid methods", async () => {
  const { send, login, assets } = fixture();
  const cookie = session(await login());
  for (const path of [purchasesPath, `${purchasesPath}/1`]) {
    for (const options of [{}, withCookie(cookie + "x"), { method: "POST" }, jsonPost(cookie + "x", samplePurchase)]) {
      const response = await send(path, options);
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: "Authentication required." });
    }
  }
  for (const value of [undefined, "null", "https://other.test"]) {
    const options = jsonPost(cookie, samplePurchase);
    if (value) options.headers.Origin = value;
    else delete options.headers.Origin;
    assert.equal((await send(purchasesPath, options)).status, 403);
    assert.equal((await send(`${purchasesPath}/1`, { ...options, method: "PUT" })).status, 403);
    const delHeaders = { Cookie: cookie };
    if (value) delHeaders.Origin = value;
    assert.equal((await send(`${purchasesPath}/1`, { method: "DELETE", headers: delHeaders })).status, 403);
  }
  assert.equal((await send(purchasesPath, { ...withCookie(cookie), method: "DELETE" })).status, 405);
  assert.equal((await send(`${purchasesPath}/1`, { ...withCookie(cookie), method: "GET" })).status, 405);
  assert.deepEqual(assets, []);
});

test("purchases API supports create, list, update, and delete across stores", async t => {
  const now = Date.UTC(2026, 11, 29, 0, 10, 0);
  t.mock.timers.enable({ apis: ["Date"], now });
  const { send, login, assets } = fixture({ AIRBNB_DB: purchasesDb(t) });
  const cookie = session(await login());

  const initial = await send(purchasesPath, withCookie(cookie));
  assert.equal(initial.status, 200);
  assert.deepEqual(await initial.json(), { purchases: [] });

  const created = await send(purchasesPath, jsonPost(cookie, samplePurchase));
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.purchase.id, 1);
  assert.equal(createdBody.purchase.store, "skroutz");
  assert.equal(createdBody.purchase.cost_cents, 4990);

  t.mock.timers.setTime(now + 60_000);
  const updatedPayload = { ...samplePurchase, store: "other", store_other: "Plaisio", status: "delivered", cost_cents: 5200 };
  const updated = await send(`${purchasesPath}/1`, { ...jsonPost(cookie, updatedPayload), method: "PUT" });
  assert.equal(updated.status, 200);
  const updatedBody = await updated.json();
  assert.equal(updatedBody.purchase.store, "other");
  assert.equal(updatedBody.purchase.store_other, "Plaisio");
  assert.equal(updatedBody.purchase.status, "delivered");
  assert.equal(updatedBody.purchase.updated_at, now + 60_000);

  assert.equal((await send(`${purchasesPath}/999`, { ...jsonPost(cookie, updatedPayload), method: "PUT" })).status, 404);

  const deleted = await send(`${purchasesPath}/1`, { method: "DELETE", headers: { Cookie: cookie, Origin: origin } });
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { deleted: 1 });
  assert.equal((await send(`${purchasesPath}/1`, { method: "DELETE", headers: { Cookie: cookie, Origin: origin } })).status, 404);
  assert.deepEqual(assets, []);
});

test("purchases API validation rejects bad stores, statuses, URLs, dates, and unknown keys", async t => {
  const { send, login } = fixture({ AIRBNB_DB: purchasesDb(t) });
  const options = jsonPost(session(await login()), samplePurchase);
  const submit = body => send(purchasesPath, { ...options, body, duplex: "half" });
  for (const change of [
    { item: "" },
    { store: "temu" },
    { status: "lost" },
    { cost_cents: -1 },
    { cost_cents: 12.5 },
    { currency: "JPY" },
    { order_date: "29/12/2026" },
    { tracking_url: "javascript:alert(1)" },
    { order_url: "ftp://example.test/order" },
    { extra: true },
  ]) {
    assert.equal((await submit(JSON.stringify({ ...samplePurchase, ...change }))).status, 400);
  }
  assert.equal((await submit("{")).status, 400);
  options.headers["Content-Type"] = "text/plain";
  assert.equal((await submit(options.body)).status, 415);
});

test("store checks require a session and same origin, and keep the last success", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("./migrations/0007_purchase_sync.sql", import.meta.url), "utf8"));
  const { send, login } = fixture({ AIRBNB_DB: {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        all: async () => ({ success: true, results: statement.all().map(row => ({ ...row })) }),
        bind: (...args) => ({ run: async () => { statement.run(...args); return { success: true }; } }),
      };
    },
  } });
  const path = "/api/purchase-sync";
  assert.equal((await send(path)).status, 401);
  const cookie = session(await login());
  const foreign = jsonPost(cookie, { source: "ebay", ok: true });
  foreign.headers.Origin = "https://other.test";
  assert.equal((await send(path, foreign)).status, 403);
  for (const value of [{ source: "temu", ok: true }, { source: "ebay", ok: 1 }, { source: "ebay" }, null]) {
    assert.equal((await send(path, jsonPost(cookie, value))).status, 400);
  }
  assert.equal((await send(path, jsonPost(cookie, { source: "ebay", ok: true }))).status, 200);
  assert.equal((await send(path, jsonPost(cookie, { source: "ebay", ok: false }))).status, 200);
  const [row] = (await (await send(path, withCookie(cookie))).json()).sources;
  assert.equal(row.ok, 0);
  assert.ok(row.last_ok_at > 0);
});
