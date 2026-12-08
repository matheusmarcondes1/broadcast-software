import { useEffect, useRef, useState } from "react";
import { cmd } from "@/lib/link";
import { cn, toque } from "@/lib/utils";

/*
 * O joystick do gimbal: arrastar o polegar move a câmera com velocidade
 * proporcional ao quanto sai do centro (com uma zona morta). Solta, para.
 * Manda gimbal.joy 15 vezes por segundo enquanto está segurando.
 */
export function Joystick({ disabled, className }: { disabled?: boolean; className?: string }) {
  const pad = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const cur = useRef({ x: 0, y: 0 });
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearInterval(timer.current), []);

  function move(e: React.PointerEvent) {
    const r = pad.current!.getBoundingClientRect();
    const rad = r.width / 2;
    let x = (e.clientX - r.left - rad) / rad;
    let y = (e.clientY - r.top - rad) / rad;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    setPos({ x, y });
    // zona morta de 12% e curva suave (movimentos pequenos ficam lentos)
    const k = (v: number) => (Math.abs(v) < 0.12 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.12) / 0.88) ** 1.6);
    cur.current = { x: k(x), y: -k(y) };
  }

  function down(e: React.PointerEvent) {
    if (disabled) return;
    pad.current!.setPointerCapture(e.pointerId);
    toque(10);
    move(e);
    window.clearInterval(timer.current);
    cmd("gimbal.joy", cur.current);
    timer.current = window.setInterval(() => cmd("gimbal.joy", cur.current), 66);
  }

  function up() {
    window.clearInterval(timer.current);
    timer.current = undefined;
    setPos(null);
    cur.current = { x: 0, y: 0 };
    cmd("gimbal.joy", { x: 0, y: 0 });
  }

  return (
    <div
      ref={pad}
      role="application"
      aria-label="Joystick do gimbal: arraste para mover a câmera"
      aria-disabled={disabled}
      onPointerDown={down}
      onPointerMove={(e) => pos && move(e)}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={() => pos && up()}
      className={cn("relative aspect-square touch-none rounded-full select-none", disabled && "opacity-40", className)}
      style={{ background: "radial-gradient(closest-side, var(--nd-joy-1), var(--nd-joy-2) 70%, transparent), var(--nd-painel)", boxShadow: "inset 0 0 0 1px var(--nd-line-2), inset 0 1px 0 var(--nd-veil-2)" }}
    >
      {/* as marcas dos quatro sentidos e os anéis de velocidade */}
      <div className="pointer-events-none absolute inset-[18%] rounded-full shadow-[inset_0_0_0_1px_var(--nd-line)]" />
      <div className="pointer-events-none absolute inset-[38%] rounded-full shadow-[inset_0_0_0_1px_var(--nd-line)]" />
      <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-line" />
      <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-line" />
      <div
        className={cn("pointer-events-none absolute top-1/2 left-1/2 size-[30%] rounded-full", pos ? "" : "transition-transform duration-[var(--dur-med)] ease-out")}
        style={{
          transform: `translate(-50%, -50%) translate(${((pos?.x ?? 0) * 118).toFixed(1)}%, ${((pos?.y ?? 0) * 118).toFixed(1)}%)`,
          background: pos ? "var(--nd-synapse)" : "linear-gradient(180deg, var(--nd-cortex-medium), var(--nd-axon))",
          boxShadow: pos ? "0 0 0 6px var(--nd-syn-soft), 0 8px 20px var(--nd-shadow)" : "inset 0 1px 0 var(--nd-veil-2), 0 8px 20px var(--nd-shadow)",
        }}
      />
    </div>
  );
}
