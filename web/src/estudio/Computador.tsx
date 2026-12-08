import { useState } from "react";
import { Cable, FolderOpen, HardDriveDownload, Laptop, Loader2, MonitorPlay, Plug, Stethoscope } from "lucide-react";
import { bridge, chamar, useDesktop } from "@/lib/desktop";
import { tamanho } from "@/lib/format";
import { Button } from "@/ui/button";
import { Input, Row } from "@/ui/field";
import { Switch } from "@/ui/switch";
import { aviso } from "@/ui/toaster";
import { Painel, TILE } from "./Painel";

async function call(name: string, args?: object) {
  const e = await chamar(name, args);
  if (e) aviso(e, "erro");
}

/** O que só o app do computador faz: o OBS, o OneDrive, o Lark no PC e o diagnóstico. */
export function Computador({ noEstudio = true }: { noEstudio?: boolean }) {
  const d = useDesktop();
  const [obsPass, setObsPass] = useState("");
  if (!bridge) return null;
  if (!d) return <Painel title="Este computador" icon={<Laptop />} tile={TILE.neutro}><div className="esqueleto h-32 rounded-md" /></Painel>;
  const p = d.sync.progress;
  const syncTx = d.sync.error
    ? d.sync.error
    : d.sync.last
      ? `Última: ${new Date(d.sync.last.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}, ${d.sync.last.copiados} arquivo(s)`
      : "Copia o que for novo a cada minuto, fora da gravação e da live";
  return (
    <Painel
      title="Este computador"
      icon={<Laptop />}
      tile={TILE.neutro}
      actions={noEstudio ? <Button variant="fantasma" size="sm" onClick={() => call("nav.local")}><Plug />Conexão</Button> : null}
    >
      <div className="divide-y divide-line">
        {noEstudio ? (
          <Row title={d.link?.mode === "usb" ? "Celular no cabo" : "Celular pela rede"} text={d.adb.active ? `${d.adb.active.model ?? d.adb.active.serial}, app ${d.appVersion ?? "não instalado"}` : d.link ? d.link.base.replace(/^https?:\/\//, "") : "Sem celular"}>
            {d.apk && d.adb.active && d.apk.version && d.apk.version !== d.appVersion ? <Button variant="contorno" size="sm" onClick={() => call("apk.install")}><Cable />Atualizar o app</Button> : null}
          </Row>
        ) : null}
        <Row title="OBS" text={d.obs.connected ? (d.obs.setup?.length ? "Conectado e com a cena montada" : "Conectado") : (d.obs.error ?? "Abra o OBS com o WebSocket ligado")}>
          <div className="flex gap-1.5">
            <Button variant="contorno" size="sm" disabled={!d.obs.connected || !d.phone} onClick={() => call("obs.setup")}><MonitorPlay />Montar a cena</Button>
            <Button variant={d.obs.status?.virtualCam ? "selecao" : "contorno"} size="sm" disabled={!d.obs.connected} onClick={() => call("obs.virtualcam", { on: !d.obs.status?.virtualCam })}>Câmera virtual</Button>
          </div>
        </Row>
        {!d.obs.connected ? (
          <form className="flex gap-2 py-2" onSubmit={(e) => { e.preventDefault(); void call("obs.config", { ...d.cfg.obs, password: obsPass }); }}>
            <Input type="password" value={obsPass} onChange={(e) => setObsPass(e.target.value)} placeholder="Senha do WebSocket do OBS" aria-label="Senha do WebSocket do OBS" autoComplete="off" />
            <Button type="submit" variant="contorno">Conectar</Button>
          </form>
        ) : null}
        <Row title="Lark no computador" text="O receptor ligado no PC entra no OBS, atrasado para casar com a imagem">
          <Switch checked={d.cfg.larkOnPc} onCheckedChange={(v) => call("cfg.set", { larkOnPc: v })} aria-label="Lark no computador" />
        </Row>
        <Row title="OneDrive" text={d.cfg.mediaRoot ?? "Escolha a pasta Mídia"}>
          <div className="flex gap-1.5">
            <Button variant="fantasma" size="sm" onClick={() => call("media.pick")}><FolderOpen />Pasta</Button>
            {d.sync.running ? <Button variant="contorno" size="sm" onClick={() => call("sync.stop")}><Loader2 className="gira" />Parar</Button> : <Button variant="contorno" size="sm" disabled={!d.cfg.mediaRoot || !d.phone} onClick={() => call("sync.now")}><HardDriveDownload />Copiar agora</Button>}
          </div>
        </Row>
        {p && d.sync.running ? (
          <div className="py-2 text-sm">
            <div className="mb-1 flex justify-between gap-3 text-nevoa"><span className="truncate">{p.arquivo ?? "Conferindo"}</span><span className="valor shrink-0">{tamanho(p.bytes)} de {tamanho(p.totalBytes)}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-veil-2"><div className="h-full origin-left bg-synapse" style={{ transform: `scaleX(${p.totalBytes ? p.bytes / p.totalBytes : 0})` }} /></div>
          </div>
        ) : null}
        <Row title="Cópia automática" text={syncTx}>
          <Switch checked={d.cfg.autoSync} onCheckedChange={(v) => call("cfg.set", { autoSync: v })} aria-label="Cópia automática" />
        </Row>
      </div>
      <Button variant="fantasma" size="sm" className="self-start" onClick={() => call("diag.save")}><Stethoscope />Salvar o diagnóstico</Button>
    </Painel>
  );
}
