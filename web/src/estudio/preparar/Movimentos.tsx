import { useState } from "react";
import { graus, zoomTx } from "@/lib/format";
import { cmd, useEngine } from "@/lib/link";
import type { Move, MoveStep } from "@/lib/types";
import { Botao, BotaoIcone, Campo, Secao, Vazio } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { LinhaChave } from "@/ui/controles";
import { perguntar } from "@/ui/recado";

type Pos = { yaw: number; pitch: number; zoom: number };
const total = (m: Move) => Math.round(m.steps.reduce((a, s) => a + s.ms + s.holdMs, 0) / 1000);

/** Sequências de posições: a câmera vai sozinha de uma à outra. */
export function Movimentos() {
  const movs = useEngine((s) => s.moves, [] as Move[]), rodando = useEngine((s) => s.gimbal.runningMove ?? null, null);
  const pos = useEngine<Pos>((s) => ({ yaw: Math.round(s.gimbal.yaw), pitch: Math.round(s.gimbal.pitch), zoom: Math.round(s.view.zoom * 10) / 10 }), { yaw: 0, pitch: 0, zoom: 1 });
  const [sel, setSel] = useState<string | null>(movs[0]?.id ?? null), atual = movs.find((m) => m.id === sel) ?? null;
  function novo() {
    const id = `mov-${Date.now().toString(36)}`;
    cmd("moves.set", { moves: [...movs, { id, name: `Movimento ${movs.length + 1}`, loop: false, steps: [{ ...pos, ms: 3000, holdMs: 0 }] }] });
    setSel(id);
  }
  return (
    <div className="bc-dupla">
      <Secao titulo="Movimentos" info="A câmera percorre as posições em ordem, no tempo de cada uma." acoes={<Botao tipo="ghost" mini onClick={novo}><Ic n="mais" />Novo</Botao>}>
        {!movs.length ? <Vazio titulo="Nenhum movimento" texto="Crie um e leve a câmera a cada posição." /> : (
          <ul className="bc-ordem">
            {movs.map((m) => {
              const on = rodando === m.id;
              return (
                <li key={m.id} data-on={sel === m.id || undefined}>
                  <button type="button" className="bc-ordem-tx" aria-pressed={sel === m.id} onClick={() => setSel(m.id)}><span><b>{m.name}</b><small>{m.steps.length} posições, {total(m)} s{m.loop ? ", repete" : ""}</small></span></button>
                  <Botao mini tipo={on ? undefined : "ghost"} className={on ? "no-ar" : undefined} onClick={() => cmd(on ? "move.stop" : "move.run", { id: m.id })}><Ic n={on ? "parar" : "reproduzir"} />{on ? "Parar" : "Rodar"}</Botao>
                </li>
              );
            })}
          </ul>
        )}
      </Secao>
      {atual ? <Editor key={atual.id} m={atual} pos={pos} onSalvar={(m) => cmd("moves.set", { moves: movs.map((k) => (k.id === m.id ? m : k)) })} onExcluir={() => { cmd("moves.set", { moves: movs.filter((k) => k.id !== atual.id) }); setSel(null); }} /> : null}
    </div>
  );
}

function Editor({ m, pos, onSalvar, onExcluir }: { m: Move; pos: Pos; onSalvar: (m: Move) => void; onExcluir: () => void }) {
  const [nome, setNome] = useState(m.name);
  const passo = (i: number, p: Partial<MoveStep>) => onSalvar({ ...m, steps: m.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  return (
    <Secao titulo={m.name} acoes={<BotaoIcone n="excluir" p rotulo="Excluir movimento" onClick={async () => { if (await perguntar(`Excluir ${m.name}?`, "Ele sai também do controle no celular.", { sim: "Excluir movimento", perigo: true })) onExcluir(); }} />}>
      <Campo rotulo="Nome" htmlFor="mov-nome"><input id="mov-nome" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={() => nome.trim() && nome !== m.name && onSalvar({ ...m, name: nome.trim() })} maxLength={32} /></Campo>
      <table className="bc-passos">
        <thead><tr><th scope="col">Posição</th><th scope="col">Chega em</th><th scope="col">Espera</th><th><span className="sr">Excluir</span></th></tr></thead>
        <tbody>
          {m.steps.map((s, i) => (
            <tr key={i}>
              <td><kbd>{i + 1}</kbd>{graus(s.yaw)} e {graus(s.pitch)}, {zoomTx(s.zoom)}</td>
              <td><Tempo ms={s.ms} min={300} rotulo={`Tempo até a posição ${i + 1}, em segundos`} onMudar={(ms) => passo(i, { ms })} /></td>
              <td><Tempo ms={s.holdMs} min={0} rotulo={`Espera na posição ${i + 1}, em segundos`} onMudar={(holdMs) => passo(i, { holdMs })} /></td>
              <td><BotaoIcone n="excluir" p rotulo={`Excluir a posição ${i + 1}`} disabled={m.steps.length === 1} onClick={() => onSalvar({ ...m, steps: m.steps.filter((_, j) => j !== i) })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <LinhaChave titulo="Repetir" ligada={m.loop} onMudar={(loop) => onSalvar({ ...m, loop })} />
      <div className="n-acoes"><Botao tipo="ghost" onClick={() => onSalvar({ ...m, steps: [...m.steps, { ...pos, ms: 3000, holdMs: 0 }] })}><Ic n="alvo" />Acrescentar a posição de agora</Botao></div>
    </Secao>
  );
}

/** Segundos com vírgula: só manda ao celular quando a pessoa termina de escrever. */
function Tempo({ ms, min, rotulo, onMudar }: { ms: number; min: number; rotulo: string; onMudar: (ms: number) => void }) {
  const tx = (v: number) => (v / 1000).toString().replace(".", ",");
  const [v, setV] = useState(tx(ms));
  function sai() { const n = Math.round(Number(v.replace(",", ".")) * 1000), ok = Number.isFinite(n) ? Math.max(min, Math.min(60000, n)) : ms; setV(tx(ok)); if (ok !== ms) onMudar(ok); }
  return <span className="bc-tempo"><input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onBlur={sai} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} aria-label={rotulo} /> s</span>;
}
