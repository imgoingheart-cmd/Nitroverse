"use strict";
/* Nitroverse server — zero dependencies, Node 18+.
   Multiplayer relay (SSE+POST) with server-authoritative validation, plus a
   secure admin dashboard at /admin.

   ADMIN SECURITY MODEL (Stage55)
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
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 8787;
const ROOT = __dirname;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
/* Stage55: owner code verified against this hash (same as client/codes).
   The code itself is never stored anywhere. */
const OWNER_HASH = "b653fb48582ff5a1";
function ownerHash(str) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= h1 >>> 13;
  h2 = Math.imul(h2 ^ (h2 >>> 16), 3266489909); h2 ^= h2 >>> 13;
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0"); }
const normCode = (c) => String(c || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const SESSION_SECRET = process.env.SESSION_SECRET ||
  crypto.createHash("sha256").update("nv-session:" + (ADMIN_TOKEN || ("owner:" + OWNER_HASH))).digest("hex");
const rooms = new Map();       // room -> Map(id -> {state,res,seen,joinedAt})
const roomMeta = new Map();    // Stage53 room -> {created,lastActive,hostId}
const bans = new Set();        // banned player ids (server-authoritative)
const kicks = new Map();       // id -> until timestamp
const audit = [];              // last 100 admin actions
const loginFails = new Map();  // ip -> {n, until}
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
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

function roomMap(room) { if (!rooms.has(room)) rooms.set(room, new Map());
  if (!roomMeta.has(room)) roomMeta.set(room,
    { created: Date.now(), lastActive: Date.now(), hostId: null });
  return rooms.get(room); }
function touchRoom(room, id) { const meta = roomMeta.get(room); if (!meta) return;
  meta.lastActive = Date.now();
  if (!meta.hostId && id) meta.hostId = id; }
function broadcast(room, exceptId, obj) {
  const m = rooms.get(room); if (!m) return 0;
  const line = "data: " + JSON.stringify(obj) + "\n\n";
  let n = 0;
  for (const [id, p] of m) if (id !== exceptId && p.res) { try { p.res.write(line); n++; } catch (e) {} }
  return n;
}
function sendTo(room, id, obj) {
  const p = rooms.get(room) && rooms.get(room).get(id);
  if (p && p.res) { try { p.res.write("data: " + JSON.stringify(obj) + "\n\n"); return true; } catch (e) {} }
  return false;
}
function prune() {
  const now = Date.now();
  for (const [room, m] of rooms) {
    for (const [id, p] of m)
      if (!p.res && now - p.seen > 10000) { m.delete(id); broadcast(room, id, { id, gone: true }); }
    if (!m.size) { rooms.delete(room); roomMeta.delete(room); }
  }
}
setInterval(prune, 5000).unref();

/* ---------- admin auth ---------- */
function signSession(exp) {
  const payload = Buffer.from(JSON.stringify({ exp })).toString("base64url");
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
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now(); }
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
function readBody(req, limit, cb) {
  let body = "", big = false;
  req.on("data", (c) => { body += c; if (body.length > limit) big = true; });
  req.on("end", () => {
    if (big) return cb(null, 413);
    try { cb(JSON.parse(body || "{}")); } catch (e) { cb(null, 400); }
  });
}
function sendFile(res, file, type) {
  fs.readFile(path.join(ROOT, file), (err, buf) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff" });
    res.end(buf);
  });
}

