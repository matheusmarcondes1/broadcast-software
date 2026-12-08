import { useEffect, useRef } from "react";
import { link } from "@/lib/link";
import { meterPos } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
 * O medidor de um microfone (ou da saída), atualizado direto no DOM ~15
 * vezes por segundo, sem re-renderizar o React. Verde até −18 dBFS,
 * âmbar até −6, vermelho acima; o traço é o pico.
 */
export function Meter({ id, out, className, vertical, muted }: { id?: string; out?: 0 | 1; className?: string; vertical?: boolean; muted?: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const peak = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let p = 0;
    return link.onLevels((l) => {
      let rms = 0, pk = 0;
      if (out !== undefined) { rms = l.out[out] ?? 0; pk = rms * 1.4; }
      else { const m = l.mics.find((x) => x.id === id); if (m) { rms = m.rms; pk = m.peak; } }
      const r = meterPos(rms);
      p = Math.max(meterPos(pk), p - 0.02);
      const axis = vertical ? "scaleY" : "scaleX";
      if (bar.current) bar.current.style.transform = `${axis}(${r.toFixed(3)})`;
      if (peak.current) {
        peak.current.style.transform = vertical ? `translateY(${((1 - p) * 100).toFixed(1)}%)` : `translateX(${(p * 100).toFixed(1)}%)`;
        peak.current.dataset.zona = p > 0.9 ? "alto" : p > 0.7 ? "medio" : "ok";
      }
    });
  }, [id, out, vertical]);
  return (
    <div className={cn("relative overflow-hidden rounded-full bg-veil-2", vertical ? "h-full w-1.5" : "h-1.5 w-full", muted && "opacity-35", className)} aria-hidden>
      {/* o degradê do medidor é escala de medida (verde, âmbar, vermelho), não enfeite */}
      <div
        ref={bar}
        className={cn("absolute inset-0 will-change-transform", vertical ? "origin-bottom" : "origin-left")}
        style={{
          transform: vertical ? "scaleY(0)" : "scaleX(0)",
          background: `linear-gradient(${vertical ? "0deg" : "90deg"}, var(--nd-ok) 0%, var(--nd-ok) 70%, var(--nd-warn) 70%, var(--nd-warn) 90%, var(--nd-bad) 90%)`,
          backgroundSize: vertical ? "100% 100%" : "100% 100%",
        }}
      />
      <div ref={peak} className={cn("absolute bg-ink data-[zona=alto]:bg-bad", vertical ? "inset-x-0 top-0 h-0.5" : "inset-y-0 left-0 w-0.5")} />
    </div>
  );
}
