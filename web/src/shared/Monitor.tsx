import { useEffect, useRef, useState, type ReactNode } from "react";
import { CameraOff, Loader2, WifiOff } from "lucide-react";
import { link, useLink } from "@/lib/link";
import { cn } from "@/lib/utils";

/*
 * A imagem que sai (programa) ou a câmera inteira, desenhada num canvas a
 * partir dos JPEG que o celular manda pelo WebSocket. Só pede imagem
 * enquanto está na tela.
 */
export function Monitor({ kind = "program", fps = 8, size = 640, className, children, fit = "contain", label }: {
  kind?: "program" | "camera";
  fps?: number;
  size?: number;
  className?: string;
  children?: ReactNode;
  fit?: "contain" | "cover";
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [has, setHas] = useState(false);
  const [stale, setStale] = useState(false);
  const { status, state } = useLink();
  const vertical = state?.video.orientation === "vertical";

  useEffect(() => {
    const release = link.need(kind === "program" ? { program: true, fps, size } : { camera: true, fps, size });
    let busy = false;
    let last = 0;
    const off = link.onFrame(kind, async (blob) => {
      if (busy) return;
      busy = true;
      try {
        const bmp = await createImageBitmap(blob);
        const c = canvas.current;
        if (c) {
          if (c.width !== bmp.width || c.height !== bmp.height) { c.width = bmp.width; c.height = bmp.height; }
          c.getContext("2d")?.drawImage(bmp, 0, 0);
          last = performance.now();
          setHas(true);
          setStale(false);
        }
        bmp.close();
      } catch { /* quadro ruim: espera o próximo */ }
      busy = false;
    });
    const tick = window.setInterval(() => { if (last && performance.now() - last > 4000) setStale(true); }, 1000);
    return () => { release(); off(); window.clearInterval(tick); };
  }, [kind, fps, size]);

  const cam = state?.camera;
  const problem = status !== "online" ? "offline" : cam?.error ? "erro" : cam?.stalled ? "parada" : null;

  return (
    <div className={cn("relative isolate overflow-hidden bg-black", vertical ? "aspect-[9/16]" : "aspect-video", className)} role="img" aria-label={label}>
      <canvas ref={canvas} className={cn("absolute inset-0 size-full transition-opacity duration-[var(--dur-med)]", fit === "cover" ? "object-cover" : "object-contain", has && !stale ? "opacity-100" : "opacity-40")} />
      {(!has || stale || problem) && (
        <div className="absolute inset-0 grid place-items-center p-4 text-center">
          <div className="flex flex-col items-center gap-2 text-sm text-nevoa">
            {problem === "offline" ? <WifiOff className="size-6" /> : problem ? <CameraOff className="size-6 text-warn" /> : <Loader2 className="gira size-6" />}
            <span>
              {problem === "offline" ? "Sem conexão com o celular" : problem === "erro" ? cam?.error : problem === "parada" ? "A câmera parou de mandar imagem" : stale ? "A imagem está atrasada" : "Esperando a imagem"}
            </span>
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
