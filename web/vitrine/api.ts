import { link } from "@/lib/link";
import { GALERIA } from "../mock/celular.mjs";
import { desenharSala, desenharTela, foto } from "./cena";

/* No lugar de src/lib/api.ts: as imagens são desenhadas aqui mesmo. */
const feitas = new Map<string, string>();
const guarda = (k: string, f: () => string) => { let v = feitas.get(k); if (!v) { if (feitas.size > 80) feitas.clear(); feitas.set(k, (v = f())); } return v; };
const MIDIA: Record<string, { yaw: number; pitch: number; zoom: number }> = { 102: { yaw: 22, pitch: 3, zoom: 2.2 }, 101: { yaw: 0, pitch: 0, zoom: 1 }, 100: { yaw: 52, pitch: 9, zoom: 1.6 }, 99: { yaw: -24, pitch: 4, zoom: 2 } };

export function api(path: string, p: Record<string, string | number | undefined> = {}): string {
  const s = link.snap.state;
  if (!s) return "";
  if (path === "/api/cover.jpg") return guarda(JSON.stringify([p, s.covers]), () => foto(320, 180, (c) => desenharTela(c, 320, 180, s, { kind: String(p.kind), bg: p.bg as string, lang: p.lang as string, content: p.content as string, title: p.title as string, subtitle: p.subtitle as string }, 2.2)));
  const m = /gallery\/\w+\/(\d+)\/thumb/.exec(path);
  if (m) return guarda(path, () => foto(480, 270, (c) => desenharSala(c, 480, 270, MIDIA[m[1]] ?? MIDIA[101], Number(m[1]), 1)));
  if (path.endsWith(".jpg")) return foto(640, 360, (c) => desenharSala(c, 640, 360, { ...s.gimbal, zoom: s.view.zoom }, 2, 0));
  return "#";
}

const j = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
export async function apiFetch(path: string): Promise<Response> {
  if (path === "/api/gallery") return j(GALERIA());
  if (path === "/api/pin") return j({ pin: "246810", ip: link.snap.state?.device.ip ?? null });
  return j({ erro: "O simulador não guarda imagens" }, 501);
}
