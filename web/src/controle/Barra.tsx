import { Circle, Radio, Thermometer, Wifi, WifiOff } from "lucide-react";
import { useLink } from "@/lib/link";
import { celsius, tempo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BatteryIcon, batteryTone, tempTone } from "@/shared/Vitals";

const toneTx = { ok: "text-ink", warn: "text-warn-tx", bad: "text-bad-tx" };

/** A barra de status do celular que grava: um toque abre a bateria e a temperatura. */
export function Barra({ onVitals }: { onVitals: () => void }) {
  const { status, state: s } = useLink();
  const online = status === "online" && !!s;
  const rec = s?.record.active;
  const live = s?.live.state;
  const bt = batteryTone(s);
  const tt = tempTone(s);
  return (
    <header className="vidro relative z-20 flex h-[calc(48px+var(--safe-t))] shrink-0 items-end gap-2 px-[max(12px,var(--safe-l))] pt-[var(--safe-t)] pb-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2 pb-1">
        {online ? <Wifi className="size-4 shrink-0 text-cortex-medium" aria-label="Conectado" /> : <WifiOff className="pulsa size-4 shrink-0 text-warn" aria-label="Sem conexão" />}
        <span className="truncate font-display text-[15px] font-semibold">{online ? s.device.name : status === "conectando" ? "Conectando" : "Sem conexão"}</span>
      </div>
      <div className="flex items-center gap-1.5 pb-0.5">
        {rec ? (
          <span className="inline-flex h-7 items-center gap-1.5 rounded-[7px] bg-rec-soft px-2 text-sm font-semibold text-rec-medium">
            <Circle className="pulsa size-2.5 fill-rec text-rec" aria-hidden />
            <span className="valor">{tempo(s!.record.seconds)}</span>
            <span className="sr-only">gravando</span>
          </span>
        ) : null}
        {live && live !== "parado" ? (
          <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-sm font-semibold", live === "ao_vivo" ? "bg-rec text-black" : "bg-warn-dark text-warn-tx")}>
            <Radio className={cn("size-3.5", live !== "ao_vivo" && "pulsa")} aria-hidden />
            {live === "ao_vivo" ? <span className="valor">{tempo(s!.live.seconds)}</span> : live === "erro" ? "Live com erro" : "Conectando"}
          </span>
        ) : null}
      </div>
      <button type="button" onClick={onVitals} disabled={!online} aria-label="Bateria e temperatura do celular" className="-mr-1 flex h-9 items-center gap-2.5 rounded-sm px-2 outline-none hover:bg-veil disabled:opacity-40">
        {online ? (
          <>
            <span className={cn("inline-flex items-center gap-0.5 text-sm", toneTx[tt])}>
              <Thermometer className="size-4" aria-hidden />
              <span className="valor">{celsius(s.device.temperature)}</span>
            </span>
            <span className={cn("inline-flex items-center gap-1 text-sm", toneTx[bt])}>
              <BatteryIcon pct={s.device.battery} charging={s.device.charging} className="size-5" />
              <span className="valor">{s.device.battery}%</span>
            </span>
          </>
        ) : <span className="text-sm text-nevoa">sem dados</span>}
      </button>
    </header>
  );
}
