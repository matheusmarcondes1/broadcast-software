import { useState, type FormEvent, type ReactNode } from "react";
import { cmd, useEngine } from "@/lib/link";
import { useRetratos } from "@/lib/retratos";
import { toque } from "@/lib/tela";
import type { Move, Scene } from "@/lib/types";
import { Botao, Campo, Janela } from "@/nro/blocos";
import { Ic } from "@/nro/icones";

/** Para onde a cena aponta, enquanto ela ainda não tem imagem: o ponto é o gimbal, o quadro é o zoom. */
export function DesenhoCena({ s }: { s: Scene }) {
  const x = 80 + Math.max(-1, Math.min(1, s.yaw / 90)) * 56, y = 45 - Math.max(-1, Math.min(1, s.pitch / 45)) * 30;
  const l = 84 / s.zoom, a = 47 / s.zoom;
  return (
    <svg className="bc-desenho" viewBox="0 0 160 90" aria-hidden="true">
      <path d="M80 0V90M0 45H160" /><rect x={x - l / 2} y={y - a / 2} width={l} height={a} rx="2" /><circle cx={x} cy={y} r="3" />
    </svg>
  );
}

/** Um toque leva a câmera até a cena. data-cena é o que os números de 1 a 9 procuram. */
function Cartao({ s, n, img, noAr, indo }: { s: Scene; n?: number; img?: string; noAr: boolean; indo: boolean }) {
  return (
    <button type="button" className="bc-cena" data-cena={s.id} aria-pressed={noAr} onClick={() => { toque(12); cmd("scene.go", { id: s.id }); }}>
      {img ? <img src={img} alt="" draggable={false} /> : <DesenhoCena s={s} />}
      {n && n < 10 ? <kbd aria-hidden="true">{n}</kbd> : null}
      <span className="bc-cena-nome">{s.name}</span>
      {noAr ? <span className="bc-no-ar">{indo ? "Indo" : "No ar"}</span> : null}
    </button>
  );
}

/** As cenas com a última imagem de cada uma, os movimentos e o cartão que guarda a posição de agora. */
export function Cenas({ teclas, className }: { /** a mesa: os números do teclado, e guardar fica no cabeçalho */ teclas?: boolean; className: string }) {
  const cenas = useEngine((s) => s.scenes, [] as Scene[]);
  const ativa = useEngine((s) => s.activeScene, null);
  const indo = useEngine((s) => s.view.moving || s.gimbal.moving, false);
  const movs = useEngine((s) => s.moves, [] as Move[]);
  const rodando = useEngine((s) => s.gimbal.runningMove ?? null, null);
  const img = useRetratos();
  return (
    <div className={className}>
      {cenas.map((s, i) => <Cartao key={s.id} s={s} n={teclas ? i + 1 : undefined} img={img(s)} noAr={s.id === ativa} indo={indo} />)}
      {movs.map((m) => {
        const on = rodando === m.id;
        return (
          <button key={m.id} type="button" className="bc-mov" aria-pressed={on} onClick={() => { toque(12); cmd(on ? "move.stop" : "move.run", { id: m.id }); }}>
            <Ic n={on ? "parar" : "reproduzir"} /><span>{m.name}</span><small>{on ? "Parar" : `${m.steps.length} posições${m.loop ? ", repete" : ""}`}</small>
          </button>
        );
      })}
      {teclas && cenas.length ? null : <Guardar cartao />}
    </div>
  );
}

/** Guardar para onde a câmera aponta agora como uma cena nova. */
export function Guardar({ cartao }: { cartao?: boolean }) {
  const n = useEngine((s) => s.scenes.length, 0), [nova, setNova] = useState(false);
  return (
    <>
      <button type="button" className={cartao ? "bc-nova" : "btn mini"} onClick={() => setNova(true)}><Ic n="mais" /><span>Guardar posição</span></button>
      <NovaCena aberta={nova} n={n + 1} onFechar={() => setNova(false)} />
    </>
  );
}

export function NovaCena({ aberta, n, onFechar, onFeita }: { aberta: boolean; n: number; onFechar: () => void; onFeita?: (id: string) => void }) {
  return <Janela aberto={aberta} onFechar={onFechar} titulo="Nova cena" tamanho="pequena"><FormNova n={n} onFechar={onFechar} onFeita={onFeita} /></Janela>;
}
function FormNova({ n, onFechar, onFeita }: { n: number; onFechar: () => void; onFeita?: (id: string) => void }) {
  const [nome, setNome] = useState(`Cena ${n}`);
  function guardar(e: FormEvent) {
    e.preventDefault();
    const id = `cena-${Date.now().toString(36)}`;
    if (!cmd("scene.save", { id, name: nome.trim() || `Cena ${n}` })) return;
    onFeita?.(id); onFechar();
  }
  return (
    <form className="bc-nova" onSubmit={guardar}>
      <Campo rotulo="Nome" htmlFor="nova-cena" info="Guarda para onde a câmera aponta agora e o zoom."><input id="nova-cena" value={nome} onChange={(e) => setNome(e.target.value)} onFocus={(e) => e.target.select()} maxLength={32} /></Campo>
      <div className="n-acoes"><Botao type="button" onClick={onFechar}>Cancelar</Botao><Botao type="submit" tipo="solid">Guardar cena</Botao></div>
    </form>
  );
}

/** O cabeçalho de uma faixa da mesa. */
export const Faixa = ({ titulo, acoes, children }: { titulo: string; acoes?: ReactNode; children: ReactNode }) => (
  <section className="bc-painel" aria-label={titulo}><header className="bc-painel-topo"><h2>{titulo}</h2>{acoes}</header>{children}</section>
);
