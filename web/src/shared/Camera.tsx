import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { graus, zoomTx } from "@/lib/format";
import { cmd, useEngine } from "@/lib/link";
import { toque } from "@/lib/tela";
import type { CameraState, GimbalState, Scene, ViewState } from "@/lib/types";
import { Barrinhas, Botao, Esqueleto, Info } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { Bateria } from "./Canais";
import { Monitor, RecorteNoAr } from "./Monitor";

export const gimbalOk = (g: GimbalState | null | undefined) => g?.state === "pronto" || g?.state === "conectado";

/*
 * O manche do gimbal: arrastar move a câmera, tão rápido quanto se afasta do
 * centro (12% de zona morta e curva suave). Soltou, parou. Manda gimbal.joy
 * 15 vezes por segundo enquanto está seguro.
 */
export function Manche({ parado }: { parado?: boolean }) {
  const base = useRef<HTMLDivElement>(null), agora = useRef({ x: 0, y: 0 }), relogio = useRef<number | undefined>(undefined);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => () => window.clearInterval(relogio.current), []);
  function move(e: PointerEvent) {
    const r = base.current!.getBoundingClientRect(), raio = r.width / 2;
    let x = (e.clientX - r.left - raio) / raio, y = (e.clientY - r.top - raio) / raio;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    setPos({ x, y });
    const k = (v: number) => (Math.abs(v) < 0.12 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.12) / 0.88) ** 1.6);
    agora.current = { x: k(x), y: -k(y) };
  }
  function segura(e: PointerEvent) {
    if (parado) return;
    base.current!.setPointerCapture(e.pointerId); toque(10); move(e);
    window.clearInterval(relogio.current);
    cmd("gimbal.joy", agora.current);
    relogio.current = window.setInterval(() => cmd("gimbal.joy", agora.current), 66);
  }
  function solta() {
    if (!pos) return;
    window.clearInterval(relogio.current);
    setPos(null); agora.current = { x: 0, y: 0 };
    cmd("gimbal.joy", { x: 0, y: 0 });
  }
  return (
    <div ref={base} className="bc-manche" role="application" aria-label="Manche do gimbal: arraste para mover a câmera" aria-disabled={parado} data-seguro={pos ? "" : undefined}
      onPointerDown={segura} onPointerMove={(e) => pos && move(e)} onPointerUp={solta} onPointerCancel={solta} onLostPointerCapture={solta}>
      <i style={{ transform: `translate(-50%,-50%) translate(${((pos?.x ?? 0) * 118).toFixed(1)}%,${((pos?.y ?? 0) * 118).toFixed(1)}%)` }} />
    </div>
  );
}

/*
 * A bússola: para onde a câmera aponta, o trecho da sala que ela vê e onde
 * está cada cena, com o manche no meio. O alto é o centro calibrado.
 */
function Bussola({ g, v }: { g: GimbalState; v: ViewState }) {
  const cenas = useEngine((s) => s.scenes, [] as Scene[]), ativa = useEngine((s) => s.activeScene, null);
  const cam = useEngine((s) => s.camera, null as CameraState | null), ve = (cam?.options.find((o) => o.id === cam.id)?.fovDeg ?? 77) / v.zoom / 2;
  const marcas: [number, string, string | boolean][] = [];
  cenas.forEach((c, i) => { const on = c.id === ativa; if (!c.useGimbal || i > 8) return; const k = marcas.findIndex((x) => Math.abs(x[0] - c.yaw) < 7); if (k >= 0 && !on) return; if (k >= 0) marcas.splice(k, 1); marcas.push([c.yaw, String(i + 1), on ? "synapse" : false]); });
  return (
    <div className="bc-bussola">
      <Barrinhas forma="arco" v={g.yaw} de={-180} ate={180} volta={[-0.5, 0.5]} agulha faixa={[g.yaw - ve, g.yaw + ve]} riscos={91} traco={10} marcas={marcas} jato rotulo={`Giro da câmera: ${graus(g.yaw)}. Vê ${Math.round(ve * 2)} graus da sala`} />
      <Manche parado={!gimbalOk(g)} />
    </div>
  );
}

/* A alavanca do zoom: segurar para cima aproxima, para baixo afasta. Solta,
   volta ao meio. Em âmbar, o zoom que já perde nitidez. */
