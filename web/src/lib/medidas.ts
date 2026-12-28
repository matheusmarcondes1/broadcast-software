import { useSyncExternalStore } from "react";
import { meterPos } from "./format";
import { link } from "./link";
import type { Levels } from "./types";

/*
 * O que a mesa desenha e o celular não manda pronto: o som dos últimos
 * segundos, medida a medida, e as taxas, contadas de um segundo para o
 * outro. Nada aqui é estimado: sem dois pontos para comparar, não há taxa.
 */

/* ---------------- o som ---------------- */
const GUARDA = 420;
const traco = new Map<string, number[]>(), pico = new Map<string, number>(), quem = new Set<(l: Levels) => void>();
const soma = (id: string, rms: number, topo: number) => {
  let l = traco.get(id);
  if (!l) traco.set(id, (l = []));
  l.push(meterPos(rms));
  if (l.length > GUARDA * 2) l.splice(0, l.length - GUARDA);
  pico.set(id, Math.max(meterPos(topo), (pico.get(id) ?? 0) - 0.02));
};
let ligado = false;
function liga() {
  if (ligado) return;
  ligado = true;
  link.onLevels((l) => {
    for (const m of l.mics) soma(m.id, m.rms, m.peak);
    l.out.forEach((v, i) => soma(`saida${i}`, v, v * 1.4));
    quem.forEach((f) => f(l));
  });
}
export const som = {
  /** as medidas de 0 a 1 (−60 a 0 dB), a mais nova no fim. É a lista viva: não guarde nem mude. */
  de: (id: string) => traco.get(id) ?? [],
  pico: (id: string) => pico.get(id) ?? 0,
  /** o pico de agora em dB, ou null no silêncio */
  db: (id: string) => { const p = pico.get(id) ?? 0; return p <= 0.01 ? null : Math.round(p * 60 - 60); },
  ouvir(f: (l: Levels) => void) { liga(); quem.add(f); return () => { quem.delete(f); }; },
};

/* ---------------- as taxas, em kb/s, uma por segundo ---------------- */
export interface Medidas { gravacao: number[]; envio: number[]; rede: number[]; quadros: number[] }
const SEG = 120, corta = (l: number[], v: number) => [...l.slice(-SEG + 1), v];
let m: Medidas = { gravacao: [], envio: [], rede: [], quadros: [] };
const ouvintes = new Set<() => void>();
const muda = (p: Partial<Medidas>) => { m = { ...m, ...p }; ouvintes.forEach((f) => f()); };

/** A taxa de um contador de bytes que anda junto com um relógio, na média de quatro segundos. */
function contador(k: "gravacao" | "envio") {
  let pts: [number, number][] = [];
  return (ativo: boolean, seg: number, bytes: number | undefined) => {
    if (!ativo || bytes === undefined) { if (pts.length) { pts = []; muda({ [k]: [] }); } return; }
    const u = pts.at(-1);
    if (u && seg < u[0]) pts = [];
    if (u?.[0] === seg) return;
    pts = [...pts.slice(-4), [seg, bytes]];
    const a = pts[0];
    if (pts.length > 1) muda({ [k]: corta(m[k], ((bytes - a[1]) * 8) / 1000 / (seg - a[0])) });
  };
}
const grava = contador("gravacao"), envia = contador("envio");
let rodando = false;
function roda() {
  if (rodando) return;
  rodando = true;
  link.subscribe(() => {
    const s = link.snap.state;
    if (!s) return;
    grava(s.record.active, s.record.seconds, s.record.bytes);
    envia(s.live.state === "ao_vivo", s.live.seconds, s.live.bytes);
  });
  let antes = { ...link.chegou }, t = performance.now();
  window.setInterval(() => {
    const d = (performance.now() - t) / 1000, c = link.chegou;
    if (d > 3) { antes = { ...c }; t = performance.now(); return; } // a aba ficou escondida
    muda({ rede: corta(m.rede, ((c.bytes - antes.bytes) * 8) / 1000 / d), quadros: corta(m.quadros, (c.quadros - antes.quadros) / d) });
    antes = { ...c }; t = performance.now();
  }, 1000);
}
const assina = (f: () => void) => { roda(); ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const useMedidas = () => useSyncExternalStore(assina, () => m, () => m);

/** "7,8" de 7812 kb/s */
export const megabits = (kbps: number) => (kbps / 1000).toFixed(kbps < 9950 ? 1 : 0).replace(".", ",");
/** a média dos últimos segundos, para o número não tremer */
export const media = (l: number[], n = 3) => { const u = l.slice(-n); return u.length ? u.reduce((a, b) => a + b, 0) / u.length : null; };
