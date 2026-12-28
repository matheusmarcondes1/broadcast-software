import { cmd } from "./link";
import { db } from "./format";
import type { AudioState, LarkProfile, MicSettings, MicState, MicStats } from "./types";

/*
 * O que fazer com o som, a partir das medidas que o celular manda a cada
 * segundo: estouro, fala baixa, ruído, graves e distância. A mais urgente vem
 * primeiro. Quando dá, a sugestão já traz o botão que resolve.
 */
export interface Dica { id: string; tom: "atencao" | "info"; titulo: string; texto: string; acao?: { rotulo: string; fazer: () => void } }

export const ajusteDe = (m: MicState): MicSettings => ({ muted: m.muted, gainDb: m.gainDb, highPass: m.highPass, gate: m.gate });
export const perfilDe = (a: AudioState): LarkProfile => ({ gain: a.lark?.gain ?? 4, noise: a.lark?.noise ?? 1, eq: a.lark?.eq ?? 1, reverb: a.lark?.reverb ?? -1 });

export function dicas(a: AudioState, stats: Record<string, MicStats>): Dica[] {
  const out: Dica[] = [];
  const muda = (m: MicState, p: Partial<MicSettings>) => () => { cmd("mic.set", { id: m.id, mic: { ...ajusteDe(m), ...p } }); };
  for (const m of a.mics) {
    if (m.available && m.battery != null && m.battery <= 15) out.push({ id: `${m.id}-bateria`, tom: "atencao", titulo: `${m.label} com ${m.battery}% de bateria`, texto: "Troque pelo que está no estojo antes de acabar." });
    const s = stats[m.id];
    if (!s || !m.available || m.muted) continue;
    if (s.clipsPerMin > 0.5 || s.peakDb > -1) {
      const g = Math.max(-12, m.gainDb - 4);
      out.push({ id: `${m.id}-clip`, tom: "atencao", titulo: `${m.label} está estourando`, texto: `Picos em ${db(Math.round(s.peakDb))}. Baixe o ganho ou afaste o microfone da boca.`, acao: { rotulo: `Baixar para ${db(g)}`, fazer: muda(m, { gainDb: g }) } });
    } else if (s.active && s.speechDb < -30) {
      const g = Math.min(12, m.gainDb + Math.min(12, Math.round(-20 - s.speechDb)));
      out.push({ id: `${m.id}-baixo`, tom: "info", titulo: `Fala baixa no ${m.label}`, texto: `Está em ${db(Math.round(s.speechDb))}. O ideal é perto de −20 dB.`, acao: g > m.gainDb ? { rotulo: `Subir para ${db(g)}`, fazer: muda(m, { gainDb: g }) } : undefined });
    }
    if (s.floorDb > -48) {
      const base = { id: `${m.id}-ruido`, tom: "info" as const, titulo: `Ruído de fundo no ${m.label}` };
      if (m.id.startsWith("lark") && a.lark && a.lark.noise < 1) out.push({ ...base, texto: "A redução de ruído do Lark ajuda.", acao: { rotulo: "Reduzir o ruído", fazer: () => { cmd("lark.profile", { profile: { ...perfilDe(a), noise: 1 } }); } } });
      else if (!m.gate) out.push({ ...base, texto: "A porta de ruído fecha o microfone quando ninguém fala.", acao: { rotulo: "Ligar a porta", fazer: muda(m, { gate: true }) } });
      else out.push({ ...base, texto: "Procure o que zumbe perto: ar-condicionado, ventilador ou geladeira." });
    }
    if (s.lowRatio > 0.35) {
      const base = { id: `${m.id}-grave`, tom: "info" as const, titulo: `Som grave demais no ${m.label}` };
      out.push(m.highPass ? { ...base, texto: "Veja se o microfone encosta na roupa ou na mesa." } : { ...base, texto: "Costuma ser vento, ar-condicionado ou batida na mesa.", acao: { rotulo: "Cortar os graves", fazer: muda(m, { highPass: true }) } });
    }
    if (s.active && s.speechDb - s.floorDb < 16 && s.floorDb > -60) out.push({ id: `${m.id}-perto`, tom: "info", titulo: `${m.label} longe da boca`, texto: "Um palmo abaixo do queixo costuma resolver." });
  }
  return out.sort((x, y) => (x.tom === y.tom ? 0 : x.tom === "atencao" ? -1 : 1));
}
