import type { DesktopView } from "@/lib/desktop";
import { dizer } from "./canal";

/* No lugar do app do computador (window.nd): um retrato para cada etapa da conexão. */
export const ETAPAS = [["cabo", "Sem o cabo"], ["autorizar", "Falta autorizar"], ["antigo", "App antigo no celular"], ["instalar", "Falta instalar"], ["abrir", "App fechado"], ["pronto", "Pronto, pelo cabo"], ["rede", "Pronto, pela rede"]] as const;

export function visao(k: string): DesktopView {
  const t = Date.now(), nome = "Galaxy Note10+", cabo = !["cabo", "rede"].includes(k), pronto = k === "pronto" || k === "rede";
  const log = (s: number, msg: string, kind = "info") => ({ t: t - s * 1000, msg, kind });
  return {
    adb: { available: true, devices: cabo ? [{ serial: "RX8M", state: k === "autorizar" ? "unauthorized" : "device", model: nome, usb: true }] : [], active: cabo && k !== "autorizar" ? { serial: "RX8M", model: nome } : null, error: k === "autorizar" ? "Olhe a tela do celular e toque em Permitir." : null },
    discovered: cabo ? [] : [{ ip: "192.168.0.42", name: nome, version: "2.4.0" }],
    link: k === "rede" ? { mode: "rede", base: "http://192.168.0.42:8080", name: nome } : cabo && !["autorizar", "antigo"].includes(k) ? { mode: "usb", base: "http://127.0.0.1:8080", name: nome } : null,
    phone: pronto ? { name: nome, version: "2.4.0", protocol: 2, battery: 82, charging: k === "pronto", temperature: 33.4, ip: "192.168.0.42", usb: k === "pronto", freeBytes: 9e10, record: { active: false, seconds: 0 }, live: { state: "parado", seconds: 0 }, rtspClients: k === "pronto" ? 1 : 0, people: 2, orientation: "horizontal", camera: { width: 3840, height: 2160, fps: 30, error: null } } : null,
    phoneError: null, appVersion: pronto || k === "abrir" ? "2.4.0" : null, apk: { name: "broadcaster.apk", version: "2.4.0" },
    obs: k === "pronto" ? { connected: true, error: null, status: { virtualcam: true }, setup: ["ok"] } : { connected: false, error: null, status: null, setup: null },
    sync: k === "pronto" ? { running: true, progress: { feitos: 2, total: 6, bytes: 1.4e9, totalBytes: 3.9e9, arquivo: "Broadcaster 2026-12-01 19.31.02.mp4" }, last: { at: t - 3.6e6, copiados: 4 }, error: null } : { running: false, progress: null, last: null, error: null },
    cfg: { obs: { host: "127.0.0.1", port: 4455, password: "" }, mediaRoot: pronto ? "C:\\Estúdio\\OneDrive\\Mídia" : null, autoSync: pronto, larkOnPc: false, larkDelayMs: 120, autoObs: true, network: null },
    pc: { battery: 71, charging: false, cpu: 0.38, memUsed: 10.4e9, memTotal: 17e9, diskFree: 148e9, diskTotal: 512e9 },
    view: "local", antigo: { conflito: k === "antigo", copiando: false, copia: null, erro: null },
    logs: [log(62, "App aberto"), log(60, "Procurando o celular no cabo e na rede"), ...(cabo ? [log(31, `${nome} ligado no cabo`, "ok")] : []), ...(pronto ? [log(20, "O Broadcaster respondeu", "ok")] : []), ...(k === "pronto" ? [log(9, "OBS conectado", "ok")] : [])],
    version: "2.4.0",
  };
}

const PROXIMA: Record<string, string> = { "apk.install": "abrir", "apk.launch": "pronto", "antigo.copiar": "instalar", "net.connect": "rede", "net.forget": "cabo" };
export function criarPonte(etapa: string) {
  let v = visao(etapa); const quem = new Set<(v: DesktopView) => void>();
  const troca = (n: DesktopView) => { v = n; quem.forEach((f) => f(v)); };
  setInterval(() => { if (v.pc) troca({ ...v, pc: { ...v.pc, cpu: Math.min(0.95, Math.max(0.12, v.pc.cpu + (Math.random() - 0.5) * 0.12)) } }); }, 3000);
  return {
    ir: (k: string) => troca(visao(k)),
    nd: {
      get: async () => v,
      on: (f: (v: DesktopView) => void) => { quem.add(f); return () => { quem.delete(f); }; },
      async call(nome: string, a: Record<string, unknown> = {}) {
        await new Promise((r) => setTimeout(r, 450));
        if (nome === "nav.studio") { dizer({ v: "vai", tela: "estudio" }); return; }
        if (nome === "net.connect" && a.pin !== "246810") throw new Error("PIN errado");
        if (PROXIMA[nome]) { troca(visao(PROXIMA[nome])); return; }
        if (nome === "cfg.set") troca({ ...v, cfg: { ...v.cfg, ...a } });
        if (nome === "obs.config") troca({ ...v, obs: { connected: true, error: null, status: { virtualcam: false }, setup: null } });
        if (nome === "obs.setup") troca({ ...v, obs: { ...v.obs, setup: ["ok"] } });
        if (nome === "obs.virtualcam") troca({ ...v, obs: { ...v.obs, status: { virtualcam: !!a.on } } });
        if (nome === "media.pick") troca({ ...v, cfg: { ...v.cfg, mediaRoot: "C:\\Estúdio\\OneDrive\\Mídia" } });
        if (nome === "sync.stop") troca({ ...v, sync: { ...v.sync, running: false, progress: null } });
        if (nome === "sync.now") troca({ ...v, sync: { ...visao("pronto").sync } });
      },
    },
  };
}
