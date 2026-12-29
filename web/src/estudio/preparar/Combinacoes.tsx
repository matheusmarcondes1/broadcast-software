import { useEffect, useState, type FormEvent } from "react";
import { cmd, useEngine } from "@/lib/link";
import type { Conteudo, CoverSettings, CustomCover } from "@/lib/types";
import { Botao, BotaoIcone, Campo, Janela, Secao, Vazio } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { MiniTela } from "@/shared/Miniatura";
import { GradeFundos, versaoDas } from "@/shared/Telas";
import { Linha, LinhaChave, Opcoes } from "@/ui/controles";
import { aviso, perguntar } from "@/ui/recado";

const CONTEUDO: { k: Conteudo; rotulo: string }[] = [{ k: "logo", rotulo: "Logo" }, { k: "texto", rotulo: "Texto" }, { k: "logo+texto", rotulo: "Logo e texto" }, { k: "nada", rotulo: "Nada" }];
const nova = (n: number): CustomCover => ({ id: `mix-${Date.now().toString(36)}`, name: `Tela ${n}`, background: "linha-verde", content: "logo+texto", title: "", subtitle: "", mute: true });

/** As telas que o estúdio monta: um fundo com a logo, um texto, os dois ou nada por cima. */
export function Combinacoes({ c }: { c: CoverSettings }) {
  const noAr = useEngine((s) => s.cover?.kind ?? null, null), [aberta, setAberta] = useState<CustomCover | null>(null);
  async function excluir(m: CustomCover) {
    if (noAr === m.id) { aviso("Tire a combinação do ar antes de excluir", "erro"); return; }
    if (await perguntar(`Excluir ${m.name}?`, "Ela sai da mesa e do controle.", { sim: "Excluir combinação", perigo: true })) cmd("cover.remove", { id: m.id });
  }
  return (
    <Secao titulo="Combinações" info="Aparecem com as outras telas, na mesa e no controle." acoes={<Botao tipo="ghost" mini onClick={() => setAberta(nova(c.custom.length + 1))}><Ic n="mais" />Nova combinação</Botao>}>
      {c.custom.length ? (
        <div className="bc-fundos">
          {c.custom.map((m) => (
            <div key={m.id}>
              <button type="button" className="bc-tela" aria-label={`Editar ${m.name}`} onClick={() => setAberta(m)}><MiniTela kind={m.id} v={versaoDas(c)} /><span className="bc-tela-nome">{m.name}</span></button>
              <BotaoIcone n="excluir" p rotulo={`Excluir ${m.name}`} onClick={() => void excluir(m)} />
            </div>
          ))}
        </div>
      ) : <Vazio titulo="Nenhuma combinação" />}
      <Janela aberto={!!aberta} onFechar={() => setAberta(null)} titulo={c.custom.some((m) => m.id === aberta?.id) ? "Editar combinação" : "Nova combinação"} tamanho="larga">
        {aberta ? <Montar key={aberta.id} de={aberta} onFechar={() => setAberta(null)} /> : null}
      </Janela>
    </Secao>
  );
}

function Montar({ de, onFechar }: { de: CustomCover; onFechar: () => void }) {
  const [m, setM] = useState(de), [visto, setVisto] = useState(de), texto = m.content.includes("texto");
  const em = (p: Partial<CustomCover>) => setM({ ...m, ...p });
  /* a prévia é desenhada pelo celular: espera a pessoa parar de digitar */
  useEffect(() => { const t = setTimeout(() => setVisto(m), m.title !== visto.title || m.subtitle !== visto.subtitle ? 300 : 0); return () => clearTimeout(t); }, [m]); // eslint-disable-line react-hooks/exhaustive-deps
  function salvar(e: FormEvent) {
    e.preventDefault();
    if (cmd("cover.save", { cover: { ...m, name: m.name.trim() || de.name } })) onFechar();
  }
  return (
    <form className="bc-mix" onSubmit={salvar}>
      <div>
        <MiniTela kind="mix-previa" w={640} bg={visto.background} content={visto.content} title={visto.title} subtitle={visto.subtitle} />
        <GradeFundos rotulo="Fundo da combinação" atual={m.background} onMudar={(background) => em({ background })} />
      </div>
      <div>
        <Campo rotulo="Nome" htmlFor="mix-n"><input id="mix-n" value={m.name} onChange={(e) => em({ name: e.target.value })} onFocus={(e) => e.target.select()} maxLength={32} /></Campo>
        <Linha titulo="Por cima do fundo" alta><Opcoes rotulo="Por cima do fundo" atual={m.content} onMudar={(content) => em({ content })} itens={CONTEUDO} /></Linha>
        {texto ? <Campo rotulo="Título" htmlFor="mix-t"><input id="mix-t" value={m.title} onChange={(e) => em({ title: e.target.value })} maxLength={60} /></Campo> : null}
        {texto ? <Campo rotulo="Linha de baixo" opcional htmlFor="mix-s"><input id="mix-s" value={m.subtitle} onChange={(e) => em({ subtitle: e.target.value })} maxLength={90} /></Campo> : null}
        <LinhaChave titulo="Som mudo" info="Enquanto a combinação está no ar." ligada={m.mute} onMudar={(mute) => em({ mute })} />
        <div className="n-acoes"><Botao type="button" onClick={onFechar}>Cancelar</Botao><Botao type="submit" tipo="solid">Salvar combinação</Botao></div>
      </div>
    </form>
  );
}
