import type { EngineState, Scene } from "@/lib/types";
import { disposicao, telaDe } from "../mock/celular.mjs";
import { CORES, linha, manchas } from "../mock/linha.mjs";
import logoBranca from "../../android/app/src/main/assets/logos/imagotipo-branco.png";

/*
 * A câmera desenhada: uma sala de conversa, duas pessoas e um quadro. O mundo
 * é medido em graus, como o gimbal: x é o giro, y a inclinação (para baixo).
 */
const FOV = 77;
type C = CanvasRenderingContext2D;
export interface Olhar { yaw: number; pitch: number; zoom: number }

function luz(c: C, x: number, y: number, r: number, cor: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, cor); g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
const caixa = (c: C, x: number, y: number, w: number, h: number, r: number, cor: string) => { c.fillStyle = cor; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };

function pessoa(c: C, x: number, p: { pele: string; sombra: string; roupa: string; roupa2: string; cabelo: string; longo: boolean }, t: number, fala: boolean) {
  const b = Math.sin(t * 0.9 + x) * 0.18, cab = Math.sin(t * (fala ? 2.6 : 0.7) + x) * (fala ? 0.32 : 0.12);
  c.save(); c.translate(x, b);
  // tronco
  c.fillStyle = p.roupa; c.beginPath(); c.moveTo(-9.4, 16); c.bezierCurveTo(-9.6, 7.5, -7.4, 4.6, -2.6, 3.4); c.lineTo(2.6, 3.4); c.bezierCurveTo(7.4, 4.6, 9.6, 7.5, 9.4, 16); c.fill();
  c.fillStyle = p.roupa2; c.beginPath(); c.moveTo(-2.7, 3.4); c.lineTo(0, 7.6); c.lineTo(2.7, 3.4); c.closePath(); c.fill();
  c.save(); c.translate(cab * 0.5, 0); c.rotate(cab * 0.05);
  if (p.longo) { c.fillStyle = p.cabelo; c.beginPath(); c.ellipse(0, -2.4, 4.7, 6.2, 0, 0, 7); c.fill(); }
  // pescoço e rosto
  caixa(c, -1.5, -0.6, 3, 5.2, 1.3, p.sombra);
  c.fillStyle = p.pele; c.beginPath(); c.ellipse(0, -3.2, 3.25, 4.2, 0, 0, 7); c.fill();
  // cabelo por cima
  c.fillStyle = p.cabelo; c.beginPath();
  if (p.longo) { c.moveTo(-3.7, -2.2); c.bezierCurveTo(-4.4, -8.6, 4.4, -8.8, 3.8, -2.2); c.bezierCurveTo(3, -5, 1, -6, -1.2, -6); c.bezierCurveTo(-2.4, -5.6, -3.2, -4.4, -3.7, -2.2); }
  else { c.moveTo(-3.5, -3.4); c.bezierCurveTo(-4.1, -8.8, 4.1, -8.8, 3.5, -3.4); c.bezierCurveTo(3, -5.6, 2, -6, 0, -6); c.bezierCurveTo(-2, -6, -3, -5.6, -3.5, -3.4); }
  c.fill();
  // óculos e boca, só o traço
  c.strokeStyle = "rgba(11,18,16,.62)"; c.lineWidth = 0.17; c.lineCap = "round";
  if (!p.longo) { c.beginPath(); c.roundRect(-2.3, -3.9, 1.9, 1.4, 0.5); c.roundRect(0.4, -3.9, 1.9, 1.4, 0.5); c.moveTo(-0.4, -3.4); c.lineTo(0.4, -3.4); c.stroke(); }
  else { c.beginPath(); c.arc(-1.3, -3.2, 0.42, 3.5, 5.9); c.moveTo(1.7, -3.35); c.arc(1.3, -3.2, 0.42, 5.9, 3.5, true); c.stroke(); }
  c.beginPath(); const boca = fala ? 0.25 + Math.abs(Math.sin(t * 7)) * 0.45 : 0.12;
  c.ellipse(0, -0.9, 0.85, boca, 0, 0, Math.PI); c.stroke();
  c.restore();
  // o transmissor do Lark
  caixa(c, 2.6, 6.2, 1.25, 1.7, 0.35, "#0B1210"); c.fillStyle = "#93E8DB"; c.beginPath(); c.arc(3.2, 6.8, 0.2, 0, 7); c.fill();
  c.restore();
}

