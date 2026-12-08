import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

/* O slider do ObsidianUI: trilho fino, faixa em Synapse, polegar grande para o dedo. */
export function Slider({ className, tone = "synapse", ...props }: React.ComponentProps<typeof SliderPrimitive.Root> & { tone?: "synapse" | "ion" | "nevoa" }) {
  const range = tone === "ion" ? "bg-ion" : tone === "nevoa" ? "bg-nevoa" : "bg-synapse";
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn("relative flex h-11 w-full touch-none items-center select-none data-[disabled]:opacity-40 data-[orientation=vertical]:h-full data-[orientation=vertical]:w-11 data-[orientation=vertical]:flex-col", className)}
      {...props}
    >
      <SliderPrimitive.Track className="relative grow overflow-hidden rounded-full bg-veil-2 data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5">
        <SliderPrimitive.Range className={cn("absolute data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full", range)} />
      </SliderPrimitive.Track>
      {(props.value ?? props.defaultValue ?? [0]).map((_, i) => (
        <SliderPrimitive.Thumb
          key={i}
          className="block size-6 rounded-full bg-ink shadow-[0_2px_10px_var(--nd-shadow),inset_0_-2px_0_var(--nd-line-2)] outline-none transition-transform duration-[var(--dur-micro)] active:scale-110 focus-visible:outline-2 focus-visible:outline-synapse"
        />
      ))}
    </SliderPrimitive.Root>
  );
}
