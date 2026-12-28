import { useEffect, useState } from "react";

/*
 * O receptor do Hollyland Lark A1 pelo WebHID, quando ele está ligado no PC.
 * O mesmo protocolo do app do celular (audio/LarkProtocol.kt): relatório 5,
 * 63 bytes, 03 AA DD <cmd> 00 <n> <dados> EF. Só roda na página de conexão
 * do app do computador (arquivo local, contexto seguro).
 */

const VID = 0x3547;
const RID = 5;
const SIZE = 63;
const CMD = { CHANNEL_MODE: 0x01, GAIN: 0x03, REVERB: 0x05, EQ: 0x07, NOISE: 0x13, STATUS: 0x1f, IDENTIFY: 0x23 } as const;

export interface LarkPcMic { connected: boolean; battery: number | null; muted: boolean }
export interface LarkPcStatus { mics: LarkPcMic[]; noise: number; gain: number; stereo: boolean; eq: number; reverb: number; lights: boolean }
export interface LarkPcProfile { gain: number; noise: number; eq: number; reverb: number }
export interface LarkPc { supported: boolean; connected: boolean; name: string | null; status: LarkPcStatus | null; error: string | null }

/* Os tipos do WebHID que o app usa (o TypeScript ainda não traz). */
interface HidReport { reportId: number }
interface HidCollection { outputReports?: HidReport[]; featureReports?: HidReport[] }
interface HidDevice extends EventTarget {
  vendorId: number;
  productName: string;
  opened: boolean;
  collections: HidCollection[];
  open(): Promise<void>;
  sendReport(id: number, data: Uint8Array): Promise<void>;
  sendFeatureReport(id: number, data: Uint8Array): Promise<void>;
}
interface Hid extends EventTarget {
  getDevices(): Promise<HidDevice[]>;
  requestDevice(o: { filters: { vendorId: number }[] }): Promise<HidDevice[]>;
}

const hid = (navigator as unknown as { hid?: Hid }).hid;

export const PERFIL_PADRAO: LarkPcProfile = { gain: 4, noise: 1, eq: 1, reverb: -1 };

export function report(cmd: number, payload: number[] = []): Uint8Array {
  const b = new Uint8Array(SIZE);
  b.set([0x03, 0xaa, 0xdd, cmd, 0x00, payload.length, ...payload, 0xef]);
  return b;
}

export function parse(view: DataView): { cmd: number; p: number[] } | null {
  const at = (i: number) => (i < view.byteLength ? view.getUint8(i) : -1);
  const s = at(0) === RID && at(1) === 0x03 ? 1 : 0;
  if (at(s) !== 0x03 || at(s + 1) !== 0xbb || at(s + 2) !== 0xdd) return null;
  const cmd = at(s + 3);
  const len = at(s + 5);
  if (len < 0 || s + 6 + len > view.byteLength) return null;
  return { cmd, p: Array.from({ length: len }, (_, i) => at(s + 6 + i)) };
}

