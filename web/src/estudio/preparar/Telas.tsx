import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";
import { cmd, useEngine } from "@/lib/link";
import type { CoverSettings, CoverText } from "@/lib/types";
import { Botao, Campo, Esqueleto, Secao } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { MiniTela } from "@/shared/Miniatura";
import { Fundos, versaoDas } from "@/shared/Telas";
import { Linha, LinhaChave, Opcoes } from "@/ui/controles";
import { aviso, perguntar } from "@/ui/recado";
import { Combinacoes } from "./Combinacoes";

export function Telas() {
  const c = useEngine((s) => s.covers, null as CoverSettings | null);
  if (!c) return <Esqueleto linhas={8} />;
  return (
    <>
      <div className="bc-dupla">
        <Textos kind="abertura" titulo="Abertura" c={c} />
        <Textos kind="texto" titulo="Texto livre" c={c} />
      </div>
      <Combinacoes c={c} />
      <Secao titulo="Fundo" info="A linha vale para todas as telas. Os outros fundos, para a abertura, o texto livre e só o fundo." acoes={<Enviar />}>
        <Fundos onApagar={async (b) => { if (await perguntar(`Excluir ${b.name}?`, "A imagem sai do celular.", { sim: "Excluir imagem", perigo: true })) cmd("background.remove", { id: b.id }); }} />
      </Secao>
      <Secao titulo="Em todas as telas">
        <Linha titulo="Idioma das telas de espera"><Opcoes rotulo="Idioma das telas de espera" atual={c.lang === "en" ? "en" : "pt"} onMudar={(lang) => cmd("covers.set", { covers: { ...c, lang } })} itens={[{ k: "pt", rotulo: "Português" }, { k: "en", rotulo: "Inglês" }]} /></Linha>
        <LinhaChave titulo="Logo no canto" info="A marca pequena por cima da câmera." ligada={c.logoBug} onMudar={(on) => cmd("logo.bug", { on })} />
        <Linha titulo="Vinheta"><Botao tipo="ghost" mini onClick={() => cmd("sting.play")}><Ic n="reproduzir" />Tocar agora</Botao></Linha>
      </Secao>
    </>
  );
}

function Textos({ kind, titulo, c }: { kind: "abertura" | "texto"; titulo: string; c: CoverSettings }) {
  const de: CoverText = c.texts[kind] ?? { title: "", subtitle: "", extra: "" };
  const [t, setT] = useState(de), mexeu = useRef(false);
  const mudou = t.title !== de.title || t.subtitle !== de.subtitle || t.extra !== de.extra;
  useEffect(() => { if (!mexeu.current) setT(de); }, [de.title, de.subtitle, de.extra]); // eslint-disable-line react-hooks/exhaustive-deps
  const em = (k: keyof CoverText) => (e: ChangeEvent<HTMLInputElement>) => { mexeu.current = true; setT({ ...t, [k]: e.target.value }); };
  function salvar(e: FormEvent) { e.preventDefault(); mexeu.current = false; cmd("covers.set", { covers: { ...c, texts: { ...c.texts, [kind]: t } } }); }
  return (
    <Secao titulo={titulo}>
      <form className="bc-textos" onSubmit={salvar}>
        <MiniTela kind={kind} v={versaoDas(c)} />
        <Campo rotulo="Título" htmlFor={`${kind}-t`}><input id={`${kind}-t`} value={t.title} onChange={em("title")} maxLength={60} /></Campo>
        <Campo rotulo="Linha de baixo" htmlFor={`${kind}-s`}><input id={`${kind}-s`} value={t.subtitle} onChange={em("subtitle")} maxLength={90} /></Campo>
        {kind === "abertura" ? <Campo rotulo="Data ou local" opcional htmlFor={`${kind}-e`}><input id={`${kind}-e`} value={t.extra} onChange={em("extra")} maxLength={40} /></Campo> : null}
        <div className="n-acoes"><Botao type="submit" tipo={mudou ? "solid" : "ghost"} disabled={!mudou}>Salvar texto</Botao></div>
      </form>
    </Secao>
  );
}

function Enviar() {
  const campo = useRef<HTMLInputElement>(null), [indo, setIndo] = useState(false);
  async function envia(f: File) {
    if (f.size > 25 * 1024 * 1024) { aviso("A imagem passa de 25 MB", "erro"); return; }
    setIndo(true);
    try {
      const r = await apiFetch(`/api/background?name=${encodeURIComponent(f.name.replace(/\.[^.]+$/, ""))}`, { method: "POST", body: f });
      const j = await r.json().catch(() => ({}));
      if (r.ok) aviso("Imagem enviada", "ok"); else aviso(j.erro ?? "A imagem não foi enviada", "erro");
    } catch { aviso("O celular não respondeu", "erro"); }
    setIndo(false);
  }
  return (
    <>
      <input ref={campo} type="file" accept="image/jpeg,image/png" className="sr" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; if (f) void envia(f); e.target.value = ""; }} />
      <Botao tipo="ghost" mini ocupado={indo} onClick={() => campo.current?.click()}><Ic n="enviar" />Enviar imagem</Botao>
    </>
  );
}
