import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/*
 * O botão do ObsidianUI (button + raised-button) com as cores da marca:
 * primário em Synapse com o brilho de cima (o raised), vidro, contorno,
 * fantasma, gravação (Impulso) e perigo. 40 px de altura, 44 px de toque.
 */
export const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-sm font-body text-sm font-semibold select-none outline-none " +
    "transition-[background-color,color,box-shadow,opacity,transform] duration-[var(--dur-micro)] ease-out active:scale-[0.97] " +
    "disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px] " +
    "before:pointer-events-none before:absolute before:-inset-[2px] before:content-['']",
  {
    variants: {
      variant: {
        primario:
          "bg-synapse text-cortex shadow-[inset_0_1px_0_var(--nd-veil-2),0_6px_20px_var(--nd-syn-soft)] hover:brightness-105 " +
          "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-gradient-to-b after:from-veil-2 after:to-transparent after:content-['']",
        vidro: "vidro text-ink hover:bg-veil-2",
        contorno: "bg-veil text-ink shadow-[inset_0_0_0_1px_var(--nd-line-2)] hover:bg-veil-2",
        fantasma: "text-nevoa hover:bg-veil hover:text-ink",
        gravar: "bg-rec text-black shadow-[inset_0_1px_0_var(--nd-veil-2),0_6px_20px_var(--nd-rec-soft)] hover:brightness-105",
        perigo: "bg-bad-dark text-bad-tx shadow-[inset_0_0_0_1px_var(--nd-line-2)] hover:brightness-110",
        selecao: "bg-syn-soft text-synapse shadow-[inset_0_0_0_1px_var(--nd-synapse)]",
      },
      size: {
        sm: "h-8 px-3 text-xs before:-inset-y-[6px]",
        md: "h-10 px-4",
        lg: "h-12 rounded-md px-5 text-base",
        icone: "size-10 rounded-sm",
        "icone-sm": "size-8 rounded-sm before:-inset-[6px]",
        "icone-lg": "size-12 rounded-md",
      },
    },
    defaultVariants: { variant: "contorno", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp data-slot="button" type={asChild ? undefined : (type ?? "button")} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
