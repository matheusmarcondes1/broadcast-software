import { useEffect, useState } from "react";
import { api, apiFetch } from "@/lib/api";
import { tamanho, tempo } from "@/lib/format";
import { useEngine } from "@/lib/link";
import type { MediaItem } from "@/lib/types";
import { Erro, Recorte, Vazio } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { Miniatura } from "@/shared/Miniatura";

/** O que está na galeria do celular, para baixar neste computador. */
export function Gravacoes() {
  const [lista, setLista] = useState<MediaItem[] | null>(null), [erro, setErro] = useState(false), [vez, setVez] = useState(0);
  const [que, setQue] = useState<"tudo" | "video" | "foto">("tudo");
  const fotos = useEngine((s) => s.photos.count, 0), ultima = useEngine((s) => s.record.last ?? null, null), livres = useEngine((s) => s.device.freeBytes, 0);
  useEffect(() => {
    let vivo = true;
    apiFetch("/api/gallery").then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((j: MediaItem[]) => { if (vivo) { setLista(j.sort((a, b) => b.dateMs - a.dateMs)); setErro(false); } }).catch(() => vivo && setErro(true));
    return () => { vivo = false; };
  }, [fotos, ultima, vez]);
  const vis = lista?.filter((m) => que === "tudo" || m.kind === que);
  return (
    <main className="bc-gravacoes">
      <header className="n-cab"><div className="n-cab-linha"><h1>Gravações</h1><div className="n-cab-acoes"><Recorte rotulo="Mostrar" atual={que} onMudar={setQue} itens={[{ k: "tudo", rotulo: "Tudo" }, { k: "video", rotulo: "Vídeos" }, { k: "foto", rotulo: "Fotos" }]} /></div></div>{livres ? <div className="n-cab-meta">{tamanho(livres)} livres no celular</div> : null}</header>
      {erro ? <Erro erro="O celular não respondeu." tentar={() => setVez((x) => x + 1)} /> : !vis ? <div className="bc-grade-midia" aria-busy="true" aria-label="Carregando">{Array.from({ length: 8 }, (_, i) => <span key={i} className="bc-mini" data-st="vem" />)}</div>
        : !vis.length ? <Vazio solto titulo={que === "foto" ? "Nenhuma foto" : que === "video" ? "Nenhum vídeo" : "Nada gravado ainda"} texto="O que for gravado vai para a galeria do celular e aparece aqui." /> : (
          <ul className="bc-grade-midia">
            {vis.map((m) => (
              <li key={`${m.kind}${m.id}`}>
                <Miniatura src={api(`/api/gallery/${m.kind}/${m.id}/thumb.jpg`)} />
                {m.durationMs ? <span className="bc-dura">{tempo(m.durationMs / 1000)}</span> : null}
                <div><span><b>{new Date(m.dateMs).toLocaleString("pt-BR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</b><small title={m.name}>{m.kind === "foto" ? "Foto" : "Vídeo"}, {tamanho(m.bytes)}</small></span>
                  <a className="n-bic" href={api(`/api/gallery/${m.kind}/${m.id}`)} download={m.name} aria-label={`Baixar ${m.name}`} data-dica="Baixar"><Ic n="baixar" /></a></div>
              </li>
            ))}
          </ul>
        )}
    </main>
  );
}
