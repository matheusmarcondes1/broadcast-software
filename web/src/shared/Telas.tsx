import { cmd, useEngine } from "@/lib/link";
import { toque } from "@/lib/tela";
import type { Background, CoverSettings } from "@/lib/types";
import { BotaoIcone, Esqueleto } from "@/nro/blocos";
import { Chave } from "@/ui/controles";
import { MiniTela } from "./Miniatura";
import { TELAS } from "./listaDeTelas";

/** Muda quando algo que aparece nas miniaturas muda: elas são pedidas de novo. */
export const versaoDas = (c: CoverSettings) => { let h = 7; for (const x of JSON.stringify([c.background, c.texts, c.uploaded.length])) h = (h * 31 + x.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

/** As nove telas. Um toque põe no ar; outro, na que está no ar, tira. */
export function Telas({ vinheta, className }: { vinheta: boolean; className: string }) {
  const covers = useEngine((s) => s.covers, null as CoverSettings | null);
  const noAr = useEngine((s) => s.cover?.kind ?? null, null);
  if (!covers) return <Esqueleto linhas={2} />;
  const v = versaoDas(covers);
  return (
    <div className={className}>
      {TELAS.map((t) => {
        const on = noAr === t.kind;
        return (
          <button key={t.kind} type="button" className="bc-tela" aria-pressed={on} title={t.text} onClick={() => { toque(12); cmd(on ? "cover.hide" : "cover.show", { kind: t.kind, sting: vinheta }); }}>
            <MiniTela kind={t.kind} lang={covers.lang} v={v} />
            <span className="bc-tela-nome">{t.label}</span>
            {on ? <span className="bc-no-ar">No ar</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** Entrar e sair das telas com a vinheta da marca. */
export const Vinheta = ({ ligada, onMudar }: { ligada: boolean; onMudar: (v: boolean) => void }) => (
  <label className="bc-vinheta"><Chave ligada={ligada} onMudar={onMudar} />Com vinheta</label>
);

/** O fundo do texto livre, da abertura e de só o fundo. */
export function Fundos({ onApagar }: { onApagar?: (b: Background) => void }) {
  const covers = useEngine((s) => s.covers, null as CoverSettings | null);
  const lista = useEngine((s) => s.backgrounds, [] as Background[]);
  if (!covers) return <Esqueleto linhas={2} />;
  return (
    <div className="bc-fundos" role="group" aria-label="Fundo das telas">
      {lista.map((b) => (
        <div key={b.id}>
          <button type="button" className="bc-tela" data-escolha="" aria-pressed={covers.background === b.id} onClick={() => { toque(10); cmd("covers.set", { covers: { ...covers, background: b.id } }); }}>
            <MiniTela kind="fundo" bg={b.id} v={String(covers.uploaded.length)} /><span className="bc-tela-nome">{b.name}</span>
          </button>
          {onApagar && b.kind === "imagem" ? <BotaoIcone n="excluir" p rotulo={`Excluir ${b.name}`} onClick={() => onApagar(b)} /> : null}
        </div>
      ))}
    </div>
  );
}
