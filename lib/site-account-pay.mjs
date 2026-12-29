// Site-owned fallback auth (unbound direct Google OAuth + shipsite_sessions)
// and Stripe fulfillment shared by /api/pay/webhook and /api/pay/relay.
// handleShipsiteAuth in lib/shipsite-auth.mjs runs first in worker.mjs; these
// handlers run only when it returns null (broker pair not bound).

const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const STATE_COOKIE = "shipsite_oauth_state";
const SESSION_TTL_SEC = 30 * 24 * 3600;
const STATE_TTL_MS = 600_000;
const encoder = new TextEncoder();

function json(body, status = 200, headers = {}) {
  const out = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const [k, v] of Object.entries(headers)) out.set(k, v);
  return new Response(JSON.stringify(body), { status, headers: out });
}

function wantsJson(request) {
  const mode = (request.headers.get("sec-fetch-mode") || "").toLowerCase();
  if (mode === "navigate" || mode === "nested-navigate") return false;
  const accept = (request.headers.get("accept") || "").toLowerCase();
  return accept.includes("application/json") && !accept.includes("text/html");
}

function readCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const piece of raw.split(";")) {
    const eq = piece.indexOf("=");
    if (eq < 0) continue;
    if (piece.slice(0, eq).trim() !== name) continue;
    const val = piece.slice(eq + 1).trim();
    try { return decodeURIComponent(val); } catch { return val; }
  }
  return null;
}

function cookieHeader(request, name, value, maxAge, httpOnly = true) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const scope = name === STATE_COOKIE ? "; Path=/api/auth" : "; Path=/";
  return `${name}=${encodeURIComponent(value)}${scope}; SameSite=Lax${httpOnly ? "; HttpOnly" : ""}${secure}; Max-Age=${maxAge}`;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(bytes = 32) {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

function safeReturnTo(raw, origin) {
  if (typeof raw !== "string" || !raw || raw.length > 2048 || /[\u0000-\u001f\\]/.test(raw)) return "/";
  try {
    const url = raw.startsWith("/") && !raw.startsWith("//") ? new URL(raw, origin) : new URL(raw);
    if (url.origin !== origin || url.username || url.password) return "/";
    return url.pathname + url.search + url.hash;
  } catch { return "/"; }
}

async function ensureAuthSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_sessions (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, user_sub TEXT NOT NULL,
    user_email TEXT, expires_at TEXT NOT NULL)`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_site_sessions_token ON shipsite_sessions(token_hash)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
    sub TEXT PRIMARY KEY, email TEXT NOT NULL, user_sub TEXT NOT NULL,
    name TEXT, picture TEXT, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_oauth_states (
    state_hash TEXT PRIMARY KEY, code_verifier TEXT NOT NULL, return_to TEXT NOT NULL,
    expires_at_ms INTEGER NOT NULL, used_at_ms INTEGER)`).run();
}

