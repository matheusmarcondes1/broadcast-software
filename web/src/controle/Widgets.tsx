import { useState } from "react";
import { Crosshair, Ear, EarOff, Headphones, Link2, Loader2, RotateCw, Search, Smartphone, Unplug, Volume2, VolumeX } from "lucide-react";
import { cmd, useEngine, useLink } from "@/lib/link";
import { escuta } from "@/lib/escuta";
import { zoomTx } from "@/lib/format";
import type { AudioState, GimbalSettings, GimbalState, VideoSettings, ViewState } from "@/lib/types";
import { Button } from "@/ui/button";
import { Segmented } from "@/ui/segmented";
import { Slider } from "@/ui/slider";
import { Switch } from "@/ui/switch";
import { cn, toque } from "@/lib/utils";
import { CenasGrid, Movimentos, SeguirBarra } from "@/shared/Cenas";
import { Fundos } from "@/shared/Fundos";
import { Joystick } from "@/shared/Joystick";
import { Meter } from "@/shared/Meter";
import { MicCard } from "@/shared/Mics";
import { TarjaEditor } from "@/shared/TarjaEditor";
import { TelaMenu } from "@/shared/TelaMenu";
import { ZoomRocker } from "@/shared/ZoomRocker";

/* ===================== 1. Cenas e telas ===================== */
export function WCenas() {
  return (
    <div className="flex flex-col gap-4">
      <TelaMenu />
      <SeguirBarra />
      <CenasGrid />
      <Movimentos />
    </div>
  );
}

/* ===================== 2. Manual: gimbal e zoom ===================== */
const GIMBAL_TXT: Record<string, string> = {
  desligado: "Gimbal desligado",
  buscando: "Procurando o gimbal",
  conectando: "Conectando ao gimbal",
  conectado: "Gimbal conectado",
  pronto: "Gimbal pronto",
  erro: "O gimbal deu erro",
  sem_permissao: "Falta a permissão de Bluetooth no celular",
};

export function GimbalStatus({ g }: { g: GimbalState }) {
  const ok = g.state === "pronto" || g.state === "conectado";
  if (ok) {
    return (
      <div className="flex items-center gap-2 text-sm text-nevoa">
        <Link2 className="size-4 text-ritmo" aria-hidden />
        <span className="truncate">{g.name ?? "OM7"}{g.battery != null ? `, bateria ${g.battery}%` : ""}{g.calibrated ? "" : ", centro não calibrado"}</span>
      </div>
    );
  }
  return (
    <div className="painel flex flex-col gap-3 p-3.5">
      <div className="flex items-center gap-2.5">
        {g.state === "buscando" || g.state === "conectando" ? <Loader2 className="gira size-5 text-ritmo" /> : <Unplug className="size-5 text-nevoa" />}
        <div className="min-w-0 flex-1">
          <div className="font-medium">{GIMBAL_TXT[g.state] ?? g.state}</div>
          <div className="text-sm text-nevoa">{g.error ?? "O zoom funciona sem o gimbal; o movimento precisa dele."}</div>
        </div>
      </div>
      {g.found.length ? (
        <div className="flex flex-wrap gap-2">
          {g.found.map((n) => <Button key={n} variant="contorno" size="sm" onClick={() => cmd("gimbal.connect", { name: n })}><Link2 />{n}</Button>)}
        </div>
      ) : null}
      {g.state !== "buscando" && g.state !== "conectando" ? <Button variant="contorno" onClick={() => cmd("gimbal.scan")}><Search />Procurar o gimbal</Button> : null}
    </div>
  );
}

export function WManual() {
  const g = useEngine((s) => s.gimbal, null as GimbalState | null);
  const view = useEngine((s) => s.view, null as ViewState | null);
  const gs = useEngine((s) => s.gimbalSettings, null as GimbalSettings | null);
  const ok = g?.state === "pronto" || g?.state === "conectado";
  if (!g || !view) return <div className="esqueleto h-64 rounded-md" />;
  return (
    <div className="flex flex-col gap-4">
      <GimbalStatus g={g} />
      <div className="flex items-stretch justify-center gap-5">
        <Joystick disabled={!ok} className="w-[min(210px,62vw)] shrink-0" />
        <ZoomRocker zoom={view.zoom} max={view.maxZoom} lossless={view.losslessZoom} />
      </div>
      <div className="grid grid-cols-4 gap-2" aria-label="Zoom rápido">
        {[1, 1.5, view.losslessZoom, view.maxZoom].filter((z, i, a) => a.indexOf(z) === i && z <= view.maxZoom).slice(0, 4).map((z) => (
          <Button key={z} variant={Math.abs(view.zoom - z) < 0.05 ? "selecao" : "contorno"} onClick={() => { toque(8); cmd("zoom.set", { zoom: z, ms: 600 }); }}>
            {zoomTx(z)}{z === view.losslessZoom && z > 1 ? <span className="sr-only"> sem perda</span> : null}
          </Button>
        ))}
      </div>
      {gs ? (
        <div className="flex items-center gap-3">
          <span className="w-24 shrink-0 text-sm text-nevoa">Velocidade</span>
          <Slider min={0.15} max={1} step={0.05} value={[gs.speed]} aria-label="Velocidade do joystick" onValueCommit={([v]) => cmd("gimbal.settings", { gimbal: { ...gs, speed: v } })} tone="nevoa" />
        </div>
      ) : null}
    </div>
  );
}

