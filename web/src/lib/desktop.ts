import { useEffect, useState } from "react";

/*
 * A ponte com o app do computador (Electron). Só existe quando o estúdio
 * abre dentro dele: aí aparecem o OBS, o OneDrive, o cabo e o diagnóstico.
 */
export interface DesktopView {
  adb: { available: boolean; devices: { serial: string; state: string; model?: string }[]; active: { serial: string; model?: string } | null; error: string | null };
  link: { mode: "usb" | "rede"; base: string; name: string } | null;
  appVersion: string | null;
  apk: { name: string } | null;
  obs: { connected: boolean; error: string | null; status: { streaming?: boolean; recording?: boolean; virtualcam?: boolean } | null; setup: string[] | null };
  sync: { running: boolean; progress: { feitos: number; total: number; bytes: number; totalBytes: number; arquivo: string | null } | null; last: { at: number; copiados: number } | null; error: string | null };
  cfg: { obs: { host: string; port: number; password: string }; mediaRoot: string | null; autoSync: boolean; larkOnPc: boolean; larkDelayMs: number; autoObs: boolean };
  version?: string;
}

interface Bridge {
  get(): Promise<DesktopView>;
  call(name: string, args?: object): Promise<unknown>;
  on(cb: (v: DesktopView) => void): () => void;
}

export const bridge: Bridge | undefined = (window as unknown as { nd?: Bridge }).nd;

export function useDesktop(): DesktopView | null {
  const [v, setV] = useState<DesktopView | null>(null);
  useEffect(() => {
    if (!bridge) return;
    void bridge.get().then(setV);
    return bridge.on(setV);
  }, []);
  return v;
}