export function Alavanca({ v }: { v: ViewState }) {
  const trilho = useRef<HTMLDivElement>(null), taxa = useRef(0), relogio = useRef<number | undefined>(undefined);
  const [puxa, setPuxa] = useState<number | null>(null);
  useEffect(() => () => window.clearInterval(relogio.current), []);
  function move(e: PointerEvent) {
    const r = trilho.current!.getBoundingClientRect(), k = Math.max(-1, Math.min(1, (r.top + r.height / 2 - e.clientY) / (r.height / 2 - 18)));
    setPuxa(k); taxa.current = Math.abs(k) < 0.08 ? 0 : k;
  }
  function segura(e: PointerEvent) {
    trilho.current!.setPointerCapture(e.pointerId); toque(8); move(e);
    window.clearInterval(relogio.current);
    cmd("zoom.rate", { r: taxa.current });
    relogio.current = window.setInterval(() => cmd("zoom.rate", { r: taxa.current }), 80);
  }
  function solta() { if (puxa === null) return; window.clearInterval(relogio.current); setPuxa(null); taxa.current = 0; cmd("zoom.rate", { r: 0 }); }
  const passo = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault(); e.stopPropagation();
    cmd("zoom.set", { zoom: e.key === "ArrowUp" ? Math.min(v.maxZoom, v.zoom * 1.15) : Math.max(1, v.zoom / 1.15), ms: 300 });
  };
  const alto = (z: number) => Math.min(1, Math.max(0, Math.log(z) / Math.log(Math.max(1.01, v.maxZoom))));
  return (
    <div ref={trilho} className="bc-alavanca" role="slider" tabIndex={0} aria-label="Zoom" aria-orientation="vertical" aria-valuemin={1} aria-valuemax={v.maxZoom} aria-valuenow={Number(v.zoom.toFixed(1))} aria-valuetext={zoomTx(v.zoom)}
      onKeyDown={passo} onPointerDown={segura} onPointerMove={(e) => puxa !== null && move(e)} onPointerUp={solta} onPointerCancel={solta} data-seguro={puxa !== null ? "" : undefined}>
      <Barrinhas empe v={alto(v.zoom)} zonas={[[alto(v.losslessZoom) + 0.01, "atencao"]]} porRisco passo={5} jato />
      <span className="punho" style={{ "--k": -(puxa ?? 0) } as React.CSSProperties}><Ic n="cima" tam="p" /><Ic n="baixo" tam="p" /></span>
    </div>
  );
}

const DIZ: Record<string, string> = { desligado: "Gimbal desligado", buscando: "Procurando o gimbal", conectando: "Conectando ao gimbal", erro: "O gimbal falhou", sem_permissao: "Falta a permissão de Bluetooth no celular" };

/** Quem segura a câmera, com a carga: só aparece ligado. */
export function Gimbal() {
  const g = useEngine((s) => s.gimbal, null as GimbalState | null);
  return g && gimbalOk(g) ? <span className="bc-gimbal-nome"><small>{g.name ?? "OM7"}</small>{g.battery != null ? <Bateria pct={g.battery} /> : null}</span> : null;
}

/** O gimbal: quieto quando está pronto; com o que fazer quando não está. */
export function EstadoGimbal({ g }: { g: GimbalState }) {
  const indo = g.state === "buscando" || g.state === "conectando";
  if (gimbalOk(g)) return g.calibrated ? null : <p className="bc-gimbal"><Ic n="alerta" tam="p" />Gimbal sem centro calibrado</p>;
  return (
    <div className="bc-gimbal fora" role="status">
      <span className="n-tit">{indo ? <span className="spin" aria-hidden="true" /> : <Ic n="wifi-fora" tam="p" />}<b>{DIZ[g.state] ?? g.state}</b><Info sobre="gimbal">{g.error ?? "O zoom funciona sem o gimbal. Para mover a câmera, ligue-o perto do celular."}</Info></span>
      {g.found.map((n) => <Botao key={n} tipo="ghost" mini onClick={() => cmd("gimbal.connect", { name: n })}>Conectar {n}</Botao>)}
      {!indo && !g.found.length ? <Botao tipo="ghost" mini onClick={() => cmd("gimbal.scan")}>Procurar</Botao> : null}
    </div>
  );
}

/** Mover a câmera à mão: a imagem inteira com o recorte, a bússola com o manche, a inclinação, o zoom e os zooms prontos. */
export function ControleCamera({ imagem, fps = 5 }: { imagem?: boolean; fps?: number }) {
  const g = useEngine((s) => s.gimbal, null as GimbalState | null);
  const v = useEngine((s) => s.view, null as ViewState | null);
  if (!g || !v) return <Esqueleto linhas={4} />;
  const prontos = [v.maxZoom, v.losslessZoom, 1.5, 1].filter((z, i, l) => l.indexOf(z) === i && z <= v.maxZoom).sort((a, b) => a - b);
  return (
    <div className="bc-camera">
      {imagem ? <div className="bc-camera-img"><Monitor tipo="camera" rotulo="A câmera inteira, com o que está no ar marcado" fps={fps} tam={640}><RecorteNoAr v={v} /></Monitor></div> : null}
      <EstadoGimbal g={g} />
      <div className="bc-camera-mao">
        <figure><Bussola g={g} v={v} /><figcaption>Giro <b>{graus(g.yaw)}</b></figcaption></figure>
        <figure><Barrinhas empe agulha v={g.pitch} de={-60} ate={60} meta={0} passo={5} jato rotulo={`Inclinação da câmera: ${graus(g.pitch)}`} /><figcaption><b>{graus(g.pitch)}</b></figcaption></figure>
        <figure><Alavanca v={v} /><figcaption><b>{zoomTx(v.zoom)}</b></figcaption></figure>
      </div>
      <div className="bc-zooms" role="group" aria-label="Zoom">
        {prontos.map((z) => <Botao key={z} tipo="ghost" mini aria-pressed={Math.abs(v.zoom - z) < 0.05} title={z === v.losslessZoom ? "Até aqui, sem perder nitidez" : undefined} onClick={() => { toque(8); cmd("zoom.set", { zoom: z, ms: 600 }); }}>{zoomTx(z).replace(",0", "")}</Botao>)}
      </div>
    </div>
  );
}
