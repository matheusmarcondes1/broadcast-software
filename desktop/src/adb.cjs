// O adb (embutido no instalador): acha o celular no cabo e encaminha as portas
// do Broadcaster (8080 controle, 8554 RTSP) para 127.0.0.1 do computador.
"use strict";
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const { existsSync } = fs;
const path = require("node:path");
const { EventEmitter } = require("node:events");

const PACKAGE = "dev.neurodynamics.broadcaster";
const PORTS = [8080, 8554];

/** Lê a saída de "adb devices -l". */
function parseDevices(out) {
  return out.split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean).map((l) => {
    const [serial, state, ...rest] = l.split(/\s+/);
    const kv = Object.fromEntries(rest.map((x) => x.split(":")).filter((p) => p.length === 2));
    return { serial, state, model: (kv.model || "").replace(/_/g, " "), product: kv.product || "", usb: !serial.includes(":") };
  }).filter((d) => d.serial && d.state);
}

function findAdb(resourcesPath) {
  const exe = process.platform === "win32" ? "adb.exe" : "adb";
  const c = [
    resourcesPath && path.join(resourcesPath, "platform-tools", exe),
    path.join(__dirname, "..", "vendor", "platform-tools", exe),
    process.env.ANDROID_HOME && path.join(process.env.ANDROID_HOME, "platform-tools", exe),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Android", "Sdk", "platform-tools", exe),
  ].filter(Boolean);
  return c.find((p) => existsSync(p)) || exe; // por último, o do PATH
}

class Adb extends EventEmitter {
  constructor(resourcesPath) {
    super();
    this.bin = findAdb(resourcesPath);
    this.state = { available: false, devices: [], active: null, error: null, bin: this.bin };
    this.forwarded = new Set();
    this.timer = null;
  }

  run(args, timeout = 20000) {
    return new Promise((resolve, reject) => {
      execFile(this.bin, args, { timeout, windowsHide: true, maxBuffer: 8 << 20 }, (err, stdout, stderr) => {
        if (err) { err.stderr = stderr; err.stdout = stdout; return reject(err); }
        resolve(stdout);
      });
    });
  }

  start() {
    const tick = async () => {
      try { await this.poll(); } catch (e) { this.set({ available: false, error: e.code === "ENOENT" ? "adb não encontrado" : (e.stderr || e.message).trim() }); }
      this.timer = setTimeout(tick, 2500);
    };
    tick();
  }

  stop() { clearTimeout(this.timer); }

  set(p) { this.state = Object.assign({}, this.state, p); this.emit("change", this.state); }

  async poll() {
    const devices = parseDevices(await this.run(["devices", "-l"]));
    // o primeiro aparelho pronto (o cabo ganha do adb por Wi-Fi)
    const ready = devices.filter((d) => d.state === "device").sort((a, b) => Number(b.usb) - Number(a.usb));
    const active = ready[0] || null;
    if (active && !this.forwarded.has(active.serial)) {
      for (const p of PORTS) await this.run(["-s", active.serial, "forward", `tcp:${p}`, `tcp:${p}`]);
      this.forwarded = new Set([active.serial]);
      this.emit("forwarded", active);
    }
    if (!active) this.forwarded.clear();
    let error = null;
    if (!active && devices.some((d) => d.state === "unauthorized")) error = "Aceite a depuração USB na tela do celular (marque \"Sempre permitir\").";
    else if (!active && devices.some((d) => d.state === "offline")) error = "O celular está offline para o adb: desconecte e conecte o cabo de novo.";
    const changed = JSON.stringify([devices, active && active.serial, error]) !== JSON.stringify([this.state.devices, this.state.active && this.state.active.serial, this.state.error]);
    if (changed || !this.state.available) this.set({ available: true, devices, active, error });
  }

  async appVersion() {
    const s = this.state.active; if (!s) return null;
    const out = await this.run(["-s", s.serial, "shell", "dumpsys", "package", PACKAGE]);
    const m = out.match(/versionName=(\S+)/);
    return m ? m[1] : null;
  }

  async install(apk) {
    const s = this.state.active; if (!s) throw new Error("Nenhum celular no cabo");
    // -r mantém os dados do app (configurações, gravações); nunca desinstala
    let out;
    try { out = await this.run(["-s", s.serial, "install", "-r", apk], 180000); }
    catch (e) { out = (e.stdout || "") + (e.stderr || e.message || ""); }
    if (/INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i.test(out)) {
      throw Object.assign(new Error("O app que está no celular foi assinado com outra chave, e o Android não deixa atualizar por cima. Não desinstale ainda: desinstalar apaga o que estiver guardado dentro do app antigo. Confira e copie antes (veja docs/TESTE.md). O Desktop nunca desinstala sozinho."), { code: "assinatura" });
    }
    if (!/Success/.test(out)) throw new Error(out.trim() || "A instalação não confirmou");
    return out.trim();
  }

  /**
   * Copia para [dest] tudo o que a versão antiga do app guardava na pasta
   * dele (Android/data/…/files): gravações, fotos e termos. Só lê; nada é
   * apagado no celular. Confere que chegaram todos os arquivos.
   */
  async pullOld(dest) {
    const s = this.state.active; if (!s) throw new Error("Nenhum celular no cabo");
    const dir = `/sdcard/Android/data/${PACKAGE}/files`;
    const list = await this.run(["-s", s.serial, "shell", "find", dir, "-type", "f"]).catch(() => "");
    const remote = list.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith("/"));
    if (!remote.length) return { files: 0, bytes: 0, dest: null };
    fs.mkdirSync(dest, { recursive: true });
    await this.run(["-s", s.serial, "pull", dir + "/.", dest], 6 * 3600 * 1000);
    const local = [];
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else local.push(fs.statSync(p).size); } };
    walk(dest);
    if (local.length < remote.length) throw new Error(`Chegaram ${local.length} de ${remote.length} arquivos. Nada foi apagado no celular; tente de novo.`);
    return { files: local.length, bytes: local.reduce((a, b) => a + b, 0), dest };
  }

  async launch() {
    const s = this.state.active; if (!s) throw new Error("Nenhum celular no cabo");
    return this.run(["-s", s.serial, "shell", "am", "start", "-n", `${PACKAGE}/.ui.MainActivity`]);
  }

  /** O registro do app (só as linhas do Broadcaster), para o diagnóstico. */
  async logcat() {
    const s = this.state.active; if (!s) throw new Error("Nenhum celular no cabo");
    return this.run(["-s", s.serial, "logcat", "-d", "-t", "2000", "-s", "Broadcaster:*", "AndroidRuntime:E"]);
  }
}

module.exports = { Adb, parseDevices, findAdb, PACKAGE };
