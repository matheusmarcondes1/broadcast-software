/* A linha de círculos parada, com a luz passando: o fundo animado das telas.
   A mesma conta de scripts/sting/linha/linha.js, no brand, e de video/Linha.kt, no celular
   (LinhaTest confere os três). Os círculos não saem do lugar: crescem e diminuem em toda a tela,
   e perto da logo ou do texto se aquietam. O laço dura 10 s e fecha sem emenda. */
export const LACO = 10;
export const CORES = {
  "linha-verde": { base: "#00594F", ponto: "#FFFFFF", tinta: "#FFFFFF" },
  "linha-preta": { base: "#050807", ponto: "#FFFFFF", tinta: "#FFFFFF" },
  "linha-branca": { base: "#FFFFFF", ponto: "#00594F", tinta: "#0B1210" },
};
const TAU = Math.PI * 2, ONDAS = [[1.15, .55, 2, .46], [.70, -1.05, 1, .30], [2.10, .80, 3, .24]], PASSA = .85;
const suave = (x) => (x = Math.min(1, Math.max(0, x)), x * x * (3 - 2 * x));
const luz = (d) => Math.exp(-((d / (d > 0 ? .045 : .26)) ** 2));

/** zonas: as caixas [x, y, larg, alt] da logo e do texto. Devolve t => [[x, y, raio, opacidade], …]. */
export function linha(w, h, { zonas = [], centro, semente = 1 } = {}) {
  const S = Math.sqrt(w * h), passo = .0245 * S, s = semente * 7.3, alto = h > w * 1.1, c0 = centro ?? (alto ? .62 : .66), casas = [];
  for (let y = passo / 2; y < h; y += passo) for (let x = passo / 2; x < w; x += passo) {
    const u = x / w, c = c0 + (alto ? .10 : .16) * Math.sin(u * 5.2 + s) + .05 * Math.sin(u * 11 + s * 2.1);
    const k = Math.max(0, 1 - Math.abs(y / h - c) / ((alto ? .13 : .2) + (alto ? .07 : .12) * Math.sin(u * 3 + s)));
    let d = Infinity; for (const [zx, zy, zl, za] of zonas) d = Math.min(d, Math.hypot(Math.max(0, zx - x, x - zx - zl), Math.max(0, zy - y, y - zy - za)));
    casas.push({ x, y, u, k, z: zonas.length ? .12 + .88 * suave(d / (passo * 4.5)) : 1 });
  }
  return (t) => {
    const f = (t / 5 % 1) * PASSA, q = t / LACO % 1;
    return casas.map(({ x, y, u, k, z }) => {
      let l = 0; for (let j = -1; j < 4; j++) l += luz(u - (f + j * PASSA - .35));
      let v = 0; ONDAS.forEach(([i, j, n, p], e) => { v += p * Math.sin(TAU * (x / S * i + y / S * j - n * q) + s + e * 2.1); });
      const n = suave(.5 + v * .62), fora = (1 - Math.min(1, k * 1.6)) * z;
      return [x, y, (k ** 1.6 * .42 * (.70 + .34 * n) + .045 + .185 * n ** 1.5 * fora) * passo, Math.min(1, .10 + .24 * k + .66 * k ** .8 * Math.min(1, l) + .17 * n * fora)];
    });
  };
}

/** As manchas do fundo, em fração da tela: [x, y, raio na horizontal, raio na vertical, cor, força]. Na preta elas passeiam. */
export function manchas(cor, t) {
  if (cor === "linha-branca") return [];
  if (cor === "linha-verde") return [[0, 1, .648, .504, "#00352F", 1], [.92, 0, .665, .49, "#2C9384", .62]];
  const q = t / LACO % 1, c = (n, f) => Math.cos(TAU * (n * q + f)), a = 1 + .12 * c(1, .30), b = 1 + .14 * c(1, .75);
  return [[.16 + .26 * c(1, .50), .90 + .16 * c(1, .25) + .05 * c(2, .1), .65 * a, .50 * a, "#00352F", 1], [.74 + .24 * c(1, .05), .10 + .20 * c(1, .80) + .05 * c(2, .6), .66 * b, .49 * b, "#00594F", .8]];
}
