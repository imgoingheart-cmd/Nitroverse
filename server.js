"use strict";
/* Nitroverse multiplayer server — zero dependencies, Node 18+.
   Run:  node server.js            (PORT env optional, default 8787)
   Then share:  http://<this-computer-ip>:8787/?room=YOURCODE
   Same-WiFi play works out of the box. For internet play, deploy this
   folder to any Node host (Render/Railway/Fly/VPS) and share that URL.
   The game also works fully offline solo from index.html / offline.html. */
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 8787;
const ROOT = __dirname;
const rooms = new Map(); // room -> Map(id -> {state, res|null, seen})

const cleanRoom = (r) => String(r || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
const cleanId = (i) => String(i || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);

function roomMap(room) {
  if (!rooms.has(room)) rooms.set(room, new Map());
  return rooms.get(room);
}
function broadcast(room, exceptId, obj) {
  const m = rooms.get(room);
  if (!m) return;
  const line = "data: " + JSON.stringify(obj) + "\n\n";
  for (const [id, p] of m) if (id !== exceptId && p.res) { try { p.res.write(line); } catch (e) {} }
}
function prune() {
  const now = Date.now();
  for (const [room, m] of rooms) {
    for (const [id, p] of m) {
      if (!p.res && now - p.seen > 10000) { m.delete(id); broadcast(room, id, { id, gone: true }); }
    }
    if (!m.size) rooms.delete(room);
  }
}
setInterval(prune, 5000).unref();

function sendFile(res, file, type) {
  fs.readFile(path.join(ROOT, file), (err, buf) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff" });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const room = cleanRoom(u.searchParams.get("room"));
  const id = cleanId(u.searchParams.get("id"));

  if (u.pathname === "/" || u.pathname === "/index.html") return sendFile(res, "index.html", "text/html; charset=utf-8");
  if (u.pathname === "/offline" || u.pathname === "/offline.html") return sendFile(res, "offline.html", "text/html; charset=utf-8");
  if (u.pathname === "/favicon.ico") { res.writeHead(204); return res.end(); }

  if (u.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, game: "nitroverse", rooms: rooms.size }));
  }

  if (u.pathname === "/events" && room && id) {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store",
      Connection: "keep-alive", "X-Accel-Buffering": "no" });
    const m = roomMap(room);
    const me = m.get(id) || { state: null, seen: Date.now() };
    me.res = res; me.seen = Date.now(); m.set(id, me);
    res.write("data: " + JSON.stringify({ hello: true, room, players: m.size }) + "\n\n");
    for (const [pid, p] of m) if (pid !== id && p.state) res.write("data: " + JSON.stringify(p.state) + "\n\n");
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
    let body = "", tooBig = false;
    req.on("data", (c) => { body += c; if (body.length > 4096) tooBig = true; });
    req.on("end", () => {
      if (tooBig) { res.writeHead(413); return res.end(); }
      let s; try { s = JSON.parse(body); } catch (e) { res.writeHead(400); return res.end(); }
      const num = (v, d) => (Number.isFinite(+v) ? +v : d);
      const state = {
        id, name: String(s.name || "PLAYER").slice(0, 14),
        x: num(s.x, 0), y: num(s.y, 0), a: num(s.a, 0),
        car: Math.max(0, Math.min(63, num(s.car, 0) | 0)),
        wheel: num(s.wheel, 0), steer: num(s.steer, 0),
        ev: s.ev === "shock" ? "shock" : undefined, evT: num(s.evT, 0), t: Date.now(),
      };
      const m = roomMap(room);
      const me = m.get(id) || { res: null };
      me.state = state; me.seen = Date.now(); m.set(id, me);
      broadcast(room, id, state);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, players: m.size }));
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Nitroverse server on http://0.0.0.0:" + PORT + "  (share /?room=CODE)");
});
