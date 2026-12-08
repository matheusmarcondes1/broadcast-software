import { useState } from "react";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Clapperboard, MonitorX } from "lucide-react";
import { cmd, useEngine } from "@/lib/link";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/ui/menu";
import { Button } from "@/ui/button";
import { cn, toque } from "@/lib/utils";
import { TELAS, telaInfo } from "./telas";
import { TelaThumb } from "./Thumb";

/*
 * O botão "Tela": abre a lista das telas com a miniatura real de cada uma
 * (do celular, como vai ao ar). Com uma tela no ar, vira "Tirar a tela".
 */
export function TelaMenu({ className }: { className?: string }) {
  const cover = useEngine((s) => s.cover, null);
  const vertical = useEngine((s) => s.video.orientation === "vertical", false);
  const lang = useEngine((s) => s.covers.lang, "pt");
  const [sting, setSting] = useState(false);
  const atual = telaInfo(cover?.kind);

  function show(kind: string) {
    toque(12);
    cmd("cover.show", { kind, sting });
  }

  return (
    <div className={cn("flex items-stretch gap-2", className)}>
      <Menu>
        <MenuTrigger asChild>
          <Button variant={cover ? "selecao" : "contorno"} size="lg" className="min-w-0 flex-1 justify-between px-4">
            <span className="flex min-w-0 items-center gap-2.5">
              <Clapperboard />
              <span className="truncate">{cover ? `No ar: ${atual?.label ?? cover.kind}` : "Tela"}</span>
            </span>
            <ChevronDown className="text-nevoa" />
          </Button>
        </MenuTrigger>
        <MenuContent align="start" className="w-[min(92vw,360px)]">
          <MenuLabel>Cobre a câmera com</MenuLabel>
          {TELAS.map((t) => (
            <MenuItem key={t.kind} onSelect={() => show(t.kind)} className="py-1.5">
              <TelaThumb kind={t.kind} w={240} lang={lang} vertical={false} className={cn("w-[72px] shrink-0 rounded-[6px]", vertical && "w-[40px] aspect-[9/16]")} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ink">{t.label}</span>
                <span className="block truncate text-xs text-nevoa">{t.text}</span>
              </span>
              {cover?.kind === t.kind ? <Check className="text-synapse!" aria-label="No ar" /> : null}
            </MenuItem>
          ))}
          <MenuSeparator />
          <Dropdown.CheckboxItem
            checked={sting}
            onCheckedChange={(v) => setSting(!!v)}
            onSelect={(e) => e.preventDefault()}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2.5 text-sm outline-none data-[highlighted]:bg-veil-2"
          >
            <span className={cn("grid size-5 place-items-center rounded-[5px] shadow-[inset_0_0_0_1.5px_var(--nd-line-2)]", sting && "bg-synapse text-cortex shadow-none")}>{sting ? <Check className="size-3.5" /> : null}</span>
            Entrar e sair com a vinheta
          </Dropdown.CheckboxItem>
        </MenuContent>
      </Menu>
      {cover ? (
        <Button variant="primario" size="lg" onClick={() => { toque(12); cmd("cover.hide", { sting }); }}>
          <MonitorX />
          Tirar
        </Button>
      ) : null}
    </div>
  );
}
