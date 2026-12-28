import "@/nro-ui/nro-ui.css";
import "./moldura.css";
import "@/nro-ui/nro-ui.js";
import { criarCelular, PIN } from "../mock/celular.mjs";
import type { De, Para } from "./canal";
import { desenharPrograma, desenharSala } from "./cena";
import { ETAPAS } from "./ponte";

/* A moldura: o celular de mentira, a câmera desenhada e os quadros com as telas. */
const cel = criarCelular(), S = cel.state;
S.device.version = "2.4.0";

/* ---------------- as telas ---------------- */
const TELAS = { estudio: "Estúdio", celular: "Celular", juntos: "Os dois", entrada: "Entrada", conexao: "Conexão" } as const;
type Tela = keyof typeof TELAS;
/** Os quadros de cada tela: qual página e o tamanho do aparelho. */
const QUADROS: Record<Tela, { p: string; w: number; h: number; cel?: boolean; t: string }[]> = {
  estudio: [{ p: "estudio", w: 1440, h: 900, t: "Estúdio" }],
  celular: [{ p: "celular", w: 390, h: 800, cel: true, t: "Controle em pé" }, { p: "celular", w: 800, h: 390, cel: true, t: "Controle deitado" }],
  juntos: [{ p: "estudio", w: 1440, h: 900, t: "Estúdio" }, { p: "celular", w: 390, h: 800, cel: true, t: "Controle" }],
  entrada: [{ p: "entrada", w: 390, h: 800, cel: true, t: "Entrada" }],
  conexao: [{ p: "conexao", w: 1280, h: 800, t: "Conexão no computador" }],
};
const palco = document.getElementById("palco")!, qualTela = document.getElementById("telas")!, sit = document.getElementById("situacao") as HTMLSelectElement, rot = document.getElementById("rotulo")!, dica = document.getElementById("dica")!;
interface Liga { win: Window; c: ReturnType<typeof cel.entrar> | null }
let ligas: Liga[] = [], tela: Tela = "estudio";
const manda = (w: Window, m: De, t?: Transferable[]) => w.postMessage(m, "*", t);

const VAO = 40;
function escala() {
  const vaos = 2 * parseFloat(getComputedStyle(palco).paddingLeft), livre = palco.clientWidth - vaos, alto = palco.clientHeight - vaos, l = [...palco.querySelectorAll<HTMLElement>(".quadro")];
  const q = QUADROS[tela], estreito = livre < 760 && q.length > 1;
  // lado a lado, todos na mesma altura; em janela estreita, um embaixo do outro
  palco.classList.toggle("empilha", estreito);
  if (tela === "juntos" && !estreito) {
    const h = Math.min(alto, (livre - VAO) / (1440 / 900 + 390 / 800)); l.forEach((e, i) => poe(e, q[i], h / q[i].h)); return;
  }
  const k = estreito ? 0 : Math.min(1, (livre - VAO * (q.length - 1)) / q.reduce((a, x) => a + x.w, 0), alto / Math.max(...q.map((x) => x.h)));
  const amplia = q.length === 1 && !q[0].cel;
  l.forEach((e, i) => {
    if (amplia && livre / alto > 1.2) { // o estúdio e a conexão ocupam a janela toda, no tamanho de verdade quando cabe
      const e1 = Math.min(1, livre / 1360, alto / (tela === "estudio" ? 850 : 700)); poe(e, { ...q[i], w: Math.round(livre / e1), h: Math.round(alto / e1) }, e1);
    } else poe(e, q[i], estreito ? Math.min(1, livre / q[i].w) : k);
  });
}
function poe(e: HTMLElement, q: { w: number; h: number }, k: number) {
  e.style.width = `${q.w * k}px`; e.style.height = `${q.h * k}px`;
  const f = e.querySelector("iframe")!; f.style.width = `${q.w}px`; f.style.height = `${q.h}px`; f.style.transform = `scale(${k})`;
}