/* ===================== 3. Microfones ===================== */
export function WAudio() {
  const a = useEngine((s) => s.audio, null as AudioState | null);
  const [ouvindo, setOuvindo] = useState(escuta.on);
  if (!a) return <div className="esqueleto h-64 rounded-md" />;
  return (
    <div className="flex flex-col gap-3">
      <div className="painel flex flex-col gap-3 p-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-pressed={a.masterMuted}
            onClick={() => { toque(15); cmd("audio.mute", { on: !a.masterMuted }); }}
            className={cn("flex h-12 flex-1 items-center justify-center gap-2 rounded-md text-sm font-semibold outline-none", a.masterMuted ? "bg-rec text-black" : "bg-veil shadow-[inset_0_0_0_1px_var(--nd-line-2)]")}
          >
            {a.masterMuted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            {a.masterMuted ? "Tudo mudo" : "Silenciar tudo"}
          </button>
          <button
            type="button"
            aria-pressed={ouvindo}
            onClick={() => { if (escuta.on) escuta.stop(); else escuta.start(); setOuvindo(escuta.on); }}
            className={cn("flex h-12 flex-1 items-center justify-center gap-2 rounded-md text-sm font-semibold outline-none", ouvindo ? "bg-syn-soft text-synapse shadow-[inset_0_0_0_1px_var(--nd-synapse)]" : "bg-veil shadow-[inset_0_0_0_1px_var(--nd-line-2)]")}
          >
            {ouvindo ? <Ear className="size-5" /> : <EarOff className="size-5" />}
            {ouvindo ? "Ouvindo" : "Ouvir no fone"}
          </button>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-nevoa"><span>Saída</span><span>{a.sending ? "saindo na gravação ou na live" : "só captando"}</span></div>
          <Meter out={0} muted={a.masterMuted} />
        </div>
        {ouvindo ? <p className="flex items-center gap-2 text-xs text-nevoa"><Headphones className="size-4" />Use fone: no alto-falante o som volta para os microfones.</p> : null}
      </div>
      {a.larkNeedsPermission ? <p className="rounded-md bg-warn-dark p-3 text-sm text-warn-tx">O receptor do Lark está no celular, mas falta tocar em Permitir na tela dele.</p> : null}
      {a.error ? <p className="rounded-md bg-bad-dark p-3 text-sm text-bad-tx">{a.error}</p> : null}
      {a.mics.length ? a.mics.map((m) => <MicCard key={m.id} m={m} coverMuted={a.coverMuted} />) : <p className="text-sm text-nevoa">Nenhum microfone ainda.</p>}
    </div>
  );
}

/* ===================== 4. Visual ===================== */
export function WVisual() {
  const video = useEngine((s) => s.video, null as VideoSettings | null);
  const logo = useEngine((s) => s.covers.logoBug, false);
  const busy = useEngine((s) => s.record.active || s.live.state !== "parado", false);
  const { state } = useLink();
  const okGimbal = state?.gimbal.state === "pronto" || state?.gimbal.state === "conectado";
  if (!video) return <div className="esqueleto h-64 rounded-md" />;
  const setVideo = (p: Partial<VideoSettings>) => cmd("video.set", { video: { ...video, ...p } });
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h3 className="text-[15px] font-semibold">Tarja de nome</h3>
        <TarjaEditor />
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="text-[15px] font-semibold">Fundo das telas</h3>
        <Fundos />
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span>Logo no canto<span className="block text-sm text-nevoa">A marca pequena por cima da câmera</span></span>
          <Switch checked={logo} onCheckedChange={(v) => cmd("logo.bug", { on: v })} />
        </label>
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="text-[15px] font-semibold">Imagem</h3>
        <Segmented
          label="Orientação"
          value={video.orientation}
          onChange={(v) => setVideo({ orientation: v })}
          options={[{ value: "horizontal", label: "Deitado, 16:9", icon: <Smartphone className="rotate-90" /> }, { value: "vertical", label: "Em pé, 9:16", icon: <Smartphone /> }]}
        />
        {busy ? <p className="text-xs text-nevoa">Para trocar a orientação, pare a gravação e a live.</p> : null}
        <Button variant={video.flip ? "selecao" : "contorno"} onClick={() => setVideo({ flip: !video.flip })}><RotateCw />{video.flip ? "Girada 180°" : "Girar 180°"}</Button>
        <div className="painel flex items-center gap-3 p-3.5">
          <Crosshair className="size-5 shrink-0 text-ritmo" aria-hidden />
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-medium">Calibrar o centro do gimbal</div>
            <div className="text-nevoa">Aponte a câmera para o meio da cena e toque.</div>
          </div>
          <Button variant="contorno" disabled={!okGimbal} onClick={() => { toque(20); cmd("gimbal.calibrate"); }}>Calibrar</Button>
        </div>
      </section>
    </div>
  );
}
