import { useEffect, useRef, useState } from "react";
import { dicas, ajusteDe, type Dica } from "@/lib/dicas";
import { escuta } from "@/lib/escuta";
import { db } from "@/lib/format";
import { cmd, useEngine, useLink } from "@/lib/link";
import { toque } from "@/lib/tela";
import type { AudioState, MicSettings, MicState } from "@/lib/types";
import { Barrinhas, Botao, Esqueleto, Info, Nota, Vazio } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { Ajuste } from "@/ui/controles";
import { Medidor, Nivel, Onda } from "./Medidor";

/** Manda o ajuste do microfone sem inundar a rede enquanto o dedo arrasta. */
export function useMicrofone(m: MicState) {
  const ultima = useRef(0), espera = useRef<number | undefined>(undefined), arrasta = useRef(false);
  const [ganho, setGanho] = useState(m.gainDb);
  useEffect(() => { if (!arrasta.current) setGanho(m.gainDb); }, [m.gainDb]);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  function muda(p: Partial<MicSettings>, ja = true) {
    const vai = () => { ultima.current = performance.now(); cmd("mic.set", { id: m.id, mic: { ...ajusteDe(m), ...p } }); };
    window.clearTimeout(espera.current);
    if (ja || performance.now() - ultima.current > 120) vai();
    else espera.current = window.setTimeout(vai, 120);
  }
  return {
    ganho, muda,
    fader: {
      min: -12, max: 12, step: 0.5, value: [ganho],
      onValueChange: ([v]: number[]) => { arrasta.current = true; setGanho(v); muda({ gainDb: v }, false); },
      onValueCommit: ([v]: number[]) => { arrasta.current = false; muda({ gainDb: v }); },
    },
  };
}

/** A carga em barrinhas e em número. */
export const Bateria = ({ pct, carga, so }: { pct: number; carga?: boolean; /** só o número ao lado do ícone, onde não há espaço */ so?: boolean }) => (
  <span className="bc-bateria" data-tom={pct <= 20 && !carga ? "atencao" : undefined}>
    {so || carga ? <Ic n={carga ? "bateria-carga" : pct <= 35 ? "bateria-baixa" : "bateria"} tam="p" /> : null}
    {so ? null : <Barrinhas v={pct} ate={100} casas={10} zonas={carga ? undefined : [[20, "atencao"], [10, "erro"]]} inverso />}
    <span>{pct}%</span>
  </span>
);

/* Uma entrada de som: quem é, a carga, o pico, a onda dos últimos segundos e o ganho. */
function Entrada({ m }: { m: MicState }) {
  const { ganho, muda, fader } = useMicrofone(m), fora = !m.available;
  if (fora) return <div className="bc-entrada" data-no={m.id} data-fora="" role="group" aria-label={m.label}><header><b>{m.label}</b><span className="n-tit">Fora{m.note ? <Info sobre={m.label}>{m.note}</Info> : null}</span></header></div>;
  return (
    <div className="bc-entrada" data-no={m.id} data-no-y=".52" data-mudo={m.muted || undefined} role="group" aria-label={m.label}>
      <header><b>{m.label}</b>{m.battery != null ? <Bateria pct={m.battery} /> : null}<Nivel id={m.id} mudo={m.muted} /></header>
      <Onda id={m.id} mudo={m.muted} />
      <div className="bc-ganho">
        <Botao tipo="ghost" mini aria-pressed={m.muted} aria-label={m.muted ? `Ligar ${m.label}` : `Deixar ${m.label} mudo`} onClick={() => { toque(12); muda({ muted: !m.muted }); }}><Ic n={m.muted ? "microfone-fora" : "microfone"} /></Botao>
        <span onDoubleClick={() => muda({ gainDb: 0 })}><Ajuste {...fader} className="traco" aria-label={`Ganho de ${m.label}`} /></span>
        <output>{db(ganho)}</output>
      </div>
    </div>
  );
}

