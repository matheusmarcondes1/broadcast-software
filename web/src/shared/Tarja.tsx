import { useState, type FormEvent } from "react";
import { cmd, useEngine } from "@/lib/link";
import { toque } from "@/lib/tela";
import type { LowerThird, LowerThirdStyle } from "@/lib/types";
import { Botao, BotaoIcone, Vazio } from "@/nro/blocos";
import { Linha, Opcoes } from "@/ui/controles";
import { Ic } from "@/nro/icones";

/*
 * A tarja aprovada no kit de transmissão: a régua Synapse e duas linhas, sem
 * caixa. É o mesmo desenho que o celular põe no vídeo.
 */
export function PreviaTarja({ nome, cargo, estilo, fundo }: { nome: string; cargo: string; estilo: LowerThirdStyle; fundo?: string }) {
  return (
    <div className="tarja-quadro" aria-label={`Prévia da tarja: ${nome}${cargo ? `, ${cargo}` : ""}`} role="img">
      {fundo ? <img src={fundo} alt="" draggable={false} onError={(e) => { e.currentTarget.hidden = true; }} /> : null}
      <div key={`${nome}|${cargo}|${estilo.estilo}|${estilo.position}`} className="tarja" data-estilo={estilo.estilo} data-pos={estilo.position} data-vivo="">
        <div className="tarja-veu" />
        <div className="tarja-painel">
          <div className="tarja-regua" />
          <div className="tarja-linha"><span className="tarja-nome">{nome || "Nome"}</span></div>
          {cargo ? <div className="tarja-linha"><span className="tarja-titulo">{cargo}</span></div> : null}
        </div>
      </div>
    </div>
  );
}

const igual = (a: LowerThird | null, b: LowerThird) => a?.name === b.name && a?.role === b.role;

/** Os nomes guardados: cada um entra e sai do ar no próprio botão. */
export function ListaTarjas({ onApagar, onVer, vendo }: { onApagar?: boolean; onVer?: (t: LowerThird) => void; vendo?: LowerThird | null }) {
  const lista = useEngine((s) => s.lowerThirds, [] as LowerThird[]);
  const noAr = useEngine((s) => s.lowerThird, null as LowerThird | null);
  if (!lista.length) return <Vazio titulo="Nenhum nome guardado" />;
  return (
    <ul className="bc-nomes">
      {lista.map((t) => {
        const on = igual(noAr, t);
        return (
          <li key={`${t.name}|${t.role}`} data-no-ar={on || undefined} data-vendo={(vendo && igual(vendo, t)) || undefined}>
            {onVer ? <button type="button" className="bc-nome-tx" onClick={() => onVer(t)}><b>{t.name}</b><small>{t.role}</small></button> : <span className="bc-nome-tx"><b>{t.name}</b><small>{t.role}</small></span>}
            <Botao mini tipo={on ? undefined : "ghost"} className={on ? "no-ar" : undefined} aria-pressed={on} aria-label={on ? `Tirar a tarja de ${t.name}` : `Mostrar a tarja de ${t.name}`} onClick={() => { toque(12); if (on) cmd("lt.hide"); else cmd("lt.show", { ...t }); }}>{on ? "Tirar" : "Mostrar"}</Botao>
            {onApagar ? <BotaoIcone n="excluir" p rotulo={`Excluir ${t.name}`} onClick={() => cmd("lts.set", { list: lista.filter((x) => !igual(x, t)) })} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Um nome que não estava na lista: vai ao ar e fica guardado. */
export function NovaTarja({ onDigitar }: { onDigitar?: (t: LowerThird) => void }) {
  const lista = useEngine((s) => s.lowerThirds, [] as LowerThird[]);
  const [t, setT] = useState<LowerThird>({ name: "", role: "" });
  const muda = (p: Partial<LowerThird>) => { const n = { ...t, ...p }; setT(n); onDigitar?.(n); };
  const limpo = { name: t.name.trim(), role: t.role.trim() };
  function guardar() { if (!lista.some((x) => igual(x, limpo))) cmd("lts.set", { list: [...lista, limpo] }); }
  function mostrar(e: FormEvent) {
    e.preventDefault();
    if (!limpo.name || !cmd("lt.show", limpo)) return;
    toque(12); guardar(); setT({ name: "", role: "" });
  }
  return (
    <form className="bc-nova-tarja" onSubmit={mostrar}>
      <input value={t.name} onChange={(e) => muda({ name: e.target.value })} placeholder="Nome" aria-label="Nome na tarja" maxLength={48} enterKeyHint="next" />
      <input value={t.role} onChange={(e) => muda({ role: e.target.value })} placeholder="Cargo" aria-label="Cargo na tarja" maxLength={64} enterKeyHint="done" />
      <Botao disabled={!limpo.name} onClick={() => { guardar(); setT({ name: "", role: "" }); }}>Guardar na lista</Botao>
      <Botao type="submit" tipo="ghost" disabled={!limpo.name}>Mostrar</Botao>
    </form>
  );
}

export const ESTILO: LowerThirdStyle = { estilo: "escuro", position: "esq" };
export function EstiloTarja() {
  const e = useEngine((s) => s.lowerThirdStyle, ESTILO);
  const muda = (p: Partial<LowerThirdStyle>) => cmd("lt.style", { style: { ...e, ...p } });
  return (
    <>
      <Linha titulo="Cor"><Opcoes rotulo="Cor da tarja" atual={e.estilo} onMudar={(estilo) => muda({ estilo })} itens={[{ k: "escuro", rotulo: "Escura" }, { k: "claro", rotulo: "Clara" }]} /></Linha>
      <Linha titulo="Lado"><Opcoes rotulo="Lado da tarja" atual={e.position} onMudar={(position) => muda({ position })} itens={[{ k: "esq", rotulo: "Esquerda" }, { k: "dir", rotulo: "Direita" }]} /></Linha>
    </>
  );
}

/** O que está por cima da câmera, com o botão que tira, em qualquer aba. */
export function PorCima({ vinheta, tela }: { vinheta?: boolean; tela?: string }) {
  const lt = useEngine((s) => s.lowerThird, null as LowerThird | null);
  if (!tela && !lt) return null;
  return (
    <div className="bc-por-cima">
      {tela ? <span><Ic n="claquete" tam="p" /><b>{tela}</b><button type="button" onClick={() => { toque(12); cmd("cover.hide", { sting: !!vinheta }); }}>Tirar<span className="sr"> a tela</span></button></span> : null}
      {lt ? <span><Ic n="tarja" tam="p" /><b>{lt.name}</b><button type="button" onClick={() => { toque(12); cmd("lt.hide"); }}>Tirar<span className="sr"> a tarja</span></button></span> : null}
    </div>
  );
}
