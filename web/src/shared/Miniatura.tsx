import { useState } from "react";
import { api } from "@/lib/api";
import { Ic } from "@/nro/icones";

/** Uma imagem da API: carregando, pronta ou sem miniatura. */
export function Miniatura({ src }: { src: string }) {
  const [st, setSt] = useState<"vem" | "ok" | "falta">("vem");
  return (
    <span className="bc-mini" data-st={st}>
      {st === "falta" ? <Ic n="imagem" /> : <img src={src} alt="" width="320" height="180" loading="lazy" decoding="async" draggable={false} onLoad={() => setSt("ok")} onError={() => setSt("falta")} />}
    </span>
  );
}

/** A tela como vai ao ar, desenhada pelo celular. v muda quando o texto ou o fundo muda. */
export const MiniTela = (p: { kind: string; w?: number; lang?: string; bg?: string; content?: string; title?: string; subtitle?: string; v?: string }) => <Miniatura src={api("/api/cover.jpg", { w: 320, ...p })} />;
