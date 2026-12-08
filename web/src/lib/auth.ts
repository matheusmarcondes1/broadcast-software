/*
 * Quem é este controle: o id (fica no aparelho), o token do PIN, o nome e,
 * se a pessoa entrou, a conta do SOMA. A senha do SOMA vai direto do
 * navegador para o SOMA; o celular só recebe o token para conferir.
 */

const K_ID = "nd.id";
const K_TOKEN = "nd.token";
const K_NOME = "nd.nome";
const K_SOMA = "nd.soma";

function store(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export function clientId(): string {
  const s = store();
  let id = s?.getItem(K_ID);
  if (!id) {
    id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("");
    s?.setItem(K_ID, id);
  }
  return id;
}

export const getToken = () => store()?.getItem(K_TOKEN) ?? null;
export function setToken(t: string | null) {
  if (t) store()?.setItem(K_TOKEN, t);
  else store()?.removeItem(K_TOKEN);
}

export function nome(): string {
  const n = store()?.getItem(K_NOME);
  if (n) return n;
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  return "Controle";
}
export const temNome = () => !!store()?.getItem(K_NOME);
export const setNome = (n: string) => store()?.setItem(K_NOME, n.trim().slice(0, 40));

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

/* ---------------- o SOMA ---------------- */

const SOMA_URL = "https://rxzmkyjttzzpwtodqkve.supabase.co";
const SOMA_KEY = "sb_publishable_MJFR-aaQqTS1BthxYJG2kg_5XGhs9wg";

export interface Conta { nome: string; email: string; access: string; refresh: string; exp: number }

export function conta(): Conta | null {
  try { return JSON.parse(store()?.getItem(K_SOMA) ?? "null"); } catch { return null; }
}

function nomeDe(user: { email?: string; user_metadata?: Record<string, string> } | undefined, email: string): string {
  const m = user?.user_metadata ?? {};
  const e = user?.email ?? email;
  return m.nome || m.name || m.full_name || (e.split("@")[0].replace(/^./, (c) => c.toUpperCase()));
}

async function somaAuth(grant: string, body: object) {
  const r = await fetch(`${SOMA_URL}/auth/v1/token?grant_type=${grant}`, {
    method: "POST",
    headers: { apikey: SOMA_KEY, Authorization: `Bearer ${SOMA_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: r.ok, status: r.status, data: r.ok ? await r.json() : null };
}

function guardar(data: { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number; user?: { email?: string; user_metadata?: Record<string, string> } }, email: string): Conta {
  const c: Conta = {
    nome: nomeDe(data.user, email),
    email: data.user?.email ?? email,
    access: data.access_token,
    refresh: data.refresh_token,
    exp: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
  };
  store()?.setItem(K_SOMA, JSON.stringify(c));
  return c;
}

/** Entra no SOMA com e-mail e senha. Devolve null se deu certo, ou o motivo. */
export async function entrarSoma(email: string, senha: string): Promise<string | null> {
  try {
    const r = await somaAuth("password", { email: email.trim(), password: senha });
    if (r.status === 400) return "E-mail ou senha não conferem.";
    if (!r.ok) return `O SOMA respondeu ${r.status}.`;
    guardar(r.data, email.trim());
    return null;
  } catch {
    return "Sem internet para falar com o SOMA.";
  }
}

export const sairSoma = () => store()?.removeItem(K_SOMA);

/** O token do SOMA válido agora (renova se estiver vencendo), ou null. */
export async function somaToken(): Promise<string | null> {
  const c = conta();
  if (!c) return null;
  if (c.exp - 60 > Date.now() / 1000) return c.access;
  const r = await somaAuth("refresh_token", { refresh_token: c.refresh });
  if (!r.ok) { if (r.status === 400 || r.status === 401) sairSoma(); return null; }
  return guardar(r.data, c.email).access;
}
