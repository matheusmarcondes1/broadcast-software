import { getToken } from "./auth";

/** Um endereço da API com o token (para <img> e downloads). */
export function api(path: string, params: Record<string, string | number | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const t = getToken();
  if (t) q.set("token", t);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const t = getToken();
  const headers = new Headers(init.headers);
  if (t) headers.set("Authorization", `Bearer ${t}`);
  return fetch(path, { ...init, headers });
}
