import { useEffect, useRef, useState } from "react";
import { AudioLines, Gamepad2, LayoutGrid, Palette } from "lucide-react";
import { Sheet, SheetContent } from "@/ui/sheet";
import { Toaster } from "@/ui/toaster";
import { cn, toque } from "@/lib/utils";
import { VitalsPanel } from "@/shared/Vitals";
import { Ajustes } from "./Ajustes";
import { Barra } from "./Barra";
import { Doca } from "./Doca";
import { Programa } from "./Programa";
import { WAudio, WCenas, WManual, WVisual } from "./Widgets";

/*
 * O controle: uma tela só. A barra de status, a imagem que sai fixa no
 * topo, os quatro widgets lado a lado (arrastar para o lado ou tocar no
 * nome) e a doca com gravar, live e ajustes.
 */
const PAGES = [
  { id: "cenas", label: "Cenas", icon: LayoutGrid, tile: "bg-retina-dark text-retina-medium", Body: WCenas },
  { id: "manual", label: "Manual", icon: Gamepad2, tile: "bg-ritmo-dark text-ritmo-medium", Body: WManual },
  { id: "audio", label: "Áudio", icon: AudioLines, tile: "bg-ion-dark text-ion-medium", Body: WAudio },
  { id: "visual", label: "Visual", icon: Palette, tile: "bg-iris-dark text-iris-medium", Body: WVisual },
] as const;

export function Controle() {
  const pager = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [vitals, setVitals] = useState(false);
  const [ajustes, setAjustes] = useState(false);

  useEffect(() => {
    const el = pager.current!;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setPage(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, []);

  function go(i: number) {
    toque(6);
    const el = pager.current!;
    el.scrollTo({ left: i * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-black">
      <Barra onVitals={() => setVitals(true)} />
      <div className="flex min-h-0 flex-1 flex-col deitado:flex-row">
        <div className="shrink-0 deitado:flex deitado:w-1/2 deitado:items-center deitado:bg-black">
          <Programa />
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <div role="tablist" aria-label="Widgets" className="grid shrink-0 grid-cols-4 gap-1 px-[max(8px,var(--safe-l))] pt-2 pb-1">
            {PAGES.map((p, i) => {
              const on = page === i;
              return (
                <button
                  key={p.id}
                  role="tab"
                  type="button"
                  aria-selected={on}
                  aria-controls={`w-${p.id}`}
                  onClick={() => go(i)}
                  className={cn("flex h-11 items-center justify-center gap-1.5 rounded-sm text-sm font-medium outline-none transition-colors duration-[var(--dur-micro)]", on ? "bg-painel-2 text-ink shadow-[inset_0_-2px_0_var(--nd-synapse)]" : "text-nevoa")}
                >
                  <span className={cn("grid size-6 place-items-center rounded-[6px]", p.tile)}><p.icon className="size-3.5" aria-hidden /></span>
                  {p.label}
                </button>
              );
            })}
          </div>
          <div ref={pager} className="sem-barra flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain">
            {PAGES.map((p) => (
              <section key={p.id} id={`w-${p.id}`} role="tabpanel" aria-label={p.label} className="rolar h-full w-full shrink-0 snap-start snap-always px-[max(12px,var(--safe-l))] pt-2 pb-6">
                <p.Body />
              </section>
            ))}
          </div>
          <Doca onAjustes={() => setAjustes(true)} />
        </div>
      </div>
      <Sheet open={vitals} onOpenChange={setVitals}>
        <SheetContent title="Bateria e temperatura" description="Do celular que grava, nas últimas horas">
          <VitalsPanel />
        </SheetContent>
      </Sheet>
      <Ajustes open={ajustes} onOpenChange={setAjustes} />
      <Toaster />
    </div>
  );
}
