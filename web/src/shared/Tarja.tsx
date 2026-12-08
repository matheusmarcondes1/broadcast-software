import { cn } from "@/lib/utils";

/*
 * A tarja aprovada no kit de transmissão (a régua Synapse e duas linhas,
 * sem caixa), desenhada com o mesmo CSS do kit sobre um quadro de prévia.
 * O celular desenha a mesma coisa no vídeo.
 */
export function TarjaPreview({ name, role, estilo = "escuro", pos = "esq", vertical, animate, className, fundo }: {
  name: string;
  role: string;
  estilo?: "escuro" | "claro";
  pos?: "esq" | "dir";
  vertical?: boolean;
  animate?: boolean;
  className?: string;
  fundo?: string;
}) {
  return (
    <div className={cn("tarja-quadro rounded-md", vertical ? "aspect-[9/16]" : "aspect-video", className)} aria-label={`Prévia da tarja: ${name}${role ? `, ${role}` : ""}`} role="img">
      {fundo ? <img src={fundo} alt="" className="absolute inset-0 size-full object-cover opacity-70" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} /> : null}
      <div key={`${name}|${role}|${estilo}|${pos}`} className="tarja" data-estilo={estilo} data-pos={pos} data-vivo={animate ? "" : undefined} style={vertical ? { bottom: "calc(var(--q) * 22)" } : undefined}>
        <div className="tarja-veu" />
        <div className="tarja-painel">
          <div className="tarja-regua" />
          <div className="tarja-linha"><span className="tarja-nome">{name || "Nome"}</span></div>
          {role ? <div className="tarja-linha"><span className="tarja-titulo">{role}</span></div> : null}
        </div>
      </div>
    </div>
  );
}
