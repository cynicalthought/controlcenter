import test from "node:test";
import assert from "node:assert/strict";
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
