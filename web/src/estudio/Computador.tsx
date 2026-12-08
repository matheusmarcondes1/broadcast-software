import { useState } from "react";
import { Cable, FolderOpen, HardDriveDownload, Laptop, Loader2, MonitorPlay, Stethoscope } from "lucide-react";
import { bridge, useDesktop } from "@/lib/desktop";
import { tamanho } from "@/lib/format";
import { Button } from "@/ui/button";
import { Input, Row } from "@/ui/field";
import { Switch } from "@/ui/switch";
import { aviso } from "@/ui/toaster";
import { Painel, TILE } from "./Painel";

async function call(name: string, args?: object) {
  try { await bridge!.call(name, args); } catch (e) { aviso((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ""), "erro"); }
}

/** O que só o app do computador faz: o cabo, o OBS, o OneDrive e o diagnóstico. */
export function Computador() {
  const d = useDesktop();
  const [obsPass, setObsPass] = useState("");
  if (!bridge) return null;
  if (!d) return <Painel title="Este computador" icon={<Laptop />} tile={TILE.neutro}><div className="esqueleto h-32 rounded-md" /></Painel>;
  const p = d.sync.progress;
  return (
    <Painel title="Este computador" icon={<Laptop />} tile={TILE.neutro} actions={<span className="text-xs text-nevoa">{d.link ? (d.link.mode === "usb" ? "Celular no cabo" : "Celular pela rede") : "Sem celular"}</span>}>
      <div className="divide-y divide-line">
        <Row title="Cabo USB" text={d.adb.active ? `${d.adb.active.model ?? d.adb.active.serial}, app ${d.appVersion ?? "não instalado"}` : d.adb.error ?? "Ligue o celular com a depuração USB ativada"}>
          {d.apk && d.adb.active ? <Button variant="contorno" size="sm" onClick={() => call("apk.install")}><Cable />Atualizar o app</Button> : null}
        </Row>
        <Row title="OBS" text={d.obs.connected ? (d.obs.setup?.length ? "Conectado e com a cena montada" : "Conectado") : (d.obs.error ?? "Abra o OBS com o WebSocket ligado")}>
          <div className="flex gap-1.5">
            <Button variant="contorno" size="sm" disabled={!d.obs.connected} onClick={() => call("obs.setup")}><MonitorPlay />Montar a cena</Button>
            <Button variant={d.obs.status?.virtualcam ? "selecao" : "contorno"} size="sm" disabled={!d.obs.connected} onClick={() => call("obs.virtualcam", { on: !d.obs.status?.virtualcam })}>Câmera virtual</Button>
          </div>
        </Row>
        {!d.obs.connected ? (
          <div className="flex gap-2 py-2">
            <Input type="password" value={obsPass} onChange={(e) => setObsPass(e.target.value)} placeholder="Senha do WebSocket do OBS" aria-label="Senha do WebSocket do OBS" autoComplete="off" />
            <Button variant="contorno" onClick={() => call("obs.config", { ...d.cfg.obs, password: obsPass })}>Conectar</Button>
          </div>
        ) : null}
        <Row title="Lark no computador" text="O receptor no PC entra no OBS, com o atraso para casar com a imagem">
          <Switch checked={d.cfg.larkOnPc} onCheckedChange={(v) => call("cfg.set", { larkOnPc: v })} />
        </Row>
        <Row title="OneDrive" text={d.cfg.mediaRoot ?? "Escolha a pasta Mídia"}>
          <div className="flex gap-1.5">
            <Button variant="fantasma" size="sm" onClick={() => call("media.pick")}><FolderOpen />Pasta</Button>
            {d.sync.running ? <Button variant="contorno" size="sm" onClick={() => call("sync.stop")}><Loader2 className="gira" />Parar</Button> : <Button variant="contorno" size="sm" disabled={!d.cfg.mediaRoot || !d.link} onClick={() => call("sync.now")}><HardDriveDownload />Copiar agora</Button>}
          </div>
        </Row>
        {p && d.sync.running ? (
          <div className="py-2 text-sm">
            <div className="mb-1 flex justify-between text-nevoa"><span className="truncate">{p.arquivo ?? "Conferindo"}</span><span>{tamanho(p.bytes)} de {tamanho(p.totalBytes)}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-veil-2"><div className="h-full origin-left bg-synapse" style={{ transform: `scaleX(${p.totalBytes ? p.bytes / p.totalBytes : 0})` }} /></div>
          </div>
        ) : null}
        <Row title="Cópia automática" text={d.sync.last ? `Última: ${new Date(d.sync.last.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}, ${d.sync.last.copiados} arquivo(s)` : "Copia o que for novo a cada minuto, fora da live"}>
          <Switch checked={d.cfg.autoSync} onCheckedChange={(v) => call("cfg.set", { autoSync: v })} />
        </Row>
      </div>
      <Button variant="fantasma" size="sm" className="self-start" onClick={() => call("diag.save")}><Stethoscope />Salvar o diagnóstico</Button>
    </Painel>
  );
}
