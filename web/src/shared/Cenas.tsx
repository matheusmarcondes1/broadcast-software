import { Play, Square, UserRoundSearch } from "lucide-react";
import { cmd, useEngine } from "@/lib/link";
import { graus, zoomTx } from "@/lib/format";
import type { Move, Scene } from "@/lib/types";
import { cn, toque } from "@/lib/utils";

/** Onde a cena aponta, num quadradinho: o ponto é o gimbal, o retângulo é o zoom. */
export function SceneGlyph({ s, className }: { s: Scene; className?: string }) {
  const x = 50 + Math.max(-1, Math.min(1, s.yaw / 90)) * 40;
  const y = 50 - Math.max(-1, Math.min(1, s.pitch / 45)) * 40;
  const w = 64 / s.zoom, h = 36 / s.zoom;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x="1" y="1" width="98" height="98" rx="12" fill="var(--nd-black)" stroke="var(--nd-line)" />
      <line x1="50" x2="50" y1="8" y2="92" stroke="var(--nd-line)" />
      <line y1="50" y2="50" x1="8" x2="92" stroke="var(--nd-line)" />
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx="3" fill="none" stroke="var(--nd-retina-medium)" strokeWidth="2.5" />
      <circle cx={x} cy={y} r="4" fill="var(--nd-retina-medium)" />
    </svg>
  );
}

/** As cenas como botões grandes: um toque leva o gimbal e o zoom até ela. */
export function CenasGrid({ onEdit, selected, className }: { onEdit?: (s: Scene) => void; selected?: string; className?: string }) {
  const scenes = useEngine((s) => s.scenes, [] as Scene[]);
  const active = useEngine((s) => s.activeScene, null);
  const moving = useEngine((s) => s.view.moving || s.gimbal.moving, false);

  if (!scenes.length) {
    return (
      <div className="rounded-md border border-dashed border-line-2 p-5 text-center text-sm text-nevoa">
        Nenhuma cena ainda. As cenas são criadas no estúdio do computador.
      </div>
    );
  }
  return (
    <div className={cn("grid grid-cols-2 gap-2", className)} role="list">
      {scenes.map((s) => {
        const on = s.id === active;
        return (
          <button
            key={s.id}
            type="button"
            role="listitem"
            aria-pressed={on}
            onClick={() => { toque(12); if (onEdit) onEdit(s); else cmd("scene.go", { id: s.id }); }}
            onDoubleClick={() => onEdit && cmd("scene.go", { id: s.id })}
            className={cn(
              "painel group relative flex min-h-[76px] items-center gap-3 p-3 text-left outline-none transition-[box-shadow,transform] duration-[var(--dur-micro)] active:scale-[0.98]",
              on && "shadow-[inset_0_0_0_1.5px_var(--nd-synapse),inset_0_1px_0_var(--nd-veil-2)]",
              selected === s.id && !on && "shadow-[inset_0_0_0_1.5px_var(--nd-retina-medium)]",
            )}
          >
            <SceneGlyph s={s} className="size-12 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className={cn("line-clamp-2 leading-snug font-medium", on && "text-synapse")}>{s.name}</span>
              <span className="block truncate text-xs text-nevoa">
                {on ? (moving && !s.follow ? "Indo para lá" : s.follow ? "No ar, seguindo" : "No ar") : `${zoomTx(s.zoom)}${s.follow ? ", segue a pessoa" : s.useGimbal ? `, ${graus(s.yaw)} ${graus(s.pitch)}` : ", só zoom"}`}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Numa cena de seguir: quem está sendo seguido e o botão de trocar a pessoa. */
export function SeguirBarra() {
  const f = useEngine((s) => s.follow ?? null, null);
  if (!f || (!f.active && !f.note)) return null;
  return (
    <div className="painel flex min-h-14 items-center gap-3 px-3.5 py-2">
      <UserRoundSearch className="size-5 shrink-0 text-ion" aria-hidden />
      <p className="min-w-0 flex-1 text-sm" aria-live="polite">
        {f.note ?? (f.people.length ? `Seguindo uma pessoa${f.people.length > 1 ? ` de ${f.people.length}` : ""}` : "Seguindo: ninguém à vista")}
      </p>
      {f.active && f.people.length > 1 ? (
        <button type="button" onClick={() => { toque(12); cmd("follow.next"); }} className="inline-flex min-h-11 shrink-0 items-center rounded-sm bg-veil px-3.5 text-sm font-medium outline-none shadow-[inset_0_0_0_1px_var(--nd-line-2)]">Trocar a pessoa</button>
      ) : null}
    </div>
  );
}

/** Os movimentos programados no estúdio: rodar e parar. */
export function Movimentos() {
  const moves = useEngine((s) => s.moves, [] as Move[]);
  const running = useEngine((s) => s.gimbal.runningMove ?? null, null);
  if (!moves.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm text-nevoa">Movimentos</h3>
      <div className="flex flex-wrap gap-2">
        {moves.map((m) => {
          const on = running === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => { toque(12); cmd(on ? "move.stop" : "move.run", { id: m.id }); }}
              className={cn("inline-flex min-h-11 items-center gap-2 rounded-sm px-3.5 text-sm font-medium outline-none", on ? "bg-syn-soft text-synapse shadow-[inset_0_0_0_1px_var(--nd-synapse)]" : "bg-veil shadow-[inset_0_0_0_1px_var(--nd-line-2)]")}
            >
              {on ? <Square className="size-4" /> : <Play className="size-4" />}
              {m.name}
              <span className="text-xs text-nevoa">{m.steps.length} passos{m.loop ? ", repete" : ""}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
