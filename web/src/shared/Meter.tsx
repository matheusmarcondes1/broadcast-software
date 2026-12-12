import { useEffect, useRef } from "react";
import { link } from "@/lib/link";
import { meterPos } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Medição em dBFS. A máscara fixa mantém a largura dos traços durante a leitura. */
export function Meter({ id, label, out, className, vertical, muted }: { id?: string; label?: string; out?: 0 | 1; className?: string; vertical?: boolean; muted?: boolean }) {
  const meter = useRef<HTMLDivElement>(null);
  const quiet = useRef<HTMLDivElement>(null);
  const peak = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let held = 0;
    let previousDb: number | undefined;
    const move = (fraction: number) => vertical
      ? `translateY(${-fraction * 100}%)`
      : `translateX(${fraction * 100}%)`;
    function draw(rms: number, pk: number) {
      const value = meterPos(rms);
      held = Math.max(meterPos(pk), held - 0.02);
      if (quiet.current) quiet.current.style.transform = move(value);
      if (peak.current) {
        peak.current.hidden = held <= 0;
        peak.current.style.transform = move(held);
      }
      const db = Math.round(value * 60 - 60);
      if (meter.current && db !== previousDb) {
        meter.current.setAttribute("aria-valuenow", String(db));
        previousDb = db;
      }
    }
    draw(0, 0);
    return link.onLevels(levels => {
      if (out !== undefined) {
        const rms = levels.out[out] ?? 0;
        draw(rms, rms * 1.4);
      } else {
        const mic = levels.mics.find(m => m.id === id);
        draw(mic?.rms ?? 0, mic?.peak ?? 0);
      }
    });
  }, [id, out, vertical]);
  const nome = out === undefined ? "Nível de " + (label ?? "microfone") : out === 0 ? "Nível da saída esquerda" : "Nível da saída direita";
  return (
    <div ref={meter} className={cn("audio-meter", vertical && "audio-meter-vertical", muted && "opacity-35", className)}
      role="meter" aria-label={nome + " em dBFS"} aria-valuemin={-60} aria-valuemax={0} aria-valuenow={-60}>
      <div className="audio-meter-ticks" aria-hidden="true"><div ref={quiet} className="audio-meter-quiet" /></div>
      <div ref={peak} className="audio-meter-peak" hidden aria-hidden="true" />
    </div>
  );
}
