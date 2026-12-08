import { Monitor as MonitorIcon, Scan, UserRoundSearch } from "lucide-react";
import { cmd, useEngine } from "@/lib/link";
import { zoomTx } from "@/lib/format";
import type { FollowState, Scene, ViewState } from "@/lib/types";
import { Button } from "@/ui/button";
import { Segmented } from "@/ui/segmented";
import { Switch } from "@/ui/switch";
import { cn } from "@/lib/utils";
import { Monitor } from "@/shared/Monitor";
import { TelaMenu } from "@/shared/TelaMenu";
import { telaInfo } from "@/shared/telas";
import { Painel, TILE } from "./Painel";

export interface Previa { fps: number; size: number }

/*
 * A coluna da imagem, sempre à vista: o programa (o que sai) com as cenas
 * logo abaixo, e a câmera inteira com o recorte no ar e as pessoas que o
 * seguimento está vendo. As duas imagens se ajustam à altura da janela
 * (o quadro cabe inteiro, sem rolar), pela unidade de contêiner.
 */
const quadro = (vertical: boolean) => (vertical ? "w-[min(100cqw,calc(100cqh*9/16))]" : "w-[min(100cqw,calc(100cqh*16/9))]");

export function Programa({ previa, setPrevia }: { previa: Previa; setPrevia: (p: Previa) => void }) {
  const view = useEngine((s) => s.view, null as ViewState | null);
  const cover = useEngine((s) => s.cover?.kind ?? null, null);
  const lt = useEngine((s) => s.lowerThird, null);
  const scene = useEngine((s) => s.scenes.find((x) => x.id === s.activeScene)?.name ?? null, null);
  const vertical = useEngine((s) => s.video.orientation === "vertical", false);

  return (
    <Painel
      title="Programa"
      icon={<MonitorIcon />}
      tile={TILE.imagem}
      className="min-h-0 flex-[3]"
      actions={
        <Segmented
          label="Atualização das prévias"
          value={String(previa.fps)}
          onChange={(v) => setPrevia({ ...previa, fps: Number(v) })}
          options={[{ value: "2", label: "2 qps" }, { value: "5", label: "5 qps" }, { value: "10", label: "10 qps" }, { value: "15", label: "15 qps" }]}
          className="w-72"
        />
      }
    >
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <Monitor label="O programa: a imagem que está saindo" fps={previa.fps} size={previa.size} className={cn("rounded-md", quadro(vertical))} />
      </div>
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-sm text-nevoa">
          {cover ? `Tela no ar: ${telaInfo(cover)?.label ?? cover}` : scene ? `Cena: ${scene}` : "Movimento livre"}
          {lt ? `, tarja de ${lt.name}` : ""}
          {view ? `, zoom ${zoomTx(view.zoom)}` : ""}
        </p>
        <TelaMenu className="shrink-0" />
      </div>
      <FaixaCenas />
    </Painel>
  );
}

