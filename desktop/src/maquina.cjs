"use strict";
/*
 * Como está este computador: a bateria, o processador, a memória e o disco
 * das gravações. A mesa mostra junto com o celular, porque é ele que segura
 * o OBS. Tudo é lido do sistema; o que ele não diz fica null e não aparece.
 */
const os = require("node:os");
const fs = require("node:fs");
const { execFile } = require("node:child_process");

const roda = (cmd, args) => new Promise((ok) => execFile(cmd, args, { timeout: 8000, windowsHide: true }, (e, out) => ok(e ? "" : String(out))));

/** Win32_Battery: { EstimatedChargeRemaining, BatteryStatus }, ou uma lista quando há duas. */
function lerWindows(txt) {
  try {
    const j = JSON.parse(txt), l = (Array.isArray(j) ? j : [j]).filter((b) => b && Number.isFinite(b.EstimatedChargeRemaining));
    if (!l.length) return null;
    const pct = Math.round(l.reduce((a, b) => a + b.EstimatedChargeRemaining, 0) / l.length);
    // 1 é descarregando; 4 e 5, baixa e crítica, também fora da tomada
    return { battery: Math.min(100, Math.max(0, pct)), charging: l.some((b) => ![1, 4, 5].includes(b.BatteryStatus)) };
  } catch { return null; }
}
/** pmset -g batt: "… 87%; discharging; …" */
function lerMac(txt) {
  const m = /(\d+)%;\s*([a-z ]+)/i.exec(txt);
  return m ? { battery: Number(m[1]), charging: !/discharging/i.test(m[2]) } : null;
}
function lerLinux(dir = "/sys/class/power_supply") {
  try {
    const b = fs.readdirSync(dir).find((n) => n.startsWith("BAT"));
    if (!b) return null;
    const le = (f) => fs.readFileSync(`${dir}/${b}/${f}`, "utf8").trim();
    return { battery: Number(le("capacity")), charging: le("status") !== "Discharging" };
  } catch { return null; }
}
async function bateria(plataforma = process.platform) {
  if (plataforma === "win32") return lerWindows(await roda("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Battery | Select-Object EstimatedChargeRemaining,BatteryStatus | ConvertTo-Json -Compress"]));
  if (plataforma === "darwin") return lerMac(await roda("pmset", ["-g", "batt"]));
  return lerLinux();
}

const tempos = () => os.cpus().reduce((a, c) => { const t = c.times; a.livre += t.idle; a.total += t.user + t.nice + t.sys + t.idle + t.irq; return a; }, { livre: 0, total: 0 });
/** Quanto do processador foi usado entre duas leituras, de 0 a 1. */
const usoCpu = (a, b) => (b.total > a.total ? Math.min(1, Math.max(0, 1 - (b.livre - a.livre) / (b.total - a.total))) : 0);

/** Mede a cada 3 s; a bateria e o disco, a cada minuto. pasta() diz onde as gravações ficam. */
class Maquina {
  constructor({ pasta = () => null, mudou = () => {} } = {}) {
    this.pasta = pasta; this.mudou = mudou; this.antes = tempos(); this.bat = null; this.disco = null; this.vista = null; this.relogios = [];
  }
  async lento() {
    this.bat = await bateria();
    try { const d = await fs.promises.statfs(this.pasta() || os.homedir()); this.disco = { livre: d.bavail * d.bsize, total: d.blocks * d.bsize }; } catch { this.disco = null; }
  }
  mede() {
    const t = tempos(), cpu = usoCpu(this.antes, t);
    this.antes = t;
    this.vista = {
      battery: this.bat ? this.bat.battery : null, charging: this.bat ? this.bat.charging : false, cpu: Number(cpu.toFixed(3)),
      memUsed: os.totalmem() - os.freemem(), memTotal: os.totalmem(), diskFree: this.disco ? this.disco.livre : null, diskTotal: this.disco ? this.disco.total : null,
    };
    this.mudou(this.vista);
  }
  async liga() {
    this.relogios = [setInterval(() => this.mede(), 3000), setInterval(() => { this.lento(); }, 60000)];
    await this.lento();
    this.mede();
  }
  desliga() { this.relogios.forEach(clearInterval); this.relogios = []; }
}
module.exports = { Maquina, lerWindows, lerMac, lerLinux, usoCpu };