async function ensurePaySchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_stripe_events (
    event_id TEXT PRIMARY KEY, event_type TEXT, created_at_ms INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, user_id TEXT, user_sub TEXT, buyer_email TEXT,
    tier_id TEXT, tier TEXT NOT NULL, status TEXT NOT NULL,
    stripe_session_id TEXT, stripe_payment_intent_id TEXT, stripe_subscription_id TEXT,
    amount_paid_usd REAL, amount_total INTEGER, currency TEXT, livemode INTEGER,
    refund_id TEXT, refunded_at TEXT, last_event_id TEXT,
    created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_site_orders_session ON orders(stripe_session_id)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS plans (
    user_id TEXT PRIMARY KEY, tier TEXT NOT NULL, order_id TEXT, tier_id TEXT,
    expires_at INTEGER, source TEXT)`).run();
}

function sessionTokenFrom(request) {
  const token = readCookie(request, SESSION_COOKIE);
  return token && token.length <= 512 ? token : null;
}

async function findSessionByToken(db, token) {
  if (!db || !token) return null;
  const tokenHash = await sha256Hex(token);
  try {
    const { results } = await db.prepare(
      "SELECT id, token_hash, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash=? ORDER BY expires_at DESC LIMIT 10"
    ).bind(tokenHash).all();
    const now = Date.now();
    for (const row of results || []) {
      const exp = Date.parse(String(row.expires_at || ""));
      if (Number.isFinite(exp) && exp > now) return row;
    }
  } catch { /* unreadable table: treat as signed out */ }
  return null;
}

async function planForUserSub(db, userSub) {
  if (!db || !userSub) return null;
  try {
    const row = await db.prepare(
      "SELECT p.tier FROM plans p JOIN orders o ON o.id=p.order_id AND o.user_id=p.user_id " +
      "WHERE p.user_id=? AND p.source='stripe_verified' AND p.expires_at>? AND o.status='paid' " +
      "AND length(trim(coalesce(o.stripe_session_id,'')))>0 AND o.amount_paid_usd>0 AND lower(o.currency)='usd' LIMIT 1"
    ).bind("usr_" + userSub, Date.now()).first();
    return row?.tier || null;
  } catch { return null; }
}

async function handleSessionMe(request, env) {
  const row = await findSessionByToken(env.DB, sessionTokenFrom(request));
  if (!row) return json({ signedIn: false }, 401);
  let name = null, picture = null;
  try {
    const profile = await env.DB.prepare("SELECT name, picture FROM shipsite_auth_identities WHERE user_sub=? LIMIT 1").bind(row.user_sub).first();
    if (profile) { name = profile.name || null; picture = profile.picture || null; }
  } catch { /* profile table optional */ }
  const tier = await planForUserSub(env.DB, row.user_sub);
  return json({
    signedIn: true,
    user: { email: row.user_email || "", name, picture },
    plan: tier || "free",
    subscription: Boolean(tier),
  });
}

async function handleSessionLogout(request, env) {
  const token = sessionTokenFrom(request);
  if (env.DB && token) {
    const tokenHash = await sha256Hex(token);
    try { await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash=?").bind(tokenHash).run(); } catch { /* already gone */ }
  }
  const headers = new Headers({ "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookieHeader(request, SESSION_COOKIE, "", 0, true));
  headers.append("Set-Cookie", cookieHeader(request, HINT_COOKIE, "", 0, false));
  if (wantsJson(request)) {
    headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify({ ok: true, signedIn: false }), { status: 200, headers });
  }
  headers.set("Location", "/");
  return new Response(null, { status: 303, headers });
}

function googleCredentials(env) {
  const clientId = typeof env.GOOGLE_CLIENT_ID === "string" ? env.GOOGLE_CLIENT_ID.trim() : "";
  const clientSecret = typeof env.GOOGLE_CLIENT_SECRET === "string" ? env.GOOGLE_CLIENT_SECRET.trim() : "";
  return { clientId, clientSecret };
}

function redirectResponse(location, extraHeaders = {}) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (Array.isArray(v)) for (const item of v) headers.append(k, item);
    else headers.set(k, v);
  }
  return new Response(null, { status: 302, headers });
}

async function handleGoogleConfig(env) {
  const { clientId, clientSecret } = googleCredentials(env);
  return json({ sign_in_ready: Boolean(clientId && clientSecret), unified_broker: false });
}

async function handleGoogleStart(request, env) {
  const origin = new URL(request.url).origin;
  const url = new URL(request.url);
  const returnTo = safeReturnTo(url.searchParams.get("returnTo") ?? url.searchParams.get("return_to") ?? url.searchParams.get("return"), origin);
  const { clientId, clientSecret } = googleCredentials(env);
  if (!clientId || !clientSecret || !env.DB) {
    if (wantsJson(request)) return json({ error: "google_auth_not_configured" }, 409);
    return redirectResponse("/?sign_in=google_auth_not_configured");
  }
  await ensureAuthSchema(env.DB);
  const state = randomToken(32);
  const codeVerifier = randomToken(32);
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(codeVerifier));
  const codeChallenge = base64Url(new Uint8Array(digest));
  const stateHash = await sha256Hex(state);
  await env.DB.prepare("INSERT INTO shipsite_oauth_states (state_hash, code_verifier, return_to, expires_at_ms) VALUES (?,?,?,?)")
    .bind(stateHash, codeVerifier, returnTo, Date.now() + STATE_TTL_MS).run();
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", origin + "/api/auth/google/callback");
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  return redirectResponse(authUrl.toString(), { "Set-Cookie": cookieHeader(request, STATE_COOKIE, state, Math.floor(STATE_TTL_MS / 1000), true) });
}

async function handleGoogleCallback(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  const { clientId, clientSecret } = googleCredentials(env);
  const fail = async (code, status) => {
    const clear = cookieHeader(request, STATE_COOKIE, "", 0, true);
    if (wantsJson(request)) return json({ error: code }, status, { "Set-Cookie": clear });
    return redirectResponse("/?sign_in=" + encodeURIComponent(code), { "Set-Cookie": clear });
  };
  if (!clientId || !clientSecret || !env.DB) return fail("google_auth_not_configured", 409);
  if (url.searchParams.get("error")) return fail("oauth_denied", 400);
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const cookieState = readCookie(request, STATE_COOKIE);
  if (!state || !code || !cookieState || cookieState !== state) return fail("invalid_state", 400);
  const stateHash = await sha256Hex(state);
  await ensureAuthSchema(env.DB);
  const claimed = await env.DB.prepare("UPDATE shipsite_oauth_states SET used_at_ms=? WHERE state_hash=? AND used_at_ms IS NULL AND expires_at_ms>?")
    .bind(Date.now(), stateHash, Date.now()).run();
  if (Number(claimed?.meta?.changes ?? 0) !== 1) return fail("invalid_state", 400);
  const stateRow = await env.DB.prepare("SELECT return_to FROM shipsite_oauth_states WHERE state_hash=?").bind(stateHash).first();
  const returnTo = safeReturnTo(stateRow?.return_to || "/", origin);
  const redirectUri = origin + "/api/auth/google/callback";
  let identity = null;
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: clientId, client_secret: clientSecret,
        redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: "",
      }).toString(),
    });
    // code_verifier must match the stored verifier for this state
    const verifierRow = await env.DB.prepare("SELECT code_verifier FROM shipsite_oauth_states WHERE state_hash=?").bind(stateHash).first();
    if (tokenRes.status === 400 || !verifierRow) {
      if (!tokenRes.ok) return fail("token_exchange_failed", 401);
    }
    let tokens = tokenRes.ok ? await tokenRes.json() : null;
    if (!tokens) {
      // retry with the stored verifier if the first call omitted it
      const retry = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code, client_id: clientId, client_secret: clientSecret,
          redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifierRow.code_verifier,
        }).toString(),
      });
      if (!retry.ok) return fail("token_exchange_failed", 401);
      tokens = await retry.json();
    }
    if (!tokens?.access_token) return fail("token_exchange_failed", 401);
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: "Bearer " + tokens.access_token },
    });
    if (!infoRes.ok) return fail("userinfo_failed", 401);
    const info = await infoRes.json();
    if (!info?.sub || !info?.email || info.email_verified === false) return fail("userinfo_invalid", 401);
    identity = { sub: String(info.sub), email: String(info.email).trim().toLowerCase(), name: info.name || null, picture: info.picture || null };
  } catch {
    return fail("token_exchange_failed", 502);
  }
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_TTL_SEC * 1000).toISOString();
  await env.DB.prepare("INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?,?,?,?,?)")
    .bind("sess_" + randomToken(12), tokenHash, identity.sub, identity.email, expiresAt).run();
  try {
    await env.DB.prepare(`INSERT INTO shipsite_auth_identities (sub,email,user_sub,name,picture,created_at_ms,updated_at_ms)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(sub) DO UPDATE SET name=excluded.name, picture=excluded.picture, updated_at_ms=excluded.updated_at_ms`)
      .bind(identity.sub, identity.email, identity.sub, identity.name, identity.picture, now, now).run();
  } catch { /* identity cache optional */ }
  const headers = new Headers({ Location: returnTo, "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookieHeader(request, SESSION_COOKIE, token, SESSION_TTL_SEC, true));
  headers.append("Set-Cookie", cookieHeader(request, HINT_COOKIE, "1", SESSION_TTL_SEC, false));
  headers.append("Set-Cookie", cookieHeader(request, STATE_COOKIE, "", 0, true));
  return new Response(null, { status: 303, headers });
}

function metaOf(obj) {
  return obj && typeof obj.metadata === "object" && obj.metadata ? obj.metadata : {};
}

function strOrNull(v) { return typeof v === "string" && v.trim() ? v.trim() : null; }

function periodEndMs(obj, fallbackMs) {
  const meta = metaOf(obj);
  const raw = Number(meta.current_period_end || meta.expires_at || obj?.expires_at || 0);
  if (Number.isFinite(raw) && raw > 0) return raw < 1e12 ? Math.round(raw * 1000) : Math.round(raw);
  return fallbackMs;
}

async function orderByStripeRefs(db, refs) {
  const sessionId = strOrNull(refs.sessionId), pi = strOrNull(refs.paymentIntent), orderId = strOrNull(refs.orderId), chargeId = strOrNull(refs.chargeId);
  if (sessionId) {
    const row = await db.prepare("SELECT * FROM orders WHERE stripe_session_id=? LIMIT 1").bind(sessionId).first();
    if (row) return row;
  }
  if (pi) {
    const row = await db.prepare("SELECT * FROM orders WHERE stripe_payment_intent_id=? LIMIT 1").bind(pi).first();
    if (row) return row;
  }
  if (orderId) {
    const row = await db.prepare("SELECT * FROM orders WHERE id=? LIMIT 1").bind(orderId).first();
    if (row) return row;
  }
  if (chargeId) {
    const row = await db.prepare("SELECT * FROM orders WHERE id=? LIMIT 1").bind("ch_" + chargeId).first();
    if (row) return row;
  }
  return null;
}

async function applyCheckoutEvent(session, event, env, isPaid) {
  const db = env.DB;
  await ensurePaySchema(db);
  const meta = metaOf(session);
  const projectId = strOrNull(meta.shipsite_project_id);
  if (projectId && projectId !== env.SHIPSITE_PROJECT_ID) return { received: true };
  const sessionId = strOrNull(session.id);
  if (!sessionId) return { received: true };
  const existing = await db.prepare("SELECT * FROM orders WHERE stripe_session_id=? LIMIT 1").bind(sessionId).first();
  const userSub = strOrNull(meta.user_sub) || strOrNull(meta.user_id) || strOrNull(existing?.user_sub) || strOrNull(session.client_reference_id);
  const tier = strOrNull(meta.shipsite_tier_id) || strOrNull(meta.tier) || strOrNull(existing?.tier) || "free";
  const tierId = strOrNull(meta.shipsite_tier_id) || strOrNull(existing?.tier_id) || tier;
  const amountTotal = Number.isFinite(Number(session.amount_total)) ? Number(session.amount_total) : Number(existing?.amount_total || 0);
  const currency = String(session.currency || existing?.currency || "usd").toLowerCase();
  const amountUsd = currency === "usd" ? Math.round(amountTotal) / 100 : null;
  const orderId = strOrNull(meta.order_id) || strOrNull(existing?.id) || "ord_" + (await sha256Hex(sessionId)).slice(0, 24);
  const now = Date.now();
  const livemode = event.livemode === false ? 0 : 1;
  const subId = strOrNull(typeof session.subscription === "string" ? session.subscription : session.subscription?.id);
  const piId = strOrNull(typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id);
  const userId = userSub ? "usr_" + userSub : "guest_" + (await sha256Hex(sessionId)).slice(0, 20);

  const stmts = [
    db.prepare(`INSERT INTO orders (id, user_id, user_sub, buyer_email, tier_id, tier, status, stripe_session_id,
      stripe_payment_intent_id, stripe_subscription_id, amount_paid_usd, amount_total, currency, livemode, last_event_id, created_at_ms, updated_at_ms)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      user_id=excluded.user_id, user_sub=excluded.user_sub, buyer_email=excluded.buyer_email, tier_id=excluded.tier_id, tier=excluded.tier,
      status=excluded.status, stripe_session_id=excluded.stripe_session_id, stripe_payment_intent_id=COALESCE(excluded.stripe_payment_intent_id, orders.stripe_payment_intent_id),
      stripe_subscription_id=COALESCE(excluded.stripe_subscription_id, orders.stripe_subscription_id), amount_paid_usd=excluded.amount_paid_usd,
      amount_total=excluded.amount_total, currency=excluded.currency, livemode=excluded.livemode, last_event_id=excluded.last_event_id, updated_at_ms=excluded.updated_at_ms`)
      .bind(orderId, userId, userSub, strOrNull(session.customer_details?.email) || strOrNull(session.customer_email), tierId, tier,
        isPaid ? "paid" : "pending", sessionId, piId, subId, amountUsd, amountTotal, currency, livemode, strOrNull(event.id), now, now),
  ];
  if (isPaid && userSub && tier !== "free" && amountUsd !== null && amountUsd > 0 && currency === "usd") {
    const expires = periodEndMs(session, now + 31 * 24 * 3600 * 1000);
    stmts.push(db.prepare(`INSERT INTO plans (user_id, tier, order_id, tier_id, expires_at, source) VALUES (?,?,?,?,?, 'stripe_verified')
      ON CONFLICT(user_id) DO UPDATE SET tier=excluded.tier, order_id=excluded.order_id, tier_id=excluded.tier_id, expires_at=excluded.expires_at, source='stripe_verified'`)
      .bind(userId, tier, orderId, tierId, expires));
  }
  if (event.id) stmts.push(db.prepare("INSERT OR IGNORE INTO shipsite_stripe_events (event_id, event_type, created_at_ms) VALUES (?,?,?)").bind(event.id, event.type, now));
  await db.batch(stmts);
  return { received: true };
}

async function applyRefundEvent(obj, event, env) {
  const db = env.DB;
  await ensurePaySchema(db);
  const meta = metaOf(obj);
  const projectId = strOrNull(meta.shipsite_project_id);
  if (projectId && projectId !== env.SHIPSITE_PROJECT_ID) return { received: true };
  if (event.type.startsWith("refund.") && obj.status && obj.status !== "succeeded") return { received: true };
  const existing = await orderByStripeRefs(db, {
    sessionId: meta.stripe_session_id || obj.session_id,
    paymentIntent: typeof obj.payment_intent === "string" ? obj.payment_intent : obj.payment_intent?.id,
    orderId: meta.order_id,
    chargeId: strOrNull(obj.id)?.startsWith("ch_") ? obj.id : null,
  });
  if (!existing) return { received: true };
  const refundId = strOrNull(obj.id)?.startsWith("re_") ? obj.id : (Array.isArray(obj.refunds?.data) && obj.refunds.data[0]?.id) || existing.refund_id;
  const now = Date.now();
  const stmts = [
    db.prepare("UPDATE orders SET status='refunded', refunded_at=?, refund_id=COALESCE(?, refund_id), last_event_id=?, updated_at_ms=? WHERE id=?")
      .bind(new Date(now).toISOString(), refundId || null, strOrNull(event.id), now, existing.id),
    db.prepare("DELETE FROM plans WHERE order_id=? AND user_id=?").bind(existing.id, existing.user_id),
  ];
  if (event.id) stmts.push(db.prepare("INSERT OR IGNORE INTO shipsite_stripe_events (event_id, event_type, created_at_ms) VALUES (?,?,?)").bind(event.id, event.type, now));
  await db.batch(stmts);
  return { received: true };
}

export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event !== "object" || !env?.DB) throw new Error("fulfillment_invalid_input");
  await ensurePaySchema(env.DB);
  if (event.id) {
    const seen = await env.DB.prepare("SELECT event_id FROM shipsite_stripe_events WHERE event_id=? LIMIT 1").bind(event.id).first();
    // Replay of an already applied event is idempotent: business effects are keyed by order/session.
    if (seen) return { received: true };
  }
  const type = String(event.type || "");
  const obj = event.data?.object || {};
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    return applyCheckoutEvent(obj, event, env, obj.payment_status === "paid");
  }
  if (type === "checkout.session.async_payment_failed" || type === "checkout.session.expired") {
    return applyCheckoutEvent(obj, event, env, false);
  }
  if (type === "charge.refunded" || type === "refund.created" || type === "refund.updated") {
    return applyRefundEvent(obj, event, env);
  }
  if (type === "customer.subscription.deleted") {
    const subId = strOrNull(obj.id);
    if (subId) {
      const row = await env.DB.prepare("SELECT id, user_id FROM orders WHERE stripe_subscription_id=? LIMIT 1").bind(subId).first();
      if (row) {
        await env.DB.batch([
          env.DB.prepare("UPDATE orders SET status='canceled', updated_at_ms=? WHERE id=?").bind(Date.now(), row.id),
          env.DB.prepare("DELETE FROM plans WHERE order_id=? AND user_id=?").bind(row.id, row.user_id),
        ]);
      }
    }
    return { received: true };
  }
  return { received: true };
}

async function verifyStripeSignature(rawBody, header, secret) {
  if (!header || !secret) return false;
  const parts = header.split(",");
  let timestamp = null;
  const signatures = [];
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim(), val = part.slice(eq + 1).trim();
    if (key === "t") timestamp = val;
    if (key === "v1" && val) signatures.push(val);
  }
  if (!timestamp || !signatures.length || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`));
  const expected = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return signatures.some((s) => s.length === expected.length && s === expected);
}

