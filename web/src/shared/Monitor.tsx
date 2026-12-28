import { useEffect, useRef, useState, type ReactNode } from "react";
import { link, useLink } from "@/lib/link";
import { retratar } from "@/lib/retratos";
import type { ViewState } from "@/lib/types";
import { Ic } from "@/nro/icones";
import { junta } from "@/nro/junta";

/*
 * A imagem que sai (programa) ou a câmera inteira, desenhada num canvas a
 * partir dos JPEG que o celular manda pelo WebSocket. Só pede imagem
 * enquanto está na tela.
 */
export function Monitor({ tipo = "program", fps = 8, tam = 640, className, children, rotulo }: {
  tipo?: "program" | "camera"; fps?: number; tam?: number; className?: string; children?: ReactNode; rotulo: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tem, setTem] = useState(false);
  const [velha, setVelha] = useState(false);
  const { status, state } = useLink();

  useEffect(() => {
    const solta = link.need(tipo === "program" ? { program: true, fps, size: tam } : { camera: true, fps, size: tam });
    let ocupado = false, ultima = 0;
    const off = link.onFrame(tipo, async (blob) => {
      if (ocupado) return;
      ocupado = true;
      try {
        const bmp = await createImageBitmap(blob), c = canvas.current;
        if (c) {
          if (c.width !== bmp.width || c.height !== bmp.height) { c.width = bmp.width; c.height = bmp.height; }
          c.getContext("2d")?.drawImage(bmp, 0, 0);
          if (tipo === "program") retratar(c);
          ultima = performance.now();
          setTem(true); setVelha(false);
        }
        bmp.close();
      } catch { /* quadro ruim: espera o próximo */ }
      ocupado = false;
    });
    const relogio = window.setInterval(() => { if (ultima && performance.now() - ultima > 4000) setVelha(true); }, 1000);
    return () => { solta(); off(); window.clearInterval(relogio); };
  }, [tipo, fps, tam]);

  const cam = state?.camera;
  const problema = status !== "online" ? "fora" : cam?.error ? "erro" : cam?.stalled ? "parada" : null;
  const texto = problema === "fora" ? "Sem conexão com o celular" : problema === "erro" ? cam?.error : problema === "parada" ? "A câmera parou de mandar imagem" : velha ? "A imagem está atrasada" : "Esperando a imagem";
  return (
    <div className={junta("bc-monitor", state?.video.orientation === "vertical" && "vertical", className)} role="img" aria-label={rotulo}>
      <canvas ref={canvas} data-apagado={!tem || velha || !!problema || undefined} />
      {!tem || velha || problema ? (
        <div className="bc-monitor-aviso">
          {problema === "fora" ? <Ic n="wifi-fora" tam="g" /> : problema ? <Ic n="alerta" tam="g" /> : <span className="spin" aria-hidden="true" />}
          <span>{texto}</span>
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Sobre a câmera inteira: escurece o que não vai ao ar. */
export function RecorteNoAr({ v }: { v: ViewState }) {
  const l = 100 / v.zoom;
  const x = Math.min(100 - l, Math.max(0, v.cx * 100 - l / 2)), y = Math.min(100 - l, Math.max(0, v.cy * 100 - l / 2));
  return (
    <svg className="bc-recorte-ar" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0,0H100V100H0Z M${x},${y}v${l}h${l}v${-l}Z`} fillRule="evenodd" />
      <rect x={x} y={y} width={l} height={l} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
