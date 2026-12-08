import { useState } from "react";
import { ImageOff } from "lucide-react";
import { api } from "@/lib/link";
import { cn } from "@/lib/utils";

/** Uma imagem da API com o estado de carregando e de erro (miniaturas das telas, da galeria). */
export function Thumb({ src, alt, className, vertical }: { src: string; alt: string; className?: string; vertical?: boolean }) {
  const [st, setSt] = useState<"carregando" | "ok" | "erro">("carregando");
  return (
    <div className={cn("relative overflow-hidden bg-painel", vertical ? "aspect-[9/16]" : "aspect-video", st === "carregando" && "esqueleto", className)}>
      {st !== "erro" ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setSt("ok")}
          onError={() => setSt("erro")}
          className={cn("absolute inset-0 size-full object-cover transition-opacity duration-[var(--dur-short)]", st === "ok" ? "opacity-100" : "opacity-0")}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-grafite"><ImageOff className="size-5" aria-label="Sem miniatura" /></div>
      )}
    </div>
  );
}

export function TelaThumb({ kind, w = 320, lang, bg, title, subtitle, className, vertical, v }: {
  kind: string; w?: number; lang?: string; bg?: string; title?: string; subtitle?: string; className?: string; vertical?: boolean; v?: string | number;
}) {
  return <Thumb src={api("/api/cover.jpg", { kind, w, lang, bg, title, subtitle, v })} alt="" className={className} vertical={vertical} />;
}
