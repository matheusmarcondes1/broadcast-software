import { perfilDe } from "@/lib/dicas";
import { db } from "@/lib/format";
import { cmd, useEngine, useLink } from "@/lib/link";
import type { AudioState, LarkProfile, MicState } from "@/lib/types";
import { Botao, Esqueleto, Info, Secao, type Zona } from "@/nro/blocos";
import { Bateria, Dicas, Ouvir, useMicrofone } from "@/shared/Canais";
import { Medida } from "@/shared/Bloco";
import { Medidor, Onda } from "@/shared/Medidor";
import { Chave, Linha, LinhaAjuste, Opcoes } from "@/ui/controles";

export function Audio() {
  const a = useEngine((s) => s.audio, null as AudioState | null);
  if (!a) return <Esqueleto linhas={8} />;
  return (
    <>
      <Secao titulo="Sugestões" acoes={<Ouvir />}><Dicas todas /></Secao>
      <Secao titulo="Microfones"><div className="bc-mics">{a.mics.map((m) => <Microfone key={m.id} m={m} />)}</div></Secao>
      {a.lark ? (
        <Secao titulo="Receptor do Lark" acoes={<span className="bc-em-linha"><Botao mini onClick={() => cmd("lark.identify", { on: true })}>Piscar os transmissores</Botao><Botao mini onClick={() => cmd("lark.refresh")}>Ler de novo</Botao></span>}>
          <PerfilLark p={perfilDe(a)} onMudar={(profile) => cmd("lark.profile", { profile })} />
        </Secao>
      ) : null}
    </>
  );
}

function Microfone({ m }: { m: MicState }) {
  const { ganho, muda, fader } = useMicrofone(m), fora = !m.available, e = useLink().stats[m.id];
  const nivel = (nome: string, v: number, zonas?: Zona[]) => <Medida nome={nome} valor={`${Math.round(v)} dB`.replace("-", "−")} v={v} de={-60} ate={0} casas={30} zonas={zonas} tom={nome === "Ruído" ? "tinta-3" : undefined} />;
  return (
    <div className="bc-mic" data-fora={fora || undefined} role="group" aria-label={m.label}>
      <div className="bc-mic-topo"><b>{m.label}</b>{fora ? <span className="n-tit">Fora{m.note ? <Info sobre={m.label}>{m.note}</Info> : null}</span> : m.battery != null ? <Bateria pct={m.battery} /> : null}</div>
      <Onda id={m.id} mudo={m.muted || fora} />
      <Medidor id={m.id} mudo={m.muted || fora} />
      {!fora && e?.active ? <div className="bc-mic-retrato">{nivel("Ruído", e.floorDb)}{nivel("Fala", e.speechDb)}{nivel("Pico", e.peakDb, [[-6, "atencao"], [-3, "erro"]])}</div> : null}
      <LinhaAjuste titulo="Ganho" valor={db(ganho)} disabled={fora} {...fader} aria-label={`Ganho de ${m.label}`} />
      <div className="bc-mic-filtros">
        <span className="n-tit"><Chave ligada={m.highPass} disabled={fora} onMudar={(highPass) => muda({ highPass })} aria-label={`Cortar graves de ${m.label}`} />Cortar graves<Info sobre="cortar graves">Tira vento, ar-condicionado e batida na mesa.</Info></span>
        <span className="n-tit"><Chave ligada={m.gate} disabled={fora} onMudar={(gate) => muda({ gate })} aria-label={`Porta de ruído de ${m.label}`} />Porta de ruído<Info sobre="porta de ruído">Fecha o microfone quando ninguém fala.</Info></span>
      </div>
    </div>
  );
}

/** Os ajustes que ficam no receptor. O mesmo bloco serve ao Lark ligado no computador. */
export function PerfilLark({ p, onMudar }: { p: LarkProfile; onMudar: (p: LarkProfile) => void }) {
  return (
    <>
      <Linha titulo="Ganho"><Opcoes rotulo="Ganho do Lark" atual={String(p.gain)} onMudar={(v) => onMudar({ ...p, gain: Number(v) })} itens={["1", "2", "3", "4", "5", "6"].map((k) => ({ k, rotulo: k }))} /></Linha>
      <Linha titulo="Redução de ruído"><Opcoes rotulo="Redução de ruído do Lark" atual={String(p.noise)} onMudar={(v) => onMudar({ ...p, noise: Number(v) })} itens={[{ k: "-1", rotulo: "Sem" }, { k: "0", rotulo: "Baixa" }, { k: "1", rotulo: "Média" }, { k: "2", rotulo: "Alta" }]} /></Linha>
      <Linha titulo="Equalização"><Opcoes rotulo="Equalização do Lark" atual={String(p.eq)} onMudar={(v) => onMudar({ ...p, eq: Number(v) })} itens={[{ k: "1", rotulo: "Equilibrada" }, { k: "2", rotulo: "Grave" }, { k: "3", rotulo: "Brilhante" }]} /></Linha>
    </>
  );
}