/** As entradas de som, uma embaixo da outra. */
export function Canais() {
  const a = useEngine((s) => s.audio, null as AudioState | null);
  if (!a) return <Esqueleto linhas={4} />;
  return (
    <>
      {a.error ? <Nota tom="erro">{a.error}</Nota> : a.larkNeedsPermission ? <Nota tom="atencao">Toque em Permitir na tela do celular para usar o receptor do Lark.</Nota> : null}
      {!a.mics.length ? <Vazio titulo="Nenhum microfone" texto="Ligue o receptor do Lark no celular." /> : <div className="bc-entradas">{a.mics.map((m) => <Entrada key={m.id} m={m} />)}</div>}
    </>
  );
}

/** O som que sai, nos dois canais, com a escala em dB. */
export function Saida() {
  const a = useEngine((s) => s.audio, null as AudioState | null);
  if (!a) return null;
  const mudo = a.masterMuted || a.coverMuted;
  return (
    <section className="bc-painel bc-saida" data-no="saida" data-mudo={mudo || undefined} aria-label="Som que sai">
      <Botao tipo="ghost" aria-pressed={a.masterMuted} aria-label={a.masterMuted ? "Ligar o som" : "Silenciar tudo"} onClick={() => { toque(15); cmd("audio.mute", { on: !a.masterMuted }); }}><Ic n={a.masterMuted ? "som-fora" : "som"} /></Botao>
      <div>
        <Medidor id="saida0" mudo={mudo} /><Medidor id="saida1" mudo={mudo} />
        <p className="bc-escala" aria-hidden="true">{[-60, -48, -36, -24, -18, -12, -6, 0].map((d) => <span key={d} style={{ left: `${((d + 60) / 60) * 100}%` }}>{String(d).replace("-", "−")}</span>)}</p>
      </div>
      <Nivel id="saida0" mudo={mudo} />
    </section>
  );
}

/** Ouvir no fone o que os microfones captam. */
export function Ouvir() {
  const [on, setOn] = useState(escuta.on);
  return (
    <span className="n-tit">
      <Botao tipo="ghost" mini aria-pressed={on} onClick={() => { if (escuta.on) escuta.stop(); else escuta.start(); setOn(escuta.on); }}><Ic n="fone" />{on ? "Ouvindo" : "Ouvir"}</Botao>
      <Info sobre="ouvir">Use fone: no alto-falante o som volta para os microfones.</Info>
    </span>
  );
}

export function useDicas(): Dica[] | null {
  const { state, stats } = useLink();
  return state && Object.keys(stats).length ? dicas(state.audio, stats) : null;
}

/** O que fazer com o som. Na mesa, só a primeira; em Preparar, todas. */
export function Dicas({ todas, onMais }: { todas?: boolean; onMais?: () => void }) {
  const porTela = useEngine((s) => s.audio.coverMuted, false);
  const l = useDicas(), vis = todas ? l : l?.slice(0, 1);
  if (porTela && !todas) return <p className="bc-dica" role="status"><Ic n="som-fora" /><span><b>Som mudo enquanto a tela está no ar</b></span></p>;
  if (!vis?.length) return <p className="bc-dica vazia" role="status">{l ? "Som em bom nível" : "Medindo o som"}</p>;
  return (
    <div role="status" className="bc-dicas">
      {vis.map((d) => (
        <div key={d.id} className="bc-dica" data-tom={d.tom}>
          <Ic n={d.tom === "atencao" ? "alerta" : "ideia"} />
          <span><b>{d.titulo}</b>{todas ? <small>{d.texto}</small> : null}</span>
          {d.acao ? <Botao tipo="ghost" mini onClick={d.acao.fazer}>{d.acao.rotulo}</Botao> : !todas ? <Info sobre={d.titulo}>{d.texto}</Info> : null}
        </div>
      ))}
      {!todas && l && l.length > 1 ? (onMais ? <button type="button" className="btn mini" onClick={onMais}>mais {l.length - 1}</button> : <small className="bc-dica-mais">e mais {l.length - 1}</small>) : null}
    </div>
  );
}
