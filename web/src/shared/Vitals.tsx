import { BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, Thermometer, TriangleAlert } from "lucide-react";
import { useLink } from "@/lib/link";
import { celsius, duracao } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LineChart, type Pt } from "./LineChart";
import type { EngineState, VitalPoint } from "@/lib/types";

export function BatteryIcon({ pct, charging, className }: { pct: number; charging: boolean; className?: string }) {
  const I = charging ? BatteryCharging : pct <= 10 ? BatteryWarning : pct <= 25 ? BatteryLow : pct <= 65 ? BatteryMedium : BatteryFull;
  return <I className={className} aria-hidden />;
}

/** O nível de alerta da temperatura agora. */
export function tempTone(s: EngineState | null): "ok" | "warn" | "bad" {
  if (!s) return "ok";
  const t = s.device.temperature;
  if (t >= s.vitals.tempCritical || s.device.thermal >= 4) return "bad";
  if (t >= s.vitals.tempWarn || s.device.thermal >= 2) return "warn";
  return "ok";
}

export function batteryTone(s: EngineState | null): "ok" | "warn" | "bad" {
  if (!s || s.device.charging) return "ok";
  if (s.device.battery <= 10 || (s.vitals.etaKind === "descarga" && (s.vitals.etaMin ?? 999) < 20)) return "bad";
  if (s.device.battery <= 25 || (s.vitals.etaKind === "descarga" && (s.vitals.etaMin ?? 999) < 45)) return "warn";
  return "ok";
}

const toneTx = { ok: "text-ink", warn: "text-warn-tx", bad: "text-bad-tx" };

/** A previsão: a linha da bateria até acabar (ou encher) no tempo que o celular calculou. */
function forecastOf(pts: VitalPoint[], s: EngineState): Pt[] | undefined {
  const v = s.vitals;
  if (!pts.length || v.etaMin == null || v.etaMin <= 0) return undefined;
  const last = pts[pts.length - 1];
  const end = v.etaKind === "carga" ? 100 : 0;
  const mins = Math.min(v.etaMin, 6 * 60);
  const k = mins / v.etaMin;
  const out: Pt[] = [];
  for (let m = 10; m < mins; m += 10) out.push({ t: last.t + m * 60, v: last.battery + ((end - last.battery) * m) / v.etaMin });
  out.push({ t: last.t + mins * 60, v: last.battery + (end - last.battery) * k });
  return out;
}

/** O conteúdo da folha de bateria e temperatura do celular que grava. */
export function VitalsPanel() {
  const { state: s, vitals } = useLink();
  if (!s) return <div className="esqueleto h-64 rounded-md" />;
  const v = s.vitals;
  const pts = vitals.slice(-240);
  const bt = batteryTone(s);
  const tt = tempTone(s);
  const eta = v.etaMin != null
    ? v.etaKind === "carga" ? `Enche em ${duracao(v.etaMin)}` : `Dura mais ${duracao(v.etaMin)}`
    : s.device.charging ? "Carregando" : "Calculando a previsão";
  const rate = v.ratePerHour != null ? `${v.ratePerHour > 0 ? "+" : ""}${v.ratePerHour.toFixed(0)} pontos por hora` : "Ritmo ainda desconhecido";
  const trend = v.tempTrend != null ? (Math.abs(v.tempTrend) < 0.3 ? "estável" : v.tempTrend > 0 ? `subindo ${v.tempTrend.toFixed(1).replace(".", ",")} °C a cada 10 min` : "esfriando") : "sem tendência ainda";

  return (
    <div className="flex flex-col gap-5 pb-4">
      {v.reason ? (
        <div className={cn("flex gap-3 rounded-md p-3 text-sm", v.level === "critico" ? "bg-bad-dark text-bad-tx" : "bg-warn-dark text-warn-tx")} role="status">
          <TriangleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <p>{v.reason}</p>
        </div>
      ) : null}

      <section aria-label="Bateria">
        <div className="mb-2 flex items-end justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BatteryIcon pct={s.device.battery} charging={s.device.charging} className={cn("size-6", toneTx[bt])} />
            <div>
              <div className={cn("valor text-2xl leading-none", toneTx[bt])}>{s.device.battery}%</div>
              <div className="mt-1 text-sm text-nevoa">{rate}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="valor text-base">{eta}</div>
            <div className="text-xs text-nevoa">no ritmo de agora</div>
          </div>
        </div>
        <LineChart label="Bateria do celular nas últimas horas, em porcentagem, com a previsão tracejada" points={pts.map((p) => ({ t: p.t, v: p.battery }))} forecast={forecastOf(pts, s)} min={0} max={100} ticks={[0, 50, 100]} unit="%" color="var(--nd-ion)" />
      </section>

      <section aria-label="Temperatura">
        <div className="mb-2 flex items-end justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Thermometer className={cn("size-6", toneTx[tt])} aria-hidden />
            <div>
              <div className={cn("valor text-2xl leading-none", toneTx[tt])}>{celsius(s.device.temperature)}</div>
              <div className="mt-1 text-sm text-nevoa">Bateria, {trend}</div>
            </div>
          </div>
          <div className="text-right text-sm text-nevoa">
            <div>Atenção a partir de {celsius(v.tempWarn)}</div>
            <div>Crítico em {celsius(v.tempCritical)}</div>
          </div>
        </div>
        <LineChart
          label="Temperatura da bateria nas últimas horas, em graus, com os limites de atenção e crítico"
          points={pts.map((p) => ({ t: p.t, v: p.temperature }))}
          min={20}
          max={Math.max(50, v.tempCritical + 3)}
          ticks={[20, 30, 40]}
          unit=" °C"
          color="var(--nd-retina-medium)"
          limits={[{ v: v.tempWarn, label: "atenção", tone: "warn" }, { v: v.tempCritical, label: "crítico", tone: "bad" }]}
        />
        {v.headroom != null ? <p className="mt-2 text-xs text-nevoa">Folga térmica do Android: {Math.round((1 - Math.min(1, v.headroom)) * 100)}% antes de começar a limitar.</p> : null}
      </section>

      <p className="text-xs leading-relaxed text-grafite">
        Quente demais, o celular cai para 1080p sozinho (fora da gravação e da live) e a tela dele fica preta. Na sombra, sem capinha e com o carregador de 25 W ele aguenta mais.
      </p>
    </div>
  );
}
