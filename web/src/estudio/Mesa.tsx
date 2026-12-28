import { useEffect, useRef, useState } from "react";
import { useEngine, useLink } from "@/lib/link";
import { som } from "@/lib/medidas";
import { useMedia } from "@/lib/tela";
import type { EngineState } from "@/lib/types";
import { Abas, Fios, type ElBarrinhas, type ElFios, type Fio } from "@/nro/blocos";
import { ControleCamera, Gimbal } from "@/shared/Camera";
import { Canais, Dicas, Ouvir, Saida } from "@/shared/Canais";
import { Cenas, Faixa, Guardar } from "@/shared/Cenas";
import { ZONAS_SOM } from "@/shared/Medidor";
import { ListaTarjas, NovaTarja } from "@/shared/Tarja";
import { Telas, Vinheta } from "@/shared/Telas";
import { FolhaVitais } from "@/shared/Vitais";
import { Palco } from "./Palco";
import type { SecaoK } from "./Preparar";
import { usePrevia } from "./previa";
import { Celular, Computador, Envio, Gravacao, Ligacao, Obs } from "./Saidas";

/*
 * A mesa é um sinóptico: à esquerda o que entra (a câmera e os microfones),
 * no meio o programa e o que se põe nele, à direita para onde ele vai e como
 * estão os aparelhos. Os fios entre as colunas mostram o que está passando.
 * Cabe sem rolar de 1280×720 para cima.
 */
const entra = (s: EngineState): Fio[] => [
  { de: "camera", para: "programa", estado: s.camera.error || s.camera.stalled ? "cortado" : "vivo" },
  ...s.audio.mics.map((m): Fio => ({ de: m.id, para: "saida", ...(m.available ? (m.muted ? { estado: "cortado" } : { sinal: m.id, zonas: ZONAS_SOM }) : { estado: "parado" }) })),
];
const sai = (s: EngineState): Fio[] => [
  { de: "programa", para: "gravacao", ...(s.record.active ? { estado: "vivo", tom: "impulso" } : { estado: "parado" }) },
  { de: "programa", para: "envio", ...(s.live.state === "ao_vivo" ? { estado: "vivo", tom: "impulso" } : s.live.state === "erro" ? { estado: "cortado" } : s.live.state === "parado" ? { estado: "parado" } : { estado: "vivo", tom: "atencao" }) },
  { de: "programa", para: "obs", estado: s.rtspClients ? "vivo" : "parado" },
];

type FaixaK = "cenas" | "telas" | "tarja";
export function Mesa({ abrir }: { abrir: (s: SecaoK) => void }) {
  const { status, state: s } = useLink(), fora = status !== "online";
  const baixo = useMedia("(max-height: 840px) and (min-width: 1100px)"), alto = useMedia("(min-height: 1000px) and (min-width: 1100px)");
  const vertical = useEngine((e) => e.video.orientation === "vertical", false);
  const { previa } = usePrevia();
  const [vinheta, setVinheta] = useState(false), [faixa, setFaixa] = useState<FaixaK>("cenas"), [historico, setHistorico] = useState(false);
  const mesa = useRef<HTMLElement>(null), fios = useRef<ElFios>(null);

  /* a onda sai do bloco e segue pelo fio: o fio começa na medida em que o bloco parou */
  useEffect(() => som.ouvir((l) => {
    const onda = mesa.current?.querySelector<ElBarrinhas>(".bc-onda");
    fios.current?.pinta({ sinais: Object.fromEntries(l.mics.map((m) => [m.id, som.de(m.id)])), salto: onda?.n ?? 0 });
  }), []);

  const chave = <Vinheta ligada={vinheta} onMudar={setVinheta} />;
  const corpo: Record<FaixaK, React.ReactNode> = { cenas: <Cenas teclas className="bc-trilha" />, telas: <Telas vinheta={vinheta} className="bc-nove" />, tarja: <div className="bc-tarjas"><ListaTarjas /><NovaTarja /></div> };
  /* em pouca altura as três dividem a faixa; com espaço, as cenas ficam sempre à vista */
  const abas: FaixaK[] = baixo ? ["cenas", "telas", "tarja"] : ["telas", "tarja"], atual = abas.includes(faixa) ? faixa : abas[0];
  const NOME = { cenas: "Cenas", telas: "Telas", tarja: "Tarja" };
  return (
    <main ref={mesa} className="bc-mesa n-sinoptico" data-sinoptico="" inert={fora} data-vertical={vertical || undefined}>
      <h1 className="sr">Mesa</h1>
      <div className="bc-col">
        <section className="bc-painel bc-bloco bc-cam" data-no="camera" data-no-y=".24" aria-label="Câmera">
          <header><h2>Câmera</h2><Gimbal /></header>
          <ControleCamera imagem={!vertical} fps={Math.max(1, Math.round(previa.fps / 2))} />
        </section>
        <section className="bc-painel bc-bloco bc-audio" aria-label="Microfones">
          <header><h2>Microfones</h2><Ouvir /><button type="button" className="btn mini" onClick={() => abrir("audio")}>Filtros</button></header>
          <Canais />
          <Dicas todas={alto} onMais={() => abrir("audio")} />
        </section>
      </div>
      <Fios refEl={fios} fios={s ? entra(s) : []} />
      <div className="bc-col bc-mesa-prog">
        <Palco vinheta={vinheta} />
        <Saida />
        {baixo ? null : <Faixa titulo="Cenas" acoes={<Guardar />}>{corpo.cenas}</Faixa>}
        <section className="bc-painel bc-faixa">
          <header className="bc-painel-topo"><Abas rotulo="O que entra no programa" atual={atual} onMudar={setFaixa} itens={abas.map((k) => ({ k, rotulo: NOME[k] }))} />{atual === "telas" ? chave : atual === "cenas" ? <Guardar /> : null}</header>
          {corpo[atual]}
        </section>
      </div>
      <Fios fios={s ? sai(s) : []} />
      <div className="bc-col">{s ? <><Gravacao s={s} /><Envio s={s} /><Obs s={s} /><Celular s={s} onHistorico={() => setHistorico(true)} /><Computador /><Ligacao /></> : null}</div>
      <FolhaVitais aberta={historico} onFechar={() => setHistorico(false)} />
    </main>
  );
}
