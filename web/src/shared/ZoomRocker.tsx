import { useEffect, useRef, useState } from "react";
import { cmd } from "@/lib/link";
import { zoomTx } from "@/lib/format";
import { cn, toque } from "@/lib/utils";

/*
 * O zoom como alavanca: segurar para cima aproxima, para baixo afasta, com
 * velocidade proporcional ao quanto sai do meio. Solta, volta ao centro.
 * A faixa clara marca até onde o zoom é sem perda (o recorte do 4K).
 */
export function ZoomRocker({ zoom, max, lossless, disabled, className }: { zoom: number; max: number; lossless: number; disabled?: boolean; className?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [lever, setLever] = useState<number | null>(null);
  const half = useRef(80);
  const rate = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(timer.current), []);

  function move(e: React.PointerEvent) {
    const r = track.current!.getBoundingClientRect();
    half.current = r.height / 2 - 22;
    const v = Math.max(-1, Math.min(1, (r.top + r.height / 2 - e.clientY) / (r.height / 2)));
    setLever(v);
    rate.current = Math.abs(v) < 0.1 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.1) / 0.9) ** 1.5;
  }
  function down(e: React.PointerEvent) {
    if (disabled) return;
    track.current!.setPointerCapture(e.pointerId);
    toque(10);
    move(e);
    window.clearInterval(timer.current);
    cmd("zoom.rate", { r: rate.current });
    timer.current = window.setInterval(() => cmd("zoom.rate", { r: rate.current }), 80);
  }
  function up() {
    window.clearInterval(timer.current);
    setLever(null);
    rate.current = 0;
    cmd("zoom.rate", { r: 0 });
  }

  const frac = (z: number) => Math.min(1, Math.max(0, Math.log(z) / Math.log(Math.max(1.01, max))));
  return (
    <div className={cn("flex flex-col items-center gap-2", className)}>
      <span className="valor text-lg" aria-live="polite">{zoomTx(zoom)}</span>
      <div
        ref={track}
        role="slider"
        aria-label="Zoom: segure para cima para aproximar, para baixo para afastar"
        aria-valuemin={1}
        aria-valuemax={max}
        aria-valuenow={Number(zoom.toFixed(1))}
        aria-valuetext={zoomTx(zoom)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") cmd("zoom.set", { zoom: Math.min(max, zoom * 1.15), ms: 300 });
          if (e.key === "ArrowDown") cmd("zoom.set", { zoom: Math.max(1, zoom / 1.15), ms: 300 });
        }}
        onPointerDown={down}
        onPointerMove={(e) => lever !== null && move(e)}
        onPointerUp={up}
        onPointerCancel={up}
        className={cn("relative w-16 flex-1 touch-none rounded-md select-none outline-none", disabled && "opacity-40")}
        style={{ background: "var(--nd-painel)", boxShadow: "inset 0 0 0 1px var(--nd-line-2), inset 0 1px 0 var(--nd-veil-2)" }}
      >
        {/* o quanto do zoom é sem perda */}
        <div className="absolute inset-x-[26px] bottom-3 rounded-full bg-veil-2" style={{ top: 12 }} />
        <div className="absolute inset-x-[26px] bottom-3 rounded-full bg-cortex-medium/30" style={{ height: `calc((100% - 24px) * ${frac(lossless)})` }} />
        <div className="absolute inset-x-[26px] bottom-3 rounded-full bg-synapse" style={{ height: `calc((100% - 24px) * ${frac(zoom)})` }} />
        <div
          className={cn("pointer-events-none absolute left-1/2 top-1/2 h-9 w-12 rounded-sm", lever === null && "transition-transform duration-[var(--dur-med)] ease-out")}
          style={{
            transform: `translate(-50%, -50%) translateY(${(-(lever ?? 0) * half.current).toFixed(1)}px)`,
            background: lever !== null ? "var(--nd-ink)" : "linear-gradient(180deg, var(--nd-cortex-medium), var(--nd-axon))",
            boxShadow: "inset 0 1px 0 var(--nd-veil-2), 0 6px 16px var(--nd-shadow)",
          }}
        />
        <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 text-xs text-nevoa">+</span>
        <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-xs text-nevoa">−</span>
      </div>
    </div>
  );
}
