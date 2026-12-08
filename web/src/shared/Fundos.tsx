import { Check } from "lucide-react";
import { cmd, useEngine } from "@/lib/link";
import type { Background, CoverSettings } from "@/lib/types";
import { cn, toque } from "@/lib/utils";
import { TelaThumb } from "./Thumb";

/** O fundo das telas de texto, da abertura e de "só o fundo". */
export function Fundos({ onRemove, className }: { onRemove?: (b: Background) => void; className?: string }) {
  const covers = useEngine((s) => s.covers, null as CoverSettings | null);
  const list = useEngine((s) => s.backgrounds, [] as Background[]);
  if (!covers) return <div className="esqueleto h-20 rounded-md" />;
  return (
    <div className={cn("grid grid-cols-3 gap-2", className)} role="radiogroup" aria-label="Fundo das telas">
      {list.map((b) => {
        const on = covers.background === b.id;
        return (
          <div key={b.id} className="relative">
            <button
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => { toque(10); cmd("covers.set", { covers: { ...covers, background: b.id } }); }}
              className={cn("block w-full overflow-hidden rounded-sm text-left outline-none shadow-[inset_0_0_0_1px_var(--nd-line-2)]", on && "shadow-[0_0_0_2px_var(--nd-synapse)]")}
            >
              <TelaThumb kind="fundo" bg={b.id} w={240} v={covers.uploaded.length} />
              <span className="flex items-center gap-1.5 px-2 py-1.5 text-xs">
                {on ? <Check className="size-3.5 shrink-0 text-synapse" aria-hidden /> : null}
                <span className="truncate">{b.name}</span>
              </span>
            </button>
            {onRemove && b.kind === "imagem" ? (
              <button type="button" className="absolute top-1 right-1 rounded-[6px] bg-scrim px-2 py-1 text-xs text-ink outline-none" onClick={() => onRemove(b)}>Apagar</button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
