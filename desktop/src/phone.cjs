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
  pastas() { return this.json("/api/pastas"); }
  arquivos(caminho) { return this.json("/api/arquivos?caminho=" + encodeURIComponent(caminho)); }
  marcar(caminho, nomes, onde = "onedrive") { return this.post("/api/marcar", { caminho, nomes, onde }); }
  cmd(c, args = {}) { return this.post("/api/cmd", Object.assign({ c }, args)); }

  async login(pin) {
    const r = await fetch(this.base + "/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("PIN errado");
    this.token = (await r.json()).token;
    return this.token;
  }

  /** Baixa um arquivo da pasta de mídia para [dest], passando por "<dest>.parcial". Devolve os bytes gravados. */
  async download(caminho, dest, onBytes) {
    const url = "/media/" + caminho.split("/").map(encodeURIComponent).join("/");
    const r = await fetch(this.base + url, { headers: this.headers(), signal: AbortSignal.timeout(6 * 3600 * 1000) });
    if (!r.ok) throw new Error(`Download de ${caminho}: HTTP ${r.status}`);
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
