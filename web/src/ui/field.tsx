import * as React from "react";
import { cn } from "@/lib/utils";

/* O input do ObsidianUI: 16 px (o iPhone não amplia), 44 px de altura. */
export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full min-w-0 rounded-sm bg-veil px-3 text-base text-ink shadow-[inset_0_0_0_1px_var(--nd-line-2)] outline-none placeholder:text-grafite " +
          "transition-shadow duration-[var(--dur-micro)] focus:shadow-[inset_0_0_0_1.5px_var(--nd-synapse)] disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-sm text-nevoa">{label}</span>
      {children}
      {hint ? <span className="text-xs text-grafite">{hint}</span> : null}
    </label>
  );
}

/** Uma linha de ajuste: o texto à esquerda, o controle à direita. */
export function Row({ title, text, children, className }: { title: React.ReactNode; text?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-14 items-center gap-4 py-2", className)}>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] leading-snug text-ink">{title}</div>
        {text ? <div className="mt-0.5 text-sm leading-snug text-nevoa">{text}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function Section({ title, children, className, action }: { title: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={cn("py-3", className)}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {action}
      </div>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}
