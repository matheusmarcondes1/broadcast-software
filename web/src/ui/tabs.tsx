import * as T from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/* As abas do ObsidianUI: a lista como um trilho de vidro, a aba ativa em relevo. */
export const Tabs = T.Root;

export function TabsList({ className, ...p }: ComponentProps<typeof T.List>) {
  return <T.List className={cn("flex shrink-0 gap-1 rounded-md bg-veil p-1 shadow-[inset_0_0_0_1px_var(--nd-line)]", className)} {...p} />;
}

export function TabsTrigger({ className, ...p }: ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        "inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-[9px] px-3 text-sm font-medium whitespace-nowrap text-nevoa outline-none transition-colors duration-[var(--dur-micro)] hover:text-ink",
        "data-[state=active]:bg-painel-2 data-[state=active]:text-ink data-[state=active]:shadow-[inset_0_1px_0_var(--nd-veil-2),0_1px_8px_var(--nd-shadow)]",
        "[&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...p}
    />
  );
}

export function TabsContent({ className, ...p }: ComponentProps<typeof T.Content>) {
  return <T.Content className={cn("min-h-0 outline-none", className)} {...p} />;
}