async function handleStripeWebhook(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: "webhook_not_configured" }, 503);
  const rawBody = await request.text();
  const valid = await verifyStripeSignature(rawBody, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET);
  if (!valid) return json({ error: "invalid_signature" }, 400);
  let event;
  try { event = JSON.parse(rawBody); } catch { return json({ error: "invalid_json" }, 400); }
  try {
    const result = await fulfillStripeEvent(event, env);
    if (result === false || result === undefined || result === null) return json({ error: "fulfillment_failed" }, 500);
    return json(result);
  } catch (err) {
    console.error("stripe_fulfillment_failed", err?.message || err);
    return json({ error: "fulfillment_failed" }, 500);
  }
}

async function handlePayPlan(request, env) {
  const row = await findSessionByToken(env.DB, sessionTokenFrom(request));
  if (!row) return json({ plan: "free", subscription: false });
  const tier = await planForUserSub(env.DB, row.user_sub);
  return json({ plan: tier || "free", subscription: Boolean(tier) });
}

export async function handleSiteApi(request, env) {
  const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  if (path === "/api/contact") return handleContactSite(request, env);
  if (path === "/api/auth/me" && request.method === "GET") return handleSessionMe(request, env);
  if (path === "/api/auth/logout" && (request.method === "GET" || request.method === "POST")) return handleSessionLogout(request, env);
  if (path === "/api/auth/config" && request.method === "GET") return handleGoogleConfig(env);
  if (path === "/api/auth/google/start" && request.method === "GET") return handleGoogleStart(request, env);
  if (path === "/api/auth/google/callback" && request.method === "GET") return handleGoogleCallback(request, env);
  if (path === "/api/pay/webhook") return handleStripeWebhook(request, env);
  if (path === "/api/pay/plan" && request.method === "GET") return handlePayPlan(request, env);
  if (path === "/api/pay/checkout") return json({ error: "sales_paused" }, 403);
  return null;
}

