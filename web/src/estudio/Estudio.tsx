import { useEffect, useMemo, useState } from "react";
import { gravar, lerJson } from "@/lib/guarda";
import { useAtalhos } from "./atalhos";
import { Gravacoes } from "./Gravacoes";
import { Mesa } from "./Mesa";
import { Preparar, type SecaoK } from "./Preparar";
import { PreviaCtx, type Previa } from "./previa";
import { Topo, type Aba } from "./Topo";

/*
 * O estúdio do computador, em três abas. Mesa: o que se usa durante a
 * transmissão, tudo à vista e sem rolar. Preparar: o que se arruma antes, com
 * o programa sempre ao lado. Gravações: o que já está na galeria do celular.
 */
const K = "nd.previa";

export function Estudio() {
  const [previa, setPrevia] = useState<Previa>(() => lerJson(K, { fps: 10, tam: 960 }));
  const [aba, setAba] = useState<Aba>("mesa");
  const [secao, setSecao] = useState<SecaoK>("cenas");
  useEffect(() => gravar(K, JSON.stringify(previa)), [previa]);
  useAtalhos();
  const ctx = useMemo(() => ({ previa, muda: setPrevia }), [previa]);
  const abrir = (s: SecaoK) => { setSecao(s); setAba("preparar"); };
  return (
    <PreviaCtx value={ctx}>
      <div className="bc-app">
        <Topo aba={aba} onAba={setAba} onSemChave={() => abrir("transmissao")} />
        {aba === "mesa" ? <Mesa abrir={abrir} /> : aba === "preparar" ? <Preparar secao={secao} onSecao={setSecao} /> : <Gravacoes />}
      </div>
    </PreviaCtx>
  );
}
