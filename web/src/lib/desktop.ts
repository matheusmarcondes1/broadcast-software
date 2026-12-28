import { useEffect, useState } from "react";

/*
 * A ponte com o app do computador (Electron). Só existe quando a página abre
 * dentro dele: a de conexão (arquivo do próprio app) e o estúdio servido
 * pelo celular conectado. Aí aparecem o OBS, o OneDrive, o cabo e o
 * diagnóstico.
 */
export interface PhoneSummary {
  name?: string;
  version?: string;
  protocol?: number;
  battery?: number;
  charging?: boolean;
  temperature?: number;
  ip?: string | null;
  usb?: boolean;
  freeBytes?: number;
  record: { active: boolean; seconds: number };
  live: { state: string; seconds: number };
  rtspClients: number;
  people: number;
  orientation?: string;
  camera: { width: number; height: number; fps: number; error: string | null } | null;
}

export interface LogLine { t: number; msg: string; kind: "info" | "ok" | "aviso" | "erro" | string }

/** O computador em si, medido pelo app (desktop/src/maquina.cjs). battery null: sem bateria. */
export interface PcView { battery: number | null; charging: boolean; cpu: number; memUsed: number; memTotal: number; diskFree: number | null; diskTotal: number | null }

export interface DesktopView {
  pc?: PcView | null;
  adb: { available: boolean; devices: { serial: string; state: string; model?: string; usb?: boolean }[]; active: { serial: string; model?: string } | null; error: string | null };
  discovered: { ip: string; name: string; version?: string }[];
  link: { mode: "usb" | "rede"; base: string; name: string } | null;
  phone: PhoneSummary | null;
  phoneError: string | null;
  appVersion: string | null;
  apk: { name: string; version: string | null } | null;
  obs: { connected: boolean; error: string | null; status: { streaming?: boolean; recording?: boolean; virtualcam?: boolean } | null; setup: string[] | null };
  sync: { running: boolean; progress: { feitos: number; total: number; bytes: number; totalBytes: number; arquivo: string | null } | null; last: { at: number; copiados: number; pendentes?: number } | null; error: string | null };
  cfg: { obs: { host: string; port: number; password: string }; mediaRoot: string | null; autoSync: boolean; larkOnPc: boolean; larkDelayMs: number; autoObs: boolean; network: { ip: string } | null };
  view: "local" | "estudio";
  antigo: { conflito: boolean; copiando: boolean; copia: { files: number; bytes: number; dest: string | null } | null; erro: string | null };
  logs: LogLine[];
  version?: string;
}

interface Bridge {
  get(): Promise<DesktopView>;
  call(name: string, args?: object): Promise<unknown>;
  on(cb: (v: DesktopView) => void): () => void;
  onLog?(cb: (l: LogLine) => void): () => void;
}

export const bridge: Bridge | undefined = (window as unknown as { nd?: Bridge }).nd;

export function useDesktop(): DesktopView | null {
  const [v, setV] = useState<DesktopView | null>(null);
  useEffect(() => {
    if (!bridge) return;
    bridge.get().then(setV).catch(() => {});
    return bridge.on(setV);
  }, []);
  return v;
}

/** Chama o app e devolve o erro já sem o prefixo do Electron (ou null se deu certo). */
export async function chamar(name: string, args?: object): Promise<string | null> {
  try {
    await bridge!.call(name, args);
    return null;
  } catch (e) {
    return (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
  }
}
