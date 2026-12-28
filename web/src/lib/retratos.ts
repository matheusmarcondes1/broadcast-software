import { useSyncExternalStore } from "react";
import { link } from "./link";
import type { EngineState, Scene } from "./types";

/*
 * A última imagem de cada cena, para o cartão mostrar o que ela enxerga.
 * Sai do próprio programa: quando a cena assenta e não há tela nem tarja por
 * cima, o quadro vira a miniatura. Fica só nesta aba e some ao fechar. Se a
 * cena muda de posição, de zoom ou de câmera, a imagem antiga deixa de valer.
 */
const K = "nd.retratos", ESPERA = 700, REFAZ = 20000;
type Mapa = Record<string, string>;

const sessao = {
  ler(): Mapa { try { return JSON.parse(sessionStorage.getItem(K) ?? "{}"); } catch { return {}; } },
  gravar(m: Mapa) { try { sessionStorage.setItem(K, JSON.stringify(m)); } catch { /* cheio ou bloqueado: vale só na memória */ } },
};
let mapa = sessao.ler();
const subs = new Set<() => void>();

const chave = (s: Scene, e: EngineState) =>
  [s.id, Math.round(s.yaw), Math.round(s.pitch), s.zoom.toFixed(1), s.useGimbal ? 1 : 0, e.video.orientation, e.video.cameraId ?? e.camera.id].join("|");

let atual = "", parada = 0, feita = 0;
export function retratar(quadro: HTMLCanvasElement) {
  const e = link.snap.state, s = e?.scenes.find((x) => x.id === e.activeScene);
  if (!e || !s || e.cover || e.lowerThird || e.stingPlaying || e.view.moving || e.gimbal.moving) { parada = 0; return; }
  const k = chave(s, e), t = performance.now();
  if (k !== atual) { atual = k; parada = t; feita = 0; return; }
  if (!parada) { parada = t; return; }
  if (t - parada < ESPERA || (feita && t - feita < REFAZ)) return;
  feita = t;
  const c = document.createElement("canvas"), menor = 320 / Math.max(quadro.width, quadro.height);
  c.width = Math.round(quadro.width * menor); c.height = Math.round(quadro.height * menor);
  c.getContext("2d")?.drawImage(quadro, 0, 0, c.width, c.height);
  guardarRetrato(e, s, c.toDataURL("image/jpeg", 0.72));
}

export function guardarRetrato(e: EngineState, s: Scene, imagem: string) {
  const vivas = new Set(e.scenes.map((x) => chave(x, e)));
  mapa = { ...Object.fromEntries(Object.entries(mapa).filter(([x]) => vivas.has(x))), [chave(s, e)]: imagem };
  sessao.gravar(mapa);
  subs.forEach((f) => f());
}

/** Devolve quem acha a imagem de uma cena, ou undefined. */
export function useRetratos(): (s: Scene) => string | undefined {
  const m = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => mapa, () => mapa);
  return (s) => { const e = link.snap.state; return e ? m[chave(s, e)] : undefined; };
}
