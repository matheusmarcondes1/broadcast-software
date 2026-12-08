import { useState } from "react";
import { Camera, Clapperboard, IdCard } from "lucide-react";
import { cmd, useEngine } from "@/lib/link";
import { cn, toque } from "@/lib/utils";
import { Monitor } from "@/shared/Monitor";
import { telaInfo } from "@/shared/telas";

/** A imagem que está saindo, fixa no topo, com o que está no ar e o botão de foto. */
export function Programa() {
  const vertical = useEngine((s) => s.video.orientation === "vertical", false);
  const cover = useEngine((s) => s.cover?.kind ?? null, null);
  const lt = useEngine((s) => s.lowerThird?.name ?? null, null);
  const scene = useEngine((s) => s.scenes.find((x) => x.id === s.activeScene)?.name ?? null, null);
  const [flash, setFlash] = useState(0);

  function foto() {
    toque(20);
    if (cmd("photo")) setFlash((f) => f + 1);
  }

  return (
    <div className={cn("relative shrink-0 bg-black", vertical && "flex justify-center")}>
      <Monitor label="A imagem que está saindo" fps={8} size={vertical ? 480 : 640} className={vertical ? "h-[38dvh] deitado:h-full" : "w-full"}>
        {flash ? <div key={flash} className="pointer-events-none absolute inset-0 bg-ink" style={{ animation: "nd-some 0.5s ease-out both" }} /> : null}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap gap-1.5">
          {cover ? <Tag icon={<Clapperboard />} text={telaInfo(cover)?.label ?? cover} /> : null}
          {lt ? <Tag icon={<IdCard />} text={lt} /> : null}
        </div>
        {scene && !cover ? <div className="pointer-events-none absolute bottom-2 left-2"><Tag text={scene} /></div> : null}
        <button type="button" onClick={foto} aria-label="Tirar uma foto (vai para a galeria do celular)" className="vidro absolute right-2 bottom-2 grid size-11 place-items-center rounded-full outline-none active:scale-95">
          <Camera className="size-5" />
        </button>
      </Monitor>
    </div>
  );
}

function Tag({ icon, text }: { icon?: React.ReactNode; text: string }) {
  return (
    <span className="inline-flex h-7 max-w-[70vw] items-center gap-1.5 rounded-[7px] bg-scrim px-2 text-xs font-medium text-ink [&_svg]:size-3.5 [&_svg]:text-synapse">
      {icon}
      <span className="truncate">{text}</span>
    </span>
  );
}