/** A sala vista de um ponto do gimbal, com um zoom. */
export function desenharSala(c: C, w: number, h: number, o: Olhar, t: number, fala: number) {
  const s = (Math.max(w, h) * o.zoom) / FOV;
  c.save(); c.fillStyle = "#050807"; c.fillRect(0, 0, w, h);
  c.translate(w / 2, h / 2); c.scale(s, s); c.translate(-o.yaw, o.pitch);
  const g = c.createLinearGradient(0, -34, 0, 24); g.addColorStop(0, "#061714"); g.addColorStop(0.55, "#0E3A34"); g.addColorStop(1, "#0A211D");
  c.fillStyle = g; c.fillRect(-190, -90, 380, 180);
  luz(c, -24, -10, 34, "rgba(0,121,107,.42)"); luz(c, 24, -12, 32, "rgba(255,196,148,.13)"); luz(c, 58, -12, 34, "rgba(147,232,219,.16)");
  // painel ripado
  for (let i = 0; i < 22; i++) caixa(c, -66 + i * 1.55, -26, 0.95, 60, 0.2, i % 5 === 2 ? "#0F4A41" : "#0A2D28");
  // janela à noite
  caixa(c, -104, -22, 24, 27, 0.6, "#0A1622"); for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,214,150,${0.25 + ((i * 37) % 50) / 100})`; c.fillRect(-102 + ((i * 7.3) % 20), -4 + ((i * 3.1) % 7), 0.7, 0.9); }
  c.fillStyle = "#12201D"; c.fillRect(-92.4, -22, 0.8, 27);
  // o anel de luz
  c.lineWidth = 0.7; c.strokeStyle = "rgba(147,232,219,.72)"; c.beginPath(); c.arc(0, -7, 9.5, 0, 7); c.stroke(); luz(c, 0, -7, 17, "rgba(147,232,219,.13)");
  // o quadro branco
  caixa(c, 42.6, -20.4, 31.8, 21.8, 0.7, "#24332F"); caixa(c, 43.4, -19.6, 30.2, 20.2, 0.4, "#E8EDEB");
  c.strokeStyle = "#0B1210"; c.lineWidth = 0.28; c.beginPath(); c.moveTo(46.4, -16.4); c.lineTo(46.4, -4); c.lineTo(59, -4); c.stroke();
  c.strokeStyle = "#00594F"; c.lineWidth = 0.55; c.beginPath(); c.moveTo(46.6, -5); for (let i = 0; i <= 24; i++) c.lineTo(46.6 + i * 0.5, -5 - 8.6 / (1 + Math.exp(-(i - 12) / 2.6))); c.stroke();
  c.strokeStyle = "rgba(11,18,16,.55)"; c.lineWidth = 0.32; for (const [y, l] of [[-16, 9], [-14, 7], [-12, 8.4]]) { c.beginPath(); c.moveTo(62, y); c.lineTo(62 + l, y); c.stroke(); }
  caixa(c, 62, -9, 4, 4, 0.2, "#CEDC00"); caixa(c, 67.4, -9, 4, 4, 0.2, "#93E8DB");
  // as pessoas e a mesa
  pessoa(c, -24, { pele: "#B97F5E", sombra: "#9E6A4C", roupa: "#0F8372", roupa2: "#DCE6E2", cabelo: "#241812", longo: true }, t, fala === 0);
  pessoa(c, 22, { pele: "#7C4E35", sombra: "#683F2A", roupa: "#C9CFC9", roupa2: "#2C3936", cabelo: "#120D0B", longo: false }, t, fala === 1);
  const m = c.createLinearGradient(0, 13, 0, 34); m.addColorStop(0, "#5A4434"); m.addColorStop(0.08, "#3B2C21"); m.addColorStop(1, "#150F0B");
  c.fillStyle = m; c.beginPath(); c.roundRect(-46, 13, 92, 50, 1); c.fill();
  // o que está sobre a mesa
  c.fillStyle = "#1B2623"; c.beginPath(); c.moveTo(8.5, 13.4); c.lineTo(10.4, 6.8); c.lineTo(19.2, 6.8); c.lineTo(20.8, 13.4); c.fill(); c.fillStyle = "#93E8DB"; c.beginPath(); c.arc(14.8, 10, 0.42, 0, 7); c.fill();
  caixa(c, -10.6, 9.8, 3.2, 3.8, 0.5, "#E8EDEB"); c.strokeStyle = "#E8EDEB"; c.lineWidth = 0.45; c.beginPath(); c.arc(-7.2, 11.5, 1.1, -1.4, 1.4); c.stroke();
  caixa(c, -37, 12.4, 9, 1.1, 0.2, "#CEDC00"); caixa(c, -36.2, 11.5, 8, 0.9, 0.2, "#93E8DB");
  c.restore();
  const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.68); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.42)");
  c.fillStyle = v; c.fillRect(0, 0, w, h);
}

/* ---------------- as telas do kit ---------------- */
const ESPERA: Record<string, Record<string, [string, string]>> = {
  pt: { breve: ["Iniciaremos em breve", "Já já a transmissão começa."], voltamos: ["Voltamos já", "Fique por aqui."], pausa: ["Intervalo", "Voltamos em instantes."], fim: ["Obrigado por assistir", "Até a próxima."], tecnico: ["Estamos ajustando o sinal", "Já voltamos."] },
  en: { breve: ["Starting soon", "We'll be live in a moment."], voltamos: ["We'll be right back", "Stay with us."], pausa: ["Intermission", "Back in a few minutes."], fim: ["Thanks for watching", "See you next time."], tecnico: ["Adjusting the signal", "Back in a moment."] },
};
/** Um número entre 0 e 1, sempre o mesmo para o mesmo ponto. */
const acaso = (i: number, k: number) => Math.abs((Math.sin((i + 1) * k) * 43758.5453) % 1);
const letra = (px: number, peso = 400) => `${peso} ${px}px Archivo, sans-serif`;

const LOGO = new Image(); LOGO.src = logoBranca;
type Nova = { kind: string; title: string; subtitle: string; extra: string; background: string; content: string };
/** As telas sobre a linha animada e as combinações do estúdio, com as medidas do celular. */
function desenharNova(c: C, w: number, h: number, k: Nova, t: number) {
  const cor = CORES[k.background as keyof typeof CORES], mede = (x: string, tam: number, peso: number) => { c.letterSpacing = `${peso > 400 ? -tam * 0.03 : 0}px`; c.font = letra(tam, peso); return c.measureText(x).width; };
  c.save(); const d = disposicao(k, w, h, mede); c.fillStyle = cor?.base ?? "#050807"; c.fillRect(0, 0, w, h);
  if (cor) {
    for (const [x, y, rx, ry, tom, f] of manchas(k.background, t) as [number, number, number, number, string, number][]) { c.save(); c.translate(x * w, y * h); c.scale(rx * w, ry * h); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, tom + Math.round(f * 255).toString(16).padStart(2, "0")); g.addColorStop(1, `${tom}00`); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = cor.ponto; for (const [x, y, r, o] of linha(w, h, { zonas: d.zonas, ...d.op })(t)) { c.globalAlpha = o; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } c.globalAlpha = 1;
  } else if (k.background === "ceu") for (let i = 0; i < 26; i++) { c.globalAlpha = 0.35; c.fillStyle = i % 7 ? "#E8EDEB" : "#CEDC00"; c.beginPath(); c.arc(acaso(i, 12.9898) * w, acaso(i, 78.233) * h, Math.min(w, h) * 0.0022, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  if (d.logo && LOGO.complete && LOGO.width) { const f = document.createElement("canvas"); f.width = Math.ceil(d.logo.l); f.height = Math.ceil(d.logo.a); const x = f.getContext("2d")!; x.drawImage(LOGO, 0, 0, f.width, f.height); x.globalCompositeOperation = "source-in"; x.fillStyle = cor?.ponto ?? "#FFFFFF"; x.fillRect(0, 0, f.width, f.height); c.drawImage(f, d.logo.x, d.logo.y); }
  c.textAlign = "left"; c.fillStyle = cor?.tinta ?? "#FFFFFF"; for (const x of d.textos) { mede(x.t, x.tam, x.peso); c.fillText(x.t, x.x, x.y); }
  c.restore();
}

export function desenharTela(c: C, w: number, h: number, s: EngineState, k: { kind: string; bg?: string; lang?: string; content?: string; title?: string; subtitle?: string }, t: number) {
  const nova = telaDe(s, k); if (k.kind !== "preto" && (nova.content || nova.background in CORES)) return desenharNova(c, w, h, nova, t);
  const q = Math.min(w, h) / 100, tx = s.covers.texts[k.kind], espera = ESPERA[k.lang ?? s.covers.lang]?.[k.kind] ?? ESPERA.pt[k.kind];
  const liso = k.kind === "preto" || (!espera && (k.bg ?? s.covers.background) === "preto");
  c.save(); c.globalAlpha *= 1; c.fillStyle = k.kind === "preto" ? "#000" : "#050807"; c.fillRect(0, 0, w, h);
  if (!liso && !espera) { const g = c.createRadialGradient(w * 0.78, h * 0.1, 0, w * 0.78, h * 0.1, w); g.addColorStop(0, "#00594F"); g.addColorStop(0.55, "#00352F"); g.addColorStop(1, "#050807"); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  if (!liso) for (let i = 0; i < 34; i++) { c.globalAlpha = 0.12 + 0.5 * Math.abs(Math.sin(t / 2 + i * 1.7)); c.fillStyle = i % 9 ? "#E8EDEB" : "#CEDC00"; c.beginPath(); c.arc(acaso(i, 12.9898) * w, acaso(i, 78.233) * h, q * 0.22, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  if (espera) {
    for (let i = 0; i < 9; i++) { const l = i % 3, n = (i / 3) | 0; c.globalAlpha = 0.2 + 0.8 * Math.max(0, Math.sin(t * 2 - (l + n) * 0.7)); caixa(c, w / 2 - q * 3.4 + l * q * 2.4, h * 0.27 + n * q * 2.4, q * 2, q * 2, q * 0.6, i === 4 ? "#CEDC00" : "#E8EDEB"); }
    c.globalAlpha = 1; c.fillStyle = "#CEDC00"; c.fillRect(w / 2 - q * 3, h * 0.5, q * 6, q * 0.5);
    c.textAlign = "center"; c.fillStyle = "#E8EDEB"; c.letterSpacing = `${-q * 0.15}px`; c.font = letra(q * (h > w ? 6.4 : 7.4), 700); c.fillText(espera[0], w / 2, h * 0.63);
    c.letterSpacing = "0px"; c.fillStyle = "#9AA5A1"; c.font = letra(q * 3.6); c.fillText(espera[1], w / 2, h * 0.63 + q * 7);
  } else if (tx && k.kind !== "fundo" && k.kind !== "preto") {
    c.textAlign = "left"; c.fillStyle = "#E8EDEB"; c.letterSpacing = `${-q * 0.4}px`; c.font = letra(q * (h > w ? 8 : 11), 700); c.fillText(tx.title, q * 8, h - q * 26, w - q * 16);
    c.letterSpacing = "0px"; c.fillStyle = "#CEDC00"; c.fillRect(q * 8, h - q * 21, q * 9, q * 0.5);
    c.fillStyle = "#C4CCC9"; c.font = letra(q * 4); c.fillText(tx.subtitle, q * 8, h - q * 13, w - q * 16);
    if (tx.extra) { c.fillStyle = "#9AA5A1"; c.font = letra(q * 3); c.fillText(tx.extra, q * 8, h - q * 7); }
  }
  c.restore();
}

function desenharTarja(c: C, w: number, h: number, s: EngineState, k: number) {
  const lt = s.lowerThird; if (!lt) return;
  const q = Math.min(w, h) / 100, claro = s.lowerThirdStyle.estilo === "claro", dir = s.lowerThirdStyle.position === "dir";
  c.save(); c.letterSpacing = `${-q * 0.19}px`; c.font = letra(q * 6.4, 700); const l1 = c.measureText(lt.name).width; c.letterSpacing = "0px"; c.font = letra(q * 2.9); const l2 = c.measureText(lt.role).width;
  const larg = Math.max(l1, l2) + q * 3.6, x = dir ? w - q * 6 - larg : q * 6, y = h - q * 7, alt = q * (lt.role ? 13 : 8.4);
  c.globalAlpha = k; const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, claro ? "rgba(232,237,235,.82)" : "rgba(5,8,7,.78)"); g.addColorStop(1, "rgba(0,0,0,0)");
  c.save(); c.translate(x + larg * 0.45, y - alt * 0.4); c.scale(q * 55, q * 30); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  c.fillStyle = "#CEDC00"; c.fillRect(x, y - alt, q * 0.5, alt * k);
  c.beginPath(); c.rect(x, y - alt, larg + q * 4, alt); c.clip();
  c.fillStyle = claro ? "#1d1d1f" : "#E8EDEB"; c.letterSpacing = `${-q * 0.19}px`; c.font = letra(q * 6.4, 700); c.fillText(lt.name, x + q * 3.6, y - alt + q * 6.2 + (1 - k) * q * 7);
  c.letterSpacing = "0px"; c.font = letra(q * 2.9); if (lt.role) c.fillText(lt.role, x + q * 3.6, y - q * 1.6 + (1 - k) * q * 7);
  c.restore();
}

/* O que entra e o que sai de cena, com o tempo de cada um. */
const mistura = { tela: 0, tarja: 0, ult: 0, kind: "", lt: null as EngineState["lowerThird"], st: 0 };
export function desenharPrograma(c: C, w: number, h: number, s: EngineState, t: number, fala: number) {
  const dt = Math.min(0.3, t - mistura.ult); mistura.ult = t;
  if (s.cover) mistura.kind = s.cover.kind;
  if (s.lowerThird) mistura.lt = s.lowerThird;
  mistura.tela = Math.max(0, Math.min(1, mistura.tela + (s.cover ? dt : -dt) / 0.6)); mistura.tarja = Math.max(0, Math.min(1, mistura.tarja + (s.lowerThird ? dt : -dt) / 0.7));
  desenharSala(c, w, h, { yaw: s.gimbal.yaw, pitch: s.gimbal.pitch, zoom: s.view.zoom }, t, fala);
  if (mistura.tela) { c.save(); c.globalAlpha = mistura.tela; const f = document.createElement("canvas"); f.width = w; f.height = h; desenharTela(f.getContext("2d")!, w, h, s, { kind: mistura.kind }, t); c.drawImage(f, 0, 0); c.restore(); }
  if (mistura.tarja) desenharTarja(c, w, h, { ...s, lowerThird: mistura.lt }, 1 - (1 - mistura.tarja) ** 3);
  if (s.covers.logoBug && !s.cover) { const q = Math.min(w, h) / 100; c.save(); c.globalAlpha = 0.86; c.fillStyle = "#E8EDEB"; c.textAlign = "right"; c.font = letra(q * 3.4, 600); c.fillText("NeuroDynamics", w - q * 5, q * 8); c.restore(); }
  // a vinheta: a faixa em Cortex atravessa a imagem
  mistura.st = s.stingPlaying ? mistura.st + dt / 1.4 : 0;
  if (mistura.st) { const k = mistura.st * 2.2 - 0.6; c.save(); c.transform(1, 0, -0.3, 1, 0, 0); c.fillStyle = "#00594F"; c.fillRect((k - 0.6) * w, 0, w * 0.72, h); c.fillStyle = "#CEDC00"; c.fillRect((k + 0.12) * w, 0, w * 0.012, h); c.restore(); }
}

export function foto(w: number, h: number, f: (c: C) => void): string {
  const k = document.createElement("canvas"); k.width = w; k.height = h; f(k.getContext("2d")!); return k.toDataURL("image/jpeg", 0.82);
}
export const retratoDe = (s: Scene, vertical: boolean) => { const [w, h] = vertical ? [180, 320] : [320, 180]; return foto(w, h, (c) => desenharSala(c, w, h, s, 2, 0)); };
