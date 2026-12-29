import { useEngine } from "@/lib/link";
import type { ViewState } from "@/lib/types";
import { Monitor, RecorteNoAr } from "@/shared/Monitor";
import { PorCima } from "@/shared/Tarja";
import { nomeDaTela } from "@/shared/listaDeTelas";
import { usePrevia } from "./previa";

/** O programa. A moldura acende em Impulso quando o que se vê está sendo gravado ou transmitido. */
export function Palco({ vinheta, pequeno }: { vinheta?: boolean; pequeno?: boolean }) {
  const { previa } = usePrevia();
  const tela = useEngine((s) => nomeDaTela(s.cover?.kind, s.covers.custom), undefined);
  const noAr = useEngine((s) => s.record.active || s.live.state === "ao_vivo", false);
  const vertical = useEngine((s) => s.video.orientation === "vertical", false);
  const v = useEngine((s) => s.view, null as ViewState | null);
  const cima = <PorCima vinheta={vinheta} tela={tela} />;
  return (
    <>
    <div className="bc-palco" data-no={pequeno ? undefined : "programa"} data-ar={noAr || undefined} data-pequeno={pequeno || undefined} data-vertical={vertical || undefined}>
      <Monitor rotulo="O programa: a imagem que está saindo" fps={pequeno ? Math.min(5, previa.fps) : previa.fps} tam={pequeno ? 480 : previa.tam} />
      {vertical && !pequeno ? <Monitor tipo="camera" rotulo="A câmera inteira, com o que está no ar marcado" fps={Math.max(1, Math.round(previa.fps / 2))}>{v ? <RecorteNoAr v={v} /> : null}</Monitor> : null}
      {pequeno ? null : cima}
    </div>
    {pequeno ? cima : null}
    </>
  );
}
