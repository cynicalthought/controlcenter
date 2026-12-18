const COOKIE = "__Host-control-center";
const LIFETIME = 30 * 24 * 60 * 60;
const MAX_BODY = 4096;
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

async function readPassword(request) {
  const type = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/x-www-form-urlencoded") return form(415, "Use the sign-in form.");
  const tooLarge = () => form(413, "The sign-in request is too large.");
  if (Number(request.headers.get("Content-Length")) > MAX_BODY) return tooLarge();
  if (!request.body) return form(400, "Enter your password.");

  const reader = request.body.getReader();
  const buffer = new Uint8Array(MAX_BODY);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.byteLength > MAX_BODY) {
      await reader.cancel();
      return tooLarge();
    }
    buffer.set(value, length);
    length += value.byteLength;
  }
  const fields = new URLSearchParams(new TextDecoder().decode(buffer.subarray(0, length)));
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

function unavailable() {
  return new Response("Service unavailable.", { status: 503 });
}

async function route(request, env) {
  const { pathname, origin, protocol } = new URL(request.url);
  if (protocol !== "https:") return new Response("HTTPS required.", { status: 403 });
  const logout = pathname === "/logout";
  const authRoute = logout || pathname === "/login";
  const read = request.method === "GET" || request.method === "HEAD";
  if (!read) {
    if (!authRoute || request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: authRoute ? "GET, HEAD, POST" : "GET, HEAD" } });
    }
    if (request.headers.get("Origin") !== origin) return new Response("Forbidden.", { status: 403 });
  }
  if (logout) return read ? form(200, "", true) : redirect("/login", cookie("", 0));
  if (typeof env.SITE_PASSWORD !== "string" || !env.SITE_PASSWORD.trim() ||
      typeof env.SESSION_SECRET !== "string" || env.SESSION_SECRET.trim().length < 32) {
    return unavailable();
  }
  if (authRoute) return read ? form() : login(request, env, origin);
  if (!await validSession(request, env, origin)) return redirect("/login");
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    let response;
    try {
      response = await route(request, env);
    } catch {
      response = unavailable();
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
