import { useState } from "react";
import { api } from "@/lib/api";
import { useEngine } from "@/lib/link";
import type { LowerThird } from "@/lib/types";
import { Secao } from "@/nro/blocos";
import { ESTILO, EstiloTarja, ListaTarjas, NovaTarja, PreviaTarja } from "@/shared/Tarja";

export function Tarjas() {
  const lista = useEngine((s) => s.lowerThirds, [] as LowerThird[]), noAr = useEngine((s) => s.lowerThird, null as LowerThird | null), estilo = useEngine((s) => s.lowerThirdStyle, ESTILO);
  const [vendo, setVendo] = useState<LowerThird | null>(null), [fundo] = useState(() => api("/api/program.jpg", { t: Date.now() }));
  const t = vendo?.name ? vendo : noAr ?? lista[0] ?? { name: "", role: "" };
  return (
    <div className="bc-dupla">
      <Secao titulo="Nomes"><ListaTarjas onApagar onVer={setVendo} vendo={t} /><NovaTarja onDigitar={setVendo} /></Secao>
      <Secao titulo="Prévia"><PreviaTarja nome={t.name} cargo={t.role} estilo={estilo} fundo={fundo} /><EstiloTarja /></Secao>
    </div>
  );
}
