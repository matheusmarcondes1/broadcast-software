import { gravar, ler } from "./guarda";

/*
 * Quem é este controle: o id (fica no aparelho), o token do PIN e o nome.
 * O acesso é o PIN do celular; a conta do SOMA não entra aqui.
 */

const K_ID = "nd.id";
const K_TOKEN = "nd.token";
const K_NOME = "nd.nome";

// limpa o que versões antigas guardavam
gravar("nd.soma", null);

export function clientId(): string {
  let id = ler(K_ID);
  if (!id) {
    id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("");
    gravar(K_ID, id);
  }
  return id;
}

let token = ler(K_TOKEN);
export const getToken = () => token;
export function setToken(t: string | null) { token = t; gravar(K_TOKEN, t); }

export function nome(kind = "controle"): string {
  const n = ler(K_NOME);
  if (n) return n;
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  return kind === "estudio" ? "Estúdio" : "Controle";
}
export const temNome = () => !!ler(K_NOME);
export const setNome = (n: string) => gravar(K_NOME, n.trim().slice(0, 40));

/* ---------------- o PIN ---------------- */

export interface Info { app: string; name: string; version: string; protocol: number; auth: boolean }

export async function info(): Promise<Info | null> {
  try {
    const r = await fetch("/api/info", { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Troca o PIN por um token. Devolve null se deu certo, ou o motivo. */
export async function entrar(pin: string): Promise<string | null> {
  try {
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: pin.trim() }) });
    if (r.status === 429) return "Muitas tentativas. Espere 5 minutos.";
    if (!r.ok) return "PIN errado. Confira na tela do celular.";
    const { token } = await r.json();
    setToken(token);
    return null;
  } catch {
    return "O celular não respondeu. Os dois estão na mesma rede?";
  }
}

/** O token que o app do computador passa ao abrir o estúdio (#token=…): guarda e limpa o endereço. */
export function tokenDoEndereco(): boolean {
  const m = /(?:^|[#&])token=([^&]{8,400})/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, "", location.pathname + location.search);
  try { setToken(decodeURIComponent(m[1])); return true; } catch { return false; }
}

/** O PIN que veio no QR (#pin=123456): entra e limpa o endereço. */
export function pinDoEndereco(): string | null {
  const m = /(?:^|[#&])pin=(\d{4,8})/.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, "", location.pathname + location.search);
  return m[1];
}