const ADMIN_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nitroverse Admin</title><style>
body{font-family:system-ui,Arial;background:#0b1026;color:#e2e8f0;margin:0;padding:24px}
.card{max-width:980px;margin:auto;background:#111827;border:1px solid #334155;border-radius:18px;padding:22px}
h1{margin:0 0 6px}h3{margin:22px 0 8px}input,button,select{padding:11px 14px;border-radius:11px;border:1px solid #475569;
background:#020617;color:#fff;font-weight:700;margin:4px 4px 4px 0}
button{background:linear-gradient(120deg,#7c3aed,#db2777);border:0;cursor:pointer}
button.alt{background:#1e293b;border:1px solid #475569}
table{width:100%;border-collapse:collapse;margin:12px 0}td,th{padding:8px;border-bottom:1px solid #1e293b;text-align:left}
.small{color:#94a3b8;font-size:13px}pre{background:#020617;padding:12px;border-radius:12px;overflow:auto;max-height:260px;white-space:pre-wrap}
#cmd{width:min(640px,92%)}#result{padding:12px;border-radius:12px;background:#020617;min-height:22px;font-weight:700}
.ok{color:#4ade80}.err{color:#f87171}code{color:#67e8f9}
</style></head><body><div class="card">
<h1>🛡️ Nitroverse Admin</h1><p class="small">Enter owner code to log in. Stage 60 — full commands.</p>
<div id="login"><input id="tok" type="password" placeholder="Enter owner code" autocomplete="current-password">
<button onclick="login()">LOGIN</button> <span id="lmsg"></span></div>
<div id="dash" style="display:none">
<p id="stats"></p>
<h3>⌨️ Commands</h3>
<div><input id="cmd" placeholder="/help — try /announce hello, /gift NAME 5000, /kick NAME">
<button onclick="runCmd()">▶ RUN</button><button class="alt" onclick="document.getElementById('cmd').value='/help';runCmd()">/help</button></div>
<div id="result">Type <code>/help</code> for every command.</div>
<p class="small">Quick: <button class="alt" onclick="quick('/servers')">🌐 Servers</button>
<button class="alt" onclick="quick('/players')">👥 Players</button>
<button class="alt" onclick="quick('/codes')">🎟️ Codes</button>
<button class="alt" onclick="load()">↻ Refresh</button>
<button class="alt" onclick="logout()">Logout</button></p>
<div><input id="ann" placeholder="Announcement to ALL players (solo too)" size="38">
<button onclick="act('announce')">📣 ANNOUNCE</button></div>
<h3>👥 Players <span class="small">(search + actions)</span></h3>
<input id="search" placeholder="Search player name / room / id" oninput="renderPlayers()">
<table><thead><tr><th>Room</th><th>Player</th><th>Car</th><th>Position</th><th>Actions</th></tr></thead>
<tbody id="players"></tbody></table>
<h3>🌐 Rooms / servers</h3><div id="servers" class="small">—</div>
<h3>🎟️ Code generator</h3><div id="codes" class="small">—</div>
<p class="small">Create codes in-game: Admin Panel → 🎟️ CODES (global signed codes). Summary above; <code>/codes</code> lists counts.</p>
<h3>🕘 Command history</h3><pre id="history">No commands yet this session.</pre>
<h3>Audit log</h3><pre id="audit"></pre></div></div>
<script>
let PLAYERS=[],HISTORY=[];
async function j(u,o){const r=await fetch(u,o);return{ok:r.ok,s:r.status,b:await r.json().catch(()=>({}))}}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function login(){const r=await j('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},
 body:JSON.stringify({ownerCode:document.getElementById('tok').value})});
 document.getElementById('lmsg').textContent=r.ok?'✅':(r.b.error||'failed');if(r.ok)load()}
async function logout(){await j('/api/admin/logout',{method:'POST'});location.reload()}
function showResult(ok,text){const el=document.getElementById('result');
 el.className=ok?'ok':'err';el.textContent=(ok?'✅ ':'❌ ')+text}
async function runCmd(){const input=document.getElementById('cmd');const command=input.value.trim();
 if(!command)return;
 const r=await j('/api/admin/command',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({command})});
 const text=r.b.message||r.b.error||'failed';
 showResult(r.ok,text);
 HISTORY.unshift(new Date().toLocaleTimeString()+'  '+command+'  →  '+(r.ok?'✅ ':'❌ ')+text);
 document.getElementById('history').textContent=HISTORY.slice(0,30).join('\\n');
 if(r.ok)input.value='';load()}
function quick(c){document.getElementById('cmd').value=c;runCmd()}
document.getElementById('cmd').addEventListener('keydown',e=>{if(e.key==='Enter')runCmd()});
async function act(type,room,id,extra){const body=Object.assign({type,room,id,
 message:document.getElementById('ann').value,
 amount:type==='grant'?10000:undefined},extra||{});
 const r=await j('/api/admin/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 showResult(r.ok,r.b.message||(r.ok?'Done: '+type:(r.b.error||'failed')));load()}
function pbtn(label,type,p,extra){return '<button class="alt" onclick="act(\\''+type+'\\',\\''+p.room+'\\',\\''+p.id+'\\','+
 JSON.stringify(extra||{}).replace(/"/g,'&quot;')+')">'+label+'</button>'}
function renderPlayers(){const q=document.getElementById('search').value.toLowerCase();
 const rows=PLAYERS.filter(p=>!q||(p.name+' '+p.room+' '+p.id).toLowerCase().includes(q));
 document.getElementById('players').innerHTML=rows.map(p=>
  '<tr><td>'+esc(p.room)+'</td><td>'+esc(p.name)+' <span class="small">'+esc(p.id)+'</span></td><td>'+p.car+'</td><td>'+
  Math.round(p.x)+', '+Math.round(p.y)+'</td><td>'+
  pbtn('+$10k','grant',p)+pbtn('🏎️ Car','giftcar',p,{car:24})+pbtn('⭐★1','clear',p)+
  pbtn('❤️ Heal','heal',p)+pbtn('👢 Kick','kick',p)+pbtn('🚫 Ban','ban',p)+
  '</td></tr>').join('')||'<tr><td colspan="5">No players online</td></tr>'}
async function load(){const r=await j('/api/admin/stats');if(!r.ok)return;
 document.getElementById('login').style.display='none';
 document.getElementById('dash').style.display='block';
 document.getElementById('stats').textContent='Rooms: '+r.b.rooms+' · Players online: '+r.b.players.length+
  ' · Bans: '+r.b.bans.length+' · Roles: '+(r.b.roles||[]).length+
  ' · Codes: '+((r.b.codes||{}).server||0)+' server / '+((r.b.codes||{}).global||0)+' global'+
  ' · Uptime: '+Math.round(r.b.uptime)+'s';
 PLAYERS=r.b.players;renderPlayers();
 document.getElementById('servers').innerHTML=(r.b.servers||[]).map(sv=>
  '🌐 <b>'+esc(sv.room)+'</b> · '+sv.players+' player(s) · host '+esc(sv.host||'?')+
  ' · last active '+new Date(sv.lastActive).toLocaleTimeString()).join('<br>')||'No active rooms (solo players still get announcements).';
 document.getElementById('codes').textContent='Server codes: '+((r.b.codes||{}).server||0)+
  ' · Global codes tracked: '+((r.b.codes||{}).global||0)+' · Revoked: '+((r.b.codes||{}).revoked||0)+
  ' · Roles: '+((r.b.roles||[]).map(x=>x.user+'='+x.role).join(', ')||'none');
 document.getElementById('audit').textContent=r.b.audit.map(a=>a.t+' '+a.action+' '+JSON.stringify(a.detail)).join('\\n')}
load();setInterval(load,8000);
</script></body></html>`;


/* ---------- Stage38 RNG: server-controlled rolls ----------
   The server decides every online roll with crypto RNG from the TRUE
   per-roll table below (sums to 100). No pity, no hidden boosts, no
   renormalization: claiming to own more cars can never raise a tier's
   odds — a rolled tier with no unowned cars pays a cash prize instead.
   ADMIN ONLY is 0%: never obtainable through RNG. rollId idempotency:
   a retried request returns the stored result, never a second grant.
   Note: accounts/cash live in the browser save, so the server controls
   the OUTCOME; it cannot see or debit the wallet. */
const RNG_TABLE = [["CASH",55],["COMMON",22],["RARE",11],["EPIC",6],["LEGENDARY",3],
  ["MYTHIC",1.5],["GODLY",0.8],["CELESTIAL",0.35],["VOID",0.2],["OMEGA",0.08],
  ["SECRET",0.04],["GLITCH",0.02],["EXE",0.01],["ADMIN ONLY",0]];
const CAR_TIERS = ["GODLY", "GODLY", "GODLY", "CELESTIAL", "VOID", "CELESTIAL", "CELESTIAL", "VOID", "VOID", "OMEGA", "OMEGA", "OMEGA", "SECRET", "SECRET", "SECRET", "GLITCH", "GLITCH", "GLITCH", "EXE", "EXE", "EXE", "ADMIN ONLY", "ADMIN ONLY", "ADMIN ONLY", "COMMON", "COMMON", "COMMON", "COMMON", "COMMON", "RARE", "RARE", "RARE", "RARE", "RARE", "EPIC", "EPIC", "EPIC", "EPIC", "EPIC", "LEGENDARY", "LEGENDARY", "LEGENDARY", "LEGENDARY", "LEGENDARY", "MYTHIC", "MYTHIC", "MYTHIC", "MYTHIC", "COMMON", "COMMON", "COMMON", "COMMON", "COMMON", "RARE", "RARE", "RARE", "RARE", "EPIC", "EPIC", "EPIC", "EPIC", "EPIC", "LEGENDARY", "LEGENDARY", "LEGENDARY", "LEGENDARY", "MYTHIC", "MYTHIC", "MYTHIC", "MYTHIC", "GODLY", "GODLY", "GODLY", "GODLY", "GODLY", "CELESTIAL", "CELESTIAL", "CELESTIAL", "CELESTIAL", "VOID", "VOID", "VOID", "VOID", "VOID", "OMEGA", "OMEGA", "OMEGA", "OMEGA", "SECRET", "SECRET", "SECRET", "SECRET", "GLITCH", "GLITCH", "GLITCH", "GLITCH", "GLITCH", "EXE", "EXE", "EXE", "EXE", "ADMIN ONLY", "ADMIN ONLY", "ADMIN ONLY", "COMMON", "COMMON", "RARE", "RARE", "EPIC", "EPIC", "LEGENDARY", "LEGENDARY", "MYTHIC", "MYTHIC", "GODLY", "GODLY", "CELESTIAL", "CELESTIAL", "VOID", "VOID", "OMEGA", "OMEGA", "SECRET", "SECRET", "GLITCH", "GLITCH", "EXE", "EXE", "ADMIN ONLY", "ADMIN ONLY", "ADMIN ONLY"];
const rngResults = new Map();   // rollId -> result (idempotency, bounded)
const rngRate = new Map();      // ip -> {n, until}
function rngPrize() { const r = crypto.randomInt(0, 10000) / 100;
  return r < 50 ? 100 : r < 80 ? 250 : r < 95 ? 500 : r < 99 ? 1000 : 2500; }
function rngRoll(owned) {
  let roll = crypto.randomInt(0, 1000000) / 10000, tier = "EXE"; // 0..99.9999
  for (const [t, w] of RNG_TABLE) { if (roll < w) { tier = t; break; } roll -= w; }
  if (tier === "CASH") return { outcome: "cash", tier, cash: rngPrize() };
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
let acctStore = { users: {}, codes: {}, globalCodes: {}, revokedCodes: {}, roles: {}, nitroRules: { devmod: 0, announcer: 'normal' } };
try { const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  if (parsed && parsed.users && typeof parsed.users === "object") acctStore = parsed;
  if (!acctStore.codes || typeof acctStore.codes !== "object") acctStore.codes = {};
  if (!acctStore.globalCodes || typeof acctStore.globalCodes !== "object") acctStore.globalCodes = {};
  if (!acctStore.revokedCodes || typeof acctStore.revokedCodes !== "object") acctStore.revokedCodes = {};
  if (!acctStore.roles || typeof acctStore.roles !== "object") acctStore.roles = {};
} catch (e) { /* first run: no data file yet */ }
function persistAccounts() { // synchronous + fsync: a deploy/restart right
  // after a save must not lose the account (file is small, writes are rare)
  try { const tmp = DATA_FILE + ".tmp";
    const fd = fs.openSync(tmp, "w");
    fs.writeSync(fd, JSON.stringify(acctStore)); fs.fsyncSync(fd); fs.closeSync(fd);
    fs.renameSync(tmp, DATA_FILE);
    try { const dfd = fs.openSync(path.dirname(DATA_FILE), "r");
      fs.fsyncSync(dfd); fs.closeSync(dfd); } catch (e) {}
    return true;
  } catch (e) { console.log("[cloud] save failed:", e.message); return false; }
}
const acctRate = new Map(); // ip -> {n, until}
function acctRateOk(ip) {
  const now = Date.now(), r = acctRate.get(ip);
  if (r && r.until > now && r.n >= 60) return false;
  if (!r || r.until <= now) acctRate.set(ip, { n: 1, until: now + 60000 });
  else r.n++;
  return true;
}
const cleanUser = (u) => String(u || "").trim();
const userKey = (u) => cleanUser(u).toLowerCase();
function hashPass(pass, salt) {
  return crypto.scryptSync(String(pass), salt, 64).toString("hex");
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
function newSession(acct, label) {
  const token = crypto.randomBytes(32).toString("hex");
  const sess = { id: crypto.randomBytes(6).toString("hex"),
    tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
    label, created: Date.now(), lastSeen: Date.now(),
    exp: Date.now() + 30 * 24 * 3600e3 };
  acct.sessions = (acct.sessions || []).filter((x) => x.exp > Date.now());
  acct.sessions.push(sess);
  while (acct.sessions.length > 10) acct.sessions.shift();
  const persisted = persistAccounts();
  return { token, sess, persisted };
}
function authToken(token) {
  if (!token || typeof token !== "string" || token.length > 128) return null;
  const th = crypto.createHash("sha256").update(token).digest("hex");
  for (const k of Object.keys(acctStore.users)) {
    const acct = acctStore.users[k];
    const sess = (acct.sessions || []).find((x) => x.tokenHash === th && x.exp > Date.now());
    if (sess) { sess.lastSeen = Date.now(); return { acct, sess }; }
  }
  return null;
}
function deviceList(acct, currentId) {
  return (acct.sessions || []).filter((x) => x.exp > Date.now()).map((x) => ({
    id: x.id, label: x.label, created: x.created, lastSeen: x.lastSeen,
    current: x.id === currentId }));
}
function sanitizeSave(s) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  let out;
  try { out = JSON.parse(JSON.stringify(s)); } catch (e) { return null; }
  if (JSON.stringify(out).length > 250000) return null;
  out.cash = Number.isFinite(out.cash) ? Math.max(0, Math.min(999999999, Math.round(out.cash))) : 500;
  out.score = Number.isFinite(out.score) ? Math.max(0, Math.min(1e12, Math.round(out.score))) : 0;
  // Stage51 personal best: score field IS the best (leaderboard), never summed
  out.bestScore = Math.max(out.score,
    Number.isFinite(out.bestScore) ? Math.max(0, Math.min(1e12, Math.round(out.bestScore))) : 0);
  out.score = out.bestScore;
  out.redeemedCodes = [...new Set((Array.isArray(out.redeemedCodes) ? out.redeemedCodes : [])
    .filter((c) => typeof c === "string" && c.length <= 40))].slice(0, 500);
  // Stage55 starter fix: index 0 is Celestial Phantom (GODLY), never a
  // starter. New/empty saves start with City Hatch (24, COMMON).
  out.owned = [...new Set((Array.isArray(out.owned) ? out.owned : [24])
    .filter((i) => Number.isInteger(i) && i >= 0 && i < 131))];
  if (!out.owned.length) out.owned = [24];
  out.car = Number.isInteger(out.car) && out.car >= 0 && out.car < 131 && out.owned.includes(out.car)
    ? out.car : (out.owned.includes(24) ? 24 : (out.owned.find(i => i !== 0) ?? 24)); // Stage58 never default to Godly index0
  out.carAt = Number.isFinite(out.carAt) ? out.carAt : 0;
  out.abilities = [...new Set((Array.isArray(out.abilities) ? out.abilities : ["Shockwave"])
    .filter((a) => typeof a === "string" && a.length <= 32))].slice(0, 28); // Stage52: 28 abilities
  if (!out.abilities.length) out.abilities = ["Shockwave"];
  // Stage52 nitro upgrades per car (level clamped 0..110)
  const nu = (out.nitroUp && typeof out.nitroUp === "object" && !Array.isArray(out.nitroUp)) ? out.nitroUp : {};
  out.nitroUp = {}; for (const k of Object.keys(nu).slice(0, 131)) {
    const i = Number(k); if (Number.isInteger(i) && i >= 0 && i < 131)
      out.nitroUp[i] = Math.max(0, Math.min(110, Math.round(+nu[k] || 0))); }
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
    .filter((q) => typeof q === "string" && q.length <= 24))].slice(0, 6);
  out.questTotal = Number.isFinite(out.questTotal)
    ? Math.max(0, Math.min(1e6, Math.round(out.questTotal))) : out.quests.length;
  out.name = String(out.name || "PLAYER").replace(/[<>&"']/g, "").slice(0, 24);
  // Stage46 profile decoration: whitelist-shaped ids only
  const pf = (out.profile && typeof out.profile === "object" && !Array.isArray(out.profile))
    ? out.profile : {};
  const pid = (v, d) => (/^[a-z0-9-]{1,24}$/.test(String(v || "")) ? String(v) : d);
  out.profile = { title: pid(pf.title, "rookie"), avatar: pid(pf.avatar, "racer"),
    frame: pid(pf.frame, "classic"), banner: pid(pf.banner, "midnight"),
    color: pid(pf.color, "white") };
  if (out.stats && typeof out.stats === "object")
    out.stats.smashes = Number.isFinite(out.stats.smashes)
      ? Math.max(0, Math.min(1e9, Math.round(out.stats.smashes))) : 0;
  return out;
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
  const sig = crypto.createHmac("sha256", CODE_SECRET).update("codes:" + exp).digest("hex");
  return exp + "." + sig; }
function codeTokenOk(t) { if (!t || typeof t !== "string") return false;
  const [exp, sig] = t.split("."); if (!exp || !sig || +exp < Date.now()) return false;
  const want = crypto.createHmac("sha256", CODE_SECRET).update("codes:" + exp).digest("hex");
  const a = Buffer.from(sig), b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b); }
const codeRate = new Map(); // ip -> {n, until} for auth + redeem guessing
function codeRateOk(ip, max) { const now = Date.now(), r = codeRate.get(ip);
  if (r && r.until > now && r.n >= max) return false;
  if (!r || r.until <= now) codeRate.set(ip, { n: 1, until: now + 60000 });
  else r.n++;
  return true; }
function codePublic(id, c) { return { id, type: c.type, amount: c.amount || 0,
  car: Number.isInteger(c.car) ? c.car : -1, max: c.max, used: c.used,
  expiresAt: c.expiresAt || null, disabled: !!c.disabled, created: c.created }; }
function handleCodes(req, res, u, ip) {
  if (!u.pathname.startsWith("/api/codes/") || req.method !== "POST") return false;
  readBody(req, 8192, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    if (u.pathname === "/api/codes/auth") {
      if (!codeRateOk(ip, 10)) return json(res, 429, { error: "Too many tries. Wait a minute." });
      if (ownerHash(normCode(b.ownerCode)) !== OWNER_HASH)
        return json(res, 401, { error: "Wrong owner code." });
      return json(res, 200, { ok: true, token: codeToken(), storage: STORAGE_MODE });
    }
    if (u.pathname === "/api/codes/redeem") {
      if (!codeRateOk(ip, 20)) return json(res, 429, { error: "Too many tries. Wait a minute." });
      const code = normCode(b.code);
      if (code.length < 4 || code.length > 24)
        return json(res, 400, { error: "Wrong code." });
      const id = codeId(code), c = acctStore.codes[id];
      if (!c) return json(res, 404, { error: "Wrong code." });
      if (c.disabled) return json(res, 400, { error: "That code is disabled." });
      if (c.expiresAt && c.expiresAt < Date.now())
        return json(res, 400, { error: "That code expired." });
      if (c.type === "car" && (!Number.isInteger(c.car) || c.car < 0 ||
          c.car >= CAR_TIERS.length || CAR_TIERS[c.car] === "ADMIN ONLY"))
        return json(res, 400, { error: "Admin Only cars can never come from a code." });
      let who = null;
      const auth = b.cloudToken ? authToken(b.cloudToken) : null;
      if (auth) who = "user:" + userKey(auth.acct.user);
      else if (b.deviceId && typeof b.deviceId === "string" && b.deviceId.length <= 64)
        who = "dev:" + crypto.createHash("sha256").update(b.deviceId).digest("hex").slice(0, 24);
      if (!who) return json(res, 400, { error: "Missing player identity." });
      c.claims = Array.isArray(c.claims) ? c.claims : [];
      if (c.claims.includes(who))
        return json(res, 400, { error: "You already redeemed that code." });
      if (c.used >= c.max)
        return json(res, 400, { error: "That code is maxed out." });
      c.used++; c.claims.push(who); // atomic: no await between check + claim
      persistAccounts();
      return json(res, 200, { ok: true, reward: { type: c.type,
        amount: c.amount || 0, car: Number.isInteger(c.car) ? c.car : -1 } });
    }
    // everything below is owner-only management
    if (!codeTokenOk(b.token))
      return json(res, 401, { error: "Not authorized — enter the owner code first." });
    if (u.pathname === "/api/codes/list")
      return json(res, 200, { ok: true, storage: STORAGE_MODE,
        codes: Object.keys(acctStore.codes).map((id) => codePublic(id, acctStore.codes[id])) });
    if (u.pathname === "/api/codes/create") {
      const code = normCode(b.code);
      if (code.length < 4 || code.length > 24)
        return json(res, 400, { error: "Code must be 4-24 letters/numbers." });
      const type = b.type === "car" ? "car" : "cash";
      const amount = Math.round(+b.amount || 0);
      const car = Math.round(+b.car);
      const max = Math.max(1, Math.min(100000, Math.round(+b.max || 1)));
      const expiresAt = Number.isFinite(b.expiresAt) && b.expiresAt > Date.now()
        ? Math.round(b.expiresAt) : null;
      if (type === "cash" && (amount < 1 || amount > 10000000))
        return json(res, 400, { error: "Cash amount must be $1-$10,000,000." });
      if (type === "car") {
        if (!Number.isInteger(car) || car < 0 || car >= CAR_TIERS.length)
          return json(res, 400, { error: "Pick a valid car." });
        if (CAR_TIERS[car] === "ADMIN ONLY")
          return json(res, 400, { error: "Admin Only / owner cars can never be put in a code." });
      }
      const id = codeId(code);
      if (acctStore.codes[id])
        return json(res, 409, { error: "That code already exists." });
      acctStore.codes[id] = { type, amount: type === "cash" ? amount : 0,
        car: type === "car" ? car : -1, max, used: 0, claims: [],
        expiresAt, disabled: false, created: Date.now() };
      persistAccounts();
      return json(res, 200, { ok: true, id, code: codePublic(id, acctStore.codes[id]) });
    }
    if (u.pathname === "/api/codes/update") {
      const c = acctStore.codes[String(b.id || "")];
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
      if (!acctStore.codes[String(b.id || "")])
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
const GC_PUB = { x: "92f99ab171b0a638da41b9a1e7bef41bfa907510ccc2bb852b9dd5f7c8f40cac",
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
function verifyGlobalCode(g) {
  const r = BigInt("0x" + g.sig.subarray(0, 32).toString("hex"));
  const s = BigInt("0x" + g.sig.subarray(32, 64).toString("hex"));
  if (r < 1n || r >= EC_N || s < 1n || s >= EC_N) return false;
  const z = BigInt("0x" + crypto.createHash("sha256")
    .update("nitroverse-global-code-v2:").update(g.payload).digest("hex"));
  const w = ecInv(s, EC_N), u1 = ecMod(z * w, EC_N), u2 = ecMod(r * w, EC_N);
  const pt = ecAdd(ecMul(u1), ecMul(u2, [BigInt("0x" + GC_PUB.x), BigInt("0x" + GC_PUB.y)]));
  return !!pt && ecMod(pt[0], EC_N) === r;
}
function globalPublic(id, c) { return { id, global: true, label: c.label || "",
  type: c.type, amount: c.amount || 0, car: Number.isInteger(c.car) ? c.car : -1,
  max: c.max, used: c.used || 0, expiresAt: c.expiresAt || null,
  disabled: !!c.disabled, created: c.created || 0 }; }
function whoOf(b) {
  const auth = b.cloudToken ? authToken(b.cloudToken) : null;
  if (auth) return "user:" + userKey(auth.acct.user);
  if (b.deviceId && typeof b.deviceId === "string" && b.deviceId.length <= 64)
    return "dev:" + crypto.createHash("sha256").update(b.deviceId).digest("hex").slice(0, 24);
  return null;
}
function handleGlobalCodes(req, res, u, ip) {
  if (!u.pathname.startsWith("/api/codes/global-") || req.method !== "POST") return false;
  readBody(req, 8192, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    const g = parseGlobalCode(b.code);
    if (u.pathname === "/api/codes/global-redeem" ||
        u.pathname === "/api/codes/global-report") {
      if (!codeRateOk(ip, 30)) return json(res, 429, { error: "Too many tries. Wait a minute." });
      if (!g || !verifyGlobalCode(g))
        return json(res, 400, { error: "Wrong code (signature check failed)." });
      if (g.type === "car" && CAR_TIERS[g.car] === "ADMIN ONLY")
        return json(res, 400, { error: "Admin Only cars can never come from a code." });
      const who = whoOf(b);
      if (!who) return json(res, 400, { error: "Missing player identity." });
      let rec = acctStore.globalCodes[g.id];
      if (!rec) { rec = { label: g.label, type: g.type, amount: g.amount, car: g.car,
        max: g.max, used: 0, claims: [], expiresAt: g.expiresAt,
        disabled: false, created: Date.now() };
        acctStore.globalCodes[g.id] = rec; }
      const revoked = !!acctStore.revokedCodes[g.id] || rec.disabled;
      const reportOnly = u.pathname.endsWith("global-report");
      if (revoked && !reportOnly)
        return json(res, 400, { error: "That code is disabled." });
      if (g.expiresAt && g.expiresAt < Date.now() && !reportOnly)
        return json(res, 400, { error: "That code expired." });
      rec.claims = Array.isArray(rec.claims) ? rec.claims : [];
      if (rec.claims.includes(who))
        return json(res, 200, { ok: true, already: true, used: rec.used, max: rec.max,
          reward: { type: g.type, amount: g.amount, car: g.car } });
      if (rec.used >= rec.max && !reportOnly)
        return json(res, 400, { error: "That code is maxed out." });
      rec.used++; rec.claims.push(who); persistAccounts();
      return json(res, 200, { ok: true, used: rec.used, max: rec.max,
        revoked, reward: { type: g.type, amount: g.amount, car: g.car } });
    }
    // owner-only management below
    if (!codeTokenOk(b.token))
      return json(res, 401, { error: "Not authorized — enter the owner code first." });
    if (u.pathname === "/api/codes/global-register") {
      if (!g || !verifyGlobalCode(g))
        return json(res, 400, { error: "Bad signed code." });
      if (g.type === "car" && CAR_TIERS[g.car] === "ADMIN ONLY")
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
      const rec = acctStore.globalCodes[id];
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
      acctStore.revokedCodes[id] = Date.now();
      if (acctStore.globalCodes[id]) acctStore.globalCodes[id].disabled = true;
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
function roleOfUser(user) {
  const r = acctStore.roles[userKey(user || "")];
  return r && ROLE_PERMS[r.role] ? r.role : null;
}
function roleOfToken(token) {
  const auth = token ? authToken(token) : null;
  return auth ? { user: auth.acct.user, role: roleOfUser(auth.acct.user) } : null;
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
      return json(res, 200, { ok: true, stage: 60, rooms: list, players: total,
        note: "Own-server rooms only; public relay rooms are not trackable." });
    }
    if (u.pathname === "/api/roles/me") {
      const me = roleOfToken(b.cloudToken);
      return json(res, 200, { ok: true, user: me ? me.user : null,
        role: me ? me.role : null, storage: STORAGE_MODE });
    }
    if (u.pathname === "/api/roles/list") {
      return json(res, 200, { ok: true, storage: STORAGE_MODE,
        roles: Object.values(acctStore.roles)
          .map((r) => ({ user: r.user, role: r.role, at: r.at || 0 })) });
    }
    if (u.pathname === "/api/roles/assign") {
      if (!codeTokenOk(b.token))
        return json(res, 401, { error: "Owner only — enter the owner code first." });
      const user = cleanUser(b.user);
      if (!/^[A-Za-z0-9_]{3,24}$/.test(user))
        return json(res, 400, { error: "Username: 3-24 letters, numbers or _" });
      const role = String(b.role || "").toLowerCase();
      if (!["devmod", "announcer", "none"].includes(role))
        return json(res, 400, { error: "Role must be devmod, announcer or none." });
      if (role === "none") delete acctStore.roles[userKey(user)];
      else acctStore.roles[userKey(user)] = { user, role, at: Date.now() };
      persistAccounts(); auditLog("role-assign", { user, role });
      return json(res, 200, { ok: true, user, role: role === "none" ? null : role,
        roles: Object.values(acctStore.roles)
          .map((r) => ({ user: r.user, role: r.role, at: r.at || 0 })) });
    }
    if (u.pathname === "/api/roles/action") {
      const type = String(b.type || "");
      const isOwner = codeTokenOk(b.token);
      const me = roleOfToken(b.cloudToken);
      const role = isOwner ? "owner" : (me && me.role);
      const perms = isOwner ? null : (ROLE_PERMS[role] || []);
      if (!isOwner && !perms.includes(type))
        return json(res, 403, { error: "Your role (" + (role || "none") +
          ") cannot do that." });
      const who = isOwner ? "owner" : "user:" + userKey(me.user);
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
        kicks.set(pid, Date.now() + 60000);
        sendTo(room, pid, { admin: "kick", message: "You were kicked by " +
          (isOwner ? "the owner." : me.user + " (DEV MOD).") });
        const p = rooms.get(room) && rooms.get(room).get(pid);
        if (p && p.res) { try { p.res.end(); } catch (e) {} }
        if (rooms.get(room)) rooms.get(room).delete(pid);
        broadcast(room, pid, { id: pid, gone: true });
        auditLog("role-kick", { who, room, id: pid });
        return json(res, 200, { ok: true });
      }
      if (type === "gift") {
        const amount = Math.max(1, Math.min(10000000, Math.trunc(+b.amount || 0)));
        if (!amount) return json(res, 400, { error: "bad amount" });
        const delivered = sendTo(room, pid, { admin: "grant", amount });
        auditLog("role-gift", { who, room, id: pid, amount, delivered });
        return json(res, 200, { ok: true, amount, delivered });
      }
      if (type === "giftcar") {
        const car = Math.trunc(+b.car);
        if (!Number.isInteger(car) || car < 0 || car >= CAR_TIERS.length ||
            CAR_TIERS[car] === "ADMIN ONLY")
          return json(res, 400, { error: "bad car (Admin Only cars can never be gifted)" });
        const delivered = sendTo(room, pid, { admin: "giftcar", car });
        auditLog("role-giftcar", { who, room, id: pid, car, delivered });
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
  if (!acctRateOk(ip)) { json(res, 429, { error: "Too many tries. Wait a minute." }); return true; }
  const limit = u.pathname === "/api/account/save" ? 300000 : 4096;
  readBody(req, limit, (b, err) => {
    if (err) return json(res, err, { error: "bad request" });
    if (u.pathname === "/api/account/register" || u.pathname === "/api/account/login") {
      const user = cleanUser(b.user), pass = String(b.pass || "");
      if (!/^[A-Za-z0-9_]{3,24}$/.test(user))
        return json(res, 400, { error: "Username: 3-24 letters, numbers or _" });
      if (pass.length < 4 || pass.length > 128)
        return json(res, 400, { error: "Password needs at least 4 characters." });
      const k = userKey(user), acct = acctStore.users[k];
      if (u.pathname.endsWith("register")) {
        if (acct) return json(res, 409, { error: "That username already exists — login instead.", code: "exists" });
        const salt = crypto.randomBytes(16).toString("hex");
        const fresh = { user, salt, hash: hashPass(pass, salt), created: Date.now(),
          save: null, updatedAt: 0, sessions: [] };
        acctStore.users[k] = fresh;
        const { token, sess, persisted } = newSession(fresh, deviceLabel(req, b.device));
        return json(res, 200, { ok: true, user, token, save: null, updatedAt: 0,
          storage: STORAGE_MODE, persisted, stage: 60,
          devices: deviceList(fresh, sess.id) });
      }
      if (!acct) return json(res, 404, { error: "No cloud account named \"" + user + "\" on the server. If you made it on another device, open the game there and login once to restore it — do not sign up again or you will start fresh.", code: "no-account", storage: STORAGE_MODE });
      const got = Buffer.from(hashPass(pass, acct.salt), "hex");
      const want = Buffer.from(acct.hash, "hex");
      if (got.length !== want.length || !crypto.timingSafeEqual(got, want))
        return json(res, 401, { error: "Wrong password for \"" + acct.user + "\". Check caps lock and try again.", code: "wrong-pass" });
      const { token, sess, persisted } = newSession(acct, deviceLabel(req, b.device));
      return json(res, 200, { ok: true, user: acct.user, token, save: acct.save,
        updatedAt: acct.updatedAt || 0, storage: STORAGE_MODE, persisted, stage: 60,
        devices: deviceList(acct, sess.id) });
    }
    const auth = authToken(b.token);
    if (!auth) return json(res, 401, { error: "Session expired — login again.", code: "bad-token" });
    const { acct, sess } = auth;
    if (u.pathname === "/api/account/load")
      return json(res, 200, { ok: true, user: acct.user, save: acct.save,
        updatedAt: acct.updatedAt || 0, storage: STORAGE_MODE, stage: 60,
        devices: deviceList(acct, sess.id) });
    if (u.pathname === "/api/account/save") {
      const clean = sanitizeSave(b.save);
      if (!clean) return json(res, 400, { error: "bad save" });
      // Conflict guard: another device saved newer progress since this
      // device last synced — hand it back so the client merges instead
      // of overwriting (Stage49: a stale phone must not wipe progress).
      if (Number.isFinite(b.baseUpdatedAt) && acct.save &&
          (acct.updatedAt || 0) > b.baseUpdatedAt &&
          JSON.stringify(acct.save) !== JSON.stringify(clean))
        return json(res, 409, { error: "Newer progress on another device.",
          code: "conflict", save: acct.save, updatedAt: acct.updatedAt || 0,
          storage: STORAGE_MODE });
      acct.save = clean; acct.updatedAt = Date.now();
      const persisted = persistAccounts();
      return json(res, 200, { ok: true, updatedAt: acct.updatedAt,
        storage: STORAGE_MODE, persisted,
        devices: deviceList(acct, sess.id) });
    }
    if (u.pathname === "/api/account/logout") {
      acct.sessions = acct.sessions.filter((x) => x.id !== sess.id);
      persistAccounts();
      return json(res, 200, { ok: true });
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


const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const room = cleanRoom(u.searchParams.get("room"));
  const id = cleanId(u.searchParams.get("id"));
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "?").split(",")[0].trim();

  if (u.pathname === "/" || u.pathname === "/index.html") return sendFile(res, "index.html", "text/html; charset=utf-8");
  if (u.pathname === "/offline" || u.pathname === "/offline.html") return sendFile(res, "offline.html", "text/html; charset=utf-8");
  if (u.pathname === "/favicon.ico") { res.writeHead(204); return res.end(); }
  if (u.pathname === "/health")
    return json(res, 200, { ok: true, game: "nitroverse", stage: 60, rooms: rooms.size,
      players: [...rooms.values()].reduce((n, m) => n + m.size, 0), admin: true,
      cloudAccounts: true, cloudStorage: STORAGE_MODE,
      cloudUsers: Object.keys(acctStore.users).length, roles: Object.keys(acctStore.roles).length,
      now: Date.now(), questCycleMs: 90 * 60 * 1000 });


  if (handleAccount(req, res, u, ip)) return;
  if (handleGlobalCodes(req, res, u, ip)) return;
  if (handleRoles(req, res, u, ip)) return;
  if (handleCodes(req, res, u, ip)) return;

  /* ----- Stage46 leaderboard: global top scores from cloud accounts ----- */
  if (u.pathname === "/api/leaderboard" && req.method === "GET") {
    const rows = Object.values(acctStore.users)
      .filter((a) => a && a.save && Number.isFinite(a.save.score))
      .map((a) => ({ name: String(a.save.name || a.user || "PLAYER")
          .replace(/[<>&"']/g, "").slice(0, 24),
        score: Math.max(0, Math.min(1e12, Math.round(a.save.score))),
        role: roleOfUser(a.user),
        profile: (a.save.profile && typeof a.save.profile === "object")
          ? a.save.profile : {} }))
      .sort((x, y) => y.score - x.score).slice(0, 10);
    return json(res, 200, { ok: true, rows });
  }

  /* ----- RNG rolls (server decides) ----- */
  if (u.pathname === "/api/rng/odds" && req.method === "GET")
    return json(res, 200, { ok: true, price: 500, table: RNG_TABLE,
      note: "True per-roll odds. No pity. Admin Only never drops from RNG." });
  if (u.pathname === "/api/rng/roll" && req.method === "POST") {
    const now = Date.now(), rate = rngRate.get(ip);
    if (rate && rate.until > now && rate.n >= 40)
      return json(res, 429, { error: "Too many rolls. Wait a minute." });
    if (!rate || rate.until <= now) rngRate.set(ip, { n: 1, until: now + 60000 });
    else rate.n++;
    return readBody(req, 8192, (b, err) => {
      if (err) return json(res, err, { error: "bad request" });
      const rollId = String(b.rollId || "");
      if (!/^[A-Za-z0-9-]{8,64}$/.test(rollId))
        return json(res, 400, { error: "bad rollId" });
      if (rngResults.has(rollId))
        return json(res, 200, Object.assign({ ok: true, replay: true }, rngResults.get(rollId)));
      const owned = new Set((Array.isArray(b.owned) ? b.owned : [])
        .filter((i) => Number.isInteger(i) && i >= 0 && i < CAR_TIERS.length).slice(0, 131));
      const result = Object.assign({ rollId, price: 500, server: true }, rngRoll(owned));
      rngResults.set(rollId, result);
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
    if (rate && rate.until > now && rate.n >= 40)
      return json(res, 429, { error: "Too many spins. Wait a minute." });
    if (!rate || rate.until <= now) wheelRate.set(ip, { n: 1, until: now + 60000 });
    else rate.n++;
    return readBody(req, 8192, (b, err) => {
      if (err) return json(res, err, { error: "bad request" });
      const spinId = String(b.spinId || "");
      if (!/^[A-Za-z0-9-]{8,64}$/.test(spinId))
        return json(res, 400, { error: "bad spinId" });
      if (wheelResults.has(spinId))
        return json(res, 200, Object.assign({ ok: true, replay: true }, wheelResults.get(spinId)));
      const known = new Set(ABILITIES.map((a) => a[0]));
      const owned = new Set((Array.isArray(b.owned) ? b.owned : [])
        .filter((a) => known.has(a)).slice(0, 24));
      const result = Object.assign({ spinId, price: 1788, server: true }, wheelSpin(owned));
      wheelResults.set(spinId, result);
      if (wheelResults.size > 5000) wheelResults.delete(wheelResults.keys().next().value);
      return json(res, 200, Object.assign({ ok: true }, result));
    });
  }

  /* ----- admin dashboard + API ----- */
  if (u.pathname === "/admin") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'" });
    return res.end(ADMIN_PAGE);
  }
  if (u.pathname.startsWith("/api/admin/")) {
    if (u.pathname === "/api/admin/login" && req.method === "POST") {
      const f = loginFails.get(ip);
      if (f && f.until > Date.now()) return json(res, 429, { error: "Too many attempts. Wait 10 minutes." });
      return readBody(req, 1024, (b, err) => {
        if (err) return json(res, err, { error: "bad request" });
        const given = String(b.ownerCode || b.token || "");
        const okOwner = ownerHash(normCode(given)) === OWNER_HASH;
        const okToken = !!ADMIN_TOKEN &&
          crypto.timingSafeEqual(sha(given), sha(ADMIN_TOKEN));
        const ok = okOwner || okToken;
        if (!ok) {
          const cur = loginFails.get(ip) || { n: 0, until: 0 };
          cur.n++; if (cur.n >= 5) { cur.until = Date.now() + 600000; cur.n = 0; }
          loginFails.set(ip, cur);
          auditLog("login-failed", { ip });
          return json(res, 401, { error: "Wrong owner code." });
        }
        loginFails.delete(ip);
        auditLog("login", { ip });
        const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
        return json(res, 200, { ok: true }, { "Set-Cookie":
          "nv_admin=" + signSession(Date.now() + 8 * 3600e3) +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800" + secure });
      });
    }
    if (!sessionOk(req)) return json(res, 401, { error: "Not logged in." });
    if (u.pathname === "/api/admin/me") return json(res, 200, { ok: true, admin: true });
    if (u.pathname === "/api/admin/logout" && req.method === "POST")
      return json(res, 200, { ok: true }, { "Set-Cookie": "nv_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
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
        roles: Object.values(acctStore.roles).map((r) => ({ user: r.user, role: r.role })),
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
          const amount = Math.max(-1000000, Math.min(1000000, Math.trunc(+b.amount || 0)));
          auditLog(type, { amount });
          return json(res, 200, { ok: true, amount });
        }
        if (!pid) return json(res, 400, { error: "missing player id" });
        if (type === "kick" || type === "ban") {
          if (type === "ban") bans.add(pid); else kicks.set(pid, Date.now() + 60000);
          sendTo(r, pid, { admin: type, message: type === "ban" ? "You were banned by admin." : "You were kicked by admin." });
          const p = rooms.get(r) && rooms.get(r).get(pid);
          if (p && p.res) { try { p.res.end(); } catch (e) {} }
          if (rooms.get(r)) rooms.get(r).delete(pid);
          broadcast(r, pid, { id: pid, gone: true });
          auditLog(type, { room: r, id: pid });
          return json(res, 200, { ok: true });
        }
        if (type === "unban") { bans.delete(pid); kicks.delete(pid);
          auditLog("unban", { id: pid }); return json(res, 200, { ok: true }); }
        if (type === "grant") {
          const amount = Math.max(0, Math.min(1000000, Math.trunc(+b.amount || 0)));
          const delivered = sendTo(r, pid, { admin: "grant", amount });
          auditLog("grant", { room: r, id: pid, amount, delivered });
          return json(res, 200, { ok: true, amount, delivered });
        }
        if (type === "giftcar") {
          // Stage47: gift a car to a player in the room (they keep it
          // forever; duplicate converts to cash client-side). Car 130 is
          // the owner-only car and can never be gifted.
          const car = Math.trunc(+b.car);
          if (!Number.isInteger(car) || car < 0 || car > 129)
            return json(res, 400, { error: "bad car (0-129, owner car cannot be gifted)" });
          const delivered = sendTo(r, pid, { admin: "giftcar", car });
          auditLog("giftcar", { room: r, id: pid, car, delivered });
          return json(res, 200, { ok: true, car, delivered });
        }
        if (["wanted","clear","heal","score","unlock","tp"].includes(type)) {
          const stars = Math.max(0, Math.min(7, Math.round(+b.stars || 1)));
          const delivered = sendTo(r, pid, { admin: type, stars,
            amount: Math.max(-1000000000, Math.min(1000000000, Math.trunc(+b.amount || 0))),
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
          "/gift NAME AMOUNT — Custom Cash (online or cloud account)",
          "/giftcar NAME #12 — unlock car number (owner car never)",
          "/kick NAME · /ban NAME · /unban NAME-or-ID",
          "/wanted NAME 1-7 · /clear NAME — reset stars to ★1",
          "/unlock NAME — all cars except owner car",
          "/score NAME 50000 or +5000 · /heal NAME — hearts + repair",
          "/role NAME devmod|announcer|none",
          "/tp NAME downtown|neon|harbor|palm|eclipse|void|sunset|summit|marina",
          "/servers · /players · /codes"].join("  ·  ");
        const findPlayer = (name) => {
          const q = String(name || "").toLowerCase();
          for (const [room, m] of rooms) for (const [pid, p] of m)
            if (p.state && (p.state.name.toLowerCase() === q || pid.toLowerCase() === q))
              return { room, id: pid, name: p.state.name };
          return null; };
        const cloudAcct = (name) => acctStore.users[userKey(name || "")] || null;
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
          return done("Unbanned " + (parts[0] || "") + ".");
        }
        if (cmd === "role") {
          const [user, roleRaw] = parts; const role = String(roleRaw || "").toLowerCase();
          if (!user || !["devmod", "announcer", "none"].includes(role))
            return fail("Usage: /role NAME devmod|announcer|none");
          if (role === "none") delete acctStore.roles[userKey(user)];
          else acctStore.roles[userKey(user)] = { user: cleanUser(user), role, at: Date.now() };
          persistAccounts();
          return done(user + " role = " + role + ".");
        }
        const name = parts[0], arg = parts[1];
        if (!name) return fail("Usage: /" + cmd + " NAME ... — /help lists everything.");
        const t = findPlayer(name), acct = cloudAcct(name);
        if (acct && !acct.save) acct.save = sanitizeSave({ name: acct.user });
        if (cmd === "gift" || cmd === "cash") {
          const amount = Math.max(1, Math.min(10000000, Math.trunc(+String(arg || "").replace(/[$,]/g, "") || 0)));
          if (!amount) return fail("Usage: /gift NAME AMOUNT");
          if (t && sendTo(t.room, t.id, { admin: "grant", amount }))
            return done("Gave $" + amount.toLocaleString() + " to " + t.name + " (online).");
          if (acct && acct.save) { acct.save.cash = Math.min(999999999, (acct.save.cash || 0) + amount);
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Gave $" + amount.toLocaleString() + " to cloud account " + acct.user + " (offline — lands on next login)."); }
          return fail(name + " is not online and has no cloud save.");
        }
        if (cmd === "giftcar" || cmd === "givecar") {
          const car = Math.trunc(+String(arg || "").replace("#", ""));
          if (!Number.isInteger(car) || car < 0 || car > 129)
            return fail("Usage: /giftcar NAME #0-129 (owner car 130 can never be gifted)");
          if (t && sendTo(t.room, t.id, { admin: "giftcar", car }))
            return done("Gave car #" + car + " to " + t.name + " (online).");
          if (acct && acct.save) { acct.save.owned = [...new Set([...(acct.save.owned || []), car])];
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Gave car #" + car + " to cloud account " + acct.user + " (offline)."); }
          return fail(name + " is not online and has no cloud save.");
        }
        if (cmd === "unlock") {
          if (t && sendTo(t.room, t.id, { admin: "unlock" }))
            return done("Unlocked all cars (except owner car) for " + t.name + ".");
          if (acct && acct.save) { acct.save.owned = [...new Set([...(acct.save.owned || []),
              ...Array.from({ length: 130 }, (_, i) => i)])];
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Unlocked all cars (except owner car) for cloud account " + acct.user + "."); }
          return fail(name + " is not online and has no cloud save.");
        }
        if (cmd === "score") {
          const rawAmt = String(arg || "").replace(/[$,]/g, "");
          const amount = Math.trunc(+rawAmt || 0);
          if (!arg) return fail("Usage: /score NAME 50000 or +5000");
          if (t && sendTo(t.room, t.id, { admin: "score", amount, add: rawAmt.startsWith("+") || rawAmt.startsWith("-") }))
            return done("Score " + rawAmt + " sent to " + t.name + ".");
          if (acct && acct.save) { const cur = acct.save.bestScore || acct.save.score || 0;
            const next = Math.max(0, Math.min(1e12, (rawAmt.startsWith("+") || rawAmt.startsWith("-")) ? cur + amount : amount));
            acct.save.bestScore = next; acct.save.score = next;
            acct.updatedAt = Date.now(); persistAccounts();
            return done("Score for " + acct.user + " = " + next.toLocaleString() + " (cloud)."); }
          return fail(name + " is not online and has no cloud save.");
        }
        if (!t) return fail(name + " is not in a room right now (kick/ban/wanted/heal/tp need them online).");
        if (cmd === "kick" || cmd === "ban") {
          if (cmd === "ban") bans.add(t.id); else kicks.set(t.id, Date.now() + 60000);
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
    return json(res, 404, { error: "not found" });
  }

  /* Stage59: global announcements for solo/relay/homepage clients.
     Read-only; creating announcements requires owner/role auth above. */
  if (u.pathname === "/api/announce/latest" && req.method === "GET") {
    const since = Math.max(0, Math.trunc(+u.searchParams.get("since") || 0));
    const now = Date.now();
    return json(res, 200, { ok: true, latest: announceSeq,
      items: announcements.filter((a) => a.id > since && a.exp > now) });
  }

  /* ----- multiplayer (server-validated) ----- */
  const blocked = bans.has(id) || (kicks.get(id) || 0) > Date.now();
  if (u.pathname === "/events" && room && id) {
    if (blocked) return json(res, 403, { error: "removed by admin" });
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store",
      Connection: "keep-alive", "X-Accel-Buffering": "no" });
    const m = roomMap(room);
    const me = m.get(id) || { state: null, seen: Date.now(), joinedAt: Date.now() };
    if (!me.joinedAt) me.joinedAt = Date.now();
    me.res = res; me.seen = Date.now(); m.set(id, me); touchRoom(room, id);
    res.write("data: " + JSON.stringify({ hello: true, room, players: m.size }) + "\n\n");
    for (const [pid, p] of m) if (pid !== id && p.state)
      res.write("data: " + JSON.stringify(p.state) + "\n\n");
    const beat = setInterval(() => { try { res.write(": ping\n\n"); } catch (e) {} }, 15000);
    req.on("close", () => {
      clearInterval(beat);
      const cur = rooms.get(room) && rooms.get(room).get(id);
      if (cur && cur.res === res) { cur.res = null; cur.seen = Date.now(); }
      broadcast(room, id, { id, gone: true });
    });
    return;
  }
  if (u.pathname === "/state" && req.method === "POST" && room && id) {
    if (blocked) return json(res, 403, { error: "removed by admin" });
    return readBody(req, 4096, (s, err) => {
      if (err) return json(res, err, { error: "bad state" });
      const num = (v, d) => (Number.isFinite(+v) ? +v : d);
      const m = roomMap(room);
      const me = m.get(id) || { res: null, state: null, joinedAt: Date.now() };
      if (!me.joinedAt) me.joinedAt = Date.now();
      let x = Math.max(-20000, Math.min(20000, num(s.x, 0)));
      let y = Math.max(-20000, Math.min(20000, num(s.y, 0)));
      // anti-teleport: server clamps movement to a physically possible step
      if (me.state) {
        const dt = Math.max(0.02, (Date.now() - me.state.t) / 1000);
        const maxStep = 750 * dt + 140;
        const dx = x - me.state.x, dy = y - me.state.y, d = Math.hypot(dx, dy);
        if (d > maxStep) { x = me.state.x + dx / d * maxStep; y = me.state.y + dy / d * maxStep; }
      }
      /* Stage52: peer commands in state are authorized server-side.
         Identity comes from cloudToken (role) or owner token; both are
         stripped before broadcast. Unauthorized ev commands are dropped,
         and the role badge is stamped by the server, never trusted
         from the client. */
      const senderRole = codeTokenOk(s.ownerToken) ? "owner"
        : (roleOfToken(s.cloudToken) || {}).role || null;
      const evPerm = { announce: ["owner", "devmod", "announcer"],
        gift: ["owner", "devmod"], giftcar: ["owner", "devmod"],
        kick: ["owner", "devmod"], ban: ["owner"] };
      let ev = ["shock","announce","gift","giftcar","kick","ban","prop"].includes(s.ev) ? s.ev : undefined;
      if (ev && evPerm[ev] && !evPerm[ev].includes(senderRole)) ev = undefined;
      if (ev === "announce" && !announceRateOk("state:" + id)) ev = undefined;
      if (ev === "giftcar" && CAR_TIERS[Math.min(130, Math.round(num(s.giftCar, 0)))] === "ADMIN ONLY") ev = undefined;
      const state = {
        id, role: senderRole, name: String(s.name || "PLAYER").replace(/[<>&"']/g, "").slice(0, 14) || "PLAYER",
        x, y, a: num(s.a, 0),
        car: Math.max(0, Math.min(130, num(s.car, 0) | 0)),
        wheel: num(s.wheel, 0), steer: Math.max(-1, Math.min(1, num(s.steer, 0))),
        score: Math.max(0, Math.min(1e12, Math.round(num(s.score, 0)))),
        title: /^[a-z0-9-]{1,24}$/.test(String(s.title || "")) ? String(s.title) : "rookie",
        avatar: /^[a-z0-9-]{1,24}$/.test(String(s.avatar || "")) ? String(s.avatar) : "racer",
        frame: /^[a-z0-9-]{1,24}$/.test(String(s.frame || "")) ? String(s.frame) : "classic",
        banner: /^[a-z0-9-]{1,24}$/.test(String(s.banner || "")) ? String(s.banner) : "midnight",
        color: /^[a-z0-9-]{1,24}$/.test(String(s.color || "")) ? String(s.color) : "white",
        /* Stage48 owner room commands ride in state (gift/giftcar/kick/ban/
           announce) so they work without a separate admin-token login.
           Whitelisted + clamped; target/amount/car validated here. */
        ev,
        prop: /^[a-z]+:-?\d+,-?\d+(,[a-z0-9])?$/.test(String(s.prop || "")) ? String(s.prop).slice(0, 40) : undefined,
        mode: ["falling","gone","bent"].includes(s.mode) ? s.mode : undefined,
        dx: Math.max(-1, Math.min(1, num(s.dx, 0))), dy: Math.max(-1, Math.min(1, num(s.dy, 0))),
        msg: s.ev === "announce" ? String(s.msg || "").replace(/[<>&"']/g, "").slice(0, 140) : undefined,
        target: /^[A-Za-z0-9_-]{1,32}$/.test(String(s.target || "")) ? String(s.target) : undefined,
        amt: Math.max(0, Math.min(10000000, Math.round(num(s.amt, 0)))),
        giftCar: Math.max(0, Math.min(130, Math.round(num(s.giftCar, 0)))),
        evT: num(s.evT, 0), t: Date.now(),
      };
      me.state = state; me.seen = Date.now(); m.set(id, me); touchRoom(room, id);
      broadcast(room, id, state);
      return json(res, 200, { ok: true, players: m.size });
    });
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Nitroverse server on http://0.0.0.0:" + PORT + "  (share /?room=CODE)");
  console.log("Admin dashboard: /admin (enter owner code" +
    (ADMIN_TOKEN ? ", or ADMIN_TOKEN" : "") + ")");
});
