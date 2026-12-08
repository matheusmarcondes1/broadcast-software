import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

/* A chave do ObsidianUI, no tamanho do dedo. Ligada: Synapse; desligada: véu. */
export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 outline-none transition-colors duration-[var(--dur-short)] " +
          "before:absolute before:-inset-2 before:content-[''] data-[state=checked]:bg-synapse data-[state=unchecked]:bg-veil-2 disabled:opacity-40",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-6 rounded-full bg-ink shadow-[0_1px_4px_var(--nd-shadow)] transition-transform duration-[var(--dur-short)] ease-out data-[state=checked]:translate-x-5 data-[state=checked]:bg-cortex data-[state=unchecked]:translate-x-0" />
    </SwitchPrimitive.Root>
  );
}
