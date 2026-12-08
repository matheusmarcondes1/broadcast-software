import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Um widget do estúdio: título com o ícone na cor da família, ações à direita, conteúdo. */
export function Painel({ title, icon, tile, actions, children, className, id }: {
  title: string;
  icon: ReactNode;
  tile: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} aria-label={title} className={cn("painel flex min-w-0 flex-col gap-3 p-4", className)}>
      <header className="flex min-h-9 items-center gap-2.5">
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-[7px] [&_svg]:size-4", tile)} aria-hidden>{icon}</span>
        <h2 className="min-w-0 flex-1 truncate text-base">{title}</h2>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

export const TILE = {
  imagem: "bg-cortex text-cortex-medium",
  telas: "bg-nexo-dark text-nexo-medium",
  cenas: "bg-retina-dark text-retina-medium",
  manual: "bg-ritmo-dark text-ritmo-medium",
  audio: "bg-ion-dark text-ion-medium",
  visual: "bg-iris-dark text-iris-medium",
  live: "bg-rec-dark text-rec-medium",
  gente: "bg-cortex text-cortex-medium",
  neutro: "bg-veil-2 text-nevoa",
};
