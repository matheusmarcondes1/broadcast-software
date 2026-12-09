import { useState } from "react";
import { Camera, Circle, Radio, Square, Thermometer, Wifi, WifiOff } from "lucide-react";
import { cmd, useLink } from "@/lib/link";
import { celsius, duracao, tamanho, tempo } from "@/lib/format";
import { Button } from "@/ui/button";
import { Confirm, Sheet, SheetContent } from "@/ui/sheet";
import { cn } from "@/lib/utils";
import { BatteryIcon, batteryTone, tempTone, VitalsPanel } from "@/shared/Vitals";

const toneTx = { ok: "text-ink", warn: "text-warn-tx", bad: "text-bad-tx" };

/** A barra do estúdio: o celular, gravar, foto, bateria e temperatura. */
export function Topo() {
  const { status, state: s } = useLink();
  const [vitals, setVitals] = useState(false);
  const [ask, setAsk] = useState(false);
  const online = status === "online" && !!s;
  return (
    <header className="vidro sticky top-0 z-30 flex min-h-16 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-5">
      <span className="nd-signature"><span className="nd-brand-name">NeuroDynamics </span>Broadcaster</span>
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-display text-base font-semibold">
          {online ? <Wifi className="size-4 text-cortex-medium" aria-label="Conectado" /> : <WifiOff className="pulsa size-4 text-warn" aria-label="Sem conexão" />}
          <span className="truncate">{online ? s.device.name : status === "conectando" ? "Conectando ao celular" : "Sem conexão com o celular"}</span>
        </div>
        <div className="truncate text-xs text-nevoa">{online ? `${s.device.usb ? "Pelo cabo" : s.device.ip ?? ""}, ${s.camera.width}×${s.camera.height}, ${s.video.orientation === "vertical" ? "9:16" : "16:9"}` : "Estúdio do Broadcaster"}</div>
      </div>
      <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
        {online && s.record.active ? (
          <Button variant="gravar" onClick={() => setAsk(true)}><Square className="fill-current" />Parar <span className="valor">{tempo(s.record.seconds)}</span><span className="font-normal opacity-80">{tamanho(s.record.bytes)}</span></Button>
        ) : (
          <Button variant="contorno" disabled={!online} onClick={() => cmd("rec.start")}><Circle className="fill-rec text-rec" />Gravar</Button>
        )}
        {online && s.live.state === "ao_vivo" ? <span className="inline-flex h-10 items-center gap-1.5 rounded-sm bg-rec px-3 text-sm font-semibold text-black"><Radio className="size-4" />Ao vivo <span className="valor">{tempo(s.live.seconds)}</span></span> : null}
        <Button variant="contorno" size="icone" disabled={!online} onClick={() => cmd("photo")} aria-label="Tirar uma foto"><Camera /></Button>
        <button type="button" disabled={!online} onClick={() => setVitals(true)} className="flex h-10 items-center gap-3 rounded-sm px-3 text-sm outline-none hover:bg-veil disabled:opacity-40" aria-label="Bateria e temperatura do celular">
          {online ? (
            <>
              <span className={cn("inline-flex items-center gap-1", toneTx[tempTone(s)])}><Thermometer className="size-4" aria-hidden /><span className="valor">{celsius(s.device.temperature)}</span></span>
              <span className={cn("inline-flex items-center gap-1.5", toneTx[batteryTone(s)])}><BatteryIcon pct={s.device.battery} charging={s.device.charging} className="size-5" /><span className="valor">{s.device.battery}%</span></span>
              {s.vitals.etaMin != null && s.vitals.etaKind === "descarga" ? <span className="text-nevoa">{duracao(s.vitals.etaMin)}</span> : null}
            </>
          ) : <span className="text-nevoa">sem dados</span>}
        </button>
      </div>
      {online && s.vitals.reason ? <span className={cn("absolute inset-x-0 top-full px-5 py-1.5 text-sm", s.vitals.level === "critico" ? "bg-bad-dark text-bad-tx" : "bg-warn-dark text-warn-tx")} role="status">{s.vitals.reason}</span> : null}
      <Sheet open={vitals} onOpenChange={setVitals}>
        <SheetContent side="direita" title="Bateria e temperatura" description="Do celular que grava, nas últimas horas"><VitalsPanel /></SheetContent>
      </Sheet>
      <Confirm open={ask} onOpenChange={setAsk} title="Parar a gravação?" text="O arquivo fecha e vai para a galeria do celular." action="Parar" tone="gravar" onConfirm={() => cmd("rec.stop")} />
    </header>
  );
}