function abrir(t: Tela) {
  tela = t; ligas.forEach((l) => l.c?.sair()); ligas = [];
  qualTela.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.k === t)));
  palco.replaceChildren(...QUADROS[t].map((q) => {
    const d = document.createElement("div"); d.className = `quadro${q.cel ? " cel" : ""}`;
    const f = document.createElement("iframe"); f.title = q.t; f.setAttribute("sandbox", "allow-scripts allow-forms"); f.src = `tela.html#${q.p}`; d.append(f); return d;
  }));
  opcoes(); escala();
}

/* ---------------- a conversa com cada tela ---------------- */
addEventListener("message", (e) => {
  const w = e.source as Window, m = e.data as Para;
  if (!m?.v || ![...palco.querySelectorAll("iframe")].some((f) => f.contentWindow === w)) return;
  let l = ligas.find((x) => x.win === w);
  if (!l) ligas.push((l = { win: w, c: null }));
  if (m.v === "abre") {
    l.c?.sair();
    const liga = l, est = m.kind === "estudio";
    l.c = cel.entrar({ id: m.id, kind: m.kind, name: est ? "Estúdio" : m.name === "Controle" || !m.name ? "Bia" : m.name, device: est ? "Windows" : "iPhone", ip: est ? "192.168.0.31" : "192.168.0.18", trusted: est, enviar: (x: string) => manda(w, { v: "texto", texto: x }), fechar: (cod: number) => { liga.c = null; manda(w, { v: "caiu", cod }); } });
    if (situacao === "fora") cair();
  } else if (m.v === "diz") l.c?.receber(m.texto.replace('"name":"Controle"', '"name":"Bia"'));
  else if (m.v === "fecha") { l.c?.sair(); l.c = null; }
  else if (m.v === "login") setTimeout(() => manda(w, { v: "login", n: m.n, ok: m.pin === PIN }), 350);
  else if (m.v === "vai") abrir(m.tela as Tela);
});

/* ---------------- a imagem ---------------- */
const tl = { program: document.createElement("canvas"), camera: document.createElement("canvas") };
let ocupado = false;
async function quadro() {
  const quem = { program: ligas.filter((l) => l.c?.quer().program), camera: ligas.filter((l) => l.c?.quer().camera) };
  if (ocupado || document.hidden || (!quem.program.length && !quem.camera.length)) return;
  ocupado = true;
  const v = S.video.orientation === "vertical", t = performance.now() / 1000, fala = Math.floor(t / 5) % 2;
  for (const k of ["program", "camera"] as const) {
    if (!quem[k].length) continue;
    const c = tl[k], g = k === "program" ? 960 : 640; [c.width, c.height] = v ? [Math.round(g * 9 / 16), g] : [g, Math.round(g * 9 / 16)];
    const x = c.getContext("2d")!;
    if (k === "program") desenharPrograma(x, c.width, c.height, S, t, fala); else desenharSala(x, c.width, c.height, { yaw: S.gimbal.yaw, pitch: S.gimbal.pitch, zoom: 1 }, t, fala);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82)); if (!b) continue;
    const j = new Uint8Array(await b.arrayBuffer());
    for (const l of quem[k]) { const m = new Uint8Array(j.length + 1); m[0] = k === "program" ? 1 : 2; m.set(j, 1); manda(l.win, { v: "quadro", buf: m.buffer }, [m.buffer]); }
  }
  ocupado = false;
}
setInterval(() => void quadro(), 100);

