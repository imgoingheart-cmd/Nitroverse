"use strict";
/* Nitroverse server — zero dependencies, Node 18+.
   Multiplayer relay (SSE+POST) with server-authoritative validation, plus a
   secure admin dashboard at /admin.
   Stage66 EMERGENCY /admin login: root cause was a JS syntax error in the
   served admin script (\' inside the ADMIN_PAGE template literal was
   served as a bare ', breaking string literals in renderPlayers/
   renderServers/renderCodes) — the whole script died, so LOGIN did
   nothing with no error. Fixed escaping; login now in its own small
   script right after the form (plain button + Enter, no form submit),
   so a panel-script bug can never kill login again.
   Stage65: golden Santa sleigh redesign + quality/perf pass.
   Stage64: /admin login form renamed (id=nvLoginForm, handler
   nvAdminLogin via addEventListener+preventDefault) — Stage63's
   form (id login, inline submit calling login()) shadowed the
   login function with the form element, so LOGIN reloaded /admin?
   and cleared
   the field with no error. Wrong code keeps the field + shows
   attempts left; lockout returns retryAfter for a countdown.

   ADMIN SECURITY MODEL (Stage55, full panel Stage62)
   - /admin login accepts the OWNER CODE, verified server-side against the
     existing owner hash (the code itself is nowhere in any file). No
     ADMIN_TOKEN environment variable is required.
   - If ADMIN_TOKEN is set on the host it also works as an alternative.
   - Login exchanges the code for an HMAC-signed, HttpOnly, SameSite=Strict
     session cookie (8h). Login attempts are rate-limited per IP.
   - Every admin action is validated server-side, bounded, and audit-logged.
   - Player state is validated/clamped server-side (anti-teleport, car range,
     name sanitization); banned/kicked players are rejected by the server. */
const http = require("http");
function rateIp(ip) { const net = require("net"); // Stage456: rotating IPv6 in one /64 can't bypass limiters
  if (net.isIP(ip) !== 6) return ip;
  const low = ip.toLowerCase();
  const m = low.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (m) return m[1];
  const parts = low.split("::"), L = parts[0] ? parts[0].split(":") : [],
    R = parts.length > 1 && parts[1] ? parts[1].split(":") : [];
  const full = [...L, ...Array(Math.max(0, 8 - L.length - R.length)).fill("0"), ...R];
  return full.slice(0, 4).map((x) => x.padStart(4, "0")).join(":") + "::/64"; }
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 8787;
const ROOT = __dirname;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
/* Stage55: owner code verified against this hash (same as client/codes).
   The code itself is never stored anywhere. */
const OWNER_HASH = "c9e5d972bbc8ca44";
function ownerHash(str) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= h1 >>> 13;
  h2 = Math.imul(h2 ^ (h2 >>> 16), 3266489909); h2 ^= h2 >>> 13;
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0"); }
const CASH_MAX = 1e18, SCORE_MAX = 1e18; // Stage73: was 999,999,999 / 1e12
const BIG_SUF = ["","K","M","B","T","Qa","Qi","Sx","Sp","Oc","No","Dc"];
function fmtBig(n) { n = +n || 0; const neg = n < 0, a = Math.abs(n);
  if (a < 1e8) return (neg ? "-" : "") + Math.round(a).toLocaleString("en-US");
  let t = Math.floor(Math.log10(a) / 3); if (t >= BIG_SUF.length) t = BIG_SUF.length - 1;
  const v = a / Math.pow(10, t * 3);
  let s = v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  s = s.replace(/\.0+$/, "").replace(/(\.\d)0$/, "$1");
  return (neg ? "-" : "") + s + BIG_SUF[t]; }
function parseBig(v) { if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const m = String(v || "").replace(/[$,\s]/g, "").match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,2})$/);
  if (!m) return 0; const mult = {k:1e3,m:1e6,b:1e9,t:1e12,qa:1e15,qi:1e18,sx:1e21,sp:1e24,oc:1e27,no:1e30,dc:1e33}[m[2].toLowerCase()];
  if (m[2] && !mult) return 0; return parseFloat(m[1]) * (mult || 1); }
const clampCash = (n) => Math.max(0, Math.min(CASH_MAX, Math.round(+n || 0)));
const normCode = (c) => String(c || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
/* Stage82: session secret must NOT be derivable from the shipped owner
   hash (anyone could forge an admin cookie). Env secret if set, else a
   fresh random secret per boot (restart/deploy logs admins out). */
const SESSION_SECRET=(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32)
  ? process.env.SESSION_SECRET : crypto.randomBytes(32).toString("hex");
const BOOT_ID = crypto.randomBytes(6).toString("hex"); // Stage82 announce cursor reset detection
const rooms = new Map();       // room -> Map(id -> {state,res,seen,joinedAt})
const stateRate = new Map(); // Stage126 /state rate limit
const giftRate = new Map(); // Stage186 peer gift cooldown
const kickRate = new Map(); // Stage607 DEV MOD kick cooldown: pid -> last kick time
const roomEvRate = new Map(); // Stage609 room-global event bucket: room -> {n, until}
const devMint = new Map(); // Stage517 DEV MOD daily mint cap: id -> {day,cash,cars}
function devMintOk(id, cash, cars) {
  const day = new Date().toISOString().slice(0, 10);
  let r = devMint.get(id);
  if (!r || r.day !== day) { r = { day, cash: 0, cars: 0 }; devMint.set(id, r); }
  if (r.cash + cash > 5000000 || r.cars + cars > 20) return false;
  r.cash += cash; r.cars += cars; return true;
}
const DUPE_PRIZE = { COMMON: 250, RARE: 500, EPIC: 1000, LEGENDARY: 2000, /* Stage638 mirrors client applyGiftCar */
  MYTHIC: 4000, GODLY: 8000, CELESTIAL: 12000, VOID: 16000, OMEGA: 24000,
  SECRET: 32000, GLITCH: 40000, EXE: 60000, "ADMIN ONLY": 80000 };
function dupePrizeFor(targetPid, car) { /* cash a duplicate gift car will mint, 0 if new */
  const a = targetPid ? acctById(targetPid) : null;
  if (!a || !a.save || !Array.isArray(a.save.owned) || !a.save.owned.includes(car)) return 0;
  return DUPE_PRIZE[CAR_TIERS[car]] || 500;
}
function devMintRefund(id, cash, cars) { /* Stage536 undelivered gift never burns daily cap */
  const r = devMint.get(id);
  if (r && r.day === new Date().toISOString().slice(0, 10)) {
    r.cash = Math.max(0, r.cash - cash); r.cars = Math.max(0, r.cars - cars); }
}
const sseByIp = new Map(); // Stage186 SSE connections per IP
let lbCache = { at: 0, rows: [] }; // Stage186 leaderboard cache
const roomMeta = new Map();    // Stage53 room -> {created,lastActive,hostId}
const bans = new Set();        // banned player ids (server-authoritative)
const kicks = new Map();       // room id -> until timestamp
const kickedIds = new Map();   // Stage75 player ID -> until (unban by ID must clear kick)
const ipKicks = new Map();     // Stage582 guest kick/ban: room|ip -> until (reload can't evade)
function kickEntry(room, pid, entry, ms) { /* Stage635 one lock helper for every kick path */
  const until = Date.now() + (ms || 60000);
  kicks.set(pid, until);
  const st = entry && entry.state;
  if (st && st.authPid && st.playerId) kickedIds.set(st.playerId, { until, roomId: pid });
  else if (entry && entry.ip) ipKicks.set(room + "|" + entry.ip, until);
}
const audit = [];              // last 100 admin actions
const loginFails = new Map();  // ip -> {n, until}
function ownerLocked(ip){const f=loginFails.get(ip);return f&&f.until>Date.now()?Math.ceil((f.until-Date.now())/1000):0} // Stage304 one failure-only limiter for every owner-code check
function ownerFail(ip){const cur=loginFails.get(ip)||{n:0,until:0};cur.exp=Date.now()+600000; /* Stage387 partial counts survive the 60s sweep (4/min never locked) */ if(++cur.n>=5){cur.until=Date.now()+600000;cur.n=0}loginFails.set(ip,cur);return ownerLocked(ip)}
/* Stage59 global announcements: stored server-side with id/timestamp so
   EVERY client sees them — solo, room, relay, homepage or driving —
   via polling. Only owner/role announce paths can create them. */
const announcements = []; let announceSeq = 0;
function pushAnnounce(message, from) {
  const a = { id: ++announceSeq, message: String(message || "").slice(0, 140),
    from: String(from || "ADMIN").slice(0, 24), at: Date.now(),
    exp: Date.now() + 10 * 60 * 1000 };
  announcements.push(a);
  while (announcements.length > 20) announcements.shift();
  return a;
}
const adminRate = new Map(); // ip -> {n,until} Stage59 command rate limit
function adminRateOk(ip) { const now = Date.now(), r = adminRate.get(ip);
  if (!r || r.until <= now) { adminRate.set(ip, { n: 1, until: now + 60000 }); return true; }
  return ++r.n <= 60; }

const cleanRoom = (r) => String(r || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
const cleanId = (i) => String(i || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
const cleanBind = (v) => /^[A-Za-z0-9_-]{16,80}$/.test(String(v || "")) ? String(v) : "";
const bindHash = (v) => crypto.createHash("sha256").update("nv-mp-bind:" + v).digest("hex");
function bindOk(entry, given) { // Stage291 first claim wins; peers who learn an id cannot hijack its stream/state
  const g = cleanBind(given);
  if (!entry.bindHash) { if (!g) return false; entry.bindHash = bindHash(g); entry.bindUntil = Date.now() + 3600000; return true; } // Stage303 bind required on first claim
  if (!g) return false;
  const a = Buffer.from(bindHash(g)), b = Buffer.from(entry.bindHash);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) { entry.bindUntil = Date.now() + 3600000; return true; }
  return false;
}
function ownerCodeOk(code) { const a = Buffer.from(ownerHash(normCode(code))), b = Buffer.from(OWNER_HASH);
  return a.length === b.length && crypto.timingSafeEqual(a, b); }
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

const roomCreateByIp = new Map(); /* Stage435 one actor can't fill all 200 rooms */
function roomCreateOk(ip, room) { if (rooms.has(room)) return true;
  const now = Date.now(), r = roomCreateByIp.get(ip) || { n: 0, t: now };
  if (now - r.t > 60000) { r.n = 0; r.t = now; }
  if (++r.n > 30) return false;
  roomCreateByIp.set(ip, r);
  if (roomCreateByIp.size > 5000) roomCreateByIp.delete(roomCreateByIp.keys().next().value);
  return true; }
function roomMap(room) { if (!rooms.has(room)) rooms.set(room, new Map());
  if (!roomMeta.has(room)) roomMeta.set(room,
    { created: Date.now(), lastActive: Date.now(), hostId: null });
  return rooms.get(room); }
function touchRoom(room, id) { const meta = roomMeta.get(room); if (!meta) return;
  meta.lastActive = Date.now();
  const m = rooms.get(room); // Stage365 host migrates when the old host is gone
  if (id && (!meta.hostId || (m && !m.has(meta.hostId)))) meta.hostId = id; }
function sseWrite(p, line) { // Stage268 slow-consumer cap: one stuck socket cannot buffer a room forever
  if (!p || !p.res) return false;
  try { if ((p.res.writableLength || 0) > 262144) { p.res.destroy(); p.res = null; return false; }
    p.res.write(line); return true; } catch (e) { p.res = null; return false; } }
function broadcast(room, exceptId, obj) {
  const m = rooms.get(room); if (!m) return 0;
  const line = "data: " + JSON.stringify(obj) + "\n\n";
  let n = 0;
  for (const [id, p] of m) if (id !== exceptId && sseWrite(p, line)) n++;
  return n;
}
function sendTo(room, id, obj) {
  const p = rooms.get(room) && rooms.get(room).get(id);
  if (p) return sseWrite(p, "data: " + JSON.stringify(obj) + "\n\n");
  return false;
}
function prune() {
  const now = Date.now();
  for (const [room, m] of rooms) {
    for (const [id, p] of m)
      if (!p.res && now - p.seen > 10000) { m.delete(id); broadcast(room, id, { id, gone: true }); }
    const meta = roomMeta.get(room); // Stage365 prune stale host
    if (meta && meta.hostId && !m.has(meta.hostId)) meta.hostId = m.size ? m.keys().next().value : null;
    if (!m.size) { rooms.delete(room); roomMeta.delete(room); }
  }
}
setInterval(prune, 5000).unref();
setInterval(() => { const now = Date.now(); // Stage82 evict expired rate entries
  for (const [k, v] of loginFails) if (!v || Math.max(v.until || 0, v.exp || 0) <= now) loginFails.delete(k); /* Stage387 */
  for (const m of [adminRate, acctRate, codeRate, rngRate, wheelRate, ...(typeof redeemAttempts !== "undefined" ? [redeemAttempts] : [])]) for (const [k, v] of m) // Stage485
    if (!v || (v.until || 0) <= now) m.delete(k);
  for (const [k, v] of giftRate) if (!v || now - v > 600000) giftRate.delete(k);
  for (const [k, v] of kickRate) if (!v || now - v > 600000) kickRate.delete(k); // Stage607
  for (const [k, v] of devMint) if (!v || v.day !== new Date(now).toISOString().slice(0, 10)) devMint.delete(k); /* Stage517 */
  for (const [k, v] of sseByIp) if (!v) sseByIp.delete(k);
  for (const [k, v] of authFails) // Stage460 keep escalated locks until they expire
    if (!v || Math.max(v.until || 0, v.lockUntil || 0) <= now) authFails.delete(k);
  for (const [k, v] of announceRate) if (!v || (v.until || 0) <= now) announceRate.delete(k);
  for (const [k, v] of kicks) if (!v || v <= now) kicks.delete(k);
  for (const [k, v] of kickedIds) if (!v || (v.until || 0) <= now) kickedIds.delete(k);
  for (const [k, v] of ipKicks) if (!v || v <= now) ipKicks.delete(k); /* Stage635 */
  if (typeof tokenIndex !== "undefined") for (const [th, ac] of tokenIndex) // Stage485 prune stale, never clear live
    if (!ac || !(ac.sessions || []).some((x) => x.tokenHash === th && x.exp > now)) tokenIndex.delete(th);
  if (typeof tokenDeny !== "undefined") for (const [k, v] of tokenDeny) if (!v || v <= now) tokenDeny.delete(k);
}, 60000).unref();

/* ---------- admin auth ---------- */
const tokenDeny = new Map(); // Stage468 jti -> exp, revoked admin/code tokens
function signSession(exp) {
  const payload = Buffer.from(JSON.stringify({ exp,
    jti: crypto.randomBytes(9).toString("hex") })).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return payload + "." + sig;
}
function sessionOk(req) {
  const cookie = String(req.headers.cookie || "");
  const m = cookie.match(/(?:^|;\s*)nv_admin=([^;]+)/);
  if (!m) return false;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return false;
  const expect = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  if (sig.length !== expect.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return false;
  try { const p = JSON.parse(Buffer.from(payload, "base64url").toString());
    return p.exp > Date.now() && !(p.jti && (tokenDeny.get(p.jti) || 0) > Date.now()); }
  catch (e) { return false; }
}
function auditLog(action, detail) {
  audit.unshift({ t: new Date().toISOString(), action, detail });
  if (audit.length > 100) audit.pop();
  console.log("[admin]", action, JSON.stringify(detail));
}
function json(res, code, obj, headers) {
  res.writeHead(code, Object.assign({ "Content-Type": "application/json",
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }, headers || {}));
  res.end(JSON.stringify(obj));
}
let _bodyInFlight = 0, _bodyBytesTotal = 0; const _bodyByIp = new Map(); // Stage486/597 global + per-IP body budget
function readBody(req, limit, cb) {
  const _bip = req._nvIp || String(req.socket.remoteAddress || "?"); /* Stage597 one IP can't hold every body slot */
  if (_bodyInFlight >= 200 || _bodyBytesTotal > 32 * 1024 * 1024 || (_bodyByIp.get(_bip) || 0) >= 24) { // Stage486 slow-body flood gets 503, normal sync unaffected
    try { cb(null, 503); } catch (e) {}
    setTimeout(() => { try { req.destroy(); } catch (e) {} }, 25);
    return; }
  _bodyInFlight++; _bodyByIp.set(_bip, (_bodyByIp.get(_bip) || 0) + 1);
  const chunks = []; let bodyBytes = 0, done = false; // Stage139 buffered body (UTF-8 safe)
  const finish = (v, err) => { if (done) return; done = true;
    _bodyInFlight--; _bodyBytesTotal -= bodyBytes; // Stage486 release budget
    const _bn = (_bodyByIp.get(_bip) || 1) - 1; if (_bn > 0) _bodyByIp.set(_bip, _bn); else _bodyByIp.delete(_bip); /* Stage597 */
    clearTimeout(timer); try { cb(v, err); } catch (e) { // Stage158 handler throw must not hang socket
      try { req.socket.destroy(); } catch (_) {} } };
  const timer = setTimeout(() => { try { req.destroy(); } catch (e) {}
    finish(null, 408); }, 30000);
  if (timer.unref) timer.unref();
  req.on("data", (c) => { if (done) return; /* Stage496 oversized-body chunks after 413 must not leak the global budget */ bodyBytes += c.length; _bodyBytesTotal += c.length; if (bodyBytes <= limit) chunks.push(c); // Stage486
    if (bodyBytes > limit) { // Stage131/132 byte limit, respond before close
      finish(null, 413); setTimeout(() => { try { req.destroy(); } catch (e) {} }, 25); } });
  req.on("end", () => { if (done) return; /* Stage496 */
    let parsed; try { parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch (e) { return finish(null, 400); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return finish(null, 400); // Stage158 null/array body = 400, never hang
    finish(parsed);
  });
  req.on("error", () => finish(null, 400));
}
const _fileCache = new Map(); // Stage131 mtime cache + gzip (was disk read per hit)
function sendFile(req, res, file, type) {
  const fp = path.join(ROOT, file);
  fs.stat(fp, (err, st) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("not found"); }
    const hit = _fileCache.get(file);
    const send = (entry) => {
      const ae = String(req.headers["accept-encoding"] || "");
      /* Stage488 encoding-specific completion: a gzip-only client does
         not wait for brotli and vice versa; identity never waits. */
      if (entry.pending) {
        const wantBr = /\bbr\b/.test(ae), wantGz = /\bgzip\b/.test(ae);
        const ready = wantBr ? !!entry.br : wantGz ? !!entry.gz : true;
        if (!ready && !entry.compressDone) {
          /* Stage599 waiter queue capped; excess gets identity now */
          if (entry.pending.length < 64) { entry.pending.push(send); return; }
        }
      }
      const br = /\bbr\b/.test(ae) && entry.br; // Stage414 brotli first
      const gz = !br && /\bgzip\b/.test(ae) && entry.gz;
      const etag = '"' + entry.size + "-" + Math.floor(entry.mtimeMs) + (br ? "-br" : gz ? "-gz" : "") + '"'; // Stage140 revalidation
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, { "Cache-Control": "no-cache", "ETag": etag,
          "X-Content-Type-Options": "nosniff" }); return res.end(); }
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache", "ETag": etag,
        "X-Content-Type-Options": "nosniff", "X-Frame-Options": "SAMEORIGIN",
        "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' wss://broker.emqx.io:8084 wss://broker.hivemq.com:8884; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'",
        ...(br || gz ? { "Content-Encoding": br ? "br" : "gzip", "Vary": "Accept-Encoding" } : {}) });
      res.end(br ? entry.br : gz ? entry.gz : entry.buf);
    };
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
      return send(hit); // Stage479/488 single-flight; send queues itself only until its encoding is ready
    }
    fs.readFile(fp, (err2, buf) => {
      if (err2) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("not found"); }
      const zlib = require("zlib"); // Stage472 async compress: sync brotli-9 on 1MB blocked every room on first hit after deploy
      const entry = { buf, gz: null, br: null, mtimeMs: st.mtimeMs, size: st.size, pending: [send] };
      _fileCache.set(file, entry);
      let left = 2; const done = () => { if (--left === 0) entry.compressDone = true;
        const q = entry.pending; entry.pending = []; for (const f of q) { try { f(entry); } catch (e) {} } // Stage488/599 one dead waiter can't strand the rest
        if (entry.compressDone) entry.pending = null; };
      zlib.gzip(buf, { level: 9 }, (e, out) => { if (!e) entry.gz = out; done(); });
      zlib.brotliCompress(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } },
        (e, out) => { if (!e) entry.br = out; done(); });
    });
  });
}

