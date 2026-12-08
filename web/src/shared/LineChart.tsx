import { useId, useMemo, useRef, useState } from "react";
import { hora } from "@/lib/format";

/*
 * Um gráfico de linha pequeno, uma série, um eixo: a linha de 2 px, a
 * grade de fio, o valor na ponta e, se houver, a previsão tracejada e os
 * limites (com texto, nunca só cor). Arrastar o dedo mostra o valor da hora.
 */
export interface Pt { t: number; v: number }
export interface Limit { v: number; label: string; tone: "warn" | "bad" }

export function LineChart({ points, forecast, min, max, unit, ticks, limits = [], color, label, fmt = (v) => `${Math.round(v)}${unit}` }: {
  points: Pt[];
  forecast?: Pt[];
  min: number;
  max: number;
  unit: string;
  ticks: number[];
  limits?: Limit[];
  color: string;
  label: string;
  fmt?: (v: number) => string;
}) {
  const W = 340, H = 132, L = 30, R = 40, T = 10, B = 20;
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  const all = forecast?.length ? [...points, ...forecast] : points;
  const t0 = all.length ? all[0].t : 0;
  const t1 = all.length ? Math.max(all[all.length - 1].t, t0 + 60) : 1;
  const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const y = (v: number) => T + (1 - (Math.min(max, Math.max(min, v)) - min) / (max - min)) * (H - T - B);
  const path = (ps: Pt[]) => ps.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const area = points.length > 1 ? `${path(points)}L${x(points[points.length - 1].t).toFixed(1)},${H - B}L${x(points[0].t).toFixed(1)},${H - B}Z` : "";
  const last = points[points.length - 1];
  const xTicks = useMemo(() => {
    if (!all.length) return [];
    const span = t1 - t0;
    const step = span > 4 * 3600 ? 3600 : span > 2 * 3600 ? 1800 : span > 3600 ? 900 : 600;
    const out: number[] = [];
    for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) out.push(t);
    return out.filter((_, i, a) => a.length <= 5 || i % Math.ceil(a.length / 5) === 0);
  }, [t0, t1, all.length]);

  function scrub(clientX: number) {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !all.length) return;
    const t = t0 + ((clientX - r.left) / r.width * W - L) / (W - L - R) * (t1 - t0);
    let best = all[0];
    for (const p of all) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    setHover(best);
  }

  if (points.length < 2) {
    return <div className="grid h-[132px] place-items-center rounded-md bg-veil text-sm text-nevoa">Ainda juntando medidas (uma a cada 30 s)</div>;
  }

  const isForecast = hover && forecast?.includes(hover);
  return (
    <figure className="m-0">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-labelledby={`${id}-t`}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); scrub(e.clientX); }}
        onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && scrub(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onPointerUp={(e) => e.pointerType !== "mouse" && setHover(null)}
      >
        <title id={`${id}-t`}>{label}</title>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--nd-line)" strokeWidth="1" />
            <text x={L - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill="var(--nd-grafite)">{v}</text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - 5} textAnchor="middle" fontSize="10" fill="var(--nd-grafite)">{hora(t * 1000)}</text>
        ))}
        {limits.map((l) => (
          <g key={l.label}>
            <line x1={L} x2={W - R} y1={y(l.v)} y2={y(l.v)} stroke={l.tone === "bad" ? "var(--nd-bad)" : "var(--nd-warn)"} strokeWidth="1" opacity="0.7" />
            <text x={W - R + 4} y={y(l.v) + 3.5} fontSize="10" fill={l.tone === "bad" ? "var(--nd-bad-tx)" : "var(--nd-warn-tx)"}>{l.label}</text>
          </g>
        ))}
        <path d={area} fill={color} fillOpacity="0.1" />
        {forecast && forecast.length > 1 && <path d={path([last, ...forecast])} fill="none" stroke={color} strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" opacity="0.7" />}
        <path d={path(points)} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(last.t)} cy={y(last.v)} r="4.5" fill={color} stroke="var(--nd-painel)" strokeWidth="2" />
        {!hover && limits.length === 0 && <text x={x(last.t) + 8} y={y(last.v) + 4} fontSize="11" fontWeight="600" fill="var(--nd-ink)">{fmt(last.v)}</text>}
        {hover && (
          <g pointerEvents="none">
            <line x1={x(hover.t)} x2={x(hover.t)} y1={T} y2={H - B} stroke="var(--nd-line-2)" strokeWidth="1" />
            <circle cx={x(hover.t)} cy={y(hover.v)} r="4.5" fill={color} stroke="var(--nd-painel)" strokeWidth="2" />
            <g transform={`translate(${Math.min(W - R - 92, Math.max(L, x(hover.t) - 46))},${T})`}>
              <rect width="92" height="34" rx="6" fill="var(--nd-blackout)" stroke="var(--nd-line-2)" />
              <text x="8" y="14" fontSize="10" fill="var(--nd-nevoa)">{hora(hover.t * 1000)}{isForecast ? ", previsão" : ""}</text>
              <text x="8" y="28" fontSize="12" fontWeight="600" fill="var(--nd-ink)">{fmt(hover.v)}</text>
            </g>
          </g>
        )}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead><tr><th>Hora</th><th>Valor</th></tr></thead>
        <tbody>{points.slice(-24).map((p) => <tr key={p.t}><td>{hora(p.t * 1000)}</td><td>{fmt(p.v)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
