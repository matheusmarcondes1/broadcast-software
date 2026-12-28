import { celsius, duracao } from "@/lib/format";
import { useLink } from "@/lib/link";
import type { EngineState, VitalPoint } from "@/lib/types";
import { Barrinhas, Esqueleto, Folha, Instrumento, Nota, type Zona } from "@/nro/blocos";
import { Historico, type Pt } from "./Historico";

type Tom = "ok" | "atencao" | "erro";
export function tomTemperatura(s: EngineState): Tom {
  const t = s.device.temperature;
  return t >= s.vitals.tempCritical || s.device.thermal >= 4 ? "erro" : t >= s.vitals.tempWarn || s.device.thermal >= 2 ? "atencao" : "ok";
}
export function tomBateria(s: EngineState): Tom {
  if (s.device.charging) return "ok";
  const resta = s.vitals.etaKind === "descarga" ? s.vitals.etaMin ?? 999 : 999;
  return s.device.battery <= 10 || resta < 20 ? "erro" : s.device.battery <= 25 || resta < 45 ? "atencao" : "ok";
}

export const TEMP = { de: 20, ate: 50 };
export const zonasTemp = (s: EngineState): Zona[] => [[s.vitals.tempWarn, "atencao"], [s.vitals.tempCritical, "erro"]];
export const zonasBat = (s: EngineState): Zona[] | undefined => (s.device.charging ? undefined : [[25, "atencao"], [10, "erro"]]);

/** Temperatura e bateria do celular que grava, em número e em barrinhas. Abre as últimas horas. */
export function BotaoVitais({ onAbrir, autonomia }: { onAbrir: () => void; autonomia?: boolean }) {
  const { status, state: s } = useLink();
  if (status !== "online" || !s) return null;
  return (
    <button type="button" className="bc-vitais" onClick={onAbrir} data-dica="Bateria e temperatura">
      <span className="sr">Bateria e temperatura:</span>
      <span data-tom={tomTemperatura(s)}>{celsius(s.device.temperature)}<Barrinhas v={s.device.temperature} {...TEMP} casas={12} zonas={zonasTemp(s)} /></span>
      <span data-tom={tomBateria(s)}>{s.device.battery}%{s.device.charging ? " carregando" : ""}<Barrinhas v={s.device.battery} ate={100} casas={12} zonas={zonasBat(s)} inverso /></span>
      {autonomia && s.vitals.etaMin != null && s.vitals.etaKind === "descarga" ? <small>{duracao(s.vitals.etaMin)}</small> : null}
    </button>
  );
}

/** A bateria até acabar, ou encher, no tempo que o celular calculou. */
export function previsao(pts: VitalPoint[], s: EngineState): Pt[] | undefined {
  const v = s.vitals, u = pts.at(-1);
  if (!u || !v.etaMin || v.etaMin <= 0) return undefined;
  const fim = v.etaKind === "carga" ? 100 : 0, min = Math.min(v.etaMin, 360), out: Pt[] = [];
  for (let m = 2; m < min; m += 2) out.push({ t: u.t + m * 60, v: u.battery + ((fim - u.battery) * m) / v.etaMin });
  return [...out, { t: u.t + min * 60, v: u.battery + ((fim - u.battery) * min) / v.etaMin }];
}

export function FolhaVitais({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  return <Folha aberto={aberta} onFechar={onFechar} titulo="Bateria e temperatura"><Vitais /></Folha>;
}
function Vitais() {
  const { state: s, vitals } = useLink();
  if (!s) return <Esqueleto linhas={6} />;
  const v = s.vitals, pts = vitals.slice(-240);
  const resta = v.etaMin != null ? (v.etaKind === "carga" ? `Cheia em ${duracao(v.etaMin)}` : `Dura mais ${duracao(v.etaMin)}`) : s.device.charging ? "Carregando" : "Calculando quanto dura";
  const rumo = v.tempTrend == null ? "" : Math.abs(v.tempTrend) < 0.3 ? "Estável" : v.tempTrend > 0 ? `Sobe ${v.tempTrend.toFixed(1).replace(".", ",")} °C a cada 10 min` : "Esfriando";
  return (
    <div className="bc-folha-vitais">
      {v.reason ? <Nota tom={v.level === "critico" ? "erro" : "atencao"}>{v.reason}</Nota> : null}
      <section aria-label="Bateria">
        <header><Instrumento tom={tomBateria(s)} valor={s.device.battery} un="%"><Barrinhas v={s.device.battery} ate={100} alto={22} zonas={zonasBat(s)} inverso /></Instrumento><span><strong>{resta}</strong>{v.ratePerHour != null ? <small>{Math.round(v.ratePerHour).toString().replace("-", "−")} pontos por hora</small> : null}</span></header>
        <Historico rotulo="Bateria do celular nas últimas horas, em porcentagem" pontos={pts.map((p) => ({ t: p.t, v: p.battery }))} previsao={previsao(pts, s)} de={0} ate={100} fmt={(n) => `${Math.round(n)}%`} />
      </section>
      <section aria-label="Temperatura">
        <header><Instrumento tom={tomTemperatura(s)} valor={s.device.temperature.toFixed(1).replace(".", ",")} un="°C"><Barrinhas v={s.device.temperature} {...TEMP} alto={22} zonas={zonasTemp(s)} porRisco /></Instrumento><span><strong>{rumo}</strong>{v.headroom != null ? <small>{Math.round((1 - Math.min(1, v.headroom)) * 100)}% de folga até o Android limitar</small> : null}</span></header>
        <Historico rotulo="Temperatura da bateria nas últimas horas, em graus" pontos={pts.map((p) => ({ t: p.t, v: p.temperature }))} de={TEMP.de} ate={Math.max(TEMP.ate, v.tempCritical + 3)} limites={[{ v: v.tempWarn, nome: "atenção", tom: "atencao" }, { v: v.tempCritical, nome: "crítico", tom: "erro" }]} fmt={celsius} alto={104} />
      </section>
      <p className="n-ajuda">Quente demais, o celular cai para 1080p sozinho, fora da gravação e da transmissão. Na sombra e sem capinha ele aguenta mais.</p>
    </div>
  );
}
