// Fala com o Broadcaster do celular pela API HTTP (a mesma do controle).
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

class Phone {
  /** base: "http://127.0.0.1:8080" pelo cabo (sem PIN) ou "http://ip:8080" na rede (com token). */
  constructor(base, token = null) { this.base = base.replace(/\/$/, ""); this.token = token; }

  headers(extra = {}) { return Object.assign({}, extra, this.token ? { Authorization: "Bearer " + this.token } : {}); }

  async get(p, timeout = 8000) {
    const r = await fetch(this.base + p, { headers: this.headers(), signal: AbortSignal.timeout(timeout) });
    if (r.status === 401) throw Object.assign(new Error("PIN necessário"), { code: "pin" });
    if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
    return r;
  }

  async json(p) { return (await this.get(p)).json(); }

  async post(p, body) {
    const r = await fetch(this.base + p, { method: "POST", headers: this.headers({ "Content-Type": "application/json" }), body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    if (r.status === 401) throw Object.assign(new Error("PIN necessário"), { code: "pin" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.erro || `${p}: HTTP ${r.status}`);
    return j;
  }

  info() { return this.json("/api/info"); }
  state() { return this.json("/api/state"); }
  gallery() { return this.json("/api/gallery"); }
  pin() { return this.json("/api/pin"); }
  cmd(c, args = {}) { return this.post("/api/cmd", Object.assign({ c }, args)); }

  async login(pin) {
    const r = await fetch(this.base + "/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("PIN errado");
    this.token = (await r.json()).token;
    return this.token;
  }

  /** Baixa um item da galeria para [dest], passando por "<dest>.parcial". Devolve os bytes gravados. */
  async downloadItem(item, dest, onBytes) {
    const r = await fetch(`${this.base}/api/gallery/${encodeURIComponent(item.kind)}/${encodeURIComponent(item.id)}`, { headers: this.headers(), signal: AbortSignal.timeout(6 * 3600 * 1000) });
    if (!r.ok) throw new Error(`Download de ${item.name}: HTTP ${r.status}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = dest + ".parcial";
    let n = 0;
    const body = Readable.fromWeb(r.body);
    body.on("data", (c) => { n += c.length; onBytes && onBytes(c.length); });
    await pipeline(body, fs.createWriteStream(tmp));
    return { tmp, bytes: n };
  }
}

module.exports = { Phone };
