import { Monitor as MonitorIcon, Scan } from "lucide-react";
import { useEngine } from "@/lib/link";
import { zoomTx } from "@/lib/format";
import type { ViewState } from "@/lib/types";
import { Segmented } from "@/ui/segmented";
import { Monitor } from "@/shared/Monitor";
import { telaInfo } from "@/shared/telas";
import { Painel, TILE } from "./Painel";

export interface Previa { fps: number; size: number }

/** O programa (o que sai) grande, e a câmera inteira com o recorte que está no ar. */
export function Imagem({ previa, setPrevia }: { previa: Previa; setPrevia: (p: Previa) => void }) {
  const view = useEngine((s) => s.view, null as ViewState | null);
  const cover = useEngine((s) => s.cover?.kind ?? null, null);
  const lt = useEngine((s) => s.lowerThird, null);
  const scene = useEngine((s) => s.scenes.find((x) => x.id === s.activeScene)?.name ?? null, null);
  const vertical = useEngine((s) => s.video.orientation === "vertical", false);
  const cam = useEngine((s) => `${s.camera.width}×${s.camera.height}, ${Math.round(s.camera.fps)} qps${s.camera.saver ? ", economia no calor" : ""}`, "");

  return (
    <>
      <Painel
        title="Programa"
        icon={<MonitorIcon />}
        tile={TILE.imagem}
        actions={
          <Segmented
            label="Atualização das prévias"
            value={String(previa.fps)}
            onChange={(v) => setPrevia({ ...previa, fps: Number(v) })}
            options={[{ value: "2", label: "2 qps" }, { value: "5", label: "5 qps" }, { value: "10", label: "10 qps" }, { value: "15", label: "15 qps" }]}
            className="w-80"
          />
        }
      >
        <div className={vertical ? "flex justify-center rounded-md bg-black" : ""}>
          <Monitor label="O programa: a imagem que está saindo" fps={previa.fps} size={previa.size} className={vertical ? "h-[62vh] rounded-md" : "w-full rounded-md"} />
        </div>
        <p className="text-sm text-nevoa">
          {cover ? `Tela no ar: ${telaInfo(cover)?.label ?? cover}` : scene ? `Cena: ${scene}` : "Movimento livre"}
          {lt ? `, tarja de ${lt.name}` : ""}
          {view ? `, zoom ${zoomTx(view.zoom)}` : ""}
        </p>
      </Painel>
      <Painel title="Câmera inteira" icon={<Scan />} tile={TILE.imagem} actions={<span className="text-xs text-nevoa">{cam}</span>}>
        <Monitor kind="camera" label="A câmera inteira, com o recorte que está no ar marcado" fps={Math.max(1, Math.round(previa.fps / 2))} size={Math.min(960, previa.size)} className="w-full rounded-md">
          {view ? <Recorte v={view} /> : null}
        </Monitor>
        <p className="text-sm text-nevoa">O retângulo é o que está indo ao ar. Até {view ? zoomTx(view.losslessZoom) : "2×"} o zoom não perde nitidez.</p>
      </Painel>
    </>
  );
}

function Recorte({ v }: { v: ViewState }) {
  const w = 100 / v.zoom, h = 100 / v.zoom;
  const x = Math.min(100 - w, Math.max(0, v.cx * 100 - w / 2));
  const y = Math.min(100 - h, Math.max(0, v.cy * 100 - h / 2));
  return (
    <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d={`M0,0H100V100H0Z M${x},${y}v${h}h${w}v${-h}Z`} fill="var(--nd-scrim)" fillRule="evenodd" />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="var(--nd-synapse)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2 }} />
    </svg>
  );
}
