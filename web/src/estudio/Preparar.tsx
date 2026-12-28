import type { ComponentType } from "react";
import { useLink } from "@/lib/link";
import { bridge } from "@/lib/desktop";
import { Ic, type NomeIcone } from "@/nro/icones";
import { ControleCamera } from "@/shared/Camera";
import { Palco } from "./Palco";
import { Audio } from "./preparar/Audio";
import { Camera } from "./preparar/Camera";
import { Cenas } from "./preparar/Cenas";
import { Computador } from "./preparar/Computador";
import { Movimentos } from "./preparar/Movimentos";
import { Tarjas } from "./preparar/Tarjas";
import { Telas } from "./preparar/Telas";
import { Transmissao } from "./preparar/Transmissao";

const SECOES = [
  { k: "cenas", rotulo: "Cenas", n: "grade", Corpo: Cenas },
  { k: "movimentos", rotulo: "Movimentos", n: "fluxo", Corpo: Movimentos },
  { k: "telas", rotulo: "Telas", n: "claquete", Corpo: Telas },
  { k: "tarjas", rotulo: "Tarjas", n: "tarja", Corpo: Tarjas },
  { k: "audio", rotulo: "Áudio", n: "microfone", Corpo: Audio },
  { k: "camera", rotulo: "Câmera", n: "camera", Corpo: Camera },
  { k: "transmissao", rotulo: "Transmissão", n: "transmitir", Corpo: Transmissao },
  ...(bridge ? [{ k: "computador" as const, rotulo: "Este computador", n: "computador" as const, Corpo: Computador }] : []),
] as const satisfies readonly { k: string; rotulo: string; n: NomeIcone; Corpo: ComponentType }[];
export type SecaoK = "cenas" | "movimentos" | "telas" | "tarjas" | "audio" | "camera" | "transmissao" | "computador";

/** O que se arruma antes de entrar no ar. O programa e o manche ficam ao lado: dá para ver o que cada ajuste faz. */
export function Preparar({ secao, onSecao }: { secao: SecaoK; onSecao: (s: SecaoK) => void }) {
  const fora = useLink().status !== "online";
  const s = SECOES.find((x) => x.k === secao) ?? SECOES[0];
  return (
    <main className="bc-preparar" inert={fora && s.k !== "computador"}>
      <nav aria-label="Preparar">
        {SECOES.map((x) => <button key={x.k} type="button" aria-current={x.k === s.k ? "page" : undefined} onClick={() => onSecao(x.k)}><Ic n={x.n} />{x.rotulo}</button>)}
      </nav>
      <div className="bc-preparar-corpo" key={s.k}><h1 className="sr">{s.rotulo}</h1><s.Corpo /></div>
      <aside aria-label="Programa e câmera"><Palco pequeno /><section className="bc-painel" aria-label="Mover a câmera"><ControleCamera /></section></aside>
    </main>
  );
}