const ADMIN_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nitroverse Demo — Stage 666 · Admin</title><style>
body{font-family:system-ui,Arial;background:#0b1026;color:#e2e8f0;margin:0;padding:18px}
.card{max-width:1180px;margin:auto;background:#111827;border:1px solid #334155;border-radius:18px;padding:20px}
h1{margin:0 0 6px}h3{margin:18px 0 8px}input,button,select{padding:10px 13px;border-radius:11px;border:1px solid #475569;background:#020617;color:#fff;font-weight:700;margin:4px 4px 4px 0}
button{background:linear-gradient(120deg,#7c3aed,#db2777);border:0;cursor:pointer}
button.alt{background:#1e293b;border:1px solid #475569}
button.danger{background:linear-gradient(120deg,#dc2626,#991b1b)}
button.good{background:linear-gradient(120deg,#059669,#047857)}
table{width:100%;border-collapse:collapse;margin:10px 0}td,th{padding:7px;border-bottom:1px solid #1e293b;text-align:left;font-size:14px}
.small{color:#94a3b8;font-size:13px}pre{background:#020617;padding:12px;border-radius:12px;overflow:auto;max-height:320px;white-space:pre-wrap}
#result{padding:12px;border-radius:12px;background:#020617;min-height:22px;font-weight:800;margin:10px 0;word-break:break-all}
.ok{color:#4ade80}.err{color:#f87171}code{color:#67e8f9}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
.tabs button{background:#1e293b;border:1px solid #475569}
.tabs button.on{background:linear-gradient(120deg,#7c3aed,#db2777);border:0}
.sec{display:none}.sec.on{display:block}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:12px 0}
.stat{background:#0f172a;border:1px solid #334155;border-radius:14px;padding:14px}
.stat small{color:#fbbf24;font-weight:900;letter-spacing:.1em}.stat b{display:block;font-size:23px;margin-top:4px}
.box{background:#0f172a;border:1px solid #334155;border-radius:14px;padding:14px;margin:12px 0}
label{font-size:13px;color:#cbd5e1;font-weight:800}
</style></head><body><div class="card">
<h1>🛡️ Nitroverse Demo — Stage 666 · Admin FULL PANEL</h1>
<p class="small">Nitroverse Demo — Stage 372 · Enter owner code to log in. Everything from the in-game admin panel is here too.</p>
<div id="nvLoginBox"><input id="tok" name="nv-owner-code" type="password" placeholder="Enter owner code" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true">
<button id="loginBtn" type="button" onclick="nvLogin()">LOGIN</button> <span id="lmsg" role="alert" style="font-weight:900;font-size:16px;color:#facc15">Type owner code, press LOGIN.</span></div>
<script>
var nvLockInt=null;
function nvMsg(t,c){var m=document.getElementById('lmsg');m.textContent=t;m.style.color=c||'#facc15'}
function nvLock(secs){var btn=document.getElementById('loginBtn'),left=Math.max(1,Math.round(secs||600));
 clearInterval(nvLockInt);
 function tick(){var mm=Math.floor(left/60),ss=left%60;
  nvMsg('❌ Too many wrong tries — locked. Try again in '+mm+':'+(ss<10?'0':'')+ss+'.','#f87171');
  btn.disabled=true;btn.textContent='🔒 LOCKED '+mm+':'+(ss<10?'0':'')+ss;
  if(left--<=0){clearInterval(nvLockInt);btn.disabled=false;btn.textContent='LOGIN';
   nvMsg('✅ Lock over — type the owner code and press LOGIN.','#4ade80')}}
 tick();nvLockInt=setInterval(tick,1000)}
async function nvLogin(){
 var btn=document.getElementById('loginBtn'),input=document.getElementById('tok'),code=input.value.trim();
 if(btn.disabled)return;
 if(!code){nvMsg('❌ Type the owner code first.','#f87171');input.focus();return}
 btn.disabled=true;btn.textContent='⏳ CHECKING…';
 nvMsg('⏳ Checking… (free server may take up to a minute to wake)');
 var ctl=('AbortController' in window)?new AbortController():null;
 var to=setTimeout(function(){if(ctl)ctl.abort()},65000);
 try{
  var r=await fetch('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},
   credentials:'same-origin',body:JSON.stringify({ownerCode:code}),signal:ctl?ctl.signal:undefined});
  clearTimeout(to);
  var txt=await r.text(),b={};try{b=JSON.parse(txt)}catch(e){}
  if(r.ok){
   var me=await fetch('/api/admin/me',{credentials:'same-origin'});
   if(!me.ok){nvMsg('❌ Code accepted (HTTP '+r.status+') but login cookie blocked (HTTP '+me.status+'). Allow cookies, press LOGIN again.','#f87171');
    btn.disabled=false;btn.textContent='LOGIN';return}
   nvMsg('✅ Logged in! Loading panel…','#4ade80');input.value='';
   btn.disabled=false;btn.textContent='LOGIN';
   try{if(typeof load==='function'){var okLoad=await load();if(!okLoad)location.reload()}else{location.reload()}}catch(e2){location.reload()}
   return}
  if(r.status===429){nvLock(b.retryAfter||600);return}
  nvMsg('❌ HTTP '+r.status+': '+(b.error||txt||'Login failed.')+
   (b.attemptsLeft!=null?' ('+b.attemptsLeft+' tries left before 10-min lock)':'')+
   ' Code stays in box — fix it, press LOGIN again.','#f87171');
  btn.disabled=false;btn.textContent='LOGIN';input.focus();input.select();
 }catch(e){clearTimeout(to);
  nvMsg('❌ Could not reach server ('+(e&&e.name?e.name:'network')+'). Wait a few seconds, press LOGIN again — code stays in box.','#f87171');
  btn.disabled=false;btn.textContent='LOGIN'}}
document.getElementById('tok').addEventListener('keydown',function(e){
 if(e.key==='Enter'){e.preventDefault();nvLogin()}});
</script>
<p class="small">Type the OWNER CODE (not your game username/password). Wrong code shows an error here — the box will not clear.</p>
<div id="dash" style="display:none">
<div id="result">✅ Logged in. Pick a tab below.</div>
<div class="tabs" id="tabs">
<button data-tab="home" class="on">🏠 HOME</button>
<button data-tab="money">💵 MY MONEY</button>
<button data-tab="unlock">🔓 UNLOCK</button>
<button data-tab="players">👥 PLAYERS</button>
<button data-tab="servers">🌐 SERVERS</button>
<button data-tab="codes">🎟️ CODES</button>
<button data-tab="mygame">🎮 MY GAME</button>
<button data-tab="commands">⌨️ COMMANDS</button>
<button data-tab="audit">🕘 AUDIT</button>
<button class="alt" onclick="load()">↻ Refresh</button>
<button class="alt" onclick="logout()">Logout</button>
</div>

<div class="sec on" id="sec-home">
<div class="grid" id="homeStats"></div>
<div class="box"><h3>📣 Announce to EVERYONE (solo too)</h3>
<input id="ann" placeholder="Announcement message" size="44" maxlength="140">
<button onclick="announceAll()">📣 ANNOUNCE</button>
<p class="small">Solo, room, homepage and driving players all see the big banner within seconds.</p></div>
<div class="box"><h3>👤 Cloud accounts</h3><div id="accounts" class="small">—</div>
<p class="small">Money / unlock / score / settings changes apply to the cloud account and appear in game on next login or sync. If that player is in game right now, tell them to go HOME or re-login to see it.</p></div>
</div>

<div class="sec" id="sec-money">
<h3>💵 My Money (cloud account)</h3>
<p class="small">Type their PLAYER ID (NV-XXXXXX) — usernames can repeat, IDs cannot. Tap an account on HOME to fill it. Applies to their cloud account and saves immediately.</p>
<label>PLAYER ID / USERNAME <input id="moneyUser" list="acctList" placeholder="NV-XXXXXX or eason5643"></label>
<button class="alt" onclick="lookup('moneyUser','moneyInfo')">🔎 LOOK UP</button>
<div id="moneyInfo" class="small"></div>
<label>AMOUNT ($) <input id="moneyAmt" type="text" inputmode="decimal" value="10000" placeholder="10000 or 100M or 1.5B"></label>
<button class="alt" onclick="setAmt(1000)">$1,000</button>
<button class="alt" onclick="setAmt(10000)">$10,000</button>
<button class="alt" onclick="setAmt(100000)">$100,000</button>
<button class="alt" onclick="setAmt(1000000)">$1,000,000</button><br>
<button class="good" onclick="money('add')">➕ ADD to their money</button>
<button class="danger" onclick="money('remove')">➖ TAKE AWAY</button>
<button onclick="money('set')">🎯 MAKE IT EXACTLY this</button>
</div>

<div class="sec" id="sec-unlock">
<h3>🔓 Unlock (cloud account)</h3>
<p class="small">Unlock for yourself or any player by username. Owner car + owner abilities only go to the owner account. Appears in game on next login/sync (online players in a room get it instantly too).</p>
<label>PLAYER ID / USERNAME <input id="unlockUser" list="acctList" placeholder="NV-XXXXXX or eason5643"></label>
<button class="alt" onclick="lookup('unlockUser','unlockInfo')">🔎 LOOK UP</button>
<div id="unlockInfo" class="small"></div>
<button onclick="unlockWhat('cars')">🏎️ UNLOCK ALL CARS</button>
<button onclick="unlockWhat('abilities')">🎡 UNLOCK ALL ABILITIES</button>
<button class="good" onclick="unlockWhat('all')">🔓 UNLOCK EVERYTHING</button>
<button class="alt" onclick="revokeWhat('revoke-unlock')">🔒 REVOKE UNLOCK EVERYTHING</button>
<button class="alt" onclick="revokeWhat('revoke-owner')">👑 REVOKE OWNER</button>
</div>

<div class="sec" id="sec-players">
<h3>👥 Players online (in rooms)</h3>
<input id="search" placeholder="Search player name / room / id" oninput="renderPlayers()">
<table><thead><tr><th>Room</th><th>Player</th><th>Car</th><th>Position</th><th>Actions</th></tr></thead>
<tbody id="players"></tbody></table>
<div class="box"><h3>🎁 Gift / score / role by PLAYER ID (works offline too)</h3>
<label>PLAYER ID / USERNAME <input id="giftUser" list="acctList" placeholder="NV-XXXXXX"></label>
<label>$ <input id="giftAmt" type="number" value="5000" min="1" style="width:110px"></label>
<button class="good" onclick="giftCash()">💵 GIFT CASH</button>
<label>CAR <select id="giftCarSel"></select></label>
<button class="good" onclick="giftCar()">🏎️ GIFT CAR</button><br>
<label>SCORE <input id="giftScore" type="number" value="50000" style="width:130px"></label>
<button onclick="setScoreUser('set')">🎯 SET SCORE</button>
<button onclick="setScoreUser('add')">➕ ADD SCORE</button>
<label>ROLE <select id="roleSel"><option value="devmod">🛡️ DEV MOD</option><option value="announcer">📣 ANNOUNCER</option><option value="none">✕ NONE</option></select></label>
<button onclick="setRoleUser()">SET ROLE</button>
<p class="small">🛡️ DEV MOD = announce, kick, gift cash/car, wanted, teleport self, settings, spawn, debug. 📣 ANNOUNCER = announcements only. Neither can ban, make codes, assign roles, or touch owner stuff.</p>
<div id="rolesList" class="small"></div></div>
</div>

<div class="sec" id="sec-servers">
<h3>🌐 Servers / rooms</h3>
<div id="servers">—</div>
<p class="small">Own-server rooms only; public relay rooms are not trackable. Join info = the room code (join in game with 🌐 MULTIPLAYER → JOIN).</p>
</div>

<div class="sec" id="sec-codes">
<h3>🎟️ Code generator</h3>
<div class="box">
<label>KIND <select id="codeKind"><option value="global">🌍 GLOBAL signed (any device, offline, after updates)</option><option value="server">🖥️ SERVER code (online redeem only)</option></select></label><br>
<label>CODE / LABEL <input id="codeName" placeholder="custom name or blank = random"></label>
<button class="alt" onclick="randName()">🎲 RANDOM</button><br>
<label>REWARD <select id="codeType" onchange="codeTypeUi()"><option value="cash">💵 Cash</option><option value="car">🏎️ Car</option></select></label>
<span id="codeAmtWrap"><label>AMOUNT ($) <input id="codeAmt" type="number" value="5000" min="1" style="width:120px"></label></span>
<span id="codeCarWrap" style="display:none"><label>CAR <select id="codeCarSel"></select></label></span><br>
<label>MAX REDEMPTIONS <input id="codeMax" type="number" value="100" min="1" style="width:110px"></label>
<label>EXPIRES IN DAYS (0 = permanent) <input id="codeDays" type="number" value="0" min="0" style="width:90px"></label><br>
<label id="codeOwnerWrap">OWNER CODE (only to sign a GLOBAL code — never stored) <input id="codeOwner" type="password" placeholder="owner code"></label><br>
<button class="good" onclick="codeCreate()">🎟️ CREATE CODE</button>
<div id="newCode" style="margin-top:10px"></div>
<p class="small">Admin Only / owner cars can never be put in a code. One redemption per player. Server codes are stored hashed (the text is shown once here — copy it now).</p>
</div>
<h3>🎟️ All codes</h3><div id="codesList">—</div>
</div>

<div class="sec" id="sec-mygame">
<h3>🎮 My Game (cloud account settings)</h3>
<label>PLAYER ID / USERNAME <input id="gameUser" list="acctList" placeholder="NV-XXXXXX or eason5643"></label>
<button class="alt" onclick="lookup('gameUser','gameInfo')">🔎 LOOK UP</button>
<div id="gameInfo" class="small"></div>
<div class="box"><h3>⭐ Score + ❤️ heal + ⭐ wanted</h3>
<label>SCORE <input id="gameScore" type="number" value="50000" style="width:130px"></label>
<button onclick="myScore('set')">🎯 SET EXACTLY</button>
<button onclick="myScore('add')">➕ ADD</button>
<button class="good" onclick="myHeal()">❤️ HEAL (online player)</button>
<label>STARS <select id="gameStars"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option></select></label>
<button onclick="myWanted()">⭐ SET STARS (online)</button>
<p class="small">Score saves to the cloud account. Heal/wanted reach the player if they are online in a room right now.</p></div>
<div class="box"><h3>⚙️ Settings (saved to cloud account)</h3>
<label><input type="checkbox" id="setTraffic" checked> 🚗 Traffic</label>
<label><input type="checkbox" id="setPolice" checked> 🚔 Police</label>
<label><input type="checkbox" id="setShake" checked> 📳 Screen shake</label>
<label>MODE <select id="setMode"><option value="chase">🚔 Police Chase</option><option value="free">🕊️ Free Roam</option></select></label>
<button onclick="mySettings()">💾 SAVE SETTINGS</button></div>
<div class="box"><h3>🔥 Upgrade ALL vehicles (nitro to max)</h3>
<p class="small">Uses the PLAYER ID above. Upgrades nitro cooldown to MAX for every vehicle that account owns — total cost shown first, confirm, Custom Cash deducted once. Unowned vehicles are never touched; if they cannot afford the total, nothing is charged or half-upgraded. Applies to the cloud account (live too if online in a room).</p>
<button class="good" onclick="upgradeAll()">🔥 UPGRADE ALL VEHICLES</button>
<div id="upgradeAllInfo" class="small">Look up the player ID first to see vehicle count + total cost.</div></div>
<div class="box"><h3>🔥 Nitro cooldown rules (roles)</h3>
<p class="small">Normal players: 5.0s cooldown, upgradeable per car. Owner never has a cooldown unless set in game.</p>
<label>DEV MOD <select id="nitroDev"><option value="0">no cooldown</option><option value="normal">normal 5s</option></select></label>
<label>ANNOUNCER <select id="nitroAnn"><option value="normal">normal 5s</option><option value="0">no cooldown</option></select></label>
<button onclick="nitroRules()">💾 SAVE ROLE RULES</button></div>
</div>

<div class="sec" id="sec-commands">
<h3>⌨️ Commands</h3>
<input id="cmd" placeholder="/help — try /announce hello, /gift NAME 5000, /kick NAME" style="width:min(640px,92%)">
<button onclick="runCmd()">▶ RUN</button>
<button class="alt" onclick="document.getElementById('cmd').value='/help';runCmd()">/help</button>
<p class="small">Quick:
<button class="alt" onclick="quick('/servers')">🌐 Servers</button>
<button class="alt" onclick="quick('/players')">👥 Players</button>
<button class="alt" onclick="quick('/codes')">🎟️ Codes</button></p>
<h3>🕘 Command history</h3><pre id="history">No commands yet this session.</pre>
</div>

<div class="sec" id="sec-audit">
<h3>🕘 Audit log (every admin action)</h3><pre id="audit">—</pre>
</div>

<datalist id="acctList"></datalist>
</div></div>
<script>
let DATA=null,HISTORY=[];
async function j(u,o){o=Object.assign({credentials:'same-origin'},o||{});const r=await fetch(u,o);return{ok:r.ok,s:r.status,b:await r.json().catch(()=>({}))}}
function fmtBig(n){n=+n||0;var neg=n<0,a=Math.abs(n);if(a<1e8)return (neg?'-':'')+Math.round(a).toLocaleString('en-US');var S=['','K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','Dc'];var t=Math.floor(Math.log10(a)/3);if(t>=S.length)t=S.length-1;var v=a/Math.pow(10,t*3);var s=v>=100?String(Math.round(v)):v>=10?v.toFixed(1):v.toFixed(2);s=s.replace(/\\.0+$/,'').replace(/(\\.\\d)0$/,'$1');return (neg?'-':'')+s+S[t]}
function parseBigClient(v){if(typeof v==='number')return isFinite(v)?v:0;var m=String(v||'').replace(/[$,\\s]/g,'').match(/^(-?\\d+(?:\\.\\d+)?)([a-zA-Z]{0,2})$/);if(!m)return 0;var mult={k:1e3,m:1e6,b:1e9,t:1e12,qa:1e15,qi:1e18,sx:1e21,sp:1e24,oc:1e27,no:1e30,dc:1e33}[m[2].toLowerCase()];if(m[2]&&!mult)return 0;return parseFloat(m[1])*(mult||1)}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function show(ok,text){const el=document.getElementById('result');el.className=ok?'ok':'err';el.textContent=(ok?'✅ ':'❌ ')+text}
async function panel(action,body){
 const r=await j('/api/admin/panel',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(Object.assign({action:action},body||{}))});
 return r}
async function act(action,body,skipLoad){
 const r=await panel(action,body);
 show(r.ok,r.b.message||r.b.error||(r.ok?'Done':'failed'));
 if(r.ok&&!skipLoad)load();
 return r}
async function logout(){await j('/api/admin/logout',{method:'POST'});location.reload()}
document.addEventListener('click',e=>{ /* Stage490 dynamic rows: data-* + delegation, no inline handlers with player data */
 const b=e.target.closest('button[data-pact],button[data-announce],button[data-code-act]');if(!b)return;
 const d=b.dataset;
 if(d.announce!==undefined&&d.announce!==''){serverAnnounce(d.announce);return}
 if(d.codeAct){if(d.codeAct==='update')codeUpdate(d.kind,d.cid);
  else if(d.codeAct==='toggle')codeToggle(d.kind,d.cid,d.disabled==='1',d.label);
  else if(d.codeAct==='delete')codeDelete(d.kind,d.cid,d.label);return}
 if(d.pact){const extra={name:d.name||'',playerId:d.plid||null};
  if(d.amount)extra.amount=+d.amount;if(d.car)extra.car=+d.car;if(d.place)extra.place=d.place;
  playerAct(d.pact,d.room,d.pid,extra)}});
document.getElementById('tabs').addEventListener('click',e=>{
 const b=e.target.closest('button[data-tab]');if(!b)return;
 document.querySelectorAll('#tabs button[data-tab]').forEach(x=>x.classList.toggle('on',x===b));
 document.querySelectorAll('.sec').forEach(x=>x.classList.toggle('on',x.id==='sec-'+b.dataset.tab))});
function setAmt(n){document.getElementById('moneyAmt').value=n}
async function lookup(inputId,infoId){
 const user=document.getElementById(inputId).value.trim();
 if(!user){show(false,'Type a player ID (NV-XXXXXX) first.');return}
 const r=await panel('account',{user:user});
 const el=document.getElementById(infoId);
 if(!r.ok){el.textContent='';show(false,r.b.error||'not found');return}
 const a=r.b.account;
 el.innerHTML='👤 <b>'+esc(a.user)+'</b> <b>'+esc(a.id||'')+'</b> · 💵 $'+fmtBig(a.cash)+' · 🏎️ '+a.cars+'/132 cars · 🎡 '+
  a.abilities+'/28 abilities · ⭐ best '+fmtBig(a.bestScore)+
  (a.owner?' · 👑 OWNER':'')+(a.role?' · role: '+esc(a.role):'')+
  (a.nitro?' · 🔥 nitro: '+a.nitro.need+'/'+a.nitro.owned+' owned not maxed, $'+fmtBig(a.nitro.cost)+' to max all':'')+
  ' · settings: traffic '+(a.settings.traffic?'ON':'OFF')+', police '+(a.settings.police?'ON':'OFF')+
  ', shake '+(a.settings.shake?'ON':'OFF')+', mode '+esc(a.settings.mode);
 if(infoId==='gameInfo'){
  document.getElementById('setTraffic').checked=a.settings.traffic;
  document.getElementById('setPolice').checked=a.settings.police;
  document.getElementById('setShake').checked=a.settings.shake;
  document.getElementById('setMode').value=a.settings.mode}
 show(true,'Found '+a.user+' ('+(a.id||'')+')')}
async function money(mode){
 const user=document.getElementById('moneyUser').value.trim();
 const amount=document.getElementById('moneyAmt').value;
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 const lk=await panel('account',{user:user});
 if(!lk.ok)return show(false,lk.b.error||'not found');
 const a=lk.b.account,amt=Math.abs(Math.round(parseBigClient(amount)));
 if(mode!=='set'&&!(amt>0))return show(false,'Type an amount first — example: 1000000000 or 1B or $1,000,000');
 const after=mode==='add'?a.cash+amt:mode==='remove'?Math.max(0,a.cash-amt):amt;
 const verb=mode==='add'?'Add $'+fmtBig(amt)+' to ':mode==='remove'?'Take away $'+fmtBig(amt)+' from ':'Set ';
 const what=mode==='set'?' cash to $'+fmtBig(amt):' cash';
 if(!confirm(verb+a.user+' ('+(a.id||user)+')'+what+'?\\nCash: $'+fmtBig(a.cash)+' → $'+fmtBig(after)))return;
 const r=await act('money',{user:a.id||user,mode:mode,amount:amt});
 if(r.ok)lookup('moneyUser','moneyInfo')}
async function unlockWhat(what){
 const user=document.getElementById('unlockUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 const lk=await panel('account',{user:user});
 if(!lk.ok)return show(false,lk.b.error||'not found');
 const a=lk.b.account;
 const label=what==='cars'?'ALL cars':what==='abilities'?'ALL abilities':'EVERYTHING possible (cars+abilities+characters+weapons+titles+achievements+Battle Pass+quests+secrets+Christmas+profile, owner-only only for owner, auto-upgrades future updates)';
 if(!confirm('Unlock '+label+' for '+a.user+' ('+(a.id||user)+')?\\nNow: '+a.cars+'/132 cars · '+a.abilities+'/28 abilities · '+(a.weapons||0)+'/7 weapons · '+(a.characters||0)+'/15 characters'))return;
 const r=await act('unlock',{user:a.id||user,what:what});
 if(r.ok)lookup('unlockUser','unlockInfo')}
async function revokeWhat(action){
 const user=document.getElementById('unlockUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 const lk=await panel('account',{user:user});
 if(!lk.ok)return show(false,lk.b.error||'not found');
 const a=lk.b.account;
 if(!confirm((action==='revoke-owner'?'Revoke OWNER':'Revoke Unlock Everything')+' for '+a.user+' ('+(a.id||user)+')?'))return;
 const r=await act(action,{user:a.id||user});
 if(r.ok)lookup('unlockUser','unlockInfo')}
async function announceAll(){
 const message=document.getElementById('ann').value.trim();
 if(!message)return show(false,'Type an announcement first.');
 await act('announce',{message:message});
 document.getElementById('ann').value=''}
function giftCash(){const user=document.getElementById('giftUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 const amt=parseBigClient(document.getElementById('giftAmt').value);
 if(!(amt>0))return show(false,'Type an amount above $0 (like 5000, 100M or 1.5B).');
 if(!confirm('Gift $'+amt.toLocaleString('en-US')+' to '+user+'?'))return;
 act('money',{user:user,mode:'add',amount:amt})}
function giftCar(){const user=document.getElementById('giftUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 act('giftcar-user',{user:user,car:+document.getElementById('giftCarSel').value})}
function setScoreUser(mode){const user=document.getElementById('giftUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 act('score-user',{user:user,mode:mode,amount:parseBigClient(document.getElementById('giftScore').value)})}
function setRoleUser(){const user=document.getElementById('giftUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 act('role',{user:user,role:document.getElementById('roleSel').value})}
function myScore(mode){const user=document.getElementById('gameUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 act('score-user',{user:user,mode:mode,amount:parseBigClient(document.getElementById('gameScore').value)})}
function myHeal(){const user=document.getElementById('gameUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 act('heal-user',{user:user})}
function myWanted(){const user=document.getElementById('gameUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 act('wanted-user',{user:user,stars:+document.getElementById('gameStars').value})}
function mySettings(){const user=document.getElementById('gameUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 act('settings-user',{user:user,settings:{
  traffic:document.getElementById('setTraffic').checked,
  police:document.getElementById('setPolice').checked,
  shake:document.getElementById('setShake').checked,
  mode:document.getElementById('setMode').value}})}
async function upgradeAll(){
 const user=document.getElementById('gameUser').value.trim();
 if(!user)return show(false,'Type a player ID (NV-XXXXXX) first.');
 const r=await panel('account',{user:user});
 if(!r.ok)return show(false,r.b.error||'not found');
 const a=r.b.account,p=a.nitro||{owned:0,need:0,levels:0,cost:0};
 const info=document.getElementById('upgradeAllInfo');
 if(!p.need){info.textContent='⭐ All '+p.owned+' owned vehicles of '+a.user+' already max nitro.';
  return show(true,info.textContent)}
 if(a.cash<p.cost){info.textContent='❌ '+a.user+' needs $'+fmtBig(p.cost-a.cash)+
  ' more Custom Cash to max '+p.need+' vehicles ($'+fmtBig(p.cost)+' total, has $'+fmtBig(a.cash)+'). Nothing charged.';
  return show(false,info.textContent)}
 if(!confirm('Upgrade ALL '+p.need+' owned vehicles of '+a.user+' ('+(a.id||user)+') to max nitro?\\n'+
  p.levels+' levels total · cost $'+fmtBig(p.cost)+' Custom Cash (deducted once)\\n'+
  'Cash: $'+fmtBig(a.cash)+' → $'+fmtBig(a.cash-p.cost)))return;
 const out=await act('upgrade-all',{user:user});
 if(out.ok){info.textContent=out.b.message||'Done.';lookup('gameUser','gameInfo')}}
function nitroRules(){act('nitro-rules',{devmod:document.getElementById('nitroDev').value,
 announcer:document.getElementById('nitroAnn').value})}
function playerAct(action,room,id,extra){
 const who=((extra&&extra.name)||'this player')+((extra&&extra.playerId)?' ('+extra.playerId+')':'');
 if(action==='ban'&&!confirm('Ban '+who+' from room '+room+' forever?'))return;
 if(action==='kick'&&!confirm('Kick '+who+' from room '+room+'?'))return;
 act('player',Object.assign({do:action,room:room,id:id},extra||{}))}
function renderPlayers(){
 const q=document.getElementById('search').value.toLowerCase();
 const rows=(DATA?DATA.players:[]).filter(p=>!q||(p.name+' '+p.room+' '+p.id).toLowerCase().includes(q));
 document.getElementById('players').innerHTML=rows.map(p=>{
  const b=(label,action,extra)=>'<button class="alt" data-pact="'+esc(action)+'" data-room="'+esc(p.room)+'" data-pid="'+esc(p.id)+'" data-name="'+esc(p.name)+'" data-plid="'+esc(p.playerId||'')+'"'+
   (extra&&extra.amount?' data-amount="'+(+extra.amount)+'"':'')+(extra&&extra.car?' data-car="'+(+extra.car)+'"':'')+(extra&&extra.place?' data-place="'+esc(extra.place)+'"':'')+'>'+label+'</button>'; /* Stage490 */
  return '<tr><td>'+esc(p.room)+'</td><td>'+esc(p.name)+' <span class="small">'+esc(p.playerId||p.id)+'</span></td><td>#'+p.car+'</td><td>'+
   Math.round(p.x)+', '+Math.round(p.y)+'</td><td>'+
   b('+$10k','grant',{amount:10000})+b('🏎️ Car','giftcar',{car:24})+b('⭐★1','clear')+
   b('❤️ Heal','heal')+b('🔓 Unlock','unlock')+b('🌀 TP downtown','tp',{place:'downtown'})+
   b('👢 Kick','kick')+b('🚫 Ban','ban')+
   '</td></tr>'}).join('')||'<tr><td colspan="5">No players online in rooms. Solo players still get announcements; gift/score/role by username below works offline.</td></tr>'}
function renderServers(){
 document.getElementById('servers').innerHTML=(DATA.servers||[]).map(sv=>
  '<div class="box">🌐 <b>'+esc(sv.room)+'</b> · '+sv.players+' player(s) · host '+esc(sv.host||'?')+
  ' · created '+new Date(sv.created).toLocaleTimeString()+' · last active '+new Date(sv.lastActive).toLocaleTimeString()+
  '<br><span class="small">Join info: in game 🌐 MULTIPLAYER → JOIN → code <b>'+esc(sv.room)+'</b></span><br>'+
  '<input id="ann-'+esc(sv.room)+'" placeholder="Announce to this room only" size="34">'+
  '<button data-announce="'+esc(sv.room)+'">📣 ANNOUNCE ROOM</button>'+
  (sv.playerList||[]).map(p=>' <button class="alt" data-pact="kick" data-room="'+esc(sv.room)+'" data-pid="'+esc(p.id)+'" data-name="'+esc(p.name)+'" data-plid="'+esc(p.playerId||'')+'">👢 Kick '+esc(p.name)+'</button>').join('')+ /* Stage490 */
  '</div>').join('')||'<p class="small">No active rooms (solo players still get announcements).</p>'}
function serverAnnounce(room){
 const message=document.getElementById('ann-'+room).value.trim();
 if(!message)return show(false,'Type a message first.');
 act('announce',{message:message,room:room})}
function codeTypeUi(){const car=document.getElementById('codeType').value==='car';
 document.getElementById('codeAmtWrap').style.display=car?'none':'';
 document.getElementById('codeCarWrap').style.display=car?'':'none'}
function randName(){const A='ABCDEFGHJKMNPQRSTUVWXYZ23456789';let c='';
 const rb=new Uint8Array(10);crypto.getRandomValues(rb); /* Stage325 code names are bearer secrets: CSPRNG, not Math.random */
 for(let i=0;i<10;i++)c+=A[rb[i]%A.length];
 document.getElementById('codeName').value=c}
async function codeCreate(){
 const kind=document.getElementById('codeKind').value;
 const r=await panel('code-create',{kind:kind,
  name:document.getElementById('codeName').value.trim(),
  type:document.getElementById('codeType').value,
  amount:parseBigClient(document.getElementById('codeAmt').value),
  car:+document.getElementById('codeCarSel').value,
  max:+document.getElementById('codeMax').value||1,
  days:+document.getElementById('codeDays').value||0,
  ownerCode:document.getElementById('codeOwner').value});
 document.getElementById('codeOwner').value='';
 if(!r.ok)return show(false,r.b.error||'failed');
 show(true,r.b.message);
 document.getElementById('newCode').innerHTML='<div class="box">🎟️ Your code (copy it now):<br>'+
  '<code style="font-size:17px;word-break:break-all" id="theCode">'+esc(r.b.code)+'</code><br>'+
  '<button class="good" onclick="copyCode()">📋 COPY CODE</button></div>';
 load()}
function copyCode(){const t=document.getElementById('theCode').textContent;
 if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>show(true,'Copied!'));
 else show(true,'Select and copy: '+t)}
function codeUpdate(kind,id){
 const maxEl=document.getElementById('max-'+kind+'-'+id);
 const daysEl=document.getElementById('days-'+kind+'-'+id);
 act('code-update',{kind:kind,id:id,
  max:maxEl?+maxEl.value:undefined,days:daysEl?+daysEl.value:undefined})}
function codeToggle(kind,id,disabled,label){
 if(disabled&&!confirm('Disable code '+(label||id)+'? Players will not be able to redeem it.'))return;
 act('code-update',{kind:kind,id:id,disabled:disabled})}
function codeDelete(kind,id,label){
 if(!confirm('Delete/revoke code '+(label||id)+' forever?'))return;
 act('code-delete',{kind:kind,id:id})}
function renderCodes(){
 const row=c=>{
  const kind=c.global?'global':'server';
  const reward=c.type==='car'?'🏎️ car #'+c.car:'💵 $'+fmtBig(+c.amount||0);
  const status=c.disabled?'🚫 DISABLED':(c.expiresAt&&c.expiresAt<Date.now()?'⌛ EXPIRED':(c.used>=c.max?'✅ MAXED':'🟢 ACTIVE'));
  return '<tr><td>'+(c.global?'🌍 ':'🖥️ ')+esc(c.label||'(server code — text shown once at create)')+
   '<br><span class="small">'+esc(String(c.id).slice(0,12))+'…</span></td><td>'+reward+'</td><td>'+c.used+' / '+c.max+'</td><td>'+
   (c.expiresAt?new Date(c.expiresAt).toLocaleDateString():'permanent')+'</td><td>'+status+'</td><td>'+
   '<label>max <input id="max-'+kind+'-'+c.id+'" type="number" value="'+c.max+'" style="width:80px"></label>'+
   '<label>days <input id="days-'+kind+'-'+c.id+'" type="number" value="0" style="width:70px"></label>'+
   '<button class="alt" data-code-act="update" data-kind="'+kind+'" data-cid="'+esc(c.id)+'">💾 SAVE</button>'+
   (c.disabled?'<button class="good" data-code-act="toggle" data-kind="'+kind+'" data-cid="'+esc(c.id)+'" data-disabled="0" data-label="'+esc(c.label||c.id)+'">▶ ENABLE</button>'
              :'<button class="alt" data-code-act="toggle" data-kind="'+kind+'" data-cid="'+esc(c.id)+'" data-disabled="1" data-label="'+esc(c.label||c.id)+'">⏸ DISABLE</button>')+
   '<button class="danger" data-code-act="delete" data-kind="'+kind+'" data-cid="'+esc(c.id)+'" data-label="'+esc(c.label||c.id)+'">🗑 DELETE</button>'+ /* Stage490 */
   '</td></tr>'};
 const all=[...(DATA.codes.global||[]),...(DATA.codes.server||[])];
 document.getElementById('codesList').innerHTML=all.length?
  '<table><thead><tr><th>Code</th><th>Reward</th><th>Used</th><th>Expires</th><th>Status</th><th>Edit</th></tr></thead><tbody>'+
  all.map(row).join('')+'</tbody></table><p class="small">Edit: change max and/or days (days = expires that many days from now, 0 = keep current expiry), then SAVE.</p>'
  :'<p class="small">No codes yet — create one above.</p>'}
async function runCmd(){const input=document.getElementById('cmd');const command=input.value.trim();
 if(!command)return;
 const r=await j('/api/admin/command',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({command:command})});
 const text=r.b.message||r.b.error||'failed';
 show(r.ok,text);
 HISTORY.unshift(new Date().toLocaleTimeString()+'  '+command+'  →  '+(r.ok?'✅ ':'❌ ')+text);
 document.getElementById('history').textContent=HISTORY.slice(0,30).join('\\n');
 if(r.ok)input.value='';load()}
function quick(c){document.getElementById('cmd').value=c;runCmd()}
document.getElementById('cmd').addEventListener('keydown',e=>{if(e.key==='Enter')runCmd()});
let _loadBusy=false;
async function load(){
 if(_loadBusy)return false;_loadBusy=true; /* Stage337 no overlapping refresh renders */
 try{
 const r=await panel('data',{});
 if(!r.ok)return false;
 const _ae=document.activeElement,_aid=_ae&&_ae.id,_aval=_aid?_ae.value:null; /* Stage337 keep typed edits across refresh */
 DATA=r.b;
 document.getElementById('nvLoginBox').style.display='none';
 document.getElementById('dash').style.display='block';
 const s=DATA.stats;
 document.getElementById('homeStats').innerHTML=
  [['🌐 ROOMS',s.rooms],['👥 PLAYERS ONLINE',s.players],['👤 CLOUD ACCOUNTS',s.cloudUsers],
   ['🚫 BANS',s.bans],['🎟️ CODES',s.codes],['🛡️ ROLES',s.roles],
   ['💾 STORAGE',s.storage],['⏱ UPTIME',Math.round(s.uptime/60)+' min']]
  .map(x=>'<div class="stat"><small>'+x[0]+'</small><b>'+esc(x[1])+'</b></div>').join('');
 document.getElementById('accounts').innerHTML=((DATA.accountsTotal>(DATA.accounts||[]).length)?'<div class="small">Showing top '+(DATA.accounts||[]).length+' of '+DATA.accountsTotal+' accounts by score — use lookup for the rest.</div>':'')+(DATA.accounts||[]).map(a=> /* Stage519 */
  '<button class="alt" data-acct="'+esc(a.id||a.user)+'" style="margin:3px 4px 3px 0">👤 '+esc(a.user)+' · '+esc(a.id||'')+'</button> 💵 $'+fmtBig(a.cash)+' · 🏎️ '+a.cars+'/132 · 🎡 '+a.abilities+'/28 · 🔫 '+(a.weapons||0)+'/7 · ⭐ '+fmtBig(a.bestScore)+
  (a.owner?' · 👑':'')+(a.role?' · '+esc(a.role):'')).join('<br>')||
  'No cloud accounts yet — open the game and LOGIN with username + password once (game pass alone does not create one), then Refresh here.';
 document.querySelectorAll('[data-acct]').forEach(btn=>btn.onclick=()=>{
  const u=btn.getAttribute('data-acct');
  ['moneyUser','unlockUser','gameUser','giftUser'].forEach(id=>{
   const el=document.getElementById(id);if(el)el.value=u});
  show(true,'Picked '+u+' — player ID filled in Money / Unlock / My Game / Gift boxes.')});
 document.getElementById('acctList').innerHTML=(DATA.accounts||[]).map(a=>'<option value="'+esc(a.id||a.user)+'" label="'+esc(a.user)+'">').join('');
 document.getElementById('rolesList').textContent='Roles: '+
  ((DATA.roles||[]).map(x=>x.user+' ('+(x.id||'')+') = '+x.role).join(', ')||'none');
 if(DATA.nitroRules){
  document.getElementById('nitroDev').value=String(DATA.nitroRules.devmod);
  document.getElementById('nitroAnn').value=String(DATA.nitroRules.announcer)}
 const carOpts=(DATA.carTiers||[]).map((t,i)=>(t==='ADMIN ONLY'||t==='OWNER ONLY'||t==='LIMITED')?'':
  '<option value="'+i+'">#'+i+' · '+t+'</option>').join('');
 if(!document.getElementById('giftCarSel').options.length){
  document.getElementById('giftCarSel').innerHTML=carOpts;
  document.getElementById('codeCarSel').innerHTML=carOpts}
 renderPlayers();renderServers();renderCodes();
 if(_aid&&_aval!==null){const _el=document.getElementById(_aid);
  if(_el&&_el.value!==_aval){_el.value=_aval;try{_el.focus()}catch(e){}}}
 document.getElementById('audit').textContent=(DATA.audit||[]).map(a=>
  a.t+' '+a.action+' '+JSON.stringify(a.detail)).join('\\n')||'No actions yet.';
 return true}catch(e){return false}finally{_loadBusy=false}}
load();setInterval(()=>{if(DATA&&!document.hidden)load()},5000); // Stage83 admin list live (new signups appear in seconds)
</script></body></html>
`;


/* ---------- Stage38 RNG: server-controlled rolls ----------
   The server decides every online roll with crypto RNG from the TRUE
   per-roll table below (sums to 100). No pity, no hidden boosts, no
   renormalization: claiming to own more cars can never raise a tier's
   odds — a rolled tier with no unowned cars pays a cash prize instead.
   ADMIN ONLY is 0%: never obtainable through RNG. rollId idempotency:
   a retried request returns the stored result, never a second grant.
   Note: accounts/cash live in the browser save, so the server controls
   the OUTCOME; it cannot see or debit the wallet. */
const RNG_TABLE = [["CASH",40],["CHARACTER",15],["COMMON",22],["RARE",11],["EPIC",6],["LEGENDARY",3],
  ["MYTHIC",1.5],["GODLY",0.8],["CELESTIAL",0.35],["VOID",0.2],["OMEGA",0.08],
  ["SECRET",0.04],["GLITCH",0.02],["EXE",0.01],["LIMITED",0],["ADMIN ONLY",0]];
const CAR_TIERS = ["GODLY", "GODLY", "GODLY", "CELESTIAL", "VOID", "CELESTIAL", "CELESTIAL", "VOID", "VOID", "OMEGA", "OMEGA", "OMEGA", "SECRET", "SECRET", "SECRET", "GLITCH", "GLITCH", "GLITCH", "EXE", "EXE", "EXE", "ADMIN ONLY", "ADMIN ONLY", "ADMIN ONLY", "COMMON", "COMMON", "COMMON", "COMMON", "COMMON", "RARE", "RARE", "RARE", "RARE", "RARE", "EPIC", "EPIC", "EPIC", "EPIC", "EPIC", "LEGENDARY", "LEGENDARY", "LEGENDARY", "LEGENDARY", "LEGENDARY", "MYTHIC", "MYTHIC", "MYTHIC", "MYTHIC", "COMMON", "COMMON", "COMMON", "COMMON", "COMMON", "RARE", "RARE", "RARE", "RARE", "EPIC", "EPIC", "EPIC", "EPIC", "EPIC", "LEGENDARY", "LEGENDARY", "LEGENDARY", "LEGENDARY", "MYTHIC", "MYTHIC", "MYTHIC", "MYTHIC", "GODLY", "GODLY", "GODLY", "GODLY", "GODLY", "CELESTIAL", "CELESTIAL", "CELESTIAL", "CELESTIAL", "VOID", "VOID", "VOID", "VOID", "VOID", "OMEGA", "OMEGA", "OMEGA", "OMEGA", "SECRET", "SECRET", "SECRET", "SECRET", "GLITCH", "GLITCH", "GLITCH", "GLITCH", "GLITCH", "EXE", "EXE", "EXE", "EXE", "ADMIN ONLY", "ADMIN ONLY", "ADMIN ONLY", "COMMON", "COMMON", "RARE", "RARE", "EPIC", "EPIC", "LEGENDARY", "LEGENDARY", "MYTHIC", "MYTHIC", "GODLY", "GODLY", "CELESTIAL", "CELESTIAL", "VOID", "VOID", "OMEGA", "OMEGA", "SECRET", "SECRET", "GLITCH", "GLITCH", "EXE", "EXE", "ADMIN ONLY", "ADMIN ONLY", "ADMIN ONLY", "LIMITED"];
const giftableCar = (car) => Number.isInteger(car) && car >= 0 && car <= 129 && CAR_TIERS[car] !== "ADMIN ONLY" && CAR_TIERS[car] !== "LIMITED"; // Stage420 one rule for every gift/code path
const rngResults = new Map();   // rollId -> result (idempotency, bounded)
const rngRate = new Map();      // ip -> {n, until}
function rngPrize() { const r = crypto.randomInt(0, 10000) / 100;
  return r < 50 ? 100 : r < 80 ? 250 : r < 95 ? 500 : r < 99 ? 1000 : 2500; }
const CHAR_TIERS = ["COMMON","COMMON","COMMON","RARE","RARE","RARE","EPIC","EPIC","EPIC",
  "LEGENDARY","LEGENDARY","MYTHIC","MYTHIC","LIMITED","ADMIN ONLY"];
const CHAR_TIER_ODDS = [["COMMON",48],["RARE",28],["EPIC",15],["LEGENDARY",6.5],
  ["MYTHIC",2.5],["LIMITED",0],["ADMIN ONLY",0]]; // LIMITED Santa event-only, ADMIN owner-only
function rngRoll(owned, ownedChars) {
  let roll = crypto.randomInt(0, 1000000) / 10000, tier = "EXE"; // 0..99.9999
  for (const [t, w] of RNG_TABLE) { if (roll < w) { tier = t; break; } roll -= w; }
  if (tier === "CASH") return { outcome: "cash", tier, cash: rngPrize() };
  if (tier === "CHARACTER") {
    let r2 = crypto.randomInt(0, 1000000) / 10000, ct = "MYTHIC";
    for (const [t, w] of CHAR_TIER_ODDS) { if (r2 < w) { ct = t; break; } r2 -= w; }
    const pool = CHAR_TIERS.map((t, i) => i)
      .filter((i) => CHAR_TIERS[i] === ct && !(ownedChars || new Set()).has(i));
    if (!pool.length) return { outcome: "cash", tier: ct, cash: rngPrize(), converted: true, characterTier: ct };
    return { outcome: "character", tier: ct, character: pool[crypto.randomInt(0, pool.length)] };
  }
  const pool = CAR_TIERS.map((t, i) => i).filter((i) => CAR_TIERS[i] === tier && !owned.has(i));
  if (!pool.length) return { outcome: "cash", tier, cash: rngPrize(), converted: true };
  return { outcome: "car", tier, car: pool[crypto.randomInt(0, pool.length)] };
}

/* ---------- Stage39 Ability Wheel: server-controlled spins ----------
   Same fix as the Stage38 car RNG. The old wheel renormalized over
   UNOWNED abilities, so rare odds secretly inflated as you collected
   (own all but SECRET = 100% SECRET). Now TRUE per-spin odds from the
   full table below (sums to 100), crypto RNG, no pity, no boosts, no
   renormalization: a rolled tier already complete pays a cash prize.
   spinId idempotency: a retried request returns the stored result. */
/* Stage45: 27 abilities total. The wheel holds 24 (incl. 2 EXE event-only);
   the 3 ADMIN ONLY OP abilities (Owner Wrath, God Mode, Admin Black Hole)
   are NOT here and can never drop. EXE drops only during an EXE event
   (Dec 18-31 + Oct 25-31 Los Angeles dates) at 0.1% taken from COMMON;
   outside the event EXE is exactly 0%. */
const WHEEL_TABLE_BASE = [["COMMON",42],["RARE",25],["EPIC",15.2],["LEGENDARY",8],
  ["MYTHIC",5],["GODLY",2.6],["CELESTIAL",0.9],["VOID",0.8],["OMEGA",0.35],["SECRET",0.15]];
let _exeCache = { at: 0, val: false };
function exeEventActive(d) {
  if (!d && Date.now() - _exeCache.at < 60000) return _exeCache.val;
  try {
    const parts = new Intl.DateTimeFormat("en-US",
      { timeZone: "America/Los_Angeles", month: "numeric", day: "numeric" })
      .formatToParts(d || new Date());
    const mo = +parts.find((x) => x.type === "month").value;
    const da = +parts.find((x) => x.type === "day").value;
    const val = (mo === 12 && da >= 18) || (mo === 10 && da >= 25);
    if (!d) _exeCache = { at: Date.now(), val };
    return val;
  } catch (e) { return false; }
}
function xmasEventActive() { /* Stage512 Christmas Dec 18-31 Los Angeles */
  try {
    const parts = new Intl.DateTimeFormat("en-US",
      { timeZone: "America/Los_Angeles", month: "numeric", day: "numeric" })
      .formatToParts(new Date());
    const mo = +parts.find((x) => x.type === "month").value;
    const da = +parts.find((x) => x.type === "day").value;
    return mo === 12 && da >= 18;
  } catch (e) { return false; }
}
function wheelTable() {
  const t = WHEEL_TABLE_BASE.map((x) => x.slice());
  if (exeEventActive()) { t[0][1] = 41.9; t.push(["EXE", 0.1]); }
  return t;
}
const ABILITIES = [["Shockwave","COMMON"],["Turbo Boost","COMMON"],["Quick Repair","COMMON"],["Nitro Sip","COMMON"],
  ["Drift Master","RARE"],["Bubble Shield","RARE"],["Oil Slick","RARE"],
  ["Cash Magnet","EPIC"],["Lightning Storm","EPIC"],["Phase Shift","EPIC"],["EMP Pulse","EPIC"],
  ["Gravity Pull","LEGENDARY"],["Meteor Strike","LEGENDARY"],["Rocket Ram","LEGENDARY"],
  ["Time Freeze","MYTHIC"],["Ground Pound","GODLY"],["Divine Judgement","GODLY"],
  ["Starfall Barrage","CELESTIAL"],
  ["Void Explosion","VOID"],["Shadow Mode","VOID"],
  ["Omega Overdrive","OMEGA"],["Reality Break","SECRET"],
  ["Cursed.exe Rampage","EXE"],["Haunted.exe Scream","EXE"]];
const wheelResults = new Map();  // spinId -> result (idempotency, bounded)
const wheelRate = new Map();     // ip -> {n, until}
function wheelPrize() { const r = crypto.randomInt(0, 10000) / 100;
  return r < 50 ? 250 : r < 80 ? 500 : r < 95 ? 1000 : r < 99 ? 2000 : 5000; }
function wheelSpin(owned) {
  let roll = crypto.randomInt(0, 1000000) / 10000, tier = "SECRET";
  for (const [t, w] of wheelTable()) { if (roll < w) { tier = t; break; } roll -= w; }
  const pool = ABILITIES.filter((a) => a[1] === tier && !owned.has(a[0]));
  if (!pool.length) return { outcome: "cash", tier, cash: wheelPrize(), converted: true };
  return { outcome: "ability", tier, ability: pool[crypto.randomInt(0, pool.length)][0] };
}

/* ---------- Stage43 cloud accounts (login on any device) ----------
   Username + password accounts stored server-side: scrypt password hash,
   random session tokens (only their SHA-256 hash is stored), one session
   per device (max 10), save synced per account (last write wins).
   Storage: JSON file at NITROVERSE_DATA, else /var/data/nitroverse-data.json
   when a persistent disk is mounted there, else ./nitroverse-data.json.
   NOTE (Stage49 root cause): Render FREE web services have an ephemeral
   filesystem and cannot attach persistent disks, so the fallback file is
   wiped on every deploy/restart and cloud accounts vanish. Durable fix:
   paid instance + 1GB disk mounted at /var/data (see render.yaml), or set
   NITROVERSE_DATA to a path on any persistent volume. Until then the
   client self-heals: the original device re-registers + re-uploads its
   local save on login, and Settings warns that storage is temporary. */
const DATA_FILE = process.env.NITROVERSE_DATA ||
  (fs.existsSync("/var/data") ? "/var/data/nitroverse-data.json"
                              : path.join(ROOT, "nitroverse-data.json"));
const STORAGE_MODE = (process.env.NITROVERSE_DATA || fs.existsSync("/var/data"))
  ? "disk" : "ephemeral";
try { fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true }); } catch (e) {}
console.log("[cloud] account storage:", STORAGE_MODE, DATA_FILE);
let acctStore = { users: {}, codes: {}, globalCodes: {}, revokedCodes: {}, roles: {}, bannedIds: {}, nitroRules: { devmod: 0, announcer: 'normal' } };
try { const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  const _sec = (v) => (v && typeof v === "object" && !Array.isArray(v)) ? v : {}; // Stage486 arrays are not sections
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    acctStore = { users: _sec(parsed.users), codes: _sec(parsed.codes),
      globalCodes: _sec(parsed.globalCodes), revokedCodes: _sec(parsed.revokedCodes),
      roles: _sec(parsed.roles), bannedIds: _sec(parsed.bannedIds),
      nitroRules: _sec(parsed.nitroRules) };
    for (const [k, a] of Object.entries(acctStore.users)) { // Stage486 coerce malformed records, never crash later
      if (!a || typeof a !== "object" || Array.isArray(a) || typeof a.user !== "string") { delete acctStore.users[k]; continue; }
      if (typeof a.salt !== "string") a.salt = ""; if (typeof a.hash !== "string") a.hash = ""; /* Stage500 malformed salt/hash can't crash login */
      if (!Array.isArray(a.sessions)) a.sessions = [];
      a.sessions = a.sessions.filter((x) => x && typeof x === "object" && typeof x.tokenHash === "string");
      if (!a.save || typeof a.save !== "object" || Array.isArray(a.save)) a.save = null; }
    for (const sec of ["codes", "globalCodes"])
      for (const [k, c] of Object.entries(acctStore[sec])) {
        if (!c || typeof c !== "object" || Array.isArray(c)) { delete acctStore[sec][k]; continue; }
        if (!Array.isArray(c.claims)) c.claims = []; }
    for (const [k, r] of Object.entries(acctStore.roles))
      if (!r || typeof r !== "object" || Array.isArray(r)) delete acctStore.roles[k];
  }
} catch (e) {
  try { if (fs.existsSync(DATA_FILE)) {
    fs.copyFileSync(DATA_FILE, DATA_FILE + ".corrupt-" + Date.now());
    const _dir = path.dirname(DATA_FILE), _base = path.basename(DATA_FILE) + ".corrupt-";
    const _qs = fs.readdirSync(_dir).filter((f) => f.startsWith(_base)).sort();
    for (const f of _qs.slice(0, Math.max(0, _qs.length - 3)))
      try { fs.unlinkSync(path.join(_dir, f)); } catch (_) {}
  } } catch (_) {} }
let _persistT = null, _persistDirty = false; let _persistOk = true;
function persistAccounts(now) { // Stage148 coalesce: sync every 4s/player
  // must not fsync the whole store each time and stall multiplayer.
  if (now === "sync") { _persistDirty = true; // Stage150 only frequent sync coalesces; redeem/register/admin write now
    if (!_persistT) _persistT = setTimeout(() => { _persistT = null;
      if (_persistDirty) { _persistDirty = false; persistAccounts(true); } }, 2500);
    if (_persistT.unref) _persistT.unref();
    return "queued"; }
  _persistDirty = false;
  try { const tmp = DATA_FILE + ".tmp";
    const fd = fs.openSync(tmp, "w", 0o600);
    try { fs.writeSync(fd, JSON.stringify(acctStore)); fs.fsyncSync(fd); }
    finally { try { fs.closeSync(fd); } catch (e) {} }
    fs.renameSync(tmp, DATA_FILE);
    try { fs.chmodSync(DATA_FILE, 0o600); } catch (e) {}
    let dfd = null;
    try { dfd = fs.openSync(path.dirname(DATA_FILE), "r"); fs.fsyncSync(dfd); }
    catch (e) {} finally { if (dfd !== null) try { fs.closeSync(dfd); } catch (e) {} }
    _persistOk = true; return true; /* Stage603 */
  } catch (e) { _persistOk = false; console.log("[cloud] save failed:", e.message);
    /* Stage375 failed write retries instead of silently dropping the
       only copy of cloud progress: stay dirty, retry in 5s. */
    _persistDirty = true;
    if (!_persistT) { _persistT = setTimeout(() => { _persistT = null;
      if (_persistDirty) { _persistDirty = false; persistAccounts(true); } }, 5000);
      if (_persistT.unref) _persistT.unref(); }
    return false; }
}
for (const _sig of ["SIGTERM", "SIGINT"]) process.on(_sig, () => { try { persistAccounts(true); } catch (e) {} process.exit(0); }); // Stage148 flush on shutdown
const acctRate = new Map(); // ip -> {n, until}
function acctRateOk(ip, limit) { // Stage148 sync != auth attempts
  const now = Date.now(), r = acctRate.get(ip);
  if (r && r.until > now && r.n >= (limit || 60)) return false;
  if (!r || r.until <= now) acctRate.set(ip, { n: 1, until: now + 60000 });
  else r.n++;
  return true;
}
/* Stage308 failure-only login limiter: successes never count, so a busy
   school NAT can't lock out legit logins; guessing still capped per name. */
const authFails = new Map(); // ip:user -> {n, until}
function authFailKey(ip, user) { return ip + ":" + String(user || "").toLowerCase(); }
function authLocked(ip, user) { const r = authFails.get(authFailKey(ip, user));
  return !!(r && ((r.lockUntil || 0) > Date.now() || (r.until > Date.now() && r.n >= 20))); }
function authFail(ip, user) { const k = authFailKey(ip, user), now = Date.now(), r = authFails.get(k);
  // Stage460 escalating lockout (per network+name only, never global, so
  // nobody can lock the owner out of Chromebook restore): 20 wrong tries
  // locks that network+name for 10 minutes; a lock never extends itself.
  if (r && (r.lockUntil || 0) > now) return;
  /* Stage600 failures decay 1 per 30s instead of resetting every minute:
     19 guesses/min sustained no longer dodges the lockout. */
  if (!r) authFails.set(k, { n: 1, until: now + 600000, t: now });
  else { r.n = Math.max(0, r.n - Math.floor((now - (r.t || now)) / 30000)) + 1;
    r.t = now; r.until = now + 600000;
    if (r.n >= 20) { r.lockUntil = now + 600000; r.until = r.lockUntil; r.n = 0; } } }
const cleanUser = (u) => String(u || "").trim();
const userKey = (u) => cleanUser(u).toLowerCase();
/* Stage74 permanent player IDs: every account gets NV-XXXXXX, shown in
   profile/leaderboard/admin and used as THE admin target. Usernames may
   repeat (same name + different password = different person, different
   ID); login picks the account whose password matches, and a restore
   re-register adopts the ID the device presents so it survives the
   free-server storage wipe. */
const ID_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const validPid = (v) => /^NV-[A-HJ-NP-Z2-9]{6}$/.test(String(v || "").toUpperCase());
const normPid = (v) => validPid(v) ? String(v).toUpperCase() : null;
function newPid() { let id;
  do { id = "NV-" + Array.from({ length: 6 },
    () => ID_CHARS[crypto.randomInt(0, ID_CHARS.length)]).join(""); }
  while (Object.values(acctStore.users).some((a) => a.id === id));
  return id; }
function ensurePid(acct, want) {
  if (validPid(acct.id)) return acct.id;
  const w = normPid(want);
  acct.id = (w && !acctStore.roles[w] && !(acctStore.bannedIds && acctStore.bannedIds[w]) /* Stage395 banned ID cannot be re-adopted */ && !Object.values(acctStore.users) /* Stage371 orphan role PID cannot be adopted/inherited */
    .some((a) => a !== acct && a.id === w)) ? w : newPid();
  persistAccounts("sync"); /* Stage632 assigned PID survives restart */
  return acct.id; }
function acctById(id) { const q = normPid(id); if (!q) return null;
  return Object.values(acctStore.users).find((a) => a.id === q) || null; }
function acctsByUser(user) { const q = userKey(user);
  return Object.values(acctStore.users).filter((a) => userKey(a.user) === q); }
function hashPass(pass, salt) {
  return crypto.scryptSync(String(pass), salt, 64).toString("hex");
}
let _scryptActive = 0; const _scryptQueue = [];
const _scryptByIp = new Map(); // Stage606 per-IP in-flight+queued cap: one connection can't fill the hash queue
function hashPassAsync(pass, salt, ip) { // Stage291 bounded async scrypt: login spam cannot freeze the event loop
  return new Promise((resolve, reject) => {
    const ipKey = ip ? String(ip) : "";
    if (ipKey && (_scryptByIp.get(ipKey) || 0) >= 10)
      return reject(Object.assign(new Error("busy"), { code: "busy" }));
    if (ipKey) _scryptByIp.set(ipKey, (_scryptByIp.get(ipKey) || 0) + 1);
    let settled = false;
    const done = (fn, val) => { if (settled) return; settled = true;
      if (ipKey) { const n = (_scryptByIp.get(ipKey) || 1) - 1;
        if (n <= 0) _scryptByIp.delete(ipKey); else _scryptByIp.set(ipKey, n); }
      fn(val); };
    const run = () => { _scryptActive++;
      try { crypto.scrypt(String(pass), String(salt || ""), 64, (err, key) => { _scryptActive--;
        const next = _scryptQueue.shift(); if (next) next();
        if (err) done(reject, err); else done(resolve, key.toString("hex")); }); }
      catch (e) { _scryptActive--; const next = _scryptQueue.shift(); if (next) next(); done(reject, e); } }; /* Stage500 bad salt rejects, never crashes process */
    if (_scryptActive < 4) run();
    else if (_scryptQueue.length < 64) _scryptQueue.push(run);
    else done(reject, Object.assign(new Error("busy"), { code: "busy" }));
  });
}
async function passMatches(pass, acct, ip) {
  const got = Buffer.from(await hashPassAsync(pass, acct.salt, ip), "hex");
  const want = Buffer.from(String(acct.hash || ""), "hex");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
function deviceLabel(req, given) {
  const g = String(given || "").replace(/[<>&"']/g, "").slice(0, 40).trim();
  if (g) return g;
  const ua = String(req.headers["user-agent"] || "");
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/iPhone|iPad/.test(ua)) return "iPhone/iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows PC";
  if (/Macintosh/.test(ua)) return "Mac";
  return "Device";
}
function newSession(acct, label, coalesce) { // Stage488 login session-only writes coalesce; register stays sync
  const token = crypto.randomBytes(32).toString("hex");
  const sess = { id: crypto.randomBytes(6).toString("hex"),
    tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
    label, created: Date.now(), lastSeen: Date.now(),
    exp: Date.now() + 30 * 24 * 3600e3 };
  acct.sessions = (acct.sessions || []).filter((x) => x.exp > Date.now());
  acct.sessions.push(sess);
  while (acct.sessions.length > 10) acct.sessions.shift();
  try { tokenIndex.set(sess.tokenHash, acct); } catch (e) {} // Stage485 index at mint
  /* Stage488: a crash inside the coalesce window may lose only this
     newest session token (re-login fixes it); progress saves already
     queue. Register/owner/code writes stay synchronous. */
  const persisted = coalesce ? persistAccounts("sync") : persistAccounts();
  return { token, sess, persisted };
}
const tokenIndex = new Map(); // Stage485 tokenHash -> acct, authoritative, validated on use
for (const _a of Object.values(acctStore.users))
  for (const _s of (_a && _a.sessions) || [])
    if (_s && _s.tokenHash) tokenIndex.set(_s.tokenHash, _a);
function authToken(token) { // Stage485 O(1): invalid tokens never scan accounts
  if (!token || typeof token !== "string" || token.length > 128) return null;
  const th = crypto.createHash("sha256").update(token).digest("hex");
  const acct = tokenIndex.get(th);
  if (!acct) return null;
  const sess = (acct.sessions || []).find((x) => x.tokenHash === th && x.exp > Date.now());
  if (!sess) { tokenIndex.delete(th); return null; }
  sess.lastSeen = Date.now();
  return { acct, sess };
}
function deviceList(acct, currentId) {
  return (acct.sessions || []).filter((x) => x.exp > Date.now()).map((x) => ({
    id: x.id, label: x.label, created: x.created, lastSeen: x.lastSeen,
    current: x.id === currentId }));
}
const PROFILE_TITLES=new Set(['rookie', 'road-runner', 'street-racer', 'wanted-legend', 'nitro-legend', 'crash-king', 'demolition', 'cash-hunter', 'gift-grabber', 'collector', 'garage-king', 'ability-master', 'secret-finder', 'shadow-finder', 'ember-walker', 'exe-survivor', 'ach-roadtrip', 'ach-crosscountry', 'ach-speeddemon', 'ach-mach', 'ach-nitro', 'ach-afterburner', 'ach-wrecker', 'ach-derby', 'ach-props', 'ach-city-smasher', 'ach-mostwanted', 'ach-publicenemy', 'ach-escape', 'ach-giftlegend', 'ach-fleet', 'ach-fullcollection', 'ach-celestial', 'ach-exeowner', 'ach-arsenal', 'ach-power', 'ach-secretmaster', 'ach-captain', 'ach-questmaster', 'ach-passpro', 'ach-passlegend', 'ach-roller', 'ach-rngroyalty', 'ach-wheelwizard', 'ach-social', 'ach-crew', 'ach-scoregod', 'ach-moneymaker', 'ach-tycoon', 'ach-rich', 'santa-helper', 'owner']);
const PROFILE_AVATARS=new Set(["racer","car","fire","bolt","wolf","fox","dragon","alien","robot","unicorn","skull","headphones","galaxy","crown"]);
const PROFILE_FRAMES=new Set(["classic","gold","neon","emerald","void","rainbow","owner"]);
const PROFILE_BANNERS=new Set(["midnight","sunset","ocean","neon","royal","candy","void","owner"]);
const PROFILE_COLORS=new Set(["white","cyan","pink","gold","green","purple","red","orange"]);
function cleanProfile(pf, isOwner) { /* Stage483 whitelist + owner decoration only with server proof */
  pf = (pf && typeof pf === "object" && !Array.isArray(pf)) ? pf : {};
  const pick = (set, v, d) => (set.has(v) && (isOwner || v !== "owner") ? v : d);
  return { title: pick(PROFILE_TITLES, pf.title, "rookie"),
    avatar: pick(PROFILE_AVATARS, pf.avatar, "racer"),
    frame: pick(PROFILE_FRAMES, pf.frame, "classic"),
    banner: pick(PROFILE_BANNERS, pf.banner, "midnight"),
    color: pick(PROFILE_COLORS, pf.color, "white") };
}
function sanitizeSave(s, acct) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  let out;
  try { out = JSON.parse(JSON.stringify(s)); } catch (e) { return null; }
  if (JSON.stringify(out).length > 250000) return null;
  out.cash = Number.isFinite(out.cash) ? clampCash(out.cash) : 500;
  out.playerId = normPid(out.playerId) || undefined; // Stage74
  const _tsCap = Date.now() + 30000; // Stage115 // Stage82 future stamps cannot win merges forever
  out.cashAt = Number.isFinite(out.cashAt) ? Math.max(0, Math.min(_tsCap, out.cashAt)) : 0;
  out.scoreAt = Number.isFinite(out.scoreAt) ? Math.max(0, Math.min(_tsCap, out.scoreAt)) : 0;
  out.heartsAt = Number.isFinite(out.heartsAt) ? Math.max(0, Math.min(_tsCap, out.heartsAt)) : 0;
  out.weaponAt = Number.isFinite(out.weaponAt) ? Math.max(0, Math.min(_tsCap, out.weaponAt)) : 0;
  out.weaponEquipAt = Number.isFinite(out.weaponEquipAt) ? Math.max(0, Math.min(_tsCap, out.weaponEquipAt)) : 0; // Stage84 deliberate-equip stamp
  /* Stage82 SECURITY: owner + unlockedAll are SERVER-owned flags. A
     client save claiming owner:true / unlockedAll:true no longer grants
     anything; only acct.serverOwner (owner-code verified / admin grant)
     and acct.serverUnlockAll (admin unlock) count. */
  const serverOwner = !!(acct && acct.serverOwner);
  const serverUnlockAll = !!(acct && acct.serverUnlockAll);
  /* Stage512 LIMITED/EXE proof must be earned: for an existing account,
     new proof is accepted only during the event or if the stored save
     already had it. Register/restore (no acct) keeps accepting proof so
     Chromebook restore after a wipe never strips earned LIMITED items. */
  const _prev = (acct && acct.save && typeof acct.save === "object") ? acct.save : null;
  const _prevXm = (_prev && _prev.xmas && typeof _prev.xmas === "object") ? _prev.xmas : {};
  const _prevClaimed = Array.isArray(_prevXm.claimed) ? _prevXm.claimed : [];
  const _xmasOn = xmasEventActive();
  const _sleighOk = !_prev || _xmasOn ||
    (Array.isArray(_prev.owned) && _prev.owned.includes(131)) ||
    (_prevClaimed.includes("sleigh60") && (+_prevXm.gifts || 0) >= 60);
  const _santaOk = !_prev || _xmasOn ||
    (Array.isArray(_prev.characters) && _prev.characters.includes(13)) ||
    (_prevClaimed.includes("santa100") && (+_prevXm.gifts || 0) >= 100);
  out.owner = serverOwner;
  out.unlockedAll = serverUnlockAll || (serverOwner && !!out.unlockedAll);
  out.score = Number.isFinite(out.score) ? Math.max(0, Math.min(SCORE_MAX, Math.round(out.score))) : 0;
  // Stage51 personal best: score field IS the best (leaderboard), never summed
  out.bestScore = Math.max(out.score,
    Number.isFinite(out.bestScore) ? Math.max(0, Math.min(SCORE_MAX, Math.round(out.bestScore))) : 0);
  out.score = out.bestScore;
  out.redeemedCodes = [...new Set((Array.isArray(out.redeemedCodes) ? out.redeemedCodes : [])
    .filter((c) => typeof c === "string" && c.length <= 40))].slice(-500); // Stage426 newest claims kept
  // Stage55 starter fix: index 0 is Celestial Phantom (GODLY), never a
  // starter. New/empty saves start with City Hatch (24, COMMON).
  out.owned = [...new Set((Array.isArray(out.owned) ? out.owned : [24])
    .filter((i) => Number.isInteger(i) && i >= 0 && i < 132))];
  if (!serverOwner) { // Stage82 owner car + unproven LIMITED stripped
    const xmRaw = (out.xmas && typeof out.xmas === "object") ? out.xmas : {};
    const xmClaimed = Array.isArray(xmRaw.claimed) ? xmRaw.claimed : [];
    const sleighProof = _sleighOk && xmClaimed.includes("sleigh60") && (+xmRaw.gifts || 0) >= 60; /* Stage512 */
    out.owned = out.owned.filter((i) => i !== 130 && (i !== 131 || sleighProof));
    if (!serverUnlockAll) /* Stage349 claimed ADMIN ONLY cars stripped; admin Unlock Everything flag keeps its grant */
      out.owned = out.owned.filter((i) => CAR_TIERS[i] !== "ADMIN ONLY"); }
  if (!out.owned.length) out.owned = [24];
  out.car = Number.isInteger(out.car) && out.car >= 0 && out.car < 132 && out.owned.includes(out.car)
    ? out.car : (out.owned.includes(24) ? 24 : (out.owned.find(i => i !== 0) ?? 24)); // Stage58 never default to Godly index0
  out.carAt = Number.isFinite(out.carAt) ? Math.max(0, Math.min(_tsCap, out.carAt)) : 0; // Stage124 future-cap like other stamps
  const ABILITY_WHITELIST = new Set(ABILITIES.map((a) => a[0]).concat(
    ["Owner Wrath", "God Mode", "Admin Black Hole", "Owner Everything"]));
  out.abilities = [...new Set((Array.isArray(out.abilities) ? out.abilities : ["Shockwave"])
    .filter((a) => ABILITY_WHITELIST.has(a)))].slice(0, 28); // Stage82 whitelist
  if (!serverOwner) out.abilities = out.abilities.filter((a) =>
    !["Owner Wrath", "God Mode", "Admin Black Hole", "Owner Everything"].includes(a));
  if (!serverOwner && _prev && !exeEventActive()) /* Stage512 new EXE abilities only during an EXE event */
    out.abilities = out.abilities.filter((a) =>
      !["Cursed.exe Rampage", "Haunted.exe Scream"].includes(a) ||
      (Array.isArray(_prev.abilities) && _prev.abilities.includes(a)));
  if (!out.abilities.length) out.abilities = ["Shockwave"];
  if (!ABILITY_WHITELIST.has(out.ability)) out.ability = "Shockwave"; // locked selection kept
  // Stage81 weapon box: saved guns + ammo, owner gun stripped non-owner
  const WEAPON_MAG = [12,32,6,30,5,120,200]; // Stage84 Owner Gun mag 200 (best gun)
  out.weapons = [...new Set((Array.isArray(out.weapons) ? out.weapons : [])
    .filter((i) => Number.isInteger(i) && i >= 0 && i < 7))];
  if (out.owner) out.weapons = [0,1,2,3,4,5,6];
  else out.weapons = out.weapons.filter((i) => i !== 6);
  if (!out.weapons.includes(0)) out.weapons.unshift(0); // Stage84 starter Pistol everyone
  const wa = (out.weaponAmmo && typeof out.weaponAmmo === "object" && !Array.isArray(out.weaponAmmo)) ? out.weaponAmmo : {};
  out.weaponAmmo = {};
  for (const i of out.weapons) { const a = wa[i] || {};
    const magGiven = a.mag !== undefined && a.mag !== null && Number.isFinite(+a.mag);
    const resGiven = a.reserve !== undefined && a.reserve !== null && Number.isFinite(+a.reserve);
    out.weaponAmmo[i] = { mag: magGiven
        ? Math.max(0, Math.min(WEAPON_MAG[i], Math.round(+a.mag))) : WEAPON_MAG[i],
      reserve: i === 6 ? 9999 : resGiven
        ? Math.max(0, Math.min(9999, Math.round(+a.reserve))) : 60 }; }
  out.weapon = out.weapons.includes(out.weapon) ? out.weapon : 0; // Stage84 fallback starter, never last gun (Minigun auto-equip)
  /* Stage83 car customization: per owned car, clamped option indices */
  { const cu = (out.custom && typeof out.custom === "object" && !Array.isArray(out.custom)) ? out.custom : {};
    out.custom = {};
    for (const k of Object.keys(cu)) { const c = cu[k];
      if (!out.owned.includes(+k) || !c || typeof c !== "object") continue;
      const cl = (v, mx) => Math.max(0, Math.min(mx, Math.floor(+v) || 0));
      out.custom[k] = { paint: cl(c.paint, 11), wheel: cl(c.wheel, 3),
        spoiler: cl(c.spoiler, 3), neon: cl(c.neon, 6), decal: cl(c.decal, 5) }; }
    out.customAt = Number.isFinite(out.customAt) ? Math.max(0, Math.min(_tsCap, out.customAt)) : 0;
    const cca = (out.customCarAt && typeof out.customCarAt === "object" && !Array.isArray(out.customCarAt)) ? out.customCarAt : {};
    out.customCarAt = {};
    for (const k of Object.keys(cca)) { const i = +k;
      if (Number.isInteger(i) && i >= 0 && i < 200 && Number.isFinite(+cca[k]))
        out.customCarAt[k] = Math.max(0, Math.min(_tsCap, +cca[k])); } } // Stage255 per-car stamps survive cloud
  out.ach = [...new Set((Array.isArray(out.ach) ? out.ach : [])
    .filter((a) => typeof a === "string" && a.length <= 32))].slice(0, 200);
  out.bp = [...new Set((Array.isArray(out.bp) ? out.bp : [])
    .filter((a) => Number.isInteger(a) && a >= 1 && a <= 50))];
  if (out.unlockedAll) { // unlock-everything survives sync, auto-upgrades
    out.characters = Array.isArray(out.characters) ? out.characters : [0];
    out.owned = [...new Set([...out.owned,
      ...Array.from({ length: out.owner ? 132 : 130 }, (_, i) => i)])];
    out.abilities = [...new Set([...out.abilities,
      ...(out.owner ? ALL_ABILITY_NAMES
        : ALL_ABILITY_NAMES.filter((a) => !ADMIN_ABILITY_NAMES.includes(a)))])];
    out.characters = [...new Set([...out.characters,
      ...Array.from({ length: out.owner ? 15 : 13 }, (_, i) => i)])];
    out.weapons = out.owner ? [0,1,2,3,4,5,6] : [0,1,2,3,4,5];
    for (const i of out.weapons) if (!out.weaponAmmo[i]) // Stage84 ammo for unlock-granted guns, equipped untouched
      out.weaponAmmo[i] = { mag: [12,32,6,30,5,120,200][i], reserve: i === 6 ? 9999 : 240 };
    out.ach = [...new Set([...(out.ach || []), ...['drive','pick25','shock10','cars10','score10k','dist10k','dist100k','speed90','speed107','nitro30','nitro180','smash50','smash250','prop25','prop100','wanted4','wanted7','escape5','gift50','gift250','cars25','cars75','carsAll','tierGodly','tierCelestial','tierExe','abil5','abil15','abilAll','secret3','secret6','boat60','questAll','bp10','bp25','bp50','rng10','rng50','wheel5','wheel25','mpJoin','mp5min','score25k','score100k','cashEarn10k','cashEarn100k','cash50k']])];
    out.bp = [...new Set([...(out.bp || []), ...Array.from({ length: 50 }, (_, i) => i + 1)])];
    out.secretFound = [0,1,2,3,4,5,6,7]; // Stage124 8 secret spots
    out.secretMap = { shards: [0,1,2], unlocked: true, reward: true,
      visits: Math.max(1, (out.secretMap && out.secretMap.visits) || 0) }; // Stage85 unlock-all = Ember Vault
  }
  // Stage63 owner grant + characters + Christmas progress
  if (out.owner) out.owned = [...new Set([...out.owned,
    ...Array.from({ length: 132 }, (_, i) => i)])]; // Stage70 owner = all 132 incl Admin + sleigh
  if (out.owner) for (const a of ["Owner Everything","Owner Wrath","God Mode","Admin Black Hole"])
    if (!out.abilities.includes(a)) out.abilities.push(a);
  out.characters = [...new Set((Array.isArray(out.characters) ? out.characters : [0])
    .filter((i) => Number.isInteger(i) && i >= 0 && i < 15))];
  if (!out.characters.includes(0)) out.characters.unshift(0);
  if (!out.owner) { const xmRaw2 = (out.xmas && typeof out.xmas === "object") ? out.xmas : {};
    const santaProof = _santaOk && Array.isArray(xmRaw2.claimed) &&
      xmRaw2.claimed.includes("santa100") && (+xmRaw2.gifts || 0) >= 100; /* Stage512 */
    out.characters = out.characters.filter((i) => i !== 14 && (i !== 13 || santaProof)); }
  else if (!out.characters.includes(14)) out.characters.push(14);
  out.character = Number.isInteger(out.character) && out.characters.includes(out.character)
    ? out.character : 0;
  // Stage80 hearts rebalance: clamp saved hearts to tier max
  // (Admin Only tier 5; owner character index 14 is the special 7)
  const CHAR_HEARTS_BY_INDEX = [2,2,2,2.5,2.5,2.5,3,3,3,3.5,3.5,4,4,4.5,7];
  const CHAR_HEARTS_OLD_BY_INDEX = [5,5,5,6,6,6,7,7,7,8,8,9,9,10,12]; // Stage79
  const _mh = CHAR_HEARTS_BY_INDEX[out.character] || 2;
  if ((out.v || 0) < 80 && Number.isFinite(out.hearts) && out.hearts > 0)
    out.hearts = Math.max(0.5, Math.round(
      (out.hearts / (CHAR_HEARTS_OLD_BY_INDEX[out.character] || 5)) * _mh * 2) / 2);
  if ((out.v || 0) < 80) out.v = 80; // rescaled once, never twice
  out.hearts = Number.isFinite(out.hearts)
    ? Math.max(0.5, Math.min(_mh, out.hearts)) : _mh;
  const xm = (out.xmas && typeof out.xmas === "object") ? out.xmas : {};
  out.xmas = { gifts: Math.max(0, Math.min(100000, Math.round(+xm.gifts || 0))),
    claimed: [...new Set((Array.isArray(xm.claimed) ? xm.claimed : [])
      .filter((c) => ["cash10","ability25","title40","sleigh60","cash80","santa100"].includes(c)))] };
  if (!serverOwner && _prev && !_xmasOn) { /* Stage512 forged proof can't launder through stored claimed/gifts */
    if (!_sleighOk) out.xmas.claimed = out.xmas.claimed.filter((c) => c !== "sleigh60");
    if (!_santaOk) out.xmas.claimed = out.xmas.claimed.filter((c) => c !== "santa100");
    out.xmas.gifts = Math.min(out.xmas.gifts, Math.max(0, Math.round(+_prevXm.gifts || 0)));
  }
  // Stage52 nitro upgrades per car (level clamped 0..110);
  // Stage64: only for cars the account actually owns.
  const nu = (out.nitroUp && typeof out.nitroUp === "object" && !Array.isArray(out.nitroUp)) ? out.nitroUp : {};
  out.nitroUp = {}; for (const k of Object.keys(nu).slice(0, 132)) {
    const i = Number(k); if (Number.isInteger(i) && i >= 0 && i < 132 && out.owned.includes(i))
      out.nitroUp[i] = Math.max(0, Math.min(110, Math.round(+nu[k] || 0))); }
  if ((out.v || 0) < 71 && out.adminSpeed === 109) out.adminSpeed = 130; // Stage71 default 109->130
  out.adminSpeed = Math.max(60, Math.min(200, Math.round(+out.adminSpeed || 130))); // owner-set Admin Only MPH, default 130
  out.nitroCdEnd = Number.isFinite(out.nitroCdEnd) ? Math.min(out.nitroCdEnd, Date.now() + 30000) : 0;
  // Stage56 quest refresh: persisted 90-min cycle (clamped to a real
  // cycle boundary, never in the future) + baseline + cumulative total
  const QC = 90 * 60 * 1000;
  out.questCycle = Number.isFinite(out.questCycle)
    ? Math.min(Math.floor(out.questCycle / QC) * QC, Math.floor(Date.now() / QC) * QC) : 0;
  const qb = (out.questBase && typeof out.questBase === "object") ? out.questBase : null;
  out.questBase = qb ? { pickups: Math.max(0, Math.round(+qb.pickups || 0)),
    shocks: Math.max(0, Math.round(+qb.shocks || 0)),
    smashes: Math.max(0, Math.round(+qb.smashes || 0)),
    crashes: Math.max(0, Math.round(+qb.crashes || 0)) } : null;
  out.quests = [...new Set((Array.isArray(out.quests) ? out.quests : [])
    .filter((q) => typeof q === "string" && q.length <= 24))].slice(0, 12); // Stage148 align client quest ids
  out.questTotal = Number.isFinite(out.questTotal)
    ? Math.max(0, Math.min(1e6, Math.round(out.questTotal))) : out.quests.length;
  out.name = String(out.name || "PLAYER").replace(/[<>&"']/g, "").slice(0, 24);
  // Stage46 profile decoration: whitelist-shaped ids only
  out.profile = cleanProfile(out.profile, !!(acct && acct.serverOwner)); // Stage483
  const stRaw = (out.stats && typeof out.stats === "object" && !Array.isArray(out.stats))
    ? out.stats : {};
  out.stats = {};
  for (const k of ["pickups","shocks","smashes","crashes","distance","topMph","nitroTime","nitroSec","boatSec","rngRolls","wheelSpins","escapes","wantedMax","mpJoins","mpTime","mpSec","cashEarned","props","quests"]) // Stage249 client stat names survive cloud save
    out.stats[k] = Number.isFinite(+stRaw[k])
      ? Math.max(0, Math.min(1e12, +stRaw[k])) : 0;
  out.ach = [...new Set((Array.isArray(out.ach) ? out.ach : [])
    .filter((a) => typeof a === "string" && /^[a-zA-Z0-9]{1,24}$/.test(a)))].slice(0, 80);
  out.bp = [...new Set((Array.isArray(out.bp) ? out.bp : [])
    .filter((i) => Number.isInteger(i) && i >= 1 && i <= 50))];
  out.secretFound = [...new Set((Array.isArray(out.secretFound) ? out.secretFound : [])
    .filter((i) => Number.isInteger(i) && i >= 0 && i < 8))]; // Stage124 all 8 spots
  { const sm = (out.secretMap && typeof out.secretMap === "object" && !Array.isArray(out.secretMap)) ? out.secretMap : {};
    out.secretMap = { shards: [...new Set((Array.isArray(sm.shards) ? sm.shards : [])
        .filter((i) => Number.isInteger(i) && i >= 0 && i < 3))],
      unlocked: !!sm.unlocked, reward: !!sm.reward,
      visits: Math.max(0, Math.min(1e6, Math.floor(+sm.visits) || 0)) };
    if (out.secretMap.shards.length >= 3) out.secretMap.unlocked = true; } // Stage85 Ember Vault
  for (const k of ["rngApplied", "wheelApplied"])
    out[k] = [...new Set((Array.isArray(out[k]) ? out[k] : [])
      .filter((x) => typeof x === "string" && x.length <= 64))].slice(-200);
  for (const k of ["rngPendingId", "wheelPendingId"]) // Stage309 pending ids clamped, cleared if already applied
    out[k] = (typeof out[k] === "string" && out[k].length <= 64 &&
      !(k === "rngPendingId" ? out.rngApplied : out.wheelApplied).includes(out[k])) ? out[k] : null;
  out.treasureDay = typeof out.treasureDay === "string" ? out.treasureDay.slice(0,10) : "";
  out.characterAt = Math.max(0, Math.min(Number(out.characterAt)||0, _tsCap));
  out.settingsAt = Number.isFinite(out.settingsAt) ? Math.max(0, Math.min(_tsCap, out.settingsAt)) : 0;
  for (const k of ["profileAt","cameraAt","adminSpeedAt","nitroPrefsAt","gfxAt","modeAt"]) out[k] = Number.isFinite(out[k]) ? Math.max(0, Math.min(_tsCap, out[k])) : 0; // Stage231 cap stamps (was comment-swallowed)
  out.adminScoreAt = Number.isFinite(out.adminScoreAt) ? Math.max(0, Math.min(_tsCap, out.adminScoreAt)) : 0;
  if (!out.weaponAmmoAt || typeof out.weaponAmmoAt !== "object" || Array.isArray(out.weaponAmmoAt)) out.weaponAmmoAt = {};
  for (const k of Object.keys(out.weaponAmmoAt)) { // Stage321 real weapon indices only
    if (!/^[0-6]$/.test(k)) { delete out.weaponAmmoAt[k]; continue; }
    out.weaponAmmoAt[k] = Math.max(0, Math.min(_tsCap, +out.weaponAmmoAt[k] || 0)); }
  out.daily = typeof out.daily === "string" && /^\d{4}-\d{2}-\d{2}$/.test(out.daily)
    ? out.daily : "";
  const setRaw = (out.settings && typeof out.settings === "object") ? out.settings : {};
  { const oa = (out.ownerAbility && typeof out.ownerAbility === "object") ? out.ownerAbility : {};
    const num = (x,d,lo,hi) => Number.isFinite(+x) ? Math.max(lo, Math.min(hi, +x)) : d;
    out.ownerAbility = { name: String(oa.name||"Crown Singularity").replace(/[<>&"']/g,"").slice(0,28)||"Crown Singularity",
      icon: String(oa.icon||"👑").replace(/[<>&"']/g,"").slice(0,4)||"👑",
      power: num(oa.power,1,.25,4), range: num(oa.range,1,.25,3),
      duration: num(oa.duration,12,3,40), cooldown: num(oa.cooldown,10,0,40) };
    out.abilityEquipAt = Number.isFinite(out.abilityEquipAt) ? Math.max(0,Math.min(_tsCap,out.abilityEquipAt)) : 0;
    out.ownerAbilityAt = Number.isFinite(out.ownerAbilityAt) ? Math.max(0,Math.min(_tsCap,out.ownerAbilityAt)) : 0; } // Stage87
  out.settings = { traffic: setRaw.traffic !== false, police: setRaw.police !== false,
    shake: setRaw.shake !== false, mode: setRaw.mode === "free" ? "free" : "chase",
    gfx: setRaw.gfxChosen && ["low","medium","high","ultra","max"].includes(setRaw.gfx) ? setRaw.gfx : "max",
    gfxChosen: !!setRaw.gfxChosen, gfxWarnSeen: !!setRaw.gfxWarnSeen,
    timeOfDay: ["auto","day","dusk","night"].includes(setRaw.timeOfDay) ? setRaw.timeOfDay : "auto",
    rain: !!setRaw.rain }; // Stage87 MAX default, manual lower remembered
  /* Stage373 allowlist projection: unknown/junk fields (up to the 250KB
     cap) were stored raw in every cloud account forever. Keep exactly the
     fields the client uses, clamp the few not yet shaped above. */
  { const cam = (out.camera && typeof out.camera === "object" && !Array.isArray(out.camera)) ? out.camera : {};
    const cnum = (x, d, lo, hi) => Number.isFinite(+x) ? Math.max(lo, Math.min(hi, +x)) : d;
    out.camera = { view: ["chase","top","high","close","hood"].includes(cam.view) ? cam.view : "chase",
      zoom: cnum(cam.zoom, 1, .55, 1.8), height: cnum(cam.height, 1, .55, 1.8),
      dist: cnum(cam.dist, 1, .55, 1.8), angle: cnum(cam.angle, 0, -75, 75) };
    const np = (out.nitroPrefs && typeof out.nitroPrefs === "object" && !Array.isArray(out.nitroPrefs)) ? out.nitroPrefs : {};
    out.nitroPrefs = { mine: np.mine === null || np.mine === undefined ? null
      : cnum(np.mine, 0, 0, 60) };
    out.nitroCdTotal = cnum(out.nitroCdTotal, 5, 0, 3600);
    out.redeemed = [...new Set((Array.isArray(out.redeemed) ? out.redeemed : [])
      .filter((c) => typeof c === "string" && c.length <= 40))].slice(-500); // Stage426 newest claims kept
    out.titlesSeen = [...new Set((Array.isArray(out.titlesSeen) ? out.titlesSeen : [])
      .filter((t) => typeof t === "string" && /^[a-z0-9-]{1,32}$/.test(t)))].slice(0, 100);
    out.titleChosen = !!out.titleChosen;
    out.revokeEpoch = acct ? Math.max(0, Math.trunc(+acct.revokeEpoch) || 0)
      : 0; /* Stage595 claimed epoch never pre-seeds past a future admin revoke */
    out.waypoint = (out.waypoint && Number.isFinite(+out.waypoint.x) && Number.isFinite(+out.waypoint.y))
      ? { x: Math.max(-12400, Math.min(12400, Math.round(+out.waypoint.x))),
          y: Math.max(-12400, Math.min(12400, Math.round(+out.waypoint.y))) } : null; /* Stage564 */
    out.v = Math.max(0, Math.min(100000, Math.floor(+out.v) || 0));
    const KEEP = ["abilities","ability","abilityEquipAt","ach","adminScoreAt",
      "adminSpeed","adminSpeedAt","bestScore","bp","camera","cameraAt","car",
      "carAt","cash","cashAt","character","characterAt","characters","custom",
      "customAt","customCarAt","daily","gfxAt","hearts","heartsAt","modeAt",
      "name","nitroCdEnd","nitroCdTotal","nitroPrefs","nitroPrefsAt","nitroUp",
      "owned","owner","ownerAbility","ownerAbilityAt","playerId","profile",
      "profileAt","questBase","questCycle","questTotal","quests","redeemed",
      "redeemedCodes","rngApplied","rngPendingId","score","scoreAt",
      "secretFound","secretMap","settings","settingsAt","stats","titleChosen",
      "titlesSeen","treasureDay","unlockedAll","v","weapon","weaponAmmo",
      "weaponAmmoAt","weaponAt","weaponEquipAt","weapons","wheelApplied",
      "revokeEpoch","waypoint","wheelPendingId","xmas"];
    const proj = {}; for (const k of KEEP) if (out[k] !== undefined) proj[k] = out[k];
    return proj; }
}

/* ----- Stage51 redeemable codes (owner-generated) -----
   Codes are stored HASHED (sha256 of normalized code) in the same data
   file as cloud accounts — plaintext never touches disk. Redemption is
   atomic (single-threaded check+increment+claim+persist before reply),
   one claim per identity (cloud account, else device id), guessing is
   rate-limited per IP, and ADMIN ONLY / owner cars can never be coded
   or redeemed. Owner authorization: owner code verified against the
   same hash the client uses, exchanged for a short-lived HMAC token.
   NOTE: on Render FREE the data file is ephemeral, so server codes can
   vanish on deploy/restart exactly like cloud accounts (panel says so). */
/* OWNER_HASH/ownerHash/normCode defined at top (Stage55 /admin login). */
const codeId = (c) => crypto.createHash("sha256").update("nv-code:" + normCode(c)).digest("hex");
const CODE_SECRET = crypto.randomBytes(32).toString("hex");
function codeToken() { const exp = Date.now() + 30 * 60000;
  const jti = crypto.randomBytes(9).toString("hex"); // Stage468 revocable
  const sig = crypto.createHmac("sha256", CODE_SECRET).update("codes:" + exp + "." + jti).digest("hex");
  return exp + "." + jti + "." + sig; }
function codeTokenOk(t) { if (!t || typeof t !== "string") return false;
  const parts = t.split(".");
  const exp = parts[0], jti = parts.length === 3 ? parts[1] : null,
    sig = parts.length === 3 ? parts[2] : parts[1];
  if (!exp || !sig || +exp < Date.now()) return false;
  if (jti && (tokenDeny.get(jti) || 0) > Date.now()) return false;
  const want = crypto.createHmac("sha256", CODE_SECRET)
    .update("codes:" + exp + (jti ? "." + jti : "")).digest("hex");
  const a = Buffer.from(sig), b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b); }
const codeRate = new Map(); // ip -> {n, until} for auth + redeem guessing
function codeRateOk(ip, max) { const now = Date.now(), r = codeRate.get(ip);
  if (r && r.until > now && r.n >= max) return false;
  if (!r || r.until <= now) codeRate.set(ip, { n: 1, until: now + 60000 });
  else r.n++;
  return true; }
// Stage457 failure-only redeem counting: a class redeeming a legit code on
// school NAT no longer locks itself out; only wrong guesses count.
const codeRateLocked = (ip, max) => { const r = codeRate.get(ip);
  return !!(r && r.until > Date.now() && r.n >= max); };
function codeRateFail(ip) { const now = Date.now(), r = codeRate.get(ip);
  if (!r || r.until <= now) codeRate.set(ip, { n: 1, until: now + 60000 }); else r.n++; }
const redeemAttempts = new Map(); // Stage485 per-account redeem cap bounds claims scans, school-NAT safe
function redeemAttemptOk(who) { const now = Date.now(), r = redeemAttempts.get(who);
  if (r && r.until > now && r.n >= 60) return false;
  if (!r || r.until <= now) redeemAttempts.set(who, { n: 1, until: now + 60000 });
  else r.n++;
  return true; }
/* Stage545 per-player RNG/Wheel cap: the old 40/min per-IP cap locked a
   whole school-NAT class out together. IP cap is now a flood ceiling;
   the real limit follows the signed-in player ID (replays don't count). */
function pidRateOk(map, pid, cap) { const now = Date.now(), k = "pid:" + pid, r = map.get(k);
  if (r && r.until > now && r.n >= cap) return false;
  if (!r || r.until <= now) map.set(k, { n: 1, until: now + 60000 });
  else r.n++;
  return true; }
/* Stage556 online code reward credited server-side atomically with the
   claim: crash/close after redeem can no longer burn the code. Returns
   an undo closure for persist-failure rollback. Duplicate car = $1,000
   (matches client). Offline global grant + report stays client-side:
   reportOnly never credits here. */
function creditCodeReward(acct, type, amount, car, key) {
  if (!acct.save) acct.save = sanitizeSave({ name: acct.user }, acct);
  const sv = acct.save, prevCash = sv.cash, prevCashAt = sv.cashAt;
  const prevOwned = Array.isArray(sv.owned) ? sv.owned.slice() : sv.owned;
  const prevKeys = Array.isArray(sv.redeemedCodes) ? sv.redeemedCodes.slice() : sv.redeemedCodes;
  sv.redeemedCodes = [...new Set([...(Array.isArray(sv.redeemedCodes) ? sv.redeemedCodes : []), key])].slice(-500);
  if (type === "car" && Number.isInteger(car)) {
    if (Array.isArray(sv.owned) && sv.owned.includes(car))
      sv.cash = clampCash((Number.isFinite(sv.cash) ? sv.cash : 0) + 1000);
    else sv.owned = [...new Set([...(Array.isArray(sv.owned) ? sv.owned : []), car])];
  } else {
    sv.cash = clampCash((Number.isFinite(sv.cash) ? sv.cash : 0) +
      Math.max(0, Math.min(10000000, Math.round(+amount) || 0)));
  }
  sv.cashAt = Date.now(); acct.updatedAt = Date.now();
  return { cashBalance: sv.cash, cashAt: sv.cashAt,
    undo() { sv.cash = prevCash; sv.cashAt = prevCashAt; sv.owned = prevOwned; sv.redeemedCodes = prevKeys; } };
}
function codePublic(id, c) { return { id, type: c.type, amount: c.amount || 0,
  car: Number.isInteger(c.car) ? c.car : -1, max: c.max, used: c.used,
  expiresAt: c.expiresAt || null, disabled: !!c.disabled, created: c.created }; }
function handleCodes(req, res, u, ip) {
  if (!u.pathname.startsWith("/api/codes/") || req.method !== "POST") return false;
  readBody(req, 8192, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    if (u.pathname === "/api/codes/logout") { // Stage468 revoke code token
      if (codeTokenOk(b.token)) { const pp = String(b.token).split(".");
        if (pp.length === 3) tokenDeny.set(pp[1], +pp[0]); }
      return json(res, 200, { ok: true }); }
    if (u.pathname === "/api/codes/auth") {
      if (ownerLocked(ip)) return json(res, 429, { error: "Too many wrong tries — locked.", retryAfter: ownerLocked(ip) });
      if (!ownerCodeOk(b.ownerCode)) { ownerFail(ip); return json(res, 401, { error: "Wrong owner code." }); }
      loginFails.delete(ip);
      return json(res, 200, { ok: true, token: codeToken(), storage: STORAGE_MODE });
    }
    if (u.pathname === "/api/codes/redeem") {
      if (codeRateLocked(ip, 20)) return json(res, 429, { error: "Too many tries. Wait a minute." });
      const code = normCode(b.code);
      if (code.length < 4 || code.length > 24) { codeRateFail(ip);
        return json(res, 400, { error: "Wrong code." }); }
      const id = codeId(code), c = acctStore.codes[id];
      if (!c) { codeRateFail(ip); return json(res, 404, { error: "Wrong code." }); }
      if (c.disabled) return json(res, 400, { error: "That code is disabled." });
      if (c.expiresAt && c.expiresAt < Date.now())
        return json(res, 400, { error: "That code expired." });
      if (c.type === "car" && (!Number.isInteger(c.car) || c.car < 0 ||
          c.car >= CAR_TIERS.length || (CAR_TIERS[c.car] === "ADMIN ONLY" || CAR_TIERS[c.car] === "LIMITED")))
        return json(res, 400, { error: "Admin Only cars can never come from a code." });
      let who = null;
      const auth = b.cloudToken ? authToken(b.cloudToken) : null;
      if (auth) who = "pid:" + ensurePid(auth.acct); // Stage82 ID identity, duplicates separate
      if (!who) return json(res, 401, { error: "Login again to redeem online." }); // Stage304 deviceId is attacker-chosen, never identity
      if (!redeemAttemptOk(who)) return json(res, 429, { error: "Too many redeem tries. Wait a minute." }); // Stage485
      c.claims = Array.isArray(c.claims) ? c.claims : [];
      if (c.claims.includes(who))
        return json(res, 400, { error: "You already redeemed that code." });
      if (c.used >= c.max)
        return json(res, 400, { error: "That code is maxed out." });
      c.used++; c.claims.push(who); // atomic: no await between check + claim
      const _cred = creditCodeReward(auth.acct, c.type, c.amount, c.car, code); /* Stage556 */
      if (!persistAccounts()) { c.used--; c.claims.pop(); _cred.undo(); /* Stage434 no fake success: claim rolls back if the store write fails */
        return json(res, 503, { error: "Server save failed — try redeeming again in a few seconds." }); }
      return json(res, 200, { ok: true, reward: { type: c.type,
        amount: c.amount || 0, car: Number.isInteger(c.car) ? c.car : -1,
        serverPaid: true, cashBalance: _cred.cashBalance, cashAt: _cred.cashAt } });
    }
    // everything below is owner-only management
    if (!codeTokenOk(b.token))
      return json(res, 401, { error: "Not authorized — enter the owner code first." });
    if (u.pathname === "/api/codes/list")
      return json(res, 200, { ok: true, storage: STORAGE_MODE,
        codes: Object.keys(acctStore.codes).map((id) => codePublic(id, acctStore.codes[id])) });
    if (u.pathname === "/api/codes/create") {
      const code = normCode(b.code);
      if (code.length < 8 || code.length > 24) /* Stage433 new codes 8+; legacy redeem unchanged */
        return json(res, 400, { error: "Code must be 8-24 letters/numbers." });
      const type = b.type === "car" ? "car" : "cash";
      const amount = Math.round(+b.amount || 0);
      const car = Math.round(+b.car);
      const max = Math.max(1, Math.min(100000, Math.round(+b.max || 1)));
      const expiresAt = Number.isFinite(b.expiresAt) && b.expiresAt > Date.now()
        ? Math.round(b.expiresAt) : null;
      if (type === "cash" && (amount < 1 || amount > 10000000))
        return json(res, 400, { error: "Cash amount must be $1-$10,000,000." });
      if (type === "car") {
        if (!giftableCar(car))
          return json(res, 400, { error: "Pick a valid car." });
        if ((CAR_TIERS[car] === "ADMIN ONLY" || CAR_TIERS[car] === "LIMITED"))
          return json(res, 400, { error: "Admin Only / owner cars can never be put in a code." });
      }
      const id = codeId(code);
      if (acctStore.codes[id])
        return json(res, 409, { error: "That code already exists." });
      acctStore.codes[id] = { type, amount: type === "cash" ? amount : 0,
        car: type === "car" ? car : -1, max, used: 0, claims: [],
        expiresAt, disabled: false, created: Date.now() };
      if (!persistAccounts()) { delete acctStore.codes[id]; /* Stage637 shown-once code must exist */
        return json(res, 503, { error: "Code NOT saved (disk write failed) — try again." }); }
      return json(res, 200, { ok: true, id, code: codePublic(id, acctStore.codes[id]) });
    }
    if (u.pathname === "/api/codes/update") {
      if (!/^[a-f0-9]{64}$/.test(String(b.id || ""))) return json(res, 404, { error: "Code not found." }); // Stage419 proto-pollution guard
      const c = Object.hasOwn(acctStore.codes, String(b.id)) ? acctStore.codes[String(b.id)] : null;
      if (!c) return json(res, 404, { error: "Code not found (server may have reset — recreate it)." });
      if (Number.isFinite(b.max))
        c.max = Math.max(c.used, Math.min(100000, Math.round(b.max)));
      if ("expiresAt" in b)
        c.expiresAt = Number.isFinite(b.expiresAt) && b.expiresAt > Date.now()
          ? Math.round(b.expiresAt) : null;
      if ("disabled" in b) c.disabled = !!b.disabled;
      persistAccounts();
      return json(res, 200, { ok: true, code: codePublic(String(b.id), c) });
    }
    if (u.pathname === "/api/codes/delete") {
      if (!/^[a-f0-9]{64}$/.test(String(b.id || "")) || !Object.hasOwn(acctStore.codes, String(b.id)))
        return json(res, 404, { error: "Code not found." });
      delete acctStore.codes[String(b.id)];
      persistAccounts();
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: "not found" });
  });
  return true;
}


/* ----- Stage52 GLOBAL signed codes + roles -----
   Global codes are self-contained signed tokens (ECDSA P-256). The reward
   payload + signature travel inside the code itself, so redemption works
   on any device, offline, and after this server's ephemeral storage is
   wiped. Only the PUBLIC key lives here/in the client; signing happens in
   the owner's admin panel with a key derived from the owner code they
   type (never stored, never embedded). This server additionally tracks
   counts/claims/revocations when online, and verifies signatures itself
   so forged/tampered codes fail everywhere. Admin Only cars are rejected
   at create (client), register, and redeem (here + client). */
const GC_PUB = { x: "f501cf0876293ce4c90a8224f3733adf8a1d34fc969ed59b39710f43a93e4f3a",
                 y: "1f44421daf7b0c028bee957d2da863196674edb29ffbd2994222eb03aa04230e" };
/* Legacy signing pubkey: global codes created before the Stage 75 owner-code
   change keep verifying; new codes sign with the new owner code (GC_PUB). */
const GC_PUB_LEGACY = { x: "92f99ab171b0a638da41b9a1e7bef41bfa907510ccc2bb852b9dd5f7c8f40cac",
                 y: "61ec5f23b0304130d996fb3898abd98a91c92f29fcecd1850f0f3eb71c2533d7" };
const EC_P = 2n ** 256n - 2n ** 224n + 2n ** 192n + 2n ** 96n - 1n;
const EC_A = EC_P - 3n;
const EC_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const EC_G = [0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n,
              0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n];
const ecMod = (a, m = EC_P) => ((a % m) + m) % m;
function ecPow(a, e, m = EC_P) { let r = 1n; a = ecMod(a, m);
  while (e) { if (e & 1n) r = r * a % m; a = a * a % m; e >>= 1n; } return r; }
const ecInv = (a, m = EC_P) => ecPow(a, m - 2n, m);
function ecAdd(p, q) { if (!p) return q; if (!q) return p;
  const [x1, y1] = p, [x2, y2] = q;
  if (x1 === x2 && ecMod(y1 + y2) === 0n) return null;
  const l = x1 === x2 ? ecMod((3n * x1 * x1 + EC_A) * ecInv(2n * y1))
                      : ecMod((y2 - y1) * ecInv(x2 - x1));
  const x3 = ecMod(l * l - x1 - x2);
  return [x3, ecMod(l * (x1 - x3) - y1)]; }
function ecMul(k, p = EC_G) { let r = null;
  while (k) { if (k & 1n) r = ecAdd(r, p); p = ecAdd(p, p); k >>= 1n; } return r; }
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32decode(str) { let bits = 0, val = 0; const out = [];
  for (const ch of str) { const i = B32.indexOf(ch); if (i < 0) return null;
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { bits -= 8; out.push((val >> bits) & 255); } }
  return Buffer.from(out); }
/* Payload (17 bytes): [ver=2][type 0=cash,1=car][amount 3B BE][car 1B]
   [max 3B BE][expiryDays 2B BE, 0=permanent][id 6B]. Code text:
   NV2-<LABEL>-<base32 payload>-<base32 signature r||s> */
function parseGlobalCode(raw) {
  const clean = String(raw || "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const m = clean.match(/^NV2-([A-Z0-9]{1,24})-([A-Z2-7]+)-([A-Z2-7]+)$/);
  if (!m) return null;
  const payload = b32decode(m[2]), sig = b32decode(m[3]);
  if (!payload || payload.length !== 17 || !sig || sig.length !== 64) return null;
  if (payload[0] !== 2) return null;
  const type = payload[1] === 1 ? "car" : payload[1] === 0 ? "cash" : null;
  if (!type) return null;
  const amount = payload.readUIntBE(2, 3), car = payload[5];
  const max = payload.readUIntBE(6, 3), expDays = payload.readUInt16BE(9);
  const id = payload.subarray(11, 17).toString("hex");
  if (max < 1 || max > 100000) return null;
  if (type === "cash" && (amount < 1 || amount > 10000000)) return null;
  if (type === "car" && (car >= CAR_TIERS.length)) return null;
  return { label: m[1], payload, sig, type, amount, car, max, id,
    expiresAt: expDays ? expDays * 86400000 : null };
}
const GC_KEYS = [GC_PUB, GC_PUB_LEGACY].map((Q) => { try { return crypto.createPublicKey({ key: {
  kty: "EC", crv: "P-256",
  x: Buffer.from(Q.x, "hex").toString("base64url"),
  y: Buffer.from(Q.y, "hex").toString("base64url") }, format: "jwk" }); } catch (e) { return null; } }).filter(Boolean);
function verifyGlobalCode(g) { // Stage268 native ECDSA: invalid codes no longer stall the whole server
  const r = BigInt("0x" + g.sig.subarray(0, 32).toString("hex"));
  const s = BigInt("0x" + g.sig.subarray(32, 64).toString("hex"));
  if (r < 1n || r >= EC_N || s < 1n || s >= EC_N) return false;
  const msg = Buffer.concat([Buffer.from("nitroverse-global-code-v2:"), g.payload]);
  for (const key of GC_KEYS) { try {
    if (crypto.verify("sha256", msg, { key, dsaEncoding: "ieee-p1363" }, g.sig)) return true;
  } catch (e) {} }
  return false;
}
function globalPublic(id, c) { return { id, global: true, label: c.label || "",
  type: c.type, amount: c.amount || 0, car: Number.isInteger(c.car) ? c.car : -1,
  max: c.max, used: c.used || 0, expiresAt: c.expiresAt || null,
  disabled: !!c.disabled, created: c.created || 0 }; }
function whoOf(b) {
  const auth = b.cloudToken ? authToken(b.cloudToken) : null;
  if (auth) return "pid:" + ensurePid(auth.acct); // Stage82 ID identity
  return null; // Stage304 PID only
}
function handleGlobalCodes(req, res, u, ip) {
  if (!u.pathname.startsWith("/api/codes/global-") || req.method !== "POST") return false;
  readBody(req, 8192, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    const g = parseGlobalCode(b.code);
    if (u.pathname === "/api/codes/global-redeem" ||
        u.pathname === "/api/codes/global-report") {
      if (codeRateLocked(ip, 30)) return json(res, 429, { error: "Too many tries. Wait a minute." });
      if (!g || !verifyGlobalCode(g)) { codeRateFail(ip);
        return json(res, 400, { error: "Wrong code (signature check failed)." }); }
      if (g.type === "car" && (CAR_TIERS[g.car] === "ADMIN ONLY" || CAR_TIERS[g.car] === "LIMITED"))
        return json(res, 400, { error: "Admin Only cars can never come from a code." });
      const who = whoOf(b);
      if (!who) return json(res, 400, { error: "Missing player identity." });
      if (!redeemAttemptOk(who)) return json(res, 429, { error: "Too many redeem tries. Wait a minute." }); // Stage485
      let rec = acctStore.globalCodes[g.id];
      const revoked = !!acctStore.revokedCodes[g.id] || (rec && rec.disabled);
      const reportOnly = u.pathname.endsWith("global-report");
      if (revoked)
        return json(res, 400, { error: "That code is disabled." });
      if (g.expiresAt && g.expiresAt < Date.now())
        return json(res, 400, { error: "That code expired." });
      if (!rec) { rec = { label: "GLOBAL-" + g.id.slice(0, 6).toUpperCase(), /* Stage507 label is unsigned: first redeemer cannot spoof admin list */ type: g.type, amount: g.amount, car: g.car,
        max: g.max, used: 0, claims: [], expiresAt: g.expiresAt,
        disabled: false, created: Date.now() };
        acctStore.globalCodes[g.id] = rec; } /* Stage516 dead codes never pollute the registry */
      rec.claims = Array.isArray(rec.claims) ? rec.claims : [];
      if (rec.claims.includes(who))
        return json(res, 200, { ok: true, already: true, used: rec.used, max: rec.max }); /* Stage372 no reward on already-claimed */
      if (rec.used >= rec.max)
        return json(res, 400, { error: "That code is maxed out." });
      rec.used++; rec.claims.push(who);
      const _gauth = !reportOnly && b.cloudToken ? authToken(b.cloudToken) : null;
      const _gcred = _gauth ? creditCodeReward(_gauth.acct, g.type, g.amount, g.car, "G:" + g.id) : null; /* Stage556 report path never credits (offline grant already applied) */
      if (!persistAccounts()) { rec.used--; rec.claims.pop(); if (_gcred) _gcred.undo();
        return json(res, 503, { error: "Server save failed — try again in a moment." }); }
      return json(res, 200, { ok: true, used: rec.used, max: rec.max,
        revoked: false, reward: reportOnly ? undefined
          : { type: g.type, amount: g.amount, car: g.car,
              serverPaid: !!_gcred, cashBalance: _gcred ? _gcred.cashBalance : undefined,
              cashAt: _gcred ? _gcred.cashAt : undefined } });
    }
    // owner-only management below
    if (!codeTokenOk(b.token))
      return json(res, 401, { error: "Not authorized — enter the owner code first." });
    if (u.pathname === "/api/codes/global-register") {
      if (!g || !verifyGlobalCode(g))
        return json(res, 400, { error: "Bad signed code." });
      if (g.type === "car" && (CAR_TIERS[g.car] === "ADMIN ONLY" || CAR_TIERS[g.car] === "LIMITED"))
        return json(res, 400, { error: "Admin Only / owner cars can never be put in a code." });
      let rec = acctStore.globalCodes[g.id];
      if (!rec) { rec = { label: g.label, type: g.type, amount: g.amount, car: g.car,
          max: g.max, used: 0, claims: [], expiresAt: g.expiresAt,
          disabled: false, created: Date.now() };
        acctStore.globalCodes[g.id] = rec; }
      rec.label = g.label; delete acctStore.revokedCodes[g.id]; rec.disabled = false;
      persistAccounts();
      return json(res, 200, { ok: true, code: globalPublic(g.id, rec) });
    }
    if (u.pathname === "/api/codes/global-list")
      return json(res, 200, { ok: true, storage: STORAGE_MODE,
        codes: Object.keys(acctStore.globalCodes).map((id) =>
          globalPublic(id, acctStore.globalCodes[id])),
        revoked: Object.keys(acctStore.revokedCodes) });
    if (u.pathname === "/api/codes/global-update") {
      const id = String(b.id || "");
      if (!/^[a-f0-9]{12}$/.test(id)) return json(res, 404, { error: "Code not found on server." }); // Stage419
      const rec = Object.hasOwn(acctStore.globalCodes, id) ? acctStore.globalCodes[id] : null;
      if (!rec && !b.code) return json(res, 404, { error: "Code not found on server." });
      if ("disabled" in b) {
        if (b.disabled) { acctStore.revokedCodes[id] = Date.now();
          if (rec) rec.disabled = true; }
        else { delete acctStore.revokedCodes[id]; if (rec) rec.disabled = false; }
      }
      if (rec && Number.isFinite(b.max))
        rec.max = Math.max(rec.used || 0, Math.min(100000, Math.round(b.max)));
      persistAccounts();
      return json(res, 200, { ok: true, id, disabled: !!acctStore.revokedCodes[id],
        code: rec ? globalPublic(id, rec) : null });
    }
    if (u.pathname === "/api/codes/global-delete") {
      // A signed code can't be un-issued; delete = revoke it online.
      const id = String(b.id || "");
      if (!/^[a-f0-9]{12}$/.test(id)) return json(res, 404, { error: "Code not found on server." }); // Stage419
      acctStore.revokedCodes[id] = Date.now();
      if (Object.hasOwn(acctStore.globalCodes, id)) acctStore.globalCodes[id].disabled = true;
      persistAccounts();
      return json(res, 200, { ok: true, revoked: true });
    }
    return json(res, 404, { error: "not found" });
  });
  return true;
}

/* ----- Stage52 roles: DEV MOD + ANNOUNCER (owner-assigned) -----
   Roles are keyed by cloud account username, stored server-side, and
   enforced here on every action — a forged client gets 403. ANNOUNCER:
   announcement banner only. DEV MOD: announce, kick, gift cash/car,
   wanted/teleport/settings/debug for self. Neither can ban/unban, use
   the code generator, assign roles, or touch owner stuff. */
const ROLE_PERMS = {
  announcer: ["announce"],
  devmod: ["announce", "kick", "gift", "giftcar", "wanted", "teleport",
           "settings", "spawn", "debug"],
};
const _legacyRoleIds = new Set(Object.entries(acctStore.roles) // Stage485 legacy recs not keyed by id
  .filter(([k, x]) => x && x.id && k !== x.id).map(([, x]) => x.id));
function roleOfAcct(acct) { if (!acct) return null;
  const r = (acct.id && acctStore.roles[acct.id]) ||
    (acct.id && _legacyRoleIds.has(acct.id)
      ? Object.values(acctStore.roles).find((x) => x.id === acct.id) : null) ||
    (acctStore.roles[userKey(acct.user)] && acctsByUser(acct.user).length===1 ? acctStore.roles[userKey(acct.user)] : null); // Stage421 scan only if legacy role exists
  if (r && r.at && acct.created && r.at < acct.created - 5000) return null; /* Stage372 role predating account = orphan, no inheritance */
  return r && ROLE_PERMS[r.role] ? r.role : null; }
function roleOfUser(user) { const list = acctsByUser(user);
  return list.length === 1 ? roleOfAcct(list[0]) : null; }
function roleOfToken(token) {
  const auth = token ? authToken(token) : null;
  return auth ? { user: auth.acct.user, id: ensurePid(auth.acct),
    role: roleOfAcct(auth.acct), owner: !!auth.acct.serverOwner } : null; /* Stage634 */
}
const announceRate = new Map(); // identity -> {n, until}
function announceRateOk(who) { const now = Date.now(), r = announceRate.get(who);
  if (r && r.until > now && r.n >= 6) return false;
  if (!r || r.until <= now) announceRate.set(who, { n: 1, until: now + 60000 });
  else r.n++;
  return true; }
function handleRoles(req, res, u, ip) {
  if (!(u.pathname.startsWith("/api/roles/") || u.pathname === "/api/servers/list" || u.pathname === "/api/nitro/rules") || req.method !== "POST") return false;
  readBody(req, 8192, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    if (u.pathname === "/api/nitro/rules") {
      if (!acctStore.nitroRules) acctStore.nitroRules = { devmod: 0, announcer: "normal" };
      if (b && b.rules) { // owner sets role cooldown permissions
        if (!codeTokenOk(b.token)) return json(res, 401, { error: "Owner authorization required." });
        const norm = (v) => v === "normal" ? "normal" : 0;
        acctStore.nitroRules = { devmod: norm(b.rules.devmod), announcer: norm(b.rules.announcer) };
        persistAccounts(); }
      return json(res, 200, { ok: true, rules: acctStore.nitroRules }); }
    if (u.pathname === "/api/servers/list") {
      // Stage53 SERVERS tab: owner + DEV MOD only. Announcer/normal/forged
      // requests are blocked; there is no public server list anywhere.
      const isOwner = codeTokenOk(b.token);
      const me = roleOfToken(b.cloudToken);
      if (!isOwner && !(me && me.role === "devmod"))
        return json(res, 403, { error: "Servers list is owner + DEV MOD only." });
      prune();
      const now = Date.now(), list = [];
      let total = 0;
      for (const [code, m] of rooms) {
        const meta = roomMeta.get(code) || { created: now, lastActive: now, hostId: null };
        const players = [];
        for (const [pid, p] of m) {
          if (!p.res && now - p.seen > 4000) continue; // left already
          players.push({ id: pid,
            name: (p.state && p.state.name) || "PLAYER",
            role: (p.state && p.state.role) || null,
            car: p.state ? p.state.car : null,
            online: !!p.res, joinedAt: p.joinedAt || p.seen,
            host: pid === meta.hostId });
        }
        if (!players.length) continue;
        players.sort((a, b2) => a.joinedAt - b2.joinedAt);
        if (!players.some((pl) => pl.host)) players[0].host = true;
        total += players.length;
        list.push({ code, count: players.length,
          host: (players.find((pl) => pl.host) || players[0]).name,
          created: meta.created, lastActive: meta.lastActive, players });
      }
      list.sort((a, b2) => b2.lastActive - a.lastActive);
      return json(res, 200, { ok: true, stage: 665, rooms: list, players: total,
        note: "Own-server rooms only; public relay rooms are not trackable." });
    }
    if (u.pathname === "/api/roles/me") {
      const me = roleOfToken(b.cloudToken);
      return json(res, 200, { ok: true, user: me ? me.user : null,
        role: me ? me.role : null, storage: STORAGE_MODE });
    }
    if (u.pathname === "/api/roles/list") {
      // Stage82: full role list is owner-only; others see only their own.
      if (codeTokenOk(b.token))
        return json(res, 200, { ok: true, storage: STORAGE_MODE,
          roles: Object.values(acctStore.roles)
            .map((r) => ({ id: r.id || null, user: r.user, role: r.role, at: r.at || 0 })) });
      const me = roleOfToken(b.cloudToken);
      return json(res, 200, { ok: true, storage: STORAGE_MODE,
        roles: me && me.role ? [{ id: me.id, user: me.user, role: me.role, at: 0 }] : [] });
    }
    if (u.pathname === "/api/roles/assign") {
      if (!codeTokenOk(b.token))
        return json(res, 401, { error: "Owner only — enter the owner code first." });
      const role = String(b.role || "").toLowerCase();
      if (!["devmod", "announcer", "none"].includes(role))
        return json(res, 400, { error: "Role must be devmod, announcer or none." });
      const found = findAcct(b.id || b.user || "");
      if (!found.acct)
        return json(res, 404, { error: found.matches.length > 1
          ? "That username matches " + found.matches.join(", ") + " — use the player ID."
          : "No account with that ID/username. They must login in game once first." });
      const acct = found.acct, user = acct.user, id = ensurePid(acct);
      const _prevRole = acctStore.roles[id], _prevLegacy = acctStore.roles[userKey(user)]; /* Stage626 rollback on disk failure */
      if (role === "none") { delete acctStore.roles[id];
        delete acctStore.roles[userKey(user)]; }
      else acctStore.roles[id] = { id, user, role, at: Date.now() };
      if (!persistAccounts()) {
        if (_prevRole) acctStore.roles[id] = _prevRole; else delete acctStore.roles[id];
        if (_prevLegacy) acctStore.roles[userKey(user)] = _prevLegacy;
        return json(res, 503, { error: "Role NOT saved (disk write failed) — try again." }); }
      auditLog("role-assign", { id, user, role });
      return json(res, 200, { ok: true, id, user, role: role === "none" ? null : role,
        roles: Object.values(acctStore.roles)
          .map((r) => ({ id: r.id || null, user: r.user, role: r.role, at: r.at || 0 })) });
    }
    if (u.pathname === "/api/roles/action") {
      const type = String(b.type || "");
      const me = roleOfToken(b.cloudToken);
      const isOwner = codeTokenOk(b.token) || !!(me && me.owner); /* Stage634 server-verified owner acts without code token */
      const role = isOwner ? "owner" : (me && me.role);
      const perms = isOwner ? null : (ROLE_PERMS[role] || []);
      if (!isOwner && !perms.includes(type))
        return json(res, 403, { error: "Your role (" + (role || "none") +
          ") cannot do that." });
      const who = isOwner ? "owner" : "pid:" + me.id;
      if (!isOwner && ["kick", "gift", "giftcar"].includes(type) &&
          !announceRateOk("roleact:" + who))
        return json(res, 429, { error: "Too many role actions. Wait a minute." });
      const room = cleanRoom(b.room), pid = cleanId(b.id);
      if (type === "announce") {
        if (!announceRateOk(who))
          return json(res, 429, { error: "Too many announcements. Wait a minute." });
        const message = String(b.message || "").replace(/[<>&"']/g, "").slice(0, 140);
        if (!message) return json(res, 400, { error: "empty announcement" });
        let delivered = 0;
        const targetRoom = cleanRoom(b.room);
        if (targetRoom) { // Stage53 announce to ONE room (servers tab)
          if (!rooms.has(targetRoom))
            return json(res, 404, { error: "That room is not active anymore." });
          delivered = broadcast(targetRoom, null, { admin: "announce", message,
            from: isOwner ? "OWNER" : me.user, role: role || "owner" });
        } else {
          for (const rm of rooms.keys())
            delivered += broadcast(rm, null, { admin: "announce", message,
              from: isOwner ? "OWNER" : me.user, role: role || "owner" });
        }
        if (!targetRoom) pushAnnounce(message, isOwner ? "OWNER" : me.user);
        auditLog("role-announce", { who, role, delivered, room: targetRoom || "all" });
        return json(res, 200, { ok: true, delivered, rooms: rooms.size,
          room: targetRoom || null });
      }
      if (["wanted", "teleport", "settings", "spawn", "debug"].includes(type)) {
        auditLog("role-" + type, { who, role });
        return json(res, 200, { ok: true, type, role,
          stats: type === "debug" ? { rooms: rooms.size,
            players: [...rooms.values()].reduce((n, m) => n + m.size, 0),
            uptime: Math.round(process.uptime()), storage: STORAGE_MODE } : undefined });
      }
      if (!pid) return json(res, 400, { error: "missing player id" });
      if (type === "kick") {
        const tp = rooms.get(room) && rooms.get(room).get(pid);
        const tRole = tp && tp.state ? tp.state.role : null;
        if (!isOwner && !tp) /* Stage510 no pre-kicking players who are not in the room */
          return json(res, 404, { error: "That player is not in this room." });
        if (!isOwner && (tRole === "owner" || tRole === "devmod"))
          return json(res, 403, { error: "DEV MOD cannot kick the owner or another DEV MOD." });
        kickEntry(room, pid, tp, 60000); /* Stage635 reload can't evade DEV MOD kick */
        sendTo(room, pid, { admin: "kick", message: "You were kicked by " +
          (isOwner ? "the owner." : me.user + " (DEV MOD).") });
        const p = rooms.get(room) && rooms.get(room).get(pid);
        if (p && p.res) { try { p.res.end(); } catch (e) {} }
        if (rooms.get(room)) rooms.get(room).delete(pid);
        broadcast(room, pid, { id: pid, gone: true });
        auditLog("role-kick", { who, room, id: pid });
        return json(res, 200, { ok: true });
      }
      if (type === "gift") { // Stage278 no self-gift, devmod cap + cooldown (mirrors /state)
        const _tp = rooms.get(room) && rooms.get(room).get(pid);
        if (!isOwner && !(_tp && _tp.state && _tp.state.authPid && _tp.state.playerId))
          return json(res, 403, { error: "DEV MOD gifts need a logged-in target." }); /* Stage348 unauthenticated room state hid self-gift mint */
        if (!isOwner && me && _tp.state.playerId === me.id)
          return json(res, 403, { error: "You cannot gift yourself." });
        if (!isOwner) { const _gl = giftRate.get(me.id) || 0;
          if (Date.now() - _gl < 5000) return json(res, 429, { error: "Gift cooldown — wait a few seconds." }); }
        const _rawAmt = Math.trunc(parseBig(b.amount));
        if (!(_rawAmt > 0)) return json(res, 400, { error: "bad amount" });
        const amount = Math.min(isOwner ? 10000000 : 1000000, _rawAmt);
        if (!isOwner && !devMintOk(me.id, amount, 0)) /* Stage517 daily mint cap */
          return json(res, 429, { error: "DEV MOD daily gift cap reached ($5M/day). Owner gifts are unlimited." });
        const delivered = sendTo(room, pid, { admin: "grant", amount });
        if (!isOwner && delivered) giftRate.set(me.id, Date.now()); /* Stage516 typo/offline target never burns cooldown */
        auditLog("role-gift", { who, room, id: pid, amount, delivered });
        if (!delivered) { if (!isOwner) devMintRefund(me.id, amount, 0); return json(res, 404, { error: "Player not connected — nothing sent.", delivered: false }); }
        return json(res, 200, { ok: true, amount, delivered });
      }
      if (type === "giftcar") { // Stage278 no self-giftcar
        const _tp2 = rooms.get(room) && rooms.get(room).get(pid);
        if (!isOwner && !(_tp2 && _tp2.state && _tp2.state.authPid && _tp2.state.playerId))
          return json(res, 403, { error: "DEV MOD gift cars need a logged-in target." }); /* Stage348 */
        if (!isOwner && me && _tp2.state.playerId === me.id)
          return json(res, 403, { error: "You cannot gift yourself a car." });
        if (!isOwner) { const _gl2 = giftRate.get(me.id) || 0; // Stage300 giftcar shares gift cooldown: no dupe-car cash mint loop
          if (Date.now() - _gl2 < 5000) return json(res, 429, { error: "Gift cooldown — wait a few seconds." }); }
        const car = Math.trunc(+b.car);
        if (!Number.isInteger(car) || car < 0 || car >= CAR_TIERS.length ||
            (CAR_TIERS[car] === "ADMIN ONLY" || CAR_TIERS[car] === "LIMITED"))
          return json(res, 400, { error: "bad car (Admin Only cars can never be gifted)" });
        const _dupeCash = isOwner ? 0 : dupePrizeFor(_tp2 && _tp2.state && _tp2.state.playerId, car); /* Stage638 */
        if (!isOwner && !devMintOk(me.id, _dupeCash, 1)) /* Stage517 */
          return json(res, 429, { error: "DEV MOD daily gift cap reached. Owner gifts are unlimited." });
        const delivered = sendTo(room, pid, { admin: "giftcar", car });
        if (!isOwner && delivered) giftRate.set(me.id, Date.now()); /* Stage516 */
        auditLog("role-giftcar", { who, room, id: pid, car, delivered });
        if (!delivered) { if (!isOwner) devMintRefund(me.id, _dupeCash, 1); return json(res, 404, { error: "Player not connected — nothing sent.", delivered: false }); }
        return json(res, 200, { ok: true, car, delivered });
      }
      return json(res, 400, { error: "unknown action" });
    }
    return json(res, 404, { error: "not found" });
  });
  return true;
}

function handleAccount(req, res, u, ip) {
  if (!u.pathname.startsWith("/api/account/") || req.method !== "POST") return false;
  const _syncPath = u.pathname === "/api/account/load" || u.pathname === "/api/account/save";
  // Stage321 flood ceiling restored (was comment-swallowed); real cap is failure-only per name
  if (!acctRateOk(ip + (_syncPath ? ":sync" : ":auth"), _syncPath ? 6000 : 300))
    { json(res, 429, { error: "Too many tries. Wait a minute." }); return true; }
  if (u.pathname === "/api/account/register" && !acctRateOk(ip + ":reg", 20)) { json(res, 429, { error: "Too many sign-ups. Wait a minute." }); return true; } // Stage212 store-bloat guard, school-NAT friendly
  const limit = (u.pathname === "/api/account/save" || u.pathname === "/api/account/register") ? 300000 : 4096;
  readBody(req, limit, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    if (u.pathname === "/api/account/register" || u.pathname === "/api/account/login") {
      const user = cleanUser(b.user), pass = String(b.pass || "");
      if (!/^[A-Za-z0-9_]{3,24}$/.test(user))
        return json(res, 400, { error: "Username: 3-24 letters, numbers or _" });
      const _minPass = 4; /* Stage509 register accepts legacy 4-5 char passwords so Chromebook restore after a wipe never locks out; client enforces 6+ for brand-new signups */
      if (pass.length < _minPass || pass.length > 128)
        return json(res, 400, { error: "Password needs at least " + _minPass + " characters." });
      if (authLocked(ip, user)) /* Stage371 register cannot bypass login lock */
        return json(res, 429, { error: "Too many wrong tries for that username. Wait a minute." }); // Stage308
      const sameName = acctsByUser(user);
      return (async () => { try {
      const passOk = async (a) => passMatches(pass, a, ip);
      if (u.pathname.endsWith("register")) {
        /* Stage74: duplicate usernames are allowed — same name + same
           password is the same person (exists), same name + different
           password is a NEW account with its own player ID. */
        if (sameName.length >= 5) return json(res, 409, { error: "Too many accounts with that username — login to one of them instead.", code: "too-many" });
        // Stage461 account-store hard cap (register only, never evict):
        // rotating sign-ups can't grow the store until saves crawl.
        const ACCT_CAP = Math.max(100, +process.env.NITROVERSE_ACCT_CAP || 20000);
        if (Object.keys(acctStore.users).length >= ACCT_CAP)
          return json(res, 503, { error: "Cloud accounts are full right now — existing accounts can still login.", code: "store-full" });
        let dupe = null; for (const a of sameName) if (await passOk(a)) { dupe = a; break; }
        if (dupe) { authFail(ip, user); return json(res, 409, { error: "That username + password already exists — login instead.", code: "exists" }); } /* Stage371 no PID leak */
        const salt = crypto.randomBytes(16).toString("hex");
        // Stage67: restore-register may carry the device save so the
        // account + progress land atomically (admin finds it at once).
        const carried = b.save ? sanitizeSave(b.save) : null;
        if (carried) carried.name = user;
        const fresh = { user, salt, hash: "", created: Date.now(),
          save: carried, updatedAt: carried ? Date.now() : 0, sessions: [] };
        fresh.hash = await hashPassAsync(pass, salt, ip);
        /* Stage332 close concurrent-register race: sameName was read
           before async hashing, so recheck cap + duplicate right
           before inserting (parallel signups could bypass both). */
        const nowSame = acctsByUser(user);
        if (Object.keys(acctStore.users).length >= ACCT_CAP)
          return json(res, 503, { error: "Cloud accounts are full right now — existing accounts can still login.", code: "store-full" });
        if (nowSame.length >= 5) return json(res, 409, { error: "Too many accounts with that username — login to one of them instead.", code: "too-many" });
        for (const a of nowSame) if (await passOk(a)) { authFail(ip, user);
          return json(res, 409, { error: "That username + password already exists — login instead.", code: "exists" }); }
        /* Stage499 final synchronous recheck: no await between here and insert, parallel signups can't exceed caps */
        if (Object.keys(acctStore.users).length >= ACCT_CAP || acctsByUser(user).length >= 5)
          return json(res, 409, { error: "Too many accounts with that username — login to one of them instead.", code: "too-many" });
        ensurePid(fresh, b.playerId || (carried && carried.playerId));
        if (carried) carried.playerId = fresh.id;
        acctStore.users[fresh.id] = fresh;
        const { token, sess, persisted } = newSession(fresh, deviceLabel(req, b.device));
        return json(res, 200, { ok: true, user, id: fresh.id, token, save: fresh.save, updatedAt: fresh.updatedAt,
          storage: STORAGE_MODE, persisted, stage: 665, cloudUsers: Object.keys(acctStore.users).length,
          devices: deviceList(fresh, sess.id) });
      }
      if (!sameName.length) { authFail(ip, user); return json(res, 404, { error: "No cloud account named \"" + user + "\" on the server. If you made it on another device, open the game there and login once to restore it — do not sign up again or you will start fresh.", code: "no-account", storage: STORAGE_MODE }); }
      let acct = null;
      for (const a of sameName) if (normPid(b.playerId) && a.id === normPid(b.playerId) && await passOk(a)) { acct = a; break; }
      if (!acct) for (const a of sameName) if (await passOk(a)) { acct = a; break; }
      if (!acct) { authFail(ip, user); return json(res, 401, { error: "Wrong password for \"" + user + "\". Check caps lock and try again.", code: "wrong-pass" }); }
      authFails.delete(authFailKey(ip, user)); // Stage308 success clears failures
      ensurePid(acct, b.playerId);
      if (acct.save) acct.save.playerId = acct.id;
      const { token, sess, persisted } = newSession(acct, deviceLabel(req, b.device), true); // Stage488
      return json(res, 200, { ok: true, user: acct.user, id: acct.id, token, save: acct.save,
        updatedAt: acct.updatedAt || 0, storage: STORAGE_MODE, persisted, stage: 665, cloudUsers: Object.keys(acctStore.users).length,
        devices: deviceList(acct, sess.id) });
      } catch (e) { if (e && e.code === "busy") return json(res, 429, { error: "Server busy — try again in a few seconds." });
        console.log("[account] auth failed:", e && e.message); return json(res, 500, { error: "Login failed — try again." }); } })();
    }
    const auth = authToken(b.token);
    if (!auth) return json(res, 401, { error: "Session expired — login again.", code: "bad-token" });
    const { acct, sess } = auth;
    ensurePid(acct);
    // Stage459 per-account sync cap: one account/token can't flood saves from
    // many networks (client syncs ~5/min/device; 120/min is generous).
    if (_syncPath && !acctRateOk("acct:" + acct.id + ":sync", 120))
      return json(res, 429, { error: "Syncing too fast — wait a minute." });
    if (u.pathname === "/api/account/owner-verify") {
      // Stage82: owner code verified server-side marks THIS account as
      // the server owner (the only way cloud owner flags are granted).
      if (ownerLocked(ip)) return json(res, 429, { error: "Too many wrong tries — locked.", retryAfter: ownerLocked(ip) });
      if (!ownerCodeOk(b.ownerCode)) { ownerFail(ip); return json(res, 401, { error: "Wrong owner code." }); }
      loginFails.delete(ip);
      acct.serverOwner = true;
      if (acct.save) acct.save = sanitizeSave(acct.save, acct);
      acct.updatedAt = Date.now();
      const persisted = persistAccounts();
      auditLog("owner-verify", { id: acct.id, user: acct.user });
      return json(res, 200, { ok: true, owner: true, save: acct.save,
        updatedAt: acct.updatedAt, persisted, stage: 665 });
    }
    if (u.pathname === "/api/account/load") {
      if (b.knownUpdatedAt && acct.updatedAt && +b.knownUpdatedAt === acct.updatedAt)
        return json(res, 200, { ok: true, unchanged: true, user: acct.user, id: acct.id,
          updatedAt: acct.updatedAt, storage: STORAGE_MODE, stage: 665,
          devices: deviceList(acct, sess.id) }); /* Stage515 no full save download when nothing changed */
      return json(res, 200, { ok: true, user: acct.user, id: acct.id, save: acct.save,
        updatedAt: acct.updatedAt || 0, storage: STORAGE_MODE, stage: 665,
        devices: deviceList(acct, sess.id) }); }
    if (u.pathname === "/api/account/save") {
      const clean = sanitizeSave(b.save, acct);
      if (!clean) return json(res, 400, { error: "bad save" });
      // Conflict guard: another device saved newer progress since this
      // device last synced — hand it back so the client merges instead
      // of overwriting (Stage49: a stale phone must not wipe progress).
      if (acct.save && (acct.updatedAt || 0) > 0 &&
          (!Number.isFinite(b.baseUpdatedAt) || (acct.updatedAt || 0) > b.baseUpdatedAt || b.baseUpdatedAt > (acct.updatedAt || 0) + 60000) && /* Stage555/651 missing or future base = conflict, not free overwrite */
          JSON.stringify(acct.save) !== JSON.stringify(clean))
        return json(res, 409, { error: "Newer progress on another device.",
          code: "conflict", save: acct.save, updatedAt: acct.updatedAt || 0,
          storage: STORAGE_MODE });
      clean.playerId = acct.id; acct.save = clean; acct.updatedAt = Date.now();
      const persisted = persistAccounts("sync");
      return json(res, 200, { ok: true, updatedAt: acct.updatedAt,
        storage: STORAGE_MODE, persisted,
        devices: deviceList(acct, sess.id) });
    }
    if (u.pathname === "/api/account/logout") {
      acct.sessions = acct.sessions.filter((x) => x.id !== sess.id);
      persistAccounts();
      return json(res, 200, { ok: true });
    }
    if (u.pathname === "/api/account/change-password") {
      // Stage469 change account password (not game/owner code): current
      // password required, other devices revoked, rollback on disk failure.
      return (async () => { try {
        const cur = String(b.currentPass || ""), np = String(b.newPass || "");
        if (np.length < 6 || np.length > 128) /* Stage499 */
          return json(res, 400, { error: "New password needs at least 6 characters." });
        if (np === cur) return json(res, 400, { error: "New password is the same as the current one." });
        if (authLocked(ip, acct.user))
          return json(res, 429, { error: "Too many wrong tries. Wait a bit." });
        if (!(await passMatches(cur, acct, ip))) { authFail(ip, acct.user);
          return json(res, 401, { error: "Current password is wrong." }); }
        for (const a of acctsByUser(acct.user))
          if (a !== acct && await passMatches(np, a, ip))
            return json(res, 409, { error: "That password is already used by another account with this username — pick a different one." });
        const oldSalt = acct.salt, oldHash = acct.hash, oldSess = acct.sessions;
        acct.salt = crypto.randomBytes(16).toString("hex");
        acct.hash = await hashPassAsync(np, acct.salt, ip);
        acct.sessions = acct.sessions.filter((x) => x.id === sess.id);
        acct.updatedAt = Date.now();
        if (!persistAccounts()) { acct.salt = oldSalt; acct.hash = oldHash;
          acct.sessions = oldSess; persistAccounts();
          return json(res, 503, { error: "Server could not save — password unchanged, try again." }); }
        authFails.delete(authFailKey(ip, acct.user));
        return json(res, 200, { ok: true, devices: deviceList(acct, sess.id) });
      } catch (e) { if (e && e.code === "busy")
          return json(res, 429, { error: "Server busy — try again in a few seconds." });
        return json(res, 500, { error: "Password change failed — try again." }); } })();
    }
    if (u.pathname === "/api/account/revoke-others") {
      acct.sessions = acct.sessions.filter((x) => x.id === sess.id);
      persistAccounts();
      return json(res, 200, { ok: true, devices: deviceList(acct, sess.id) });
    }
    return json(res, 404, { error: "not found" });
  });
  return true;
}


/* ----- Stage62 FULL admin panel on /admin -----
   One owner-session-only endpoint behind every dashboard tab:
   HOME stats/accounts, MY MONEY, UNLOCK, PLAYERS, SERVERS, CODES
   (server + GLOBAL signed), MY GAME, COMMANDS (existing endpoint),
   AUDIT. Money/unlock/score/settings write the CLOUD account save and
   appear in game on next login/sync; online room players also get the
   live admin event where one exists. Global signed codes are signed
   here only when the owner re-enters the owner code for that create —
   verified against the hash, key derived in memory, never stored. */
const ALL_ABILITY_NAMES = ABILITIES.map((a) => a[0]).concat(
  ["Owner Wrath", "God Mode", "Admin Black Hole", "Owner Everything"]);
const ADMIN_ABILITY_NAMES = ["Owner Wrath", "God Mode", "Admin Black Hole", "Owner Everything"];
/* Stage71 UPGRADE ALL VEHICLES: same rarity caps + cost curve as the
   client garage (LIMITED uses the client default max 20). */
const NITRO_MAX = { COMMON: 20, RARE: 35, EPIC: 50, LEGENDARY: 65, MYTHIC: 80,
  GODLY: 90, CELESTIAL: 95, VOID: 100, OMEGA: 105, SECRET: 108, GLITCH: 110,
  EXE: 110, "ADMIN ONLY": 110, LIMITED: 20 };
/* Stage72: ~80% cheaper, identical curve to client costFor. */
const nitroCostFor = (lvl) => Math.round(50 * Math.pow(lvl + 1, 1.35) / 10) * 10;
function nitroUpgradeAllPlan(s) {
  const owned = [...new Set((Array.isArray(s.owned) ? s.owned : [])
    .filter((i) => Number.isInteger(i) && i >= 0 && i < CAR_TIERS.length))];
  const up = (s.nitroUp && typeof s.nitroUp === "object") ? s.nitroUp : {};
  let need = 0, levels = 0, cost = 0; const rows = [];
  for (const i of owned) {
    const max = NITRO_MAX[CAR_TIERS[i]] || 20;
    const lvl = Math.max(0, Math.min(max, Math.round(+up[i] || 0)));
    if (lvl < max) { need++; levels += max - lvl; let c = 0;
      for (let l = lvl; l < max; l++) c += nitroCostFor(l);
      cost += c; rows.push({ i, lvl, max, cost: c }); } }
  return { owned: owned.length, need, levels, cost, rows,
    cash: Math.round(+s.cash || 0) };
}
function acctSummary(acct) {
  const s = acct.save || {};
  const st = (s.settings && typeof s.settings === "object") ? s.settings : {};
  return { id: ensurePid(acct), user: acct.user, cash: Math.round(+s.cash || 0),
    cars: Array.isArray(s.owned) ? s.owned.length : 0,
    abilities: Array.isArray(s.abilities) ? s.abilities.length : 0,
    weapons: Array.isArray(s.weapons) ? s.weapons.length : 0,
    characters: Array.isArray(s.characters) ? s.characters.length : 0,
    bestScore: Math.round(+s.bestScore || +s.score || 0),
    owner: !!acct.serverOwner, role: roleOfAcct(acct),
    nitro: (() => { const p = nitroUpgradeAllPlan(s);
      return { owned: p.owned, need: p.need, levels: p.levels, cost: p.cost }; })(),
    settings: { traffic: st.traffic !== false, police: st.police !== false,
      shake: st.shake !== false, mode: st.mode === "free" ? "free" : "chase",
      gfx: ["low","medium","high","ultra","max"].includes(st.gfx) ? st.gfx : "max" },
    updatedAt: acct.updatedAt || 0, devices: (acct.sessions || []).length };
}
/* Stage67: admin lookup is case-insensitive and accepts a unique
   partial name (eason -> Eason5643). Ambiguous partials list matches. */
function findAcct(name) {
  const raw = String(name || "").trim();
  const byId = acctById(raw); // Stage74: player ID is THE target
  if (byId) return { acct: byId, matches: [byId.user + " (" + byId.id + ")"] };
  const q = userKey(raw);
  if (!q) return { acct: null, matches: [] };
  const hits = acctsByUser(raw); /* Stage432 exact username or PID only — partial names can't hit the wrong account */
  return { acct: hits.length === 1 ? hits[0] : null,
    matches: hits.map((a) => a.user + " (" + ensurePid(a) + ")") };
}
function ensureAcctSave(acct) {
  if (!acct.save) acct.save = sanitizeSave({ name: acct.user }, acct);
  acct.save.playerId = ensurePid(acct);
  return acct.save;
}
function stampCash(s) { s.cashAt = Date.now(); } // Stage74 newest cash wins
function stampScore(s) { s.scoreAt = Date.now(); s.adminScoreAt = Date.now(); } // Stage115 admin set may lower best
function findOnlineByName(name) {
  const q = String(name || "").toLowerCase(), qid = normPid(name);
  for (const [room, m] of rooms) for (const [pid, p] of m)
    if (p.state && (qid ? (p.state.authPid && p.state.playerId === qid)
        : (p.state.name || "").toLowerCase() === q))
      return { room, id: pid, name: p.state.name, playerId: p.state.playerId || null };
  return null;
}
function b32encode(buf) { let bits = 0, val = 0, out = "";
  for (const b of buf) { val = (val << 8) | b; bits += 8;
    while (bits >= 5) { bits -= 5; out += B32[(val >> bits) & 31]; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out; }
function signGlobalCode(ownerCode, label, type, amount, car, max, expiresAt) {
  // Same derivation/payload as the client (Stage52): key from owner code,
  // memory only. Payload: [2][type][amount 3B][car][max 3B][expDays 2B][id 6B]
  const h = crypto.createHash("sha256")
    .update("nitroverse-global-code-signing-v1:" + normCode(ownerCode)).digest("hex");
  const d = (BigInt("0x" + h) % (EC_N - 1n)) + 1n;
  const idB = crypto.randomBytes(6);
  const expDays = expiresAt ? Math.ceil(expiresAt / 86400000) : 0;
  const payload = Buffer.from([2, type === "car" ? 1 : 0,
    (amount >> 16) & 255, (amount >> 8) & 255, amount & 255,
    type === "car" ? car : 0,
    (max >> 16) & 255, (max >> 8) & 255, max & 255,
    (expDays >> 8) & 255, expDays & 255, ...idB]);
  const z = BigInt("0x" + crypto.createHash("sha256")
    .update("nitroverse-global-code-v2:").update(payload).digest("hex"));
  for (;;) {
    const k = (BigInt("0x" + crypto.randomBytes(32).toString("hex")) % (EC_N - 1n)) + 1n;
    const R = ecMul(k), r = ecMod(R[0], EC_N); if (!r) continue;
    const s = ecMod(ecInv(k, EC_N) * (z + r * d), EC_N); if (!s) continue;
    const sig = Buffer.concat([
      Buffer.from(r.toString(16).padStart(64, "0"), "hex"),
      Buffer.from(s.toString(16).padStart(64, "0"), "hex")]);
    return { code: "NV2-" + label + "-" + b32encode(payload) + "-" + b32encode(sig),
      id: idB.toString("hex") };
  }
}
let _adminDataCache = null; /* Stage602 panel auto-refresh payload cache */
function handleAdminPanel(req, res, ip) {
  if (!adminRateOk(ip)) return json(res, 429, { error: "Too many admin actions. Wait a minute." });
  return readBody(req, 8192, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    const action = String(b.action || "");
    const done = (message, extra) => { if (!_persistOk) message += " ⚠️ Cloud write failed — retrying in 5s, do not restart yet."; /* Stage603 honest admin */
      auditLog("panel-" + action,
        { user: b.user || undefined, message: String(message).slice(0, 120) });
      return json(res, 200, Object.assign({ ok: true, message }, extra || {})); };
    const fail = (error, code) => { auditLog("panel-failed-" + action,
        { user: b.user || undefined, error });
      return json(res, code || 400, { error }); };
    const needAcct = () => {
      const { acct, matches } = findAcct(b.id || b.user || "");
      if (!acct) {
        const all = Object.values(acctStore.users).map((a) => a.user + " (" + ensurePid(a) + ")");
        fail(matches.length > 1
          ? "\"" + cleanUser(b.user) + "\" matches more than one account: " +
            matches.join(", ") + ". Use the player ID (NV-XXXXXX)."
          : "No cloud account named \"" + cleanUser(b.user) + "\". " +
            (all.length
              ? "Cloud accounts that exist: " + all.slice(0, 12).join(", ") +
                (all.length > 12 ? " (+" + (all.length - 12) + " more on HOME)" : "") + "."
              : "There are 0 cloud accounts right now — the player must open the game and LOGIN with username + password once (the game pass alone does not create a cloud account)."), 404);
        return null; }
      return acct; };

    if (action !== "data") _adminDataCache = null; /* Stage632 panel never stale after an action */
    if (action === "data") {
      if (_adminDataCache && Date.now() - _adminDataCache.at < 2000)
        return json(res, 200, _adminDataCache.payload); /* Stage602 */
      prune();
      const players = [];
      for (const [r, m] of rooms) for (const [pid, p] of m)
        if (p.state) players.push({ room: r, id: pid, playerId: p.state.playerId || null, name: p.state.name,
          car: p.state.car, x: p.state.x, y: p.state.y, online: !!p.res });
      const servers = [...rooms.entries()].map(([room, m]) => {
        const meta = roomMeta.get(room) || {};
        const hostP = meta.hostId && m.get(meta.hostId);
        return { room, players: m.size,
          host: hostP && hostP.state ? hostP.state.name : meta.hostId || null,
          created: meta.created || 0, lastActive: meta.lastActive || 0,
          playerList: [...m.entries()].filter(([, p]) => p.state)
            .map(([pid, p]) => ({ id: pid, playerId: p.state.playerId || null, name: p.state.name })) }; });
      const _payload = { ok: true, stage: 665,
        stats: { rooms: rooms.size, players: players.length,
          cloudUsers: Object.keys(acctStore.users).length, bans: bans.size,
          codes: Object.keys(acctStore.codes).length +
            Object.keys(acctStore.globalCodes).length,
          roles: Object.keys(acctStore.roles).length, storage: STORAGE_MODE,
          uptime: process.uptime() },
        players, servers, carTiers: CAR_TIERS.map((t, i) => i === 130 ? "OWNER ONLY" : t), // Stage71 EASON DEMON badge in admin
        accounts: Object.values(acctStore.users)
          .sort((x, y) => (Math.round(+(y.save||{}).bestScore || +(y.save||{}).score || 0))
            - (Math.round(+(x.save||{}).bestScore || +(x.save||{}).score || 0)))
          .slice(0, 200).map(acctSummary), /* Stage538 sort+slice before summary; Stage515 top 200 */
        accountsTotal: Object.keys(acctStore.users).length,
        roles: Object.values(acctStore.roles).map((r) => ({ id: r.id || null, user: r.user, role: r.role })),
        nitroRules: acctStore.nitroRules || { devmod: 0, announcer: "normal" },
        codes: { server: Object.keys(acctStore.codes).map((id) =>
            codePublic(id, acctStore.codes[id])),
          global: Object.keys(acctStore.globalCodes).map((id) =>
            globalPublic(id, acctStore.globalCodes[id])),
          revoked: Object.keys(acctStore.revokedCodes).length },
        audit: audit.slice(0, 80) };
      _adminDataCache = { at: Date.now(), payload: _payload };
      return json(res, 200, _payload);
    }
    if (action === "account") {
      const acct = needAcct(); if (!acct) return;
      return json(res, 200, { ok: true, account: acctSummary(acct) });
    }
    if (action === "money") {
      const acct = needAcct(); if (!acct) return;
      const amount = clampCash(parseBig(b.amount));
      const mode = ["add", "remove", "set"].includes(b.mode) ? b.mode : "add";
      if (mode !== "set" && !amount) return fail("Type an amount above $0.");
      const s = ensureAcctSave(acct), before = Math.round(+s.cash || 0);
      s.cash = mode === "add" ? clampCash(before + amount)
        : mode === "remove" ? Math.max(0, before - amount) : amount;
      stampCash(s); acct.updatedAt = Date.now();
      if (!persistAccounts()) { s.cash = before; /* Stage627 no fake money success */
        return fail("Money NOT saved (disk write failed) — try again.", 503); }
      const t = findOnlineByName(acct.id);
      let live = false;
      if (t) live = sendTo(t.room, t.id, { admin: "cashset", cash: s.cash, cashAt: s.cashAt });
      return done(acct.user + " money: $" + fmtBig(before) + " → $" +
        fmtBig(s.cash) + " [" + acct.id + "]" + (live ? " (sent live too)." :
        " (cloud — game pulls it within ~4s, solo too)."));
    }
    if (action === "unlock") {
      const acct = needAcct(); if (!acct) return;
      const what = ["cars", "abilities", "all"].includes(b.what) ? b.what : "all";
      const s = ensureAcctSave(acct);
      /* Stage82: admin unlock of the eason5643 account marks it server
         owner (owner-authenticated panel = admin grant); a save merely
         claiming owner:true no longer counts. */
      const isOwnerAcct = !!acct.serverOwner; // Stage297 username alone never promotes to server owner
      if (isOwnerAcct) { acct.serverOwner = true; s.owner = true; }
      if (what !== "abilities") {
        const top = isOwnerAcct ? 132 : 130; // owner car + LIMITED sleigh only via owner/event
        s.owned = [...new Set([...(s.owned || []),
          ...Array.from({ length: top }, (_, i) => i)])];
        s.characters = [...new Set([...(s.characters || [0]),
          ...(isOwnerAcct ? [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]
                          : [0,1,2,3,4,5,6,7,8,9,10,11,12])])];
      }
      if (what !== "cars") {
        const names = isOwnerAcct ? ALL_ABILITY_NAMES
          : ALL_ABILITY_NAMES.filter((a) => !ADMIN_ABILITY_NAMES.includes(a));
        s.abilities = [...new Set([...(s.abilities || []), ...names])];
      }
      if (what === "all") { // EVERYTHING possible + auto-upgrade flag
        acct.serverUnlockAll = true; // Stage82 server-owned flag
        s.unlockedAll = true;
        s.weapons = isOwnerAcct ? [0,1,2,3,4,5,6] : [0,1,2,3,4,5];
        s.weaponAmmo = s.weaponAmmo || {};
        for (const i of s.weapons) if (!s.weaponAmmo[i])
          s.weaponAmmo[i] = { mag: [12,32,6,30,5,120,200][i], reserve: i === 6 ? 9999 : 240 };
        if (!s.weapons.includes(s.weapon)) s.weapon = 0; // Stage84 unlock preserves equipped, fallback starter
        s.ach = [...new Set([...(s.ach || []), ...['drive','pick25','shock10','cars10','score10k','dist10k','dist100k','speed90','speed107','nitro30','nitro180','smash50','smash250','prop25','prop100','wanted4','wanted7','escape5','gift50','gift250','cars25','cars75','carsAll','tierGodly','tierCelestial','tierExe','abil5','abil15','abilAll','secret3','secret6','boat60','questAll','bp10','bp25','bp50','rng10','rng50','wheel5','wheel25','mpJoin','mp5min','score25k','score100k','cashEarn10k','cashEarn100k','cash50k']])];
        s.bp = [...new Set([...(s.bp || []), ...Array.from({ length: 50 }, (_, i) => i + 1)])];
        s.quests = [...new Set([...(s.quests || []), ...['gift5','gift10','gift20','shock2','shock3','shock6','smash5','smash12','smash25','mix1','mix2','mix3']])];
        s.questTotal = Math.max(s.questTotal || 0, 12);
        s.secretFound = [0,1,2,3,4,5,6,7]; // Stage321 all 8 secret spots
        s.secretMap = { shards: [0,1,2], unlocked: true, reward: true, visits: Math.max(1, (s.secretMap && s.secretMap.visits) || 0) }; // Stage85
        s.xmas = s.xmas && typeof s.xmas === "object" ? s.xmas : { gifts: 0, claimed: [] };
        if (isOwnerAcct) s.xmas.gifts = Math.max(s.xmas.gifts || 0, 100); // Stage508 non-owner Unlock Everything must not fake Christmas proof
        s.xmas.claimed = [...new Set([...(s.xmas.claimed || []),
          ...(isOwnerAcct ? ["cash10","ability25","title40","sleigh60","cash80","santa100"]
            : ["cash10","ability25","title40","cash80"])])];
        s.nitroUp = s.nitroUp || {};
        for (const i of s.owned) s.nitroUp[i] = 110;
        s.titlesSeen = null; // client re-derives all titles from unlockedAll
      }
      acct.updatedAt = Date.now(); persistAccounts();
      const t = findOnlineByName(acct.id);
      let live = false;
      if (t) live = sendTo(t.room, t.id, { admin: "unlockall", what, owner: isOwnerAcct });
      return done("Unlocked " + what + " for " + acct.user + " (" +
        s.owned.length + "/132 cars, " + s.abilities.length + "/28 abilities, " +
        (s.characters || []).length + " characters, " + (s.weapons || []).length +
        " weapons, " + (s.ach || []).length + " achievements, " + (s.bp || []).length +
        "/50 Battle Pass, quests/secrets/Christmas/profile all)" +
        (live ? " — sent live too." : " — cloud, appears on next login/sync."));
    }
    if (action === "revoke-owner" || action === "revoke-unlock") { /* Stage544 owner/unlock grants are revocable */
      const acct = needAcct(); if (!acct) return;
      if (action === "revoke-owner") acct.serverOwner = false;
      else acct.serverUnlockAll = false;
      acct.revokeEpoch = (acct.revokeEpoch || 0) + 1; /* Stage583 client merge honors revocation */
      acct.save = sanitizeSave(ensureAcctSave(acct), acct);
      acct.updatedAt = Date.now();
      auditLog(action, { user: acct.user, id: acct.id });
      if (!persistAccounts()) return fail("Revoke NOT saved (disk write failed) — try again.", 503); /* Stage583 honest persist */
      return done(acct.user + " " + action + " done — applies on next login/sync. Collection already granted stays; owner/unlock flags + auto-upgrade stop.",
        { persisted: true });
    }
    if (action === "giftcar-user") {
      const acct = needAcct(); if (!acct) return;
      const car = Math.trunc(+b.car);
      if (!giftableCar(car)) // LIMITED sleigh 131 + owner 130 never gifted
        return fail("Pick a car #0-129 (owner car 130 can never be gifted).");
      const s = ensureAcctSave(acct);
      const had = (s.owned || []).includes(car);
      s.owned = [...new Set([...(s.owned || []), car])];
      acct.updatedAt = Date.now(); persistAccounts();
      const t = findOnlineByName(acct.id);
      if (t) sendTo(t.room, t.id, { admin: "giftcar", car });
      return done((had ? acct.user + " already had car #" + car + "."
        : "Gave car #" + car + " (" + CAR_TIERS[car] + ") to " + acct.user + ".") +
        " Cloud saved.");
    }
    if (action === "score-user") {
      const acct = needAcct(); if (!acct) return;
      const amount = Math.trunc(parseBig(b.amount));
      const s = ensureAcctSave(acct);
      const cur = Math.round(+s.bestScore || +s.score || 0);
      const next = Math.max(0, Math.min(SCORE_MAX,
        b.mode === "add" ? cur + amount : amount));
      s.bestScore = next; s.score = next; stampScore(s);
      acct.updatedAt = Date.now(); persistAccounts();
      const t = findOnlineByName(acct.id);
      if (t) sendTo(t.room, t.id, { admin: "score", amount: next, add: false });
      return done(acct.user + " best score = " + fmtBig(next) + " (cloud saved).");
    }
    if (action === "settings-user") {
      const acct = needAcct(); if (!acct) return;
      const s = ensureAcctSave(acct), given = b.settings || {};
      const _oldMode = (s.settings || {}).mode, _oldGfx = (s.settings || {}).gfx;
      const _patch = {}; // Stage321 partial admin settings never flip omitted mode/toggles
      for (const k of ["traffic","police","shake"]) if (k in given) _patch[k] = given[k] !== false;
      if (given.mode === "free" || given.mode === "chase") _patch.mode = given.mode;
      if (["low","medium","high","ultra","max"].includes(given.gfx)) { _patch.gfx = given.gfx; _patch.gfxChosen = true; } /* Stage386 admin-set gfx sticks (sanitize reset it to MAX) */
      s.settings = Object.assign({ mode: "chase", gfx: "max" }, s.settings || {}, _patch);
      s.settingsAt = Date.now();
      if (s.settings.mode !== _oldMode) s.modeAt = s.settingsAt; // Stage253 stamp only real changes:
      if (given.gfx && s.settings.gfx !== _oldGfx) s.gfxAt = s.settingsAt; // admin save can't revert player's Free Roam / MAX
      acct.updatedAt = Date.now(); persistAccounts();
      const t = findOnlineByName(acct.id);
      if (t) sendTo(t.room, t.id, { admin: "settings", settings: s.settings });
      return done("Settings saved for " + acct.user + ": traffic " +
        (s.settings.traffic ? "ON" : "OFF") + ", police " +
        (s.settings.police ? "ON" : "OFF") + ", shake " +
        (s.settings.shake ? "ON" : "OFF") + ", mode " + s.settings.mode + ".");
    }
    if (action === "heal-user" || action === "wanted-user") {
      // Stage458: name with a cloud account resolves to its logged-in PID only,
      // so a room name-impostor can't steal a heal or eat a wanted.
      const _ca = normPid(b.id || b.user) ? null : findAcct(b.id || b.user || "").acct;
      const t = _ca ? findOnlineByName(_ca.id) : findOnlineByName(b.id || b.user);
      if (!t) return fail(cleanUser(b.user) +
        " is not online in a room right now (heal/wanted need them online).");
      if (action === "heal-user") { if (!sendTo(t.room, t.id, { admin: "heal" })) // Stage429 honest delivery
          return fail(t.name + " connection dropped — heal not delivered.");
        return done("Healed " + t.name + " (hearts + repair)."); }
      const stars = Math.max(0, Math.min(7, Math.round(+b.stars || 1)));
      if (!sendTo(t.room, t.id, { admin: "wanted", stars }))
        return fail(t.name + " connection dropped — wanted not delivered.");
      return done(t.name + " wanted = ★" + stars + ".");
    }
    if (action === "role") {
      const role = String(b.role || "").toLowerCase();
      if (!["devmod", "announcer", "none"].includes(role))
        return fail("Role must be devmod, announcer or none.");
      const acct = needAcct(); if (!acct) return;
      const id = ensurePid(acct);
      const _pr = acctStore.roles[id], _pl = acctStore.roles[userKey(acct.user)]; /* Stage627 */
      if (role === "none") { delete acctStore.roles[id];
        delete acctStore.roles[userKey(acct.user)]; }
      else acctStore.roles[id] = { id, user: acct.user, role, at: Date.now() };
      if (!persistAccounts()) {
        if (_pr) acctStore.roles[id] = _pr; else delete acctStore.roles[id];
        if (_pl) acctStore.roles[userKey(acct.user)] = _pl;
        return fail("Role NOT saved (disk write failed) — try again.", 503); }
      return done(acct.user + " (" + id + ") role = " + role + ".");
    }
    if (action === "upgrade-all") {
      const acct = needAcct(); if (!acct) return;
      const s = ensureAcctSave(acct);
      const p = nitroUpgradeAllPlan(s);
      if (!p.need) return done("⭐ All " + p.owned + " owned vehicles of " +
        acct.user + " already max nitro. Nothing charged.");
      if (p.cash < p.cost) return fail("❌ " + acct.user + " needs $" +
        fmtBig(p.cost - p.cash) + " more Custom Cash to max " +
        p.need + " vehicles ($" + fmtBig(p.cost) + " total, has $" +
        fmtBig(p.cash) + "). Nothing charged, nothing upgraded.");
      const before = p.cash;
      s.cash = before - p.cost; stampCash(s); // deducted once
      s.nitroUp = (s.nitroUp && typeof s.nitroUp === "object") ? s.nitroUp : {};
      for (const r of p.rows) s.nitroUp[r.i] = r.max; // owned only
      acct.updatedAt = Date.now(); persistAccounts();
      const t = findOnlineByName(acct.id);
      let live = false;
      if (t) live = sendTo(t.room, t.id,
        { admin: "nitroupgradeall", nitroUp: s.nitroUp, cash: s.cash, cashAt: s.cashAt });
      return done("🔥 Upgraded " + p.need + " vehicles of " + acct.user +
        " to max nitro (+" + p.levels + " levels) for $" +
        fmtBig(p.cost) + " — cash $" + fmtBig(before) +
        " → $" + fmtBig(s.cash) + "." +
        (live ? " Sent live too." : " Cloud — appears on next login/sync."),
        { nitro: { owned: p.owned, need: 0, levels: p.levels, cost: p.cost } });
    }
    if (action === "nitro-rules") {
      const norm = (v) => v === "normal" ? "normal" : 0;
      acctStore.nitroRules = { devmod: norm(b.devmod), announcer: norm(b.announcer) };
      persistAccounts();
      return done("Nitro role rules saved: DEV MOD " +
        (acctStore.nitroRules.devmod === "normal" ? "normal 5s" : "no cooldown") +
        ", ANNOUNCER " +
        (acctStore.nitroRules.announcer === "normal" ? "normal 5s" : "no cooldown") + ".");
    }
    if (action === "announce") {
      const message = String(b.message || "").replace(/[<>&"']/g, "").slice(0, 140);
      if (!message) return fail("Type an announcement first.");
      const room = cleanRoom(b.room);
      if (room) {
        if (!rooms.has(room)) return fail("That room is not active anymore.", 404);
        const delivered = broadcast(room, null,
          { admin: "announce", message, from: "OWNER" });
        return done("Announced to room " + room + " (" + delivered + " player(s)).");
      }
      let delivered = 0;
      for (const rm of rooms.keys())
        delivered += broadcast(rm, null, { admin: "announce", message, from: "OWNER" });
      pushAnnounce(message, "OWNER");
      return done("Announced to EVERYONE (solo players get it within seconds). Live rooms reached: " + delivered);
    }
    if (action === "player") {
      const room = cleanRoom(b.room), pid = cleanId(b.id), what = String(b.do || "");
      if (!pid) return fail("Missing player id.");
      if (what === "kick" || what === "ban") {
        if (what === "ban") { bans.add(pid);
          const bp = rooms.get(room) && rooms.get(room).get(pid);
          const bpid = normPid(b.playerId) || (bp && bp.state && bp.state.playerId);
          if (bpid) { acctStore.bannedIds[bpid] = Date.now(); persistAccounts(); }
          else if (bp && bp.ip) ipKicks.set(room + "|" + bp.ip, Date.now() + 600000); } /* Stage582 guest ban: room+IP 10min */
        else { kicks.set(pid, Date.now() + 60000);
          const kpid = normPid(b.playerId); if (kpid) kickedIds.set(kpid, { until: Date.now() + 60000, roomId: pid });
          const kp = rooms.get(room) && rooms.get(room).get(pid);
          if (!kpid && kp && kp.ip) ipKicks.set(room + "|" + kp.ip, Date.now() + 60000); } /* Stage582 guest kick: room+IP 60s */
        sendTo(room, pid, { admin: what, message: what === "ban"
          ? "You were banned by admin." : "You were kicked by admin." });
        const p = rooms.get(room) && rooms.get(room).get(pid);
        if (p && p.res) { try { p.res.end(); } catch (e) {} }
        if (rooms.get(room)) rooms.get(room).delete(pid);
        broadcast(room, pid, { id: pid, gone: true });
        return done((what === "ban" ? "Banned" : "Kicked") + " player from " + room + ".");
      }
      if (what === "grant") {
        const _rawGrant = Math.trunc(parseBig(b.amount));
        if (!(_rawGrant > 0)) return fail("Bad amount.");
        const amount = Math.min(CASH_MAX, _rawGrant);
        const delivered = sendTo(room, pid, { admin: "grant", amount });
        if (!delivered) { // Stage75 cloud fallback by player ID (solo/offline)
          const acct = acctById(b.playerId || pid);
          if (acct) { const sv = ensureAcctSave(acct);
            sv.cash = clampCash((sv.cash || 0) + amount); stampCash(sv);
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Gave $" + fmtBig(amount) + " to " + acct.user +
              " [" + acct.id + "] (cloud — game pulls it within ~4s)."); }
          return fail("Player not connected and no cloud account with that ID — nothing sent."); }
        return done("Gave $" + fmtBig(amount) + " (live).");
      }
      if (what === "giftcar") {
        const car = Math.trunc(+b.car);
        if (!giftableCar(car))
          return fail("Bad car (owner/LIMITED cars can never be gifted).");
        const delivered = sendTo(room, pid, { admin: "giftcar", car });
        if (!delivered) { const acct = acctById(b.playerId || pid);
          if (acct) { const sv = ensureAcctSave(acct);
            sv.owned = [...new Set([...(sv.owned || []), car])];
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Gave car #" + car + " to " + acct.user +
              " [" + acct.id + "] (cloud — appears on next sync)."); }
          return fail("Player not connected and no cloud account with that ID — nothing sent."); }
        return done("Gave car #" + car + " (live).");
      }
      if (["clear", "heal", "unlock"].includes(what)) {
        const delivered = sendTo(room, pid,
          { admin: what === "unlock" ? "unlockall" : what, what: "all" });
        return done(what + (delivered ? " sent to player." : " — player not connected."));
      }
      if (what === "tp") {
        const spots = { downtown: [0, 0], void: [4320, 0], sunset: [-4320, 0],
          summit: [0, 4320], neon: [0, -4320], harbor: [9920, 0], palm: [-9920, 0],
          eclipse: [8680, -8680], marina: [-8680, -8680] };
        const spot = spots[String(b.place || "downtown").toLowerCase()];
        if (!spot) return fail("Unknown place.");
        const delivered = sendTo(room, pid, { admin: "tp", x: spot[0], y: spot[1] });
        return done("Teleported player to " + b.place + (delivered ? "." : " — not connected."));
      }
      return fail("Unknown player action.");
    }
    if (action === "code-create") {
      const kind = b.kind === "global" ? "global" : "server";
      const type = b.type === "car" ? "car" : "cash";
      const amount = Math.round(parseBig(b.amount)), car = Math.round(+b.car);
      const max = Math.max(1, Math.min(100000, Math.round(+b.max || 1)));
      const days = Math.max(0, Math.min(3650, Math.round(+b.days || 0)));
      const expiresAt = days ? Date.now() + days * 86400000 : null;
      if (type === "cash" && (amount < 1 || amount > 10000000))
        return fail("Cash amount must be $1-$10,000,000.");
      if (type === "car" && (!giftableCar(car)))
        return fail("Pick a car #0-129 (Admin Only / owner cars can never be in a code).");
      let name = normCode(b.name).slice(0, 24);
      if (kind === "global") { /* Stage430 panel signing shares the owner lockout */
        if (ownerLocked(ip)) return fail("Too many wrong tries — locked.", 429);
        if (!ownerCodeOk(b.ownerCode)) { ownerFail(ip);
          return fail("GLOBAL codes need your owner code typed once to sign (never stored). Wrong or missing.", 401); }
        if (!name) name = "GIFT" + crypto.randomBytes(3).toString("hex").toUpperCase();
        const made = signGlobalCode(b.ownerCode, name, type, amount, car, max, expiresAt);
        const g = parseGlobalCode(made.code);
        if (!g || !verifyGlobalCode(g)) return fail("Signing failed — try again.", 500);
        acctStore.globalCodes[made.id] = { label: name, type,
          amount: type === "cash" ? amount : 0, car: type === "car" ? car : -1,
          max, used: 0, claims: [], expiresAt, disabled: false, created: Date.now() };
        delete acctStore.revokedCodes[made.id];
        persistAccounts();
        return done("GLOBAL signed code created — works any device, offline, after updates. Copy it now.",
          { code: made.code });
      }
      if (!name) { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; name = "";
        for (let i = 0; i < 10; i++) name += A[crypto.randomInt(0, A.length)]; }
      if (name.length < 8) return fail("Code must be 8-24 letters/numbers."); /* Stage433 */
      const id = codeId(name);
      if (acctStore.codes[id]) return fail("That code already exists.", 409);
      acctStore.codes[id] = { type, amount: type === "cash" ? amount : 0,
        car: type === "car" ? car : -1, max, used: 0, claims: [],
        expiresAt, disabled: false, created: Date.now() };
      persistAccounts();
      return done("SERVER code created — copy it now (stored hashed, shown once).",
        { code: name });
    }
    if (action === "code-update") {
      const kind = b.kind === "global" ? "global" : "server", id = String(b.id || "");
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || id === "__proto__" || id === "constructor" || id === "prototype") return fail("Bad code id.", 400); /* Stage393 prototype-pollution guard */
      const rec = kind === "global" ? (Object.hasOwn(acctStore.globalCodes, id) ? acctStore.globalCodes[id] : null) : (Object.hasOwn(acctStore.codes, id) ? acctStore.codes[id] : null); /* Stage555 id=toString must 404, not resolve inherited */
      if (!rec && kind === "server") return fail("Code not found.", 404);
      if (rec && Number.isFinite(b.max))
        rec.max = Math.max(rec.used || 0, Math.min(100000, Math.round(b.max)));
      const days = Math.round(+b.days || 0);
      if (rec && days > 0) rec.expiresAt = Date.now() + days * 86400000;
      if ("disabled" in b) {
        if (kind === "global") {
          if (b.disabled) { acctStore.revokedCodes[id] = Date.now();
            if (rec) rec.disabled = true; }
          else { delete acctStore.revokedCodes[id]; if (rec) rec.disabled = false; }
        } else if (rec) rec.disabled = !!b.disabled;
      }
      persistAccounts();
      return done("Code updated" + ("disabled" in b
        ? (b.disabled ? " (disabled)." : " (enabled).") : "."));
    }
    if (action === "code-delete") {
      const kind = b.kind === "global" ? "global" : "server", id = String(b.id || "");
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || id === "__proto__" || id === "constructor" || id === "prototype") return fail("Bad code id.", 400); /* Stage393 prototype-pollution guard */
      if (kind === "global") { // signed codes can't be un-issued: revoke online
        acctStore.revokedCodes[id] = Date.now();
        if (Object.hasOwn(acctStore.globalCodes, id)) acctStore.globalCodes[id].disabled = true; /* Stage555 */
        persistAccounts();
        return done("Global code revoked (online redeem blocked; already-redeemed rewards stay).");
      }
      if (!Object.hasOwn(acctStore.codes, id)) return fail("Code not found.", 404); /* Stage555 */
      delete acctStore.codes[id]; persistAccounts();
      return done("Server code deleted.");
    }
    return fail("Unknown panel action.");
  });
}

function handleRequest(req, res) { // Stage486 wrapped below: a throw returns 500, never crashes the process
  const u = new URL(req.url, "http://x");
  const room = cleanRoom(u.searchParams.get("room"));
  const id = cleanId(u.searchParams.get("id"));
  /* Stage484: trust X-Forwarded-For only behind the known proxy
     (Render sets RENDER_* env; or explicit NITROVERSE_TRUST_PROXY=1).
     Direct/self-hosted requests key rate limits by socket IP, so a
     spoofed XFF cannot rotate buckets or lock out a victim. */
  const _trustProxy = process.env.NITROVERSE_TRUST_PROXY === "1" ||
    !!(process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.RENDER_EXTERNAL_URL);
  const xff = _trustProxy ? String(req.headers["x-forwarded-for"] || "").split(",")
    .map((x) => x.trim()).filter(Boolean) : [];
  const _xffIp = xff.length ? xff[xff.length - 1] : "";
  const _rawIp = require("net").isIP(_xffIp) ? _xffIp
    : String(req.socket.remoteAddress || "?"); // Stage421 validated XFF (rate-limit key)
  const ip = rateIp(_rawIp); // Stage456 IPv6 /64 rate key
  req._nvIp = ip; /* Stage597 per-IP body budget key (proxied IP, not socket) */
  /* Stage597 cross-site POST/EventSource guard: Origin, when sent, must
     match Host ('null' = offline file copy, kept working). */
  const _origin = req.headers.origin;
  if (_origin === "null" && req.method === "POST" && /* Stage637 sandboxed-iframe lockout burning */
      ["/api/admin/login", "/api/codes/auth", "/api/account/owner-verify",
       "/api/codes/create", "/api/codes/global-register"].includes(u.pathname))
    return json(res, 403, { error: "bad origin" });
  if (_origin && _origin !== "null" && (req.method === "POST" || u.pathname === "/events")) {
    let _oh = ""; try { _oh = new URL(_origin).host; } catch (e) {}
    if (_oh !== String(req.headers.host || "")) return json(res, 403, { error: "bad origin" });
  }

  if (u.pathname === "/" || u.pathname === "/index.html") return sendFile(req, res, "index.html", "text/html; charset=utf-8");
  if (u.pathname === "/offline" || u.pathname === "/offline.html") return sendFile(req, res, "offline.html", "text/html; charset=utf-8");
  if (u.pathname === "/favicon.ico") { res.writeHead(204); return res.end(); }
  if (u.pathname === "/health")
    return json(res, 200, { ok: true, game: "nitroverse", stage: 665,
      cloudStorage: STORAGE_MODE, boot: BOOT_ID,
      now: Date.now(), questCycleMs: 90 * 60 * 1000 });


  if (handleAccount(req, res, u, ip)) return;
  if (handleGlobalCodes(req, res, u, ip)) return;
  if (handleRoles(req, res, u, ip)) return;
  if (handleCodes(req, res, u, ip)) return;

  /* Stage513 server-paid RNG/Wheel: outcome-shopping closed. The server
     checks the stored balance BEFORE rolling, deducts, applies the
     outcome to the stored save, and returns the new balance so the
     client mirrors it (no double charge in the cash delta-merge). */
  function settlePaidRoll(acct, price, result, kind, id) {
    if (!acct.save) acct.save = sanitizeSave({ name: acct.user }, acct);
    const sv = acct.save;
    const _snap = { cash: sv.cash, cashAt: sv.cashAt, owned: sv.owned,
      characters: sv.characters, abilities: sv.abilities,
      rngApplied: sv.rngApplied, wheelApplied: sv.wheelApplied,
      updatedAt: acct.updatedAt }; /* Stage636 rollback snapshot */
    sv.cash = clampCash((Number.isFinite(sv.cash) ? sv.cash : 0) - price);
    if (kind === "rng") {
      if (result.outcome === "car" && Number.isInteger(result.car) &&
          CAR_TIERS[result.car] !== "LIMITED" && CAR_TIERS[result.car] !== "ADMIN ONLY") {
        sv.owned = [...new Set([...(Array.isArray(sv.owned) ? sv.owned : []), result.car])];
      } else if (result.outcome === "character" && Number.isInteger(result.character) &&
          CHAR_TIERS[result.character] !== "LIMITED" && CHAR_TIERS[result.character] !== "ADMIN ONLY") {
        sv.characters = [...new Set([...(Array.isArray(sv.characters) ? sv.characters : [0]), result.character])];
      } else {
        result.cash = Math.max(0, Math.min(2500, Math.round(+result.cash) || 0));
        sv.cash = clampCash(sv.cash + result.cash);
      }
      sv.rngApplied = [...(Array.isArray(sv.rngApplied) ? sv.rngApplied : []).slice(-199) /* Stage596 replay window matches sanitize */, id];
    } else {
      const ab = ABILITIES.find((a) => a[0] === result.ability);
      if (result.outcome === "ability" && ab && ab[1] !== "ADMIN ONLY") {
        sv.abilities = [...new Set([...(Array.isArray(sv.abilities) ? sv.abilities : []), result.ability])];
      } else {
        result.cash = Math.max(0, Math.min(5000, Math.round(+result.cash) || 0));
        sv.cash = clampCash(sv.cash + result.cash);
      }
      sv.wheelApplied = [...(Array.isArray(sv.wheelApplied) ? sv.wheelApplied : []).slice(-199) /* Stage596 replay window matches sanitize */, id];
    }
    sv.cashAt = Date.now();
    acct.updatedAt = Date.now();
    if (!persistAccounts(true)) { /* Stage636 no settled claim on failed write */
      Object.assign(sv, _snap); acct.updatedAt = _snap.updatedAt;
      return null; }
    result.serverPaid = true;
    result.cashBalance = sv.cash;
    result.cashAt = sv.cashAt;
    return result;
  }

  /* ----- Stage46 leaderboard: global top scores from cloud accounts ----- */
  if (u.pathname === "/api/leaderboard" && req.method === "GET") {
    if (Date.now() - lbCache.at < 5000) return json(res, 200, { ok: true, rows: lbCache.rows });
    const rows = Object.values(acctStore.users) // Stage485 sort+slice before profile/role mapping
      .filter((a) => a && a.save && Number.isFinite(a.save.score) && !(a.save.settings && a.save.settings.mode === "free")) // Stage297 Free Roam rows off leaderboard, best kept
      .map((a) => ({ a, score: Math.max(0, Math.min(SCORE_MAX, Math.round(a.save.score))) }))
      .sort((x, y) => y.score - x.score).slice(0, 10)
      .map(({ a, score }) => ({ id: "NV-••••" + String(ensurePid(a)).slice(-2), name: /* Stage580 public leaderboard masks PIDs (squat-proofing); admin panel keeps full */ String(a.save.name || a.user || "PLAYER")
          .replace(/[<>&"']/g, "").slice(0, 24),
        score, role: roleOfAcct(a),
        profile: cleanProfile(a.save.profile, !!a.serverOwner) })); // Stage483
    lbCache = { at: Date.now(), rows };
    return json(res, 200, { ok: true, rows });
  }

  /* ----- RNG rolls (server decides) ----- */
  if (u.pathname === "/api/rng/odds" && req.method === "GET")
    return json(res, 200, { ok: true, price: 500, table: RNG_TABLE, charOdds: CHAR_TIER_ODDS,
      note: "True odds sum 100: CASH 40, CHARACTER 15, car tiers 45. LIMITED Santa + Santa's Sleigh event-only (0%), ADMIN ONLY owner character/car 0%. No pity. Duplicates pay cash." });
  if (u.pathname === "/api/rng/roll" && req.method === "POST") {
    const now = Date.now(), rate = rngRate.get(ip);
    if (rate && rate.until > now && rate.n >= 600) /* Stage545 flood ceiling only; per-player cap below */
      return json(res, 429, { error: "Too many rolls. Wait a minute." });
    if (!rate || rate.until <= now) rngRate.set(ip, { n: 1, until: now + 60000 });
    else rate.n++;
    return readBody(req, 8192, (b, err) => {
      if (err) return json(res, err, { error: "bad request" });
      const rollId = String(b.rollId || "");
      if (!/^[A-Za-z0-9-]{8,64}$/.test(rollId))
        return json(res, 400, { error: "bad rollId" });
      /* Stage82: bind roll to cloud account when token present — owned
         sets come from the STORED save (client cannot claim ownership
         to force a target), idempotency scoped per account/IP. */
      const rngAuth = b.cloudToken ? authToken(b.cloudToken) : null;
      if (!rngAuth) /* Stage513 server rolls are paid from the cloud balance; guests roll locally */
        return json(res, 401, { error: "Login for server RNG rolls.", code: "login-required" });
      const rngKey = "pid:" + ensurePid(rngAuth.acct) + ":" + rollId;
      if (rngResults.has(rngKey))
        return json(res, 200, Object.assign({ ok: true, replay: true }, rngResults.get(rngKey)));
      const _rsv = rngAuth.acct.save; /* Stage533 durable replay: restart/deploy can't double-charge */
      if (_rsv && Array.isArray(_rsv.rngApplied) && _rsv.rngApplied.includes(rollId))
        return json(res, 200, { ok: true, replay: true, alreadySettled: true, serverPaid: true,
          rollId, cashBalance: _rsv.cash, cashAt: _rsv.cashAt });
      if (!pidRateOk(rngRate, ensurePid(rngAuth.acct), 60)) /* Stage545 */
        return json(res, 429, { error: "Too many rolls. Wait a minute." });
      if (!rngAuth.acct.save || !(rngAuth.acct.save.cash >= 500))
        return json(res, 402, { error: "Need $500 in your cloud balance for RNG.", code: "insufficient" });
      const storedSave = rngAuth && rngAuth.acct.save ? rngAuth.acct.save : null;
      const ownedSrc = storedSave && Array.isArray(storedSave.owned) ? storedSave.owned : b.owned;
      const charsSrc = storedSave && Array.isArray(storedSave.characters) ? storedSave.characters : b.ownedChars;
      const owned = new Set((Array.isArray(ownedSrc) ? ownedSrc : [])
        .filter((i) => Number.isInteger(i) && i >= 0 && i < CAR_TIERS.length).slice(0, 132));
      const ownedChars = new Set((Array.isArray(charsSrc) ? charsSrc : [])
        .filter((i) => Number.isInteger(i) && i >= 0 && i < CHAR_TIERS.length).slice(0, 15));
      const result = settlePaidRoll(rngAuth.acct, 500,
        Object.assign({ rollId, price: 500, server: true }, rngRoll(owned, ownedChars)), "rng", rollId);
      if (!result) return json(res, 503, { error: "Server save failed — roll not charged, try again." }); /* Stage636 */
      rngResults.set(rngKey, result);
      if (rngResults.size > 5000) rngResults.delete(rngResults.keys().next().value);
      return json(res, 200, Object.assign({ ok: true }, result));
    });
  }

  /* ----- Ability Wheel spins (server decides) ----- */
  if (u.pathname === "/api/wheel/odds" && req.method === "GET")
    return json(res, 200, { ok: true, price: 1788, table: wheelTable(), exeEvent: exeEventActive(),
      adminOnly: ["Owner Wrath", "God Mode", "Admin Black Hole", "Owner Everything"],
      note: "True per-spin odds. EXE event-only (0.1% during Dec 18-31 + Oct 25-31, else 0%). ADMIN ONLY abilities (incl. Owner Everything) never drop. No pity, no renormalization. Completed tier pays cash." });
  if (u.pathname === "/api/wheel/spin" && req.method === "POST") {
    const now = Date.now(), rate = wheelRate.get(ip);
    if (rate && rate.until > now && rate.n >= 600) /* Stage545 flood ceiling only; per-player cap below */
      return json(res, 429, { error: "Too many spins. Wait a minute." });
    if (!rate || rate.until <= now) wheelRate.set(ip, { n: 1, until: now + 60000 });
    else rate.n++;
    return readBody(req, 8192, (b, err) => {
      if (err) return json(res, err, { error: "bad request" });
      const spinId = String(b.spinId || "");
      if (!/^[A-Za-z0-9-]{8,64}$/.test(spinId))
        return json(res, 400, { error: "bad spinId" });
      const wheelAuth = b.cloudToken ? authToken(b.cloudToken) : null;
      if (!wheelAuth) /* Stage513 */
        return json(res, 401, { error: "Login for server Wheel spins.", code: "login-required" });
      const wheelKey = "pid:" + ensurePid(wheelAuth.acct) + ":" + spinId;
      if (wheelResults.has(wheelKey))
        return json(res, 200, Object.assign({ ok: true, replay: true }, wheelResults.get(wheelKey)));
      const _wsv = wheelAuth.acct.save; /* Stage533 durable replay */
      if (_wsv && Array.isArray(_wsv.wheelApplied) && _wsv.wheelApplied.includes(spinId))
        return json(res, 200, { ok: true, replay: true, alreadySettled: true, serverPaid: true,
          spinId, cashBalance: _wsv.cash, cashAt: _wsv.cashAt });
      if (!pidRateOk(wheelRate, ensurePid(wheelAuth.acct), 60)) /* Stage545 */
        return json(res, 429, { error: "Too many spins. Wait a minute." });
      if (!wheelAuth.acct.save || !(wheelAuth.acct.save.cash >= 1788))
        return json(res, 402, { error: "Need $1,788 in your cloud balance for the Wheel.", code: "insufficient" });
      const known = new Set(ABILITIES.map((a) => a[0]));
      const abilSrc = wheelAuth && wheelAuth.acct.save && Array.isArray(wheelAuth.acct.save.abilities)
        ? wheelAuth.acct.save.abilities : b.owned;
      const owned = new Set((Array.isArray(abilSrc) ? abilSrc : [])
        .filter((a) => known.has(a)).slice(0, 24));
      const result = settlePaidRoll(wheelAuth.acct, 1788,
        Object.assign({ spinId, price: 1788, server: true }, wheelSpin(owned)), "wheel", spinId);
      if (!result) return json(res, 503, { error: "Server save failed — spin not charged, try again." }); /* Stage636 */
      wheelResults.set(wheelKey, result);
      if (wheelResults.size > 5000) wheelResults.delete(wheelResults.keys().next().value);
      return json(res, 200, Object.assign({ ok: true }, result));
    });
  }

  /* ----- admin dashboard + API ----- */
  if (u.pathname === "/admin") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'" });
    return res.end(ADMIN_PAGE);
  }
  if (u.pathname.startsWith("/api/admin/")) {
    if (u.pathname === "/api/admin/login" && req.method === "POST") {
      const f = loginFails.get(ip);
      if (f && f.until > Date.now()) {
        const retryAfter = Math.ceil((f.until - Date.now()) / 1000);
        return json(res, 429, { error: "Too many wrong tries — locked.",
          retryAfter }, { "Retry-After": String(retryAfter) });
      }
      return readBody(req, 1024, (b, err) => {
        if (err) return json(res, err, { error: "bad request" });
        const given = String(b.ownerCode || b.token || "");
        const okOwner = ownerCodeOk(given);
        const okToken = !!ADMIN_TOKEN &&
          crypto.timingSafeEqual(sha(given), sha(ADMIN_TOKEN));
        const ok = okOwner || okToken;
        if (!ok) {
          const locked = ownerFail(ip) > 0; /* Stage387 one limiter everywhere */
          const cur = loginFails.get(ip) || { n: 0 };
          auditLog("login-failed", { ip });
          if (locked) return json(res, 429, { error: "Too many wrong tries — locked.",
            retryAfter: 600 }, { "Retry-After": "600" });
          return json(res, 401, { error: "Wrong owner code.",
            attemptsLeft: 5 - cur.n });
        }
        loginFails.delete(ip);
        auditLog("login", { ip });
        const secure = (_trustProxy || req.headers["x-forwarded-proto"] === "https") ? "; Secure" : ""; /* Stage516 production cookie always Secure */
        return json(res, 200, { ok: true }, { "Set-Cookie":
          "nv_admin=" + signSession(Date.now() + 8 * 3600e3) +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800" + secure });
      });
    }
    if (!sessionOk(req)) return json(res, 401, { error: "Not logged in." });
    if (u.pathname === "/api/admin/me") return json(res, 200, { ok: true, admin: true });
    if (u.pathname === "/api/admin/logout" && req.method === "POST") {
      try { const m2 = String(req.headers.cookie || "").match(/(?:^|;\s*)nv_admin=([^;]+)/);
        const pl = m2 && JSON.parse(Buffer.from(m2[1].split(".")[0], "base64url").toString());
        if (pl && pl.jti) tokenDeny.set(pl.jti, pl.exp || Date.now() + 8 * 3600e3); } catch (e) {}
      return json(res, 200, { ok: true }, { "Set-Cookie": "nv_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" }); }
    if (u.pathname === "/api/admin/stats") {
      const players = [];
      for (const [r, m] of rooms) for (const [pid, p] of m)
        if (p.state) players.push({ room: r, id: pid, name: p.state.name, car: p.state.car,
          x: p.state.x, y: p.state.y, online: !!p.res });
      const servers = [...rooms.entries()].map(([room, m]) => {
        const meta = roomMeta.get(room) || {};
        const hostP = meta.hostId && m.get(meta.hostId);
        return { room, players: m.size,
          host: hostP && hostP.state ? hostP.state.name : meta.hostId || null,
          created: meta.created || 0, lastActive: meta.lastActive || 0 }; });
      return json(res, 200, { rooms: rooms.size, players, bans: [...bans],
        servers,
        roles: Object.values(acctStore.roles).map((r) => ({ id: r.id || null, user: r.user, role: r.role })),
        codes: { server: Object.keys(acctStore.codes).length,
          global: Object.keys(acctStore.globalCodes).length,
          revoked: Object.keys(acctStore.revokedCodes).length },
        audit: audit.slice(0, 50), uptime: process.uptime() });
    }
    if (u.pathname === "/api/admin/action" && req.method === "POST") {
      if (!adminRateOk(ip)) return json(res, 429, { error: "Too many admin actions. Wait a minute." });
      return readBody(req, 2048, (b, err) => {
        if (err) return json(res, err, { error: "bad request" });
        const type = String(b.type || ""), r = cleanRoom(b.room), pid = cleanId(b.id);
        if (type === "announce") {
          const message = String(b.message || "").slice(0, 140);
          if (!message) return json(res, 400, { error: "empty announcement" });
          let delivered = 0;
          for (const rm of rooms.keys()) delivered += broadcast(rm, null, { admin: "announce", message });
          pushAnnounce(message, "OWNER");
          auditLog("announce", { message, delivered });
          return json(res, 200, { ok: true, delivered, rooms: rooms.size });
        }
        if (type === "self-grant" || type === "self-unlock" || type === "self-clear") {
          // in-game admin panel: only reachable with a valid server session
          const amount = Math.max(-CASH_MAX, Math.min(CASH_MAX, Math.trunc(parseBig(b.amount))));
          auditLog(type, { amount });
          return json(res, 200, { ok: true, amount });
        }
        if (!pid) return json(res, 400, { error: "missing player id" });
        if (type === "kick" || type === "ban") {
          if (type === "ban") { bans.add(pid);
            const bp = rooms.get(r) && rooms.get(r).get(pid);
            const bpid = normPid(b.playerId) || (bp && bp.state && bp.state.playerId);
            if (bpid) { acctStore.bannedIds[bpid] = Date.now(); persistAccounts(); }
            else if (bp && bp.ip) ipKicks.set(r + "|" + bp.ip, Date.now() + 600000); } /* Stage635 */
          else { const kp2 = rooms.get(r) && rooms.get(r).get(pid);
            kickEntry(r, pid, kp2, 60000);
            const kpid = normPid(b.playerId); if (kpid) kickedIds.set(kpid, { until: Date.now() + 60000, roomId: pid }); }
          sendTo(r, pid, { admin: type, message: type === "ban" ? "You were banned by admin." : "You were kicked by admin." });
          const p = rooms.get(r) && rooms.get(r).get(pid);
          if (p && p.res) { try { p.res.end(); } catch (e) {} }
          if (rooms.get(r)) rooms.get(r).delete(pid);
          broadcast(r, pid, { id: pid, gone: true });
          auditLog(type, { room: r, id: pid });
          return json(res, 200, { ok: true });
        }
        if (type === "unban") { bans.delete(pid); kicks.delete(pid);
          const qid = normPid(b.playerId) || normPid(pid);
          if (qid) { const kk = kickedIds.get(qid); if (kk) kicks.delete(kk.roomId); kickedIds.delete(qid); }
          if (qid && acctStore.bannedIds) { delete acctStore.bannedIds[qid]; persistAccounts(); }
          auditLog("unban", { id: pid }); return json(res, 200, { ok: true }); }
        if (type === "grant") {
          const amount = clampCash(parseBig(b.amount));
          const delivered = sendTo(r, pid, { admin: "grant", amount });
          auditLog("grant", { room: r, id: pid, amount, delivered });
          return json(res, 200, { ok: true, amount, delivered });
        }
        if (type === "giftcar") {
          // Stage47: gift a car to a player in the room (they keep it
          // forever; duplicate converts to cash client-side). Car 130 is
          // the owner-only car and can never be gifted.
          const car = Math.trunc(+b.car);
          if (!giftableCar(car))
            return json(res, 400, { error: "bad car (0-129, owner car cannot be gifted)" });
          const delivered = sendTo(r, pid, { admin: "giftcar", car });
          auditLog("giftcar", { room: r, id: pid, car, delivered });
          return json(res, 200, { ok: true, car, delivered });
        }
        if (["wanted","clear","heal","score","unlock","tp"].includes(type)) {
          const stars = Math.max(0, Math.min(7, Math.round(+b.stars || 1)));
          const delivered = sendTo(r, pid, { admin: type, stars,
            amount: Math.max(-SCORE_MAX, Math.min(SCORE_MAX, Math.trunc(parseBig(b.amount)))),
            x: Math.max(-20000, Math.min(20000, +b.x || 0)),
            y: Math.max(-20000, Math.min(20000, +b.y || 0)) });
          auditLog(type, { room: r, id: pid, stars, delivered });
          return json(res, 200, { ok: true, delivered,
            message: delivered ? type + " sent to player." : "Player not connected (solo/offline) — not delivered." });
        }
        return json(res, 400, { error: "unknown action" });
      });
    }
    if (u.pathname === "/api/admin/command" && req.method === "POST") {
      if (!adminRateOk(ip)) return json(res, 429, { error: "Too many commands. Wait a minute." });
      return readBody(req, 2048, (b, err) => {
        if (err) return json(res, err, { error: "bad request" });
        const raw = String(b.command || "").trim().slice(0, 300);
        const parts = raw.replace(/^\//, "").split(/\s+/).filter(Boolean);
        const cmd = (parts.shift() || "").toLowerCase();
        const rest = parts.join(" ");
        const HELP = ["/help — this list",
          "/announce MESSAGE — banner to EVERYONE (solo too)",
          "/gift NV-XXXXXX AMOUNT — Custom Cash by PLAYER ID (username works if unique)",
          "/giftcar NAME #12 — unlock car number (owner car never)",
          "/kick NAME · /ban NAME · /unban NAME-or-ID",
          "/wanted NAME 1-7 · /clear NAME — reset stars to ★1",
          "/unlock NAME — all cars except owner car",
          "/score NAME 50000 or +5000 · /heal NAME — hearts + repair",
          "/role NAME devmod|announcer|none",
          "/tp NAME downtown|neon|harbor|palm|eclipse|void|sunset|summit|marina",
          "/servers · /players · /codes"].join("  ·  ");
        const findPlayer = (name) => {
          const q = String(name || "").toLowerCase(), qid = normPid(name);
          const _ca = qid ? null : findAcct(name || "").acct; /* Stage396 name impostor cannot steal admin gifts */
          for (const [room, m] of rooms) for (const [pid, p] of m)
            if (p.state && ((qid && p.state.authPid && p.state.playerId === qid) || // Stage303 ID targeting only for authenticated peers
                ((_ca ? (p.state.authPid && p.state.playerId === _ca.id) : (p.state.name || "").toLowerCase() === q) || pid.toLowerCase() === q)))
              return { room, id: pid, name: p.state.name, playerId: p.state.playerId || null };
          return null; };
        const cloudAcct = (name) => findAcct(name || "").acct;
        const done = (message) => { auditLog("command", { cmd, rest: rest.slice(0, 120), message });
          return json(res, 200, { ok: true, message }); };
        const fail = (error) => { auditLog("command-failed", { cmd, rest: rest.slice(0, 120), error });
          return json(res, 400, { error }); };
        if (!cmd || cmd === "help") return done(HELP);
        if (cmd === "announce" || cmd === "say") {
          const message = rest.replace(/[<>&"']/g, "").slice(0, 140);
          if (!message) return fail("Usage: /announce MESSAGE");
          let delivered = 0;
          for (const rm of rooms.keys()) delivered += broadcast(rm, null, { admin: "announce", message, from: "OWNER" });
          pushAnnounce(message, "OWNER");
          return done("Announced to everyone (solo players get it within seconds). Live rooms reached: " + delivered);
        }
        if (cmd === "servers") {
          const list = [...rooms.entries()].map(([room, m]) => room + " (" + m.size + ")");
          return done(list.length ? "Active servers: " + list.join(", ") : "No active rooms. Solo players still get announcements.");
        }
        if (cmd === "players") {
          const list = [];
          for (const [room, m] of rooms) for (const [, p] of m)
            if (p.state) list.push(p.state.name + " @ " + room);
          return done(list.length ? "Online: " + list.join(", ") : "No players in rooms right now.");
        }
        if (cmd === "codes")
          return done("Codes: " + Object.keys(acctStore.codes).length + " server, " +
            Object.keys(acctStore.globalCodes).length + " global tracked, " +
            Object.keys(acctStore.revokedCodes).length + " revoked. Create in-game Admin → 🎟️ CODES.");
        if (cmd === "unban") {
          const t = findPlayer(parts[0]);
          bans.delete(t ? t.id : cleanId(parts[0])); kicks.delete(t ? t.id : cleanId(parts[0]));
          const qid = normPid(parts[0]) || (t && t.playerId);
          if (qid) { const kk = kickedIds.get(qid); if (kk) kicks.delete(kk.roomId); kickedIds.delete(qid); }
          if (qid && acctStore.bannedIds) { delete acctStore.bannedIds[qid]; persistAccounts(); }
          return done("Unbanned " + (parts[0] || "") + ".");
        }
        if (cmd === "role") {
          const [user, roleRaw] = parts; const role = String(roleRaw || "").toLowerCase();
          if (!user || !["devmod", "announcer", "none"].includes(role))
            return fail("Usage: /role NV-XXXXXX devmod|announcer|none");
          const found = findAcct(user);
          if (!found.acct) return fail(found.matches.length > 1
            ? "Matches " + found.matches.join(", ") + " — use the player ID."
            : "No account with that ID/username.");
          const id = ensurePid(found.acct);
          if (role === "none") { delete acctStore.roles[id];
            delete acctStore.roles[userKey(found.acct.user)]; }
          else acctStore.roles[id] = { id, user: found.acct.user, role, at: Date.now() };
          persistAccounts();
          return done(found.acct.user + " (" + id + ") role = " + role + ".");
        }
        const KNOWN = ["gift","cash","giftcar","givecar","unlock","score","kick","ban","wanted","stars","clear","heal","tp","teleport"];
        if (!KNOWN.includes(cmd)) return fail("Unknown command /" + cmd + " — /help lists everything.");
        const name = parts[0], arg = parts[1];
        if (!name) return fail("Usage: /" + cmd + " NAME ... — /help lists everything.");
        const t = findPlayer(name), acct = cloudAcct(name);
        if (acct && !acct.save) acct.save = sanitizeSave({ name: acct.user }, acct);
        if (cmd === "gift" || cmd === "cash") {
          const _rawGift = Math.trunc(parseBig(arg));
          if (!(_rawGift > 0)) return fail("Usage: /gift NAME AMOUNT");
          const amount = Math.min(CASH_MAX, _rawGift);
          if (t && sendTo(t.room, t.id, { admin: "grant", amount }))
            return done("Gave $" + fmtBig(amount) + " to " + t.name + " (online).");
          if (acct && acct.save) { acct.save.cash = clampCash((acct.save.cash || 0) + amount); stampCash(acct.save);
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Gave $" + fmtBig(amount) + " to cloud account " + acct.user + " (offline — lands on next login)."); }
          return fail(name + " is not online and has no cloud save.");
        }
        if (cmd === "giftcar" || cmd === "givecar") {
          const car = Math.trunc(+String(arg || "").replace("#", ""));
          if (!giftableCar(car))
            return fail("Usage: /giftcar NAME #0-129 (owner car 130 can never be gifted)");
          if (t && sendTo(t.room, t.id, { admin: "giftcar", car }))
            return done("Gave car #" + car + " to " + t.name + " (online).");
          if (acct && acct.save) { acct.save.owned = [...new Set([...(acct.save.owned || []), car])];
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Gave car #" + car + " to cloud account " + acct.user + " (offline)."); }
          return fail(name + " is not online and has no cloud save.");
        }
        if (cmd === "unlock") {
          // Stage70: owner account (owner flag, or Eason5643 via this
          // owner-authenticated command = admin grant) gets all 132;
          // everyone else 130. Username alone grants nothing anywhere.
          const isOwn = !!(acct && acct.serverOwner); // Stage297 username alone never promotes
          if (acct && acct.save) { if (isOwn) { acct.serverOwner = true; acct.save.owner = true; }
            acct.save.owned = [...new Set([...(acct.save.owned || []),
              ...Array.from({ length: isOwn ? 132 : 130 }, (_, i) => i)])];
            acct.updatedAt = Date.now(); persistAccounts(); }
          if (t && sendTo(t.room, t.id, { admin: "unlock", owner: isOwn }))
            return done("Unlocked " + (isOwn ? "ALL 132 cars incl. sleigh" :
              "all cars (except owner/LIMITED)") + " for " + t.name + ".");
          if (acct && acct.save)
            return done("Unlocked " + (isOwn ? "ALL 132 cars incl. sleigh" :
              "all cars (except owner/LIMITED)") + " for cloud account " + acct.user + ".");
          return fail(name + " is not online and has no cloud save.");
        }
        if (cmd === "score") {
          const rawAmt = String(arg || "").replace(/[$,]/g, "");
          if (!arg || !Number.isFinite(parseBig(rawAmt.replace(/^\+/,""))) || parseBig(rawAmt.replace(/^\+/,"")) === 0)
            return fail("Usage: /score NAME 50000 or +5000");
          const amount = Math.max(-SCORE_MAX, Math.min(SCORE_MAX, Math.trunc(parseBig(rawAmt.replace(/^\+/,"")))));
          if (t && sendTo(t.room, t.id, { admin: "score", amount, add: rawAmt.startsWith("+") || rawAmt.startsWith("-") }))
            return done("Score " + rawAmt + " sent to " + t.name + ".");
          if (acct && acct.save) { const cur = acct.save.bestScore || acct.save.score || 0;
            const next = Math.max(0, Math.min(SCORE_MAX, (rawAmt.startsWith("+") || rawAmt.startsWith("-")) ? cur + amount : amount));
            acct.save.bestScore = next; acct.save.score = next; stampScore(acct.save);
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Score for " + acct.user + " = " + fmtBig(next) + " (cloud)."); }
          return fail(name + " is not online and has no cloud save.");
        }
        if (!t && cmd === "ban") { // Stage75 ban by player ID works offline too
          const qid = normPid(name) || (acct && acct.id);
          if (qid) { acctStore.bannedIds[qid] = Date.now(); persistAccounts();
            return done("Banned " + (acct ? acct.user + " (" + qid + ")" : qid) + " by player ID."); }
          return fail(name + " is not in a room and has no player ID account to ban."); }
        if (!t) return fail(name + " is not in a room right now (kick/wanted/heal/tp need them online).");
        if (cmd === "kick" || cmd === "ban") {
          if (cmd === "ban") { bans.add(t.id);
            if (t.playerId) { acctStore.bannedIds[t.playerId] = Date.now(); persistAccounts(); }
            else { const bp3 = rooms.get(t.room) && rooms.get(t.room).get(t.id);
              if (bp3 && bp3.ip) ipKicks.set(t.room + "|" + bp3.ip, Date.now() + 600000); } } /* Stage635 */
          else { kickEntry(t.room, t.id, rooms.get(t.room) && rooms.get(t.room).get(t.id), 60000);
            if (t.playerId) kickedIds.set(t.playerId, { until: Date.now() + 60000, roomId: t.id }); }
          sendTo(t.room, t.id, { admin: cmd, message: cmd === "ban" ? "You were banned by admin." : "You were kicked by admin." });
          const p = rooms.get(t.room) && rooms.get(t.room).get(t.id);
          if (p && p.res) { try { p.res.end(); } catch (e) {} }
          if (rooms.get(t.room)) rooms.get(t.room).delete(t.id);
          broadcast(t.room, t.id, { id: t.id, gone: true });
          return done((cmd === "ban" ? "Banned " : "Kicked ") + t.name + ".");
        }
        if (cmd === "wanted" || cmd === "stars") {
          const stars = Math.max(0, Math.min(7, Math.round(+arg || 1)));
          sendTo(t.room, t.id, { admin: "wanted", stars });
          return done(t.name + " wanted = ★" + stars + ".");
        }
        if (cmd === "clear") { sendTo(t.room, t.id, { admin: "clear" });
          return done(t.name + " stars reset to ★1."); }
        if (cmd === "heal") { sendTo(t.room, t.id, { admin: "heal" });
          return done("Healed " + t.name + " (hearts + repair)."); }
        if (cmd === "tp" || cmd === "teleport") {
          const spots = { downtown: [0, 0], void: [4320, 0], sunset: [-4320, 0],
            summit: [0, 4320], neon: [0, -4320], harbor: [9920, 0], palm: [-9920, 0],
            peaks: [0, 9920], bay: [0, -9920], aurora: [8680, 8680],
            coral: [-8680, 8680], eclipse: [8680, -8680], marina: [-8680, -8680] };
          const spot = spots[String(arg || "downtown").toLowerCase()];
          if (!spot) return fail("Unknown place. Try downtown, neon, harbor, palm, eclipse, void, sunset, summit, marina.");
          sendTo(t.room, t.id, { admin: "tp", x: spot[0], y: spot[1] });
          return done("Teleported " + t.name + " to " + arg + ".");
        }
        return fail("Unknown command /" + cmd + " — /help lists everything.");
      });
    }
    if (u.pathname === "/api/admin/panel" && req.method === "POST")
      return handleAdminPanel(req, res, ip);
    return json(res, 404, { error: "not found" });
  }

  /* Stage59: global announcements for solo/relay/homepage clients.
     Read-only; creating announcements requires owner/role auth above. */
  if (u.pathname === "/api/announce/latest" && req.method === "GET") {
    const since = Math.max(0, Math.trunc(+u.searchParams.get("since") || 0));
    const now = Date.now();
    return json(res, 200, { ok: true, latest: announceSeq, boot: BOOT_ID,
      items: announcements.filter((a) => a.id > since && a.exp > now) });
  }

  /* ----- multiplayer (server-validated) ----- */
  const qPid = normPid(u.searchParams.get("pid"));
  const blocked = bans.has(id) || (kicks.get(id) || 0) > Date.now() ||
    (room && (ipKicks.get(room + "|" + ip) || 0) > Date.now()) || /* Stage582 */
    (qPid && kickedIds.get(qPid) && kickedIds.get(qPid).until > Date.now()) ||
    (qPid && acctStore.bannedIds && acctStore.bannedIds[qPid]);
  if (u.pathname === "/events" && room && id) {
    if (blocked) return json(res, 403, { error: "removed by admin" });
    if (!rooms.has(room) && (rooms.size >= 200 || !roomCreateOk(ip, room)))
      return json(res, 429, { error: "too many rooms" });
    const existingRoom = rooms.get(room);
    if (existingRoom && !existingRoom.has(id) && existingRoom.size >= 32)
      return json(res, 429, { error: "room full" });
    if ((sseByIp.get(ip) || 0) >= 48) return json(res, 429, { error: "too many connections" }); // Stage186 school NAT friendly cap
    const m = roomMap(room);
    const me = m.get(id) || { state: null, seen: Date.now(), joinedAt: Date.now() };
    if (!bindOk(me, u.searchParams.get("bind"))) // Stage291 check BEFORE SSE headers
      return json(res, 403, { error: "player id already in use" });
    sseByIp.set(ip, (sseByIp.get(ip) || 0) + 1);
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store",
      Connection: "keep-alive", "X-Accel-Buffering": "no" });
    if (!me.joinedAt) me.joinedAt = Date.now();
    if (me.res && me.res !== res) { try { me.res.end(); } catch (e) {} } // Stage321 no orphan SSE socket
    me.res = res; me.seen = Date.now(); me.ip = ip; m.set(id, me); touchRoom(room, id); /* Stage582 */
    res.write("data: " + JSON.stringify({ hello: true, room, players: m.size }) + "\n\n");
    for (const [pid, p] of m) if (pid !== id && p.state)
      res.write("data: " + JSON.stringify(p.state) + "\n\n");
    const beat = setInterval(() => { try { res.write(": ping\n\n"); } catch (e) {} }, 15000);
    req.on("close", () => {
      clearInterval(beat);
      sseByIp.set(ip, Math.max(0, (sseByIp.get(ip) || 1) - 1)); // Stage186
      const cur = rooms.get(room) && rooms.get(room).get(id);
      if (cur && cur.res === res) { cur.res = null; cur.seen = Date.now();
        broadcast(room, id, { id, gone: true }); } // Stage178 reconnected id not marked gone
    });
    return;
  }
  if (u.pathname === "/state" && req.method === "POST" && room && id) {
    if (blocked) return json(res, 403, { error: "removed by admin" });
    /* Stage126: /state gets the same caps as /events + per-id rate limit
       (was: unbounded rooms/players, spam broadcasts, impersonation churn) */
    if (!rooms.has(room) && (rooms.size >= 200 || !roomCreateOk(ip, room)))
      return json(res, 429, { error: "too many rooms" });
    const _rm = rooms.get(room);
    if (_rm && !_rm.has(id) && _rm.size >= 32)
      return json(res, 429, { error: "room full" });
    const _now = Date.now();
    /* Stage333 IP bucket first: rotating IDs must not grow the map
       before the IP cap can reject them; hard size cap evicts oldest. */
    const _ipRl = stateRate.get("ip:" + ip) || { n: 0, t: _now }; // Stage222 rotating-id spam cap (school NAT generous)
    if (_now - _ipRl.t > 1000) { _ipRl.n = 0; _ipRl.t = _now; }
    if (++_ipRl.n > 600) return json(res, 429, { error: "slow down" }); /* Stage554 full 32-player school room ~320/s */
    stateRate.set("ip:" + ip, _ipRl);
    const _rl = stateRate.get(room + ":" + id) || { n: 0, t: _now };
    if (_now - _rl.t > 1000) { _rl.n = 0; _rl.t = _now; }
    if (++_rl.n > 20) return json(res, 429, { error: "slow down" }); /* Stage554 client sends 10/s */
    stateRate.set(room + ":" + id, _rl);
    if (stateRate.size > 5000) { for (const [k, v] of stateRate)
      if (_now - v.t > 60000) stateRate.delete(k);
      while (stateRate.size > 5000) stateRate.delete(stateRate.keys().next().value); }
    return readBody(req, 4096, (s, err) => {
      if (err) return json(res, err, { error: "bad state" });
      const num = (v, d) => (Number.isFinite(+v) ? +v : d);
      const m = roomMap(room);
      const me = m.get(id) || { res: null, state: null, joinedAt: Date.now() };
      if (!bindOk(me, s.bind)) return json(res, 403, { error: "player id already in use" });
      me.ip = ip; /* Stage652 state-only guests get IP kick/ban locks too (was /events only) */
      if (!me.joinedAt) me.joinedAt = Date.now();
      let x = Math.max(-20000, Math.min(20000, num(s.x, 0)));
      let y = Math.max(-20000, Math.min(20000, num(s.y, 0)));
      // anti-teleport: server clamps movement to a physically possible step
      if (me.state) {
        const dt = Math.max(0.02, (Date.now() - me.state.t) / 1000);
        const maxStep = 750 * dt + 20; /* Stage554 slack was per-packet: 40/s x 140 = speed hack; dt is server-measured so lag self-compensates */
        const dx = x - me.state.x, dy = y - me.state.y, d = Math.hypot(dx, dy);
        /* Stage501 big snap only after a gap or once per 10s (portal/respawn), repeat snaps clamp */
        if (d > 3000 && (dt > 2 || Date.now() - (me._snapAt || 0) > 10000)) me._snapAt = Date.now();
        else if (d > maxStep) { x = me.state.x + dx / d * maxStep; y = me.state.y + dy / d * maxStep; }
      }
      /* Stage52: peer commands in state are authorized server-side.
         Identity comes from cloudToken (role) or owner token; both are
         stripped before broadcast. Unauthorized ev commands are dropped,
         and the role badge is stamped by the server, never trusted
         from the client. */
      const senderAuth = s.cloudToken ? authToken(s.cloudToken) : null;
      const senderRole = (codeTokenOk(s.ownerToken) ||
          (senderAuth && senderAuth.acct.serverOwner)) ? "owner" /* Stage634 DEV MOD cannot kick owner */
        : (senderAuth ? roleOfAcct(senderAuth.acct) : null);
      /* Stage82: playerId derived from cloud token when present — a
         client cannot impersonate another player ID for admin targeting.
         Ban/kick by derived ID enforced here too. */
      const derivedPid = senderAuth ? ensurePid(senderAuth.acct) : null; // Stage303 claimed PID without token is never trusted
      if (derivedPid && ((acctStore.bannedIds && acctStore.bannedIds[derivedPid]) ||
          (kickedIds.get(derivedPid) && kickedIds.get(derivedPid).until > Date.now()))) {
        /* Stage596 banned/kicked listener socket closed too, not just state rejected */
        try { if (me.res) me.res.end(); } catch (e) {}
        me.res = null; m.delete(id); broadcast(room, id, { id, gone: true });
        return json(res, 403, { error: "removed by admin" }); }
      const evPerm = { announce: ["owner", "devmod", "announcer"],
        gift: ["owner", "devmod"], giftcar: ["owner", "devmod"],
        kick: ["owner", "devmod"], ban: ["owner"] };
      let ev = ["shock","announce","gift","giftcar","kick","ban","prop","shoot"].includes(s.ev) ? s.ev : undefined;
      if (ev && evPerm[ev] && !evPerm[ev].includes(senderRole)) ev = undefined;
      if (ev === "announce" && !announceRateOk("state:" + (derivedPid || id))) ev = undefined; /* Stage536 rotating room id cannot bypass announce cap */
      if (ev === "shock" || ev === "prop" || ev === "shoot") {
        const _cd = ev === "shock" ? 300 : ev === "prop" ? 120 : 90;
        me._evCd = me._evCd || {};
        if (Date.now() - (me._evCd[ev] || 0) < _cd) ev = undefined;
        else me._evCd[ev] = Date.now();
      }
      if ((ev === "gift" || ev === "giftcar" || ev === "kick") && senderRole !== "owner") {
        const _tp3 = m.get(String(s.target || ""));
        const _ts3 = _tp3 && _tp3.state;
        if (ev === "kick") {
          if (!_ts3 || (_ts3.role === "owner" || _ts3.role === "devmod")) ev = undefined; /* Stage607 target must be in room, never owner/devmod */
          else { const _kk = derivedPid || id, _kl = kickRate.get(_kk) || 0;
            if (Date.now() - _kl < 4000) ev = undefined; /* Stage607 no kick-spam emptying a room */
            else kickRate.set(_kk, Date.now()); }
        } else if (!_ts3 || !_tp3.res || !_ts3.authPid || (derivedPid && _ts3.playerId === derivedPid)) ev = undefined; /* Stage596 no mint burn on undelivered gift */
      }
      if (ev === "giftcar" && !giftableCar(Math.round(num(s.giftCar, 0)))) ev = undefined; /* Stage505 ADMIN ONLY cars never gifted on any path */
      if (ev === "prop") { const _pm = String(s.prop || "").match(/^[a-z]+:(-?\d+),(-?\d+)/); // Stage423 no remote prop griefing
        if (!_pm || Math.hypot(x - (+_pm[1] * 620 + 310), y - (+_pm[2] * 620 + 310)) > 2000) ev = undefined; }
      const _evSeq = Math.max(0, Math.round(num(s.evSeq, 0)));
      if (ev && _evSeq > 0 && me.lastEvSeq && _evSeq <= me.lastEvSeq &&
          Date.now() - (me.lastEvAt || 0) < 15000) ev = undefined; // Stage186 replayed command dropped
      if (ev && _evSeq > 0) { // Stage256 huge seq jump can't replay-lock the real player
        me.lastEvSeq = (me.lastEvSeq && _evSeq > me.lastEvSeq + 10000)
          ? me.lastEvSeq + 1 : _evSeq;
        me.lastEvAt = Date.now(); }
      if (ev === "giftcar" && senderRole !== "owner") { // Stage300 same cooldown on room-command path
        const _tgt2 = String(s.target || "");
        if (!_tgt2 || _tgt2 === id || (derivedPid && _tgt2 === derivedPid)) ev = undefined;
        else { const _gk2 = derivedPid || id, _gl3 = giftRate.get(_gk2) || 0;
          if (Date.now() - _gl3 < 5000) ev = undefined; else giftRate.set(_gk2, Date.now()); }
      }
      if (ev === "gift") { // Stage186 no self-gift, devmod cap + cooldown
        const _tgt = String(s.target || "");
        if (!_tgt || _tgt === id || (derivedPid && _tgt === derivedPid)) ev = undefined;
        else if (senderRole !== "owner") {
          const _gk = derivedPid || id, _gl = giftRate.get(_gk) || 0;
          if (Date.now() - _gl < 5000) ev = undefined;
          else giftRate.set(_gk, Date.now());
        }
      }
      if ((ev === "gift" || ev === "giftcar") && senderRole !== "owner") { /* Stage517 daily mint cap on room path too */
        let _amt = ev === "gift" ? Math.max(0, Math.min(1000000, Math.round(num(s.amt, 0)))) : 0;
        if (ev === "giftcar") { const _te = m.get(String(s.target || "")); /* Stage638 dupe prize counts as cash mint */
          _amt = dupePrizeFor(_te && _te.state && _te.state.playerId, Math.round(num(s.giftCar, 0))); }
        if (!devMintOk(derivedPid || id, _amt, ev === "giftcar" ? 1 : 0)) ev = undefined;
      }
      if (ev === "shock" || ev === "prop" || ev === "shoot") { /* Stage609 room-global cap: full room can't flood event broadcasts */
        const _now9 = Date.now(); let _rb = roomEvRate.get(room);
        if (!_rb || _rb.until <= _now9) { _rb = { n: 0, until: _now9 + 1000 }; roomEvRate.set(room, _rb); }
        if (++_rb.n > 90) ev = undefined;
        if (roomEvRate.size > 512) for (const [k, v] of roomEvRate) if (!v || v.until <= _now9) roomEvRate.delete(k);
      }
      const _sv = senderAuth && senderAuth.acct ? senderAuth.acct.save : null;
      const _ownCos = senderRole === "owner" || !!(senderAuth && senderAuth.acct && (senderAuth.acct.serverOwner || (_sv && Array.isArray(_sv.owned) && _sv.owned.includes(130)))); /* Stage430 serverOwner lives on acct, not save */
      const _limCos = _ownCos || !!(_sv && Array.isArray(_sv.owned) && _sv.owned.includes(131)); /* Stage430 LIMITED sleigh needs stored proof */
      const _santaCos = _ownCos || !!(_sv && Array.isArray(_sv.characters) && _sv.characters.includes(13));
      const state = {
        id, playerId: derivedPid, authPid: !!senderAuth, role: senderRole, name: String(s.name || "PLAYER").replace(/[<>&"']/g, "").slice(0, 14) || "PLAYER", // Stage305 name field was comment-swallowed in Stage303
        x, y, a: num(s.a, 0),
        car: (() => { const _c = Math.max(0, Math.min(131, num(s.car, 0) | 0));
          /* Stage598 ADMIN ONLY cosmetic needs owner/stored-owned proof too */
          const _admCos = _ownCos || !!(_sv && ((Array.isArray(_sv.owned) && _sv.owned.includes(_c)) || _sv.unlockedAll));
          return (_c === 130 && !_ownCos) || (_c === 131 && !_limCos) || (CAR_TIERS[_c] === "ADMIN ONLY" && !_admCos) ? 0 : _c; })(), /* Stage394 */
        onFoot: s.onFoot ? 1 : 0,
        char: (() => { const _c = Math.max(0, Math.min(14, num(s.char, 0) | 0)); return (_c === 14 && !_ownCos) || (_c === 13 && !_santaCos) ? 0 : _c; })(), /* Stage394 */
        wheel: num(s.wheel, 0), steer: Math.max(-1, Math.min(1, num(s.steer, 0))),
        score: Math.max(0, Math.min(SCORE_MAX, Math.round(num(s.score, 0)))),
        runScore: Math.max(0, Math.min(SCORE_MAX, Math.round(num(s.runScore, 0)))), // Stage234 peers run score
        title: (PROFILE_TITLES.has(s.title) && (_ownCos || s.title !== "owner")) ? s.title : "rookie", // Stage483
        avatar: (PROFILE_AVATARS.has(s.avatar) && (_ownCos || s.avatar !== "owner")) ? s.avatar : "racer", // Stage483
        frame: (PROFILE_FRAMES.has(s.frame) && (_ownCos || s.frame !== "owner")) ? s.frame : "classic", // Stage483
        banner: (PROFILE_BANNERS.has(s.banner) && (_ownCos || s.banner !== "owner")) ? s.banner : "midnight", // Stage483
        color: (PROFILE_COLORS.has(s.color) && (_ownCos || s.color !== "owner")) ? s.color : "white", // Stage483
        /* Stage48 owner room commands ride in state (gift/giftcar/kick/ban/
           announce) so they work without a separate admin-token login.
           Whitelisted + clamped; target/amount/car validated here. */
        ev,
        prop: /^[a-z]+:-?\d+,-?\d+(,[a-z0-9])?$/.test(String(s.prop || "")) ? String(s.prop).slice(0, 40) : undefined,
        mode: ["falling","gone","bent"].includes(s.mode) ? s.mode : undefined,
        dx: Math.max(-1, Math.min(1, num(s.dx, 0))), dy: Math.max(-1, Math.min(1, num(s.dy, 0))),
        msg: s.ev === "announce" ? String(s.msg || "").replace(/[<>&"']/g, "").slice(0, 140) : undefined,
        target: /^[A-Za-z0-9_-]{1,32}$/.test(String(s.target || "")) ? String(s.target) : undefined,
        amt: Math.max(0, Math.min(senderRole === "owner" ? 10000000 : 1000000, Math.round(num(s.amt, 0)))), // Stage186 devmod gift cap
        giftCar: Math.max(0, Math.min(129, Math.round(num(s.giftCar, 0)))),
        evT: num(s.evT, 0), evSeq: Math.max(0, Math.round(num(s.evSeq, 0))), // Stage179
        pol: s.pol ? 1 : 0, unit: ["sedan","interceptor","swat","armored","military","tank"].includes(s.unit) ? s.unit : undefined,
        t: Date.now(),
      };
      if ((ev === "kick" || ev === "ban") && state.target && state.target !== id) { /* Stage438 room kick/ban enforced server-side, not just broadcast */
        const _tp = m.get(state.target), _tpid = _tp && _tp.state && _tp.state.playerId;
        if (ev === "ban") { bans.add(state.target);
          if (_tpid && _tp.state && _tp.state.authPid) { acctStore.bannedIds[_tpid] = Date.now(); persistAccounts(); }
          else if (_tp && _tp.ip) ipKicks.set(room + "|" + _tp.ip, Date.now() + 600000); /* Stage635 guest ban room+IP */ }
        else if (_tp) kickEntry(room, state.target, _tp, 60000); /* Stage510/635 */
        if (_tp && _tp.res) { try { _tp.res.end(); } catch (e) {} }
        m.delete(state.target); broadcast(room, state.target, { id: state.target, gone: true }); }
      me.state = { ...state, ev: undefined, target: undefined, amt: 0, giftCar: 0, msg: undefined, prop: undefined, mode: undefined }; // Stage186 retained state never replays commands
      me.seen = Date.now(); m.set(id, me); touchRoom(room, id);
      broadcast(room, id, state);
      return json(res, 200, { ok: true, players: m.size });
    });
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found");
}
const server = http.createServer((req, res) => { // Stage486
  try { handleRequest(req, res); }
  catch (e) { console.log("[server] handler error:", e && e.message);
    try { if (!res.headersSent) json(res, 500, { error: "Server error — try again." });
      else res.destroy(); } catch (_) {} }
});

server.headersTimeout = 15000; server.requestTimeout = 60000; server.keepAliveTimeout = 5000; server.maxHeadersCount = 100; // Stage131 slow-loris bounds
server.listen(PORT, "0.0.0.0", () => {
  console.log("Nitroverse server on http://0.0.0.0:" + PORT + "  (share /?room=CODE)");
  console.log("Admin dashboard: /admin (enter owner code" +
    (ADMIN_TOKEN ? ", or ADMIN_TOKEN" : "") + ")");
});
