import * as ToggleGroup from "@radix-ui/react-toggle-group";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/* O toggle-group do ObsidianUI como seletor de uma opção (Deitado | Em pé). */
export function Segmented<T extends string>({ value, onChange, options, className, label }: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; icon?: ReactNode }[];
  className?: string;
  label: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      className={cn("grid auto-cols-fr grid-flow-col gap-1 rounded-sm bg-veil p-1 shadow-[inset_0_0_0_1px_var(--nd-line)]", className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          className="inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-[8px] px-2 text-sm font-medium text-nevoa outline-none transition-colors duration-[var(--dur-micro)] hover:text-ink data-[state=on]:bg-painel-2 data-[state=on]:text-ink data-[state=on]:shadow-[inset_0_1px_0_var(--nd-veil-2),0_1px_6px_var(--nd-shadow)] [&_svg]:size-4"
        >
          {o.icon}
          <span className="truncate">{o.label}</span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