export function parseStatus(p: number[]): LarkPcStatus | null {
  if (p.length < 17) return null;
  const mic = (c: number, b: number, m: number): LarkPcMic => ({ connected: c === 1, battery: c === 1 && b >= 1 && b <= 100 ? b : null, muted: c === 1 && m === 1 });
  return {
    mics: [mic(p[0], p[2], p[4]), mic(p[1], p[3], p[5])],
    noise: p[6] === 1 ? p[7] : -1,
    gain: p[8] + 1,
    stereo: p[9] === 1,
    eq: p[12],
    reverb: p[13] === 1 ? p[14] : -1,
    lights: p[15] === 1,
  };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

class LarkHid {
  device: HidDevice | null = null;
  kind: "output" | "feature" = "output";
  status: LarkPcStatus | null = null;
  error: string | null = null;
  private timer = 0;
  private listeners = new Set<(s: LarkPc) => void>();

  constructor() {
    hid?.addEventListener("connect", () => void this.connect(false));
    hid?.addEventListener("disconnect", (e) => {
      if ((e as unknown as { device: HidDevice }).device === this.device) { this.device = null; this.status = null; clearInterval(this.timer); this.emit(); }
    });
  }

  snap(): LarkPc {
    return { supported: !!hid, connected: !!this.device, name: this.device?.productName ?? null, status: this.status, error: this.error };
  }
  private emit() { const s = this.snap(); this.listeners.forEach((f) => f(s)); }
  on(f: (s: LarkPc) => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }

  private async send(cmd: number, payload: number[] = []) {
    if (!this.device) throw new Error("Receptor não conectado");
    const data = report(cmd, payload);
    if (this.kind === "feature") await this.device.sendFeatureReport(RID, data);
    else await this.device.sendReport(RID, data);
  }

  private onInput = (e: Event) => {
    const r = parse((e as unknown as { data: DataView }).data);
    if (r && r.cmd === CMD.STATUS) { this.status = parseStatus(r.p); this.emit(); }
  };

  /** Procura o receptor (com [pedir], abre a escolha do sistema). Devolve se achou. */
  async connect(pedir: boolean): Promise<boolean> {
    this.error = null;
    try {
      if (!hid) throw new Error("Este computador não oferece WebHID");
      if (pedir) await hid.requestDevice({ filters: [{ vendorId: VID }] }).catch(() => []);
      const all = (await hid.getDevices()).filter((d) => d.vendorId === VID);
      const has = (d: HidDevice, k: "outputReports" | "featureReports") => d.collections.some((c) => (c[k] ?? []).some((r) => r.reportId === RID));
      // a interface de controle é a que tem o relatório 5
      const pick = all.find((d) => has(d, "outputReports")) ?? all.find((d) => has(d, "featureReports"));
      if (!pick) { this.device = null; this.emit(); return false; }
      this.kind = has(pick, "outputReports") ? "output" : "feature";
      if (!pick.opened) await pick.open();
      if (this.device !== pick) pick.addEventListener("inputreport", this.onInput);
      this.device = pick;
      await this.send(CMD.CHANNEL_MODE, [1]); // estéreo: um microfone em cada canal
      await this.refresh();
      clearInterval(this.timer);
      this.timer = window.setInterval(() => void this.refresh().catch(() => {}), 15000);
      this.emit();
      return true;
    } catch (e) {
      // o navegador responde em inglês; a mensagem dele não diz o que fazer
      const nome = (e as Error).name;
      this.error = nome === "Error" ? (e as Error).message : nome === "SecurityError" ? "Este computador não deixou abrir o receptor. Reinicie o app." : "O receptor não respondeu. Tire e ligue de novo na porta USB.";
      this.device = null;
      this.emit();
      return false;
    }
  }

  refresh() { return this.send(CMD.STATUS); }

  async apply(p: LarkPcProfile) {
    await this.send(CMD.GAIN, [clamp(p.gain, 1, 6) - 1]);
    await this.send(CMD.NOISE, [p.noise >= 0 ? 1 : 0, clamp(p.noise >= 0 ? p.noise : 1, 0, 2)]);
    await this.send(CMD.EQ, [clamp(p.eq, 1, 3)]);
    await this.send(CMD.REVERB, [p.reverb >= 0 ? 1 : 0, clamp(p.reverb >= 0 ? p.reverb : 0, 0, 2)]);
    await this.refresh();
  }

  async identify() {
    await this.send(CMD.IDENTIFY, [1]);
    window.setTimeout(() => void this.send(CMD.IDENTIFY, [0]).catch(() => {}), 4000);
  }
}

export const larkPc = new LarkHid();

export function useLarkPc(): LarkPc {
  const [s, setS] = useState<LarkPc>(() => larkPc.snap());
  useEffect(() => {
    const off = larkPc.on(setS);
    void larkPc.connect(false);
    return off;
  }, []);
  return s;
}

/** O perfil que este computador aplica no receptor (fica guardado aqui). */
export function perfilGuardado(): LarkPcProfile {
  try { return { ...PERFIL_PADRAO, ...JSON.parse(localStorage.getItem("nd.larkpc") ?? "{}") }; } catch { return PERFIL_PADRAO; }
}
export function guardarPerfil(p: LarkPcProfile) {
  try { localStorage.setItem("nd.larkpc", JSON.stringify(p)); } catch { /* sem armazenamento */ }
}
