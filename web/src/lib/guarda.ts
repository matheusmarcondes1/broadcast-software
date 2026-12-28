/* O que fica neste aparelho. Em janela anônima ou quadro isolado o navegador
   recusa o armazenamento: aí nada é guardado e a tela segue igual. */
export function ler(k: string): string | null {
  try { return window.localStorage.getItem(k); } catch { return null; }
}
export function gravar(k: string, v: string | null) {
  try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* sem armazenamento */ }
}
export function lerJson<T>(k: string, padrao: T): T {
  try { return { ...padrao, ...JSON.parse(ler(k) ?? "{}") }; } catch { return padrao; }
}