/* ---------------- as situações ---------------- */
let situacao = "parado";
const cair = () => ligas.forEach((l) => { l.c?.sair(); l.c = null; manda(l.win, { v: "caiu", cod: 1006 }); });
/* o último minuto, contado segundo a segundo como o celular contaria: a mesa abre com os históricos cheios */
function minuto() {
  const { seconds: g, bytes: gb } = S.record, { seconds: a, bytes: ab } = S.live;
  for (let i = 90; i >= 0; i--) {
    const onda = i ? Math.sin(i / 7) * 0.5 + Math.sin(i / 2.3) * 0.3 : 0;
    if (S.record.active) Object.assign(S.record, { seconds: g - i, bytes: Math.round(gb - i * 3e6 + onda * 4e6) });
    if (S.live.state === "ao_vivo") Object.assign(S.live, { seconds: a - i, bytes: Math.round(ab - i * S.live.bitrateKbps * 120 + onda * 9e5) });
    cel.publicar();
  }
}
const SITUACOES: Record<string, [string, () => void]> = {
  parado: ["Tudo parado", () => {}],
  gravando: ["Gravando", () => { S.record = { active: true, seconds: 754, bytes: 3e9, last: null }; }],
  aovivo: ["Ao vivo e gravando", () => { S.record = { active: true, seconds: 2041, bytes: 6.1e9, last: null }; S.live.state = "ao_vivo"; S.live.seconds = 1986; S.live.bytes = 1.9e9; S.rtspClients = 1; S.activeScene = "ana"; Object.assign(S.gimbal, { yaw: -24, pitch: 4 }); S.view.zoom = 2.4; S.lowerThird = { ...S.lowerThirds[0] }; }],
  tela: ["Tela no ar", () => { cel.comando({ c: "cover.show", kind: "voltamos" }); }],
  caiu: ["A transmissão caiu", () => { S.record = { active: true, seconds: 1320, bytes: 5e9, last: null }; S.live.state = "erro"; S.live.detail = "O YouTube recusou a chave. Copie de novo no YouTube Studio."; }],
  quente: ["Celular quente", () => { S.device.temperature = 43.2; S.device.thermal = 2; Object.assign(S.vitals, { level: "alerta", tempTrend: 1.4, headroom: 0.2, reason: "O celular está a 43 °C e esquentando. Tire do sol ou aponte um ventilador." }); }],
  bateria: ["Bateria no fim", () => { S.device.battery = 9; Object.assign(S.vitals, { level: "critico", etaMin: 14, reason: "A bateria acaba em 14 min. Ligue o carregador agora." }); }],
  gimbal: ["Gimbal desligado", () => { Object.assign(S.gimbal, { state: "desligado", found: [], error: null }); }],
  empe: ["Celular em pé, 9:16", () => { S.video.orientation = "vertical"; }],
  fora: ["Sem conexão", cair],
};
const base = JSON.stringify(S);
function ir(k: string) {
  const antes = situacao; situacao = k;
  cel.comando({ c: "move.stop" });
  const gente = S.people; Object.assign(S, JSON.parse(base), { people: gente });
  SITUACOES[k][1]();
  if (antes === "fora" && k !== "fora") ligas.forEach((l) => manda(l.win, { v: "volta" }));
  minuto();
}

function opcoes() {
  const con = tela === "conexao", l = con ? ETAPAS.map(([k, r]) => [k, r]) : Object.entries(SITUACOES).map(([k, [r]]) => [k, r]);
  rot.textContent = con ? "Etapa" : "Situação";
  sit.replaceChildren(...l.map(([k, r]) => new Option(r, k))); sit.value = con ? "cabo" : situacao;
  dica.textContent = tela === "entrada" ? `PIN do simulador: ${PIN}` : tela === "juntos" ? "O controle e o estúdio mexem no mesmo celular" : "";
  document.getElementById("escolha")!.hidden = tela === "entrada";
}
sit.addEventListener("change", () => { if (tela === "conexao") palco.querySelectorAll("iframe").forEach((f) => manda(f.contentWindow!, { v: "etapa", etapa: sit.value })); else ir(sit.value); });

qualTela.replaceChildren(...(Object.keys(TELAS) as Tela[]).map((k) => { const b = document.createElement("button"); b.type = "button"; b.role = "tab"; b.dataset.k = k; b.textContent = TELAS[k]; b.onclick = () => { location.hash = k; }; return b; }));
const daBarra = () => { const k = location.hash.slice(1) as Tela; return k in TELAS ? k : innerWidth < 760 ? "celular" : "estudio"; };
addEventListener("hashchange", () => abrir(daBarra()));
new ResizeObserver(escala).observe(palco);
void document.fonts.load("700 20px Archivo", "N").then(() => document.fonts.load("400 20px Archivo", "N")).catch(() => null).then(() => abrir(daBarra()));
Object.assign(window, { vitrine: { cel, ir } });
