import { useId, useState, type PointerEvent } from "react";
import { hora } from "@/lib/format";
import { Barrinhas } from "@/nro/blocos";

/*
 * Uma medida ao longo do tempo, um traço por período. O que ainda não
 * aconteceu fica mais claro. Passar o dedo ou o mouse mostra a hora e o
 * valor; a tabela diz o mesmo a quem não vê o desenho.
 */
export interface Pt { t: number; v: number }
export interface Limite { v: number; nome: string; tom: "atencao" | "erro" }

export function Historico({ pontos, previsao = [], de, ate, limites = [], tom, rotulo, fmt, casas = 60, alto = 72 }: {
  pontos: Pt[]; previsao?: Pt[]; de: number; ate: number; limites?: Limite[]; tom?: string; rotulo: string; fmt: (v: number) => string; casas?: number; alto?: number;
}) {
  const id = useId(), [alvo, setAlvo] = useState<number | null>(null);
  if (pontos.length < 2) return <p className="bc-historico vazio">Juntando medidas</p>;
  const todos = [...pontos, ...previsao], t0 = todos[0].t, t1 = Math.max(todos.at(-1)!.t, t0 + 60), agora = pontos.at(-1)!.t;
  /* do mesmo tamanho no tempo: cada traço é a média do seu trecho, e um trecho sem medida fica vazio */
  const passo = (t1 - t0) / casas, soma = Array.from({ length: casas }, () => [0, 0]);
  for (const p of todos) { const c = soma[Math.min(casas - 1, Math.floor((p.t - t0) / passo))]; c[0] += p.v; c[1]++; }
  const dados = soma.map(([s, n]) => (n ? s / n : null)), previsto = previsao.length ? Math.ceil((agora - t0) / passo) : undefined;
  const passa = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAlvo(Math.max(0, Math.min(casas - 1, Math.round(((e.clientX - r.left) / r.width) * (casas - 1))))); };
  const v = alvo === null ? null : dados[alvo], em = (i: number) => hora((t0 + (i + 0.5) * passo) * 1000);
  return (
    <figure className="bc-historico" aria-labelledby={id}>
      <div className="bc-historico-area" onPointerDown={passa} onPointerMove={passa} onPointerLeave={() => setAlvo(null)}>
        <Barrinhas forma="historico" dados={dados} de={de} ate={ate} casas={casas} previsto={previsto} tom={tom} alto={alto} alvo={alvo ?? undefined}
          limites={limites.map((l) => [l.v, l.tom])} zonas={limites.map((l) => [l.v, l.tom])} />
        {limites.map((l) => <span key={l.nome} className="bc-limite" data-tom={l.tom} style={{ bottom: `${((l.v - de) / (ate - de)) * 100}%` }}>{l.nome}</span>)}
        {alvo !== null && v != null ? <output style={{ left: `${(alvo / (casas - 1)) * 100}%` }}><b>{fmt(v)}</b>{em(alvo)}{previsto !== undefined && alvo >= previsto ? ", previsão" : ""}</output> : null}
      </div>
      <div className="bc-historico-x" aria-hidden="true"><span>{hora(t0 * 1000)}</span>{previsto !== undefined ? <span className="agora" style={{ left: `${((agora - t0) / (t1 - t0)) * 100}%` }}>agora</span> : null}<span>{previsto !== undefined ? hora(t1 * 1000) : "agora"}</span></div>
      <table className="sr">
        <caption id={id}>{rotulo}</caption>
        <thead><tr><th>Hora</th><th>Valor</th></tr></thead>
        <tbody>{pontos.filter((_, i) => i % 10 === 0).map((p) => <tr key={p.t}><td>{hora(p.t * 1000)}</td><td>{fmt(p.v)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
