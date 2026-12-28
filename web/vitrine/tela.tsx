import "@/styles.css";
import "@/nro-ui/nro-ui.js";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { dizer, ouvir } from "./canal";
import { retratoDe } from "./cena";
import { criarPonte } from "./ponte";

/* Uma tela da vitrine, dentro do quadro. O #nome diz qual: estudio, celular, entrada ou conexao. */
const qual = location.hash.slice(1) || "estudio";
document.body.className = qual === "celular" || qual === "entrada" ? "app-controle" : "app-estudio";

/* o WebSocket do celular, pela moldura */
let aberto: Falso | null = null, caido = false;
class Falso {
  readyState = 0; binaryType = ""; bufferedAmount = 0;
  onopen: (() => void) | null = null; onmessage: ((e: { data: unknown }) => void) | null = null; onclose: ((e: { code: number }) => void) | null = null;
  constructor(url: string) {
    const q = new URL(url).searchParams;
    setTimeout(() => {
      if (caido) { this.fim(1006); return; }
      aberto = this; this.readyState = 1; dizer({ v: "abre", id: q.get("id") ?? "x", kind: q.get("kind") ?? "controle", name: q.get("name") ?? "" }); this.onopen?.();
    }, 60);
  }
  send(t: string) { dizer({ v: "diz", texto: t }); }
  close() { dizer({ v: "fecha" }); this.fim(1000); }
  fim(code: number) { if (this.readyState === 3) return; this.readyState = 3; if (aberto === this) aberto = null; this.onclose?.({ code }); }
}
Object.assign(window, { WebSocket: Falso });

/* só o que src/lib/auth.ts pede por fetch: quem é o celular e a troca do PIN */
const espera = new Map<number, (ok: boolean) => void>(); let n = 0;
const j = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
window.fetch = async (u, o) => {
  if (String(u) === "/api/info") return j({ app: "neurodynamics-broadcaster", name: "Galaxy Note10+", version: "2.4.0", protocol: 2, auth: qual === "entrada" });
  const ok = await new Promise<boolean>((r) => { espera.set(++n, r); dizer({ v: "login", n, pin: JSON.parse(String(o?.body ?? "{}")).pin }); });
  return ok ? j({ token: "vitrine-token" }) : j({ erro: "pin" }, 401);
};

/* o quadro não baixa arquivo nem abre outra página */
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest?.("a[download], a[target=_blank]");
  if (a) { e.preventDefault(); void import("@/ui/recado").then((r) => r.aviso(a.hasAttribute("download") ? "No simulador, o arquivo não baixa" : "No simulador, o relatório não abre")); }
}, true);

/* nenhum receptor do Lark neste computador de mentira */
if (qual === "conexao") Object.defineProperty(navigator, "hid", { configurable: true, value: Object.assign(new EventTarget(), { getDevices: async () => [], requestDevice: async () => [] }) });
/* o estúdio abre dentro do app do computador: a bateria e o processador vêm dele */
const ponte = qual === "conexao" ? criarPonte("cabo") : qual === "estudio" ? criarPonte("pronto") : null;
if (ponte) Object.assign(window, { nd: ponte.nd });
ouvir((m) => {
  if (m.v === "texto") aberto?.onmessage?.({ data: m.texto });
  else if (m.v === "quadro") aberto?.onmessage?.({ data: m.buf });
  else if (m.v === "caiu") { caido = m.cod === 1006; aberto?.fim(m.cod); }
  else if (m.v === "volta") { caido = false; dispatchEvent(new Event("online")); }
  else if (m.v === "login") { espera.get(m.n)?.(m.ok); espera.delete(m.n); }
  else if (m.v === "etapa" && qual === "conexao") ponte?.ir(m.etapa);
});

async function abrir() {
  await Promise.all(["400 20px Archivo", "600 20px Archivo", "700 20px Archivo"].map((f) => document.fonts.load(f, "NeuroDynamics").catch(() => null)));
  const { link } = await import("@/lib/link"), { aviso } = await import("@/ui/recado"), { guardarRetrato } = await import("@/lib/retratos");
  link.toast = aviso;
  // as cenas já visitadas: na vida real, a imagem aparece quando a cena vai ao ar
  let jeito = "";
  link.subscribe(() => { const s = link.snap.state; if (!s || jeito === s.video.orientation) return; jeito = s.video.orientation; for (const c of s.scenes) guardarRetrato(s, c, retratoDe(c, jeito === "vertical")); });
  let tela: ReactNode;
  if (qual === "conexao") { const { Conexao } = await import("@/computador/Conexao"); tela = <Conexao />; }
  else {
    const { Porta } = await import("@/shared/Entrada");
    if (qual === "estudio") { const { Estudio } = await import("@/estudio/Estudio"); tela = <Porta kind="estudio"><Estudio /></Porta>; }
    else { const { Controle } = await import("@/controle/Controle"); tela = <Porta kind="controle"><Controle /></Porta>; }
  }
  createRoot(document.getElementById("root")!).render(tela);
}
void abrir();