/** As cenas numa faixa, sempre à vista: um clique (ou a tecla do número) leva a câmera até ela. */
function FaixaCenas() {
  const scenes = useEngine((s) => s.scenes, [] as Scene[]);
  const active = useEngine((s) => s.activeScene, null);
  if (!scenes.length) return <p className="text-sm text-nevoa">Nenhuma cena ainda. Crie na aba Cenas.</p>;
  return (
    <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto" role="group" aria-label="Cenas">
      {scenes.map((s, i) => {
        const on = s.id === active;
        return (
          <button
            key={s.id}
            type="button"
            data-cena={s.id}
            aria-pressed={on}
            onClick={() => cmd("scene.go", { id: s.id })}
            className={cn(
              "flex h-10 min-w-0 items-center gap-2 rounded-sm bg-veil px-3 text-sm outline-none shadow-[inset_0_0_0_1px_var(--nd-line)] transition-colors duration-[var(--dur-micro)] hover:bg-veil-2",
              on && "bg-cortex text-synapse shadow-[inset_0_0_0_1.5px_var(--nd-synapse)]",
            )}
          >
            {i < 9 ? <span className={cn("valor text-xs", on ? "text-synapse" : "text-grafite")} aria-hidden>{i + 1}</span> : null}
            {s.follow ? <UserRoundSearch className="size-4 text-ion" aria-label="segue a pessoa" /> : null}
            <span className="max-w-44 truncate font-medium">{s.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CameraInteira({ previa }: { previa: Previa }) {
  const view = useEngine((s) => s.view, null as ViewState | null);
  const follow = useEngine((s) => s.follow ?? null, null as FollowState | null);
  const vertical = useEngine((s) => s.video.orientation === "vertical", false);
  const cam = useEngine((s) => `${s.camera.width}×${s.camera.height}, ${Math.round(s.camera.fps)} qps${s.camera.saver ? ", economia no calor" : ""}`, "");

  return (
    <Painel
      title="Câmera inteira"
      icon={<Scan />}
      tile={TILE.imagem}
      className="min-h-0 flex-[2]"
      actions={follow ? <SeguirAcoes f={follow} /> : <span className="text-xs text-nevoa">{cam}</span>}
    >
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <Monitor
          kind="camera"
          label="A câmera inteira, com o recorte que está no ar marcado"
          fps={Math.max(1, Math.round(previa.fps / 2))}
          size={Math.min(960, previa.size)}
          className={cn("rounded-md", quadro(vertical))}
        >
          {view ? <Recorte v={view} /> : null}
          {follow?.active ? <Pessoas f={follow} /> : null}
        </Monitor>
      </div>
      <p className="truncate text-sm text-nevoa" aria-live="polite">{follow ? seguirTexto(follow) : `O retângulo é o que está indo ao ar. ${cam}`}</p>
    </Painel>
  );
}

/** O interruptor do seguimento e o botão de trocar a pessoa, no alto da câmera inteira. */
function SeguirAcoes({ f }: { f: FollowState }) {
  const set = (p: Partial<FollowState["settings"]>) => cmd("follow.set", { follow: { ...f.settings, ...p } });
  return (
    <>
      {f.active && f.people.length > 1 ? <Button variant="contorno" size="sm" onClick={() => cmd("follow.next")}>Trocar a pessoa</Button> : null}
      <label className="flex h-9 items-center gap-2.5 rounded-sm px-2 text-sm">
        <Switch checked={f.settings.enabled} onCheckedChange={(v) => set({ enabled: v })} />
        Seguir pessoas
      </label>
    </>
  );
}

function seguirTexto(f: FollowState): string {
  if (!f.settings.enabled) return "Seguimento desligado: as cenas de seguir ficam paradas como uma cena comum.";
  if (f.note) return f.note;
  if (!f.active) return "Pronto para seguir: vá para uma cena marcada para seguir a pessoa.";
  if (!f.people.length) return "Seguindo: ninguém à vista agora.";
  const n = f.people.length;
  return `Seguindo a pessoa marcada. ${n === 1 ? "Uma pessoa" : `${n} pessoas`} no quadro; clique em outra para trocar.`;
}

/** As pessoas vistas, como caixas clicáveis por cima da câmera inteira. */
function Pessoas({ f }: { f: FollowState }) {
  return (
    <div className="absolute inset-0">
      {f.people.map((p) => {
        const on = p.id === f.target;
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={on}
            aria-label={on ? "A pessoa seguida" : "Seguir esta pessoa"}
            onClick={() => cmd("follow.target", { id: p.id })}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${p.w * 100}%`, height: `${p.h * 100}%` }}
            className={cn(
              "absolute rounded-[6px] outline-none",
              on ? "shadow-[inset_0_0_0_2px_var(--nd-ion-medium)]" : "shadow-[inset_0_0_0_1.5px_var(--nd-cortex-medium)] opacity-70 hover:opacity-100",
            )}
          >
            {on ? <span className="absolute -top-px left-0 -translate-y-full rounded-t-[5px] bg-ion-medium px-1.5 py-px text-xs font-semibold text-black">Seguindo</span> : null}
          </button>
        );
      })}
    </div>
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
