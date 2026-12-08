import { AudioLines, CircleAlert, Ear, EarOff, Lightbulb, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { cmd, useLink } from "@/lib/link";
import { escuta } from "@/lib/escuta";
import type { AudioState, LarkProfile, MicState, MicStats } from "@/lib/types";
import { Button } from "@/ui/button";
import { Segmented } from "@/ui/segmented";
import { cn } from "@/lib/utils";
import { Meter } from "@/shared/Meter";
import { MicCard } from "@/shared/Mics";
import { Painel, TILE } from "./Painel";

/*
 * As sugestões vêm das medidas do celular (a cada segundo): ruído de fundo,
 * nível da fala, picos, graves e estouros. Cada uma diz o que fazer e, quando
 * dá, faz com um clique.
 */
interface Dica { id: string; tom: "aviso" | "dica"; texto: string; acao?: { label: string; run: () => void } }

const dbTx = (d: number) => `${Math.round(d)} dB`;

function dicas(a: AudioState, stats: Record<string, MicStats>): Dica[] {
  const out: Dica[] = [];
  const set = (m: MicState, p: Partial<MicState>) => cmd("mic.set", { id: m.id, mic: { muted: m.muted, gainDb: m.gainDb, highPass: m.highPass, gate: m.gate, ...p } });
  for (const m of a.mics) {
    const s = stats[m.id];
    if (!s || !m.available || m.muted) continue;
    if (s.clipsPerMin > 0.5 || s.peakDb > -1) {
      const g = Math.max(-12, m.gainDb - 4);
      out.push({ id: `${m.id}-clip`, tom: "aviso", texto: `${m.label} está estourando nos picos (${dbTx(s.peakDb)}). Baixe o ganho uns 4 dB ou afaste o microfone da boca.`, acao: { label: `Ganho para ${g} dB`, run: () => set(m, { gainDb: g }) } });
    } else if (s.active && s.speechDb < -30) {
      const up = Math.min(12, Math.round(-20 - s.speechDb));
      const g = Math.min(12, m.gainDb + up);
      out.push({ id: `${m.id}-baixo`, tom: "dica", texto: `A fala no ${m.label} está baixa (${dbTx(s.speechDb)}). O ideal é perto de −20 dB.`, acao: g > m.gainDb ? { label: `Subir para ${g} dB`, run: () => set(m, { gainDb: g }) } : undefined });
    }
    if (s.floorDb > -48) {
      if (m.id.startsWith("lark") && a.lark && a.lark.noise < 1) out.push({ id: `${m.id}-ruido`, tom: "dica", texto: `Ruído de fundo alto no ${m.label} (${dbTx(s.floorDb)}). A redução de ruído do Lark ajuda.`, acao: { label: "Redução média", run: () => cmd("lark.profile", { profile: { ...perfil(a), noise: 1 } }) } });
      else if (!m.gate) out.push({ id: `${m.id}-ruido`, tom: "dica", texto: `Ruído de fundo alto no ${m.label} (${dbTx(s.floorDb)}). A porta de ruído fecha o microfone quando ninguém fala.`, acao: { label: "Ligar a porta", run: () => set(m, { gate: true }) } });
      else out.push({ id: `${m.id}-ruido`, tom: "dica", texto: `Ainda há ruído no ${m.label} (${dbTx(s.floorDb)}). Procure o que zumbe perto (ar-condicionado, ventilador, geladeira).` });
    }
    if (s.lowRatio > 0.35) {
      out.push(m.highPass
        ? { id: `${m.id}-grave`, tom: "dica", texto: `Muito grave no ${m.label} mesmo com o corte. Provável microfone encostando na roupa ou batidas na mesa.` }
        : { id: `${m.id}-grave`, tom: "dica", texto: `Muito grave no ${m.label} (${Math.round(s.lowRatio * 100)}% da energia abaixo de 120 Hz): vento, ar ou mesa.`, acao: { label: "Cortar graves", run: () => set(m, { highPass: true }) } });
    }
    if (s.active && s.speechDb - s.floorDb < 16 && s.floorDb > -60) {
      out.push({ id: `${m.id}-perto`, tom: "dica", texto: `Pouca diferença entre a fala e o fundo no ${m.label} (${Math.round(s.speechDb - s.floorDb)} dB). Aproxime o microfone: um palmo abaixo do queixo.` });
    }
  }
  return out;
}

const perfil = (a: AudioState): LarkProfile => ({ gain: a.lark?.gain ?? 4, noise: a.lark?.noise ?? 1, eq: a.lark?.eq ?? 1, reverb: a.lark?.reverb ?? -1 });

export function Audio() {
  const { state, stats } = useLink();
  const [ouvindo, setOuvindo] = useState(escuta.on);
  const a = state?.audio;
  if (!a) return <Painel title="Áudio" icon={<AudioLines />} tile={TILE.audio} className="h-full"><div className="esqueleto h-64 rounded-md" /></Painel>;
  const list = dicas(a, stats);
  const lark = a.lark ? perfil(a) : null;

  return (
    <Painel
      title="Áudio"
      icon={<AudioLines />}
      tile={TILE.audio}
      className="h-full min-h-0"
      actions={
        <>
          <Button variant={ouvindo ? "selecao" : "contorno"} size="sm" onClick={() => { if (escuta.on) escuta.stop(); else escuta.start(); setOuvindo(escuta.on); }}>{ouvindo ? <Ear /> : <EarOff />}{ouvindo ? "Ouvindo" : "Ouvir"}</Button>
          <Button variant={a.masterMuted ? "gravar" : "contorno"} size="sm" onClick={() => cmd("audio.mute", { on: !a.masterMuted })}>{a.masterMuted ? <VolumeX /> : <Volume2 />}{a.masterMuted ? "Tudo mudo" : "Silenciar"}</Button>
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
      <div className="flex min-h-0 flex-col gap-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
        <span className="text-xs text-nevoa">E</span><Meter out={0} muted={a.masterMuted || a.coverMuted} />
        <span className="text-xs text-nevoa">D</span><Meter out={1} muted={a.masterMuted || a.coverMuted} />
      </div>
      <p className="text-xs text-nevoa">{a.device ?? "Sem entrada"}, {a.sending ? "saindo na gravação ou na live" : "só captando"}{a.coverMuted ? ", mudo pela tela de espera" : ""}</p>
      {a.error ? <p className="rounded-md bg-bad-dark p-3 text-sm text-bad-tx">{a.error}</p> : null}
      {a.larkNeedsPermission ? <p className="rounded-md bg-warn-dark p-3 text-sm text-warn-tx">O receptor do Lark está no celular, mas falta tocar em Permitir na tela dele.</p> : null}

      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1" aria-live="polite">
        {list.length ? list.map((d) => (
          <div key={d.id} className={cn("flex items-start gap-3 rounded-md p-3 text-sm", d.tom === "aviso" ? "bg-warn-dark text-warn-tx" : "bg-veil text-ink shadow-[inset_0_0_0_1px_var(--nd-line)]")}>
            {d.tom === "aviso" ? <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Lightbulb className="mt-0.5 size-4 shrink-0 text-ion" aria-hidden />}
            <p className="min-w-0 flex-1">{d.texto}</p>
            {d.acao ? <Button variant="contorno" size="sm" onClick={d.acao.run}>{d.acao.label}</Button> : null}
          </div>
        )) : (
          <p className="flex items-center gap-2 text-sm text-nevoa"><Lightbulb className="size-4 text-ion" aria-hidden />{Object.keys(stats).length ? "O som está bom: sem estouro, fala em bom nível e pouco ruído." : "As sugestões aparecem quando alguém começa a falar."}</p>
        )}
      </div>

      {lark ? (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">Receptor do Lark</h3>
          <div className="grid grid-cols-1 gap-1.5 text-sm">
            <span className="text-nevoa">Ganho</span>
            <Segmented label="Ganho do Lark" value={String(lark.gain)} onChange={(v) => cmd("lark.profile", { profile: { ...lark, gain: Number(v) } })} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} />
            <span className="text-nevoa">Redução de ruído</span>
            <Segmented label="Redução de ruído do Lark" value={String(lark.noise)} onChange={(v) => cmd("lark.profile", { profile: { ...lark, noise: Number(v) } })} options={[{ value: "-1", label: "Sem" }, { value: "0", label: "Baixa" }, { value: "1", label: "Média" }, { value: "2", label: "Alta" }]} />
            <span className="text-nevoa">Equalização</span>
            <Segmented label="Equalização do Lark" value={String(lark.eq)} onChange={(v) => cmd("lark.profile", { profile: { ...lark, eq: Number(v) } })} options={[{ value: "1", label: "Equilibrada" }, { value: "2", label: "Grave" }, { value: "3", label: "Brilhante" }]} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="fantasma" size="sm" onClick={() => cmd("lark.identify", { on: true })}>Piscar os transmissores</Button>
            <Button variant="fantasma" size="sm" onClick={() => cmd("lark.refresh")}>Ler o receptor de novo</Button>
          </div>
        </div>
      ) : null}
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
      <div className="flex flex-col gap-2">
        {a.mics.map((m) => <MicCard key={m.id} m={m} coverMuted={a.coverMuted} full />)}
      </div>

      </div>
      </div>
    </Painel>
  );
}
