import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * A sheet e o dialog do ObsidianUI: a folha sobe de baixo no celular (com a
 * alça para fechar) e vira um painel lateral no computador.
 */
export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

export function SheetContent({ className, children, title, description, side = "baixo", wide, ...props }: React.ComponentProps<typeof Dialog.Content> & {
  title: string;
  description?: string;
  side?: "baixo" | "direita";
  wide?: boolean;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="folha-fundo fixed inset-0 z-40 bg-scrim" />
      <Dialog.Content
        aria-describedby={description ? undefined : undefined}
        className={cn(
          "folha vidro fixed z-50 flex flex-col text-ink outline-none",
          side === "baixo"
            ? "inset-x-0 bottom-0 max-h-[calc(100dvh-var(--safe-t)-24px)] rounded-t-xl pb-[max(16px,var(--safe-b))]"
            : cn("inset-y-0 right-0 w-full rounded-l-xl", wide ? "max-w-xl" : "max-w-md"),
          className,
        )}
        {...props}
      >
        {side === "baixo" && <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-2" />}
        <div className="flex shrink-0 items-start gap-3 px-5 pt-3 pb-2">
          <div className="min-w-0 flex-1">
            <Dialog.Title className="font-display text-lg font-semibold">{title}</Dialog.Title>
            {description ? <Dialog.Description className="mt-0.5 text-sm text-nevoa">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
          </div>
          <Dialog.Close className="-mr-1 grid size-10 place-items-center rounded-sm text-nevoa outline-none hover:bg-veil hover:text-ink" aria-label="Fechar">
            <X className="size-5" />
          </Dialog.Close>
        </div>
        <div className="rolar min-h-0 flex-1 px-5 pb-2">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

/** Uma pergunta antes de algo que não dá para desfazer na hora (começar a live, encerrar). */
export function Confirm({ open, onOpenChange, title, text, action, tone = "primario", onConfirm }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  text: string;
  action: string;
  tone?: "primario" | "gravar" | "perigo";
  onConfirm: () => void;
}) {
  const btn = tone === "gravar" ? "bg-rec text-black" : tone === "perigo" ? "bg-bad-dark text-bad-tx" : "bg-synapse text-cortex";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="folha-fundo fixed inset-0 z-40 bg-scrim" />
        <Dialog.Content className="dialogo vidro fixed top-1/2 left-1/2 z-50 w-[min(92vw,400px)] -translate-x-1/2 -translate-y-1/2 rounded-xl p-5 text-ink outline-none">
          <Dialog.Title className="font-display text-lg font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mt-1.5 text-sm text-nevoa">{text}</Dialog.Description>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Dialog.Close className="h-11 rounded-sm bg-veil text-sm font-semibold text-ink shadow-[inset_0_0_0_1px_var(--nd-line-2)] outline-none">Cancelar</Dialog.Close>
            <button type="button" className={cn("h-11 rounded-sm text-sm font-semibold outline-none", btn)} onClick={() => { onConfirm(); onOpenChange(false); }}>{action}</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
