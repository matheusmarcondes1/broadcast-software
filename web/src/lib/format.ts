/* Números para gente: tempo, tamanho, graus, dB. */

export function tempo(s: number): string {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(ss)}` : `${p(m)}:${p(ss)}`;
}

/** "1 h 20 min", "45 min" */
export function duracao(min: number): string {
  min = Math.max(0, Math.round(min));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function tamanho(b: number): string {
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0).replace(".", ",")} MB`;
  return `${(b / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
}

const sinal = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
export const graus = (g: number) => `${sinal(Math.round(g))}${Math.abs(Math.round(g))}°`;
export const db = (d: number) => `${sinal(d)}${Math.abs(d).toFixed(Math.abs(d) < 10 && d % 1 ? 1 : 0).replace(".", ",")} dB`;
export const zoomTx = (z: number) => `${z.toFixed(z < 10 ? 1 : 0).replace(".", ",")}×`;
export const celsius = (c: number) => `${c.toFixed(0)} °C`;

/** 0..1 linear → 0..1 numa escala de −60 a 0 dBFS (para os medidores). */
export function meterPos(lin: number): number {
  if (lin <= 0.000001) return 0;
  const d = 20 * Math.log10(lin);
  return Math.min(1, Math.max(0, (d + 60) / 60));
}

export function hora(ms: number): string {
  return new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function desde(segundos: number): string {
  const min = Math.floor((Date.now() / 1000 - segundos) / 60);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  return `há ${duracao(min)}`;
}
