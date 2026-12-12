import { useEffect, useRef, useState } from "react";
import { BatteryLow, BatteryMedium, BatteryFull, Mic, MicOff, Radio, Smartphone } from "lucide-react";
import { cmd } from "@/lib/link";
import { db } from "@/lib/format";
import type { MicState } from "@/lib/types";
import { Slider } from "@/ui/slider";
import { Switch } from "@/ui/switch";
import { cn, toque } from "@/lib/utils";
import { Meter } from "./Meter";

export const micIcon = (id: string) => (id === "phone" ? Smartphone : Radio);

function Battery({ pct }: { pct: number }) {
  const I = pct <= 20 ? BatteryLow : pct <= 60 ? BatteryMedium : BatteryFull;
  return <span className={cn("inline-flex items-center gap-1 text-xs", pct <= 20 ? "text-warn-tx" : "text-nevoa")}><I className="size-4" aria-hidden />{pct}%</span>;
}

/** Envia o ajuste do microfone sem inundar a rede enquanto o dedo arrasta. */
function useMicSender(m: MicState) {
  const last = useRef(0);
  const pend = useRef<number | undefined>(undefined);
  return (patch: Partial<Pick<MicState, "muted" | "gainDb" | "highPass" | "gate">>, now = false) => {
    const mic = { muted: m.muted, gainDb: m.gainDb, highPass: m.highPass, gate: m.gate, ...patch };
    window.clearTimeout(pend.current);
    const t = performance.now();
    if (now || t - last.current > 120) { last.current = t; cmd("mic.set", { id: m.id, mic }); }
    else pend.current = window.setTimeout(() => { last.current = performance.now(); cmd("mic.set", { id: m.id, mic }); }, 120);
  };
}

/** Um microfone: o medidor, mudo, o ganho; no estúdio, também os filtros. */
export function MicCard({ m, coverMuted, full }: { m: MicState; coverMuted?: boolean; full?: boolean }) {
  const send = useMicSender(m);
  const [gain, setGain] = useState(m.gainDb);
  const dragging = useRef(false);
  useEffect(() => { if (!dragging.current) setGain(m.gainDb); }, [m.gainDb]);
  const Icon = micIcon(m.id);
  const off = !m.available;

  return (
    <div className={cn("painel flex flex-col gap-3 p-3.5", off && "opacity-60")}>
      <div className="flex items-center gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-sm", m.muted || off ? "bg-veil text-nevoa" : "bg-ion-dark text-ion-medium")}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{m.label}</span>
            {m.battery != null ? <Battery pct={m.battery} /> : null}
          </div>
          <div className="truncate text-sm text-nevoa">
            {off ? (m.note ?? "Não está chegando") : m.muted ? "Mudo" : coverMuted ? "Mudo enquanto a tela está no ar" : (m.note ?? `Ganho ${db(m.gainDb)}`)}
          </div>
        </div>
        <button
          type="button"
          disabled={off}
          aria-pressed={m.muted}
          aria-label={m.muted ? `Ligar ${m.label}` : `Deixar ${m.label} mudo`}
          onClick={() => { toque(12); send({ muted: !m.muted }, true); }}
          className={cn(
            "grid size-12 shrink-0 place-items-center rounded-md outline-none transition-colors duration-[var(--dur-micro)] disabled:opacity-40",
            m.muted ? "bg-rec text-black" : "bg-veil text-ink shadow-[inset_0_0_0_1px_var(--nd-line-2)] hover:bg-veil-2",
          )}
        >
          {m.muted ? <MicOff className="size-5" /> : <Mic className="size-5" />}
        </button>
      </div>
      <Meter id={m.id} label={m.label} muted={m.muted || off} />
      <div className="flex items-center gap-3">
        <span className="w-12 shrink-0 text-sm text-nevoa">Ganho</span>
        <Slider
          min={-12}
          max={12}
          step={0.5}
          value={[gain]}
          disabled={off}
          aria-label={`Ganho de ${m.label}`}
          onValueChange={([v]) => { dragging.current = true; setGain(v); send({ gainDb: v }); }}
          onValueCommit={([v]) => { dragging.current = false; send({ gainDb: v }, true); }}
          tone="ion"
        />
        <span className="valor w-16 shrink-0 text-right text-sm">{db(gain)}</span>
      </div>
      {full ? (
        <div className="grid grid-cols-2 gap-x-4 border-t border-line pt-2">
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <span>Corta graves<span className="block text-xs text-nevoa">vento, ar, mesa</span></span>
            <Switch checked={m.highPass} disabled={off} onCheckedChange={(v) => send({ highPass: v }, true)} />
          </label>
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <span>Porta de ruído<span className="block text-xs text-nevoa">fecha no silêncio</span></span>
            <Switch checked={m.gate} disabled={off} onCheckedChange={(v) => send({ gate: v }, true)} />
          </label>
        </div>
      ) : null}
    </div>
  );
}
