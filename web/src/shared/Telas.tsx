import { cmd, useEngine } from "@/lib/link";
import { toque } from "@/lib/tela";
import type { Background, CoverSettings, CustomCover } from "@/lib/types";
import { BotaoIcone, Esqueleto } from "@/nro/blocos";
import { Chave } from "@/ui/controles";
import { MiniTela } from "./Miniatura";
import { TELAS } from "./listaDeTelas";

/** Muda quando algo que aparece nas miniaturas muda: elas são pedidas de novo. */
export const versaoDas = (c: CoverSettings) => { let h = 7; for (const x of JSON.stringify([c.background, c.texts, c.uploaded.length, c.custom])) h = (h * 31 + x.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

/** As nove telas e as combinações do estúdio. Um toque põe no ar; outro, na que está no ar, tira. */
export function Telas({ vinheta, className }: { vinheta: boolean; className: string }) {
  const covers = useEngine((s) => s.covers, null as CoverSettings | null);
  const noAr = useEngine((s) => s.cover?.kind ?? null, null);
  if (!covers) return <Esqueleto linhas={2} />;
  const v = versaoDas(covers);
  return (
    <div className={className}>
      {[...TELAS, ...covers.custom.map((m: CustomCover) => ({ kind: m.id, label: m.name, text: m.title || undefined }))].map((t) => {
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

/** O fundo das telas que vêm com o app. */
export function Fundos({ onApagar }: { onApagar?: (b: Background) => void }) {
  const covers = useEngine((s) => s.covers, null as CoverSettings | null);
  if (!covers) return <Esqueleto linhas={2} />;
  return <GradeFundos rotulo="Fundo das telas" atual={covers.background} onMudar={(background) => cmd("covers.set", { covers: { ...covers, background } })} onApagar={onApagar} />;
}

/** Os fundos que vêm com o app e as imagens enviadas, para escolher um. */
export function GradeFundos({ rotulo, atual, onMudar, onApagar }: { rotulo: string; atual: string; onMudar: (id: string) => void; onApagar?: (b: Background) => void }) {
  const lista = useEngine((s) => s.backgrounds, [] as Background[]);
  return (
    <div className="bc-fundos" role="group" aria-label={rotulo}>
      {lista.map((b) => (
        <div key={b.id}>
          <button type="button" className="bc-tela" data-escolha="" aria-pressed={atual === b.id} onClick={() => { toque(10); onMudar(b.id); }}>
            <MiniTela kind="fundo" bg={b.id} /><span className="bc-tela-nome">{b.name}</span>
          </button>
          {onApagar && b.kind === "imagem" ? <BotaoIcone n="excluir" p rotulo={`Excluir ${b.name}`} onClick={() => onApagar(b)} /> : null}
        </div>
      ))}
    </div>
  );
}
