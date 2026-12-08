// Acha o Broadcaster na rede: pergunta "NDB?" (UDP 47800) e ouve os anúncios (UDP 47801).
"use strict";
const dgram = require("node:dgram");
const { EventEmitter } = require("node:events");

class Discovery extends EventEmitter {
  constructor() { super(); this.found = new Map(); this.sock = null; this.timer = null; }

  start() {
    const s = dgram.createSocket({ type: "udp4", reuseAddr: true });
    this.sock = s;
    s.on("error", (e) => this.emit("error", e));
    s.on("message", (msg, rinfo) => {
      try {
        const j = JSON.parse(msg.toString("utf8"));
        if (j.app !== "neurodynamics-broadcaster") return;
        const ip = j.ip || rinfo.address;
        const isNew = !this.found.has(ip);
        this.found.set(ip, { ip, name: j.name, version: j.version, http: j.http || 8080, rtsp: j.rtsp || 8554, seen: Date.now() });
        if (isNew) this.emit("change", this.list());
      } catch { /* não é nosso */ }
    });
    s.bind(47801, () => {
      s.setBroadcast(true);
      const ask = () => {
        s.send("NDB?", 47800, "255.255.255.255");
        // esquece quem sumiu há mais de 20 s
        const before = this.found.size;
        for (const [k, v] of this.found) if (Date.now() - v.seen > 20000) this.found.delete(k);
        if (this.found.size !== before) this.emit("change", this.list());
      };
      ask();
      this.timer = setInterval(ask, 8000);
    });
  }

  list() { return [...this.found.values()].sort((a, b) => a.name.localeCompare(b.name)); }

  stop() { clearInterval(this.timer); try { this.sock && this.sock.close(); } catch { /* fechado */ } }
}

module.exports = { Discovery };
