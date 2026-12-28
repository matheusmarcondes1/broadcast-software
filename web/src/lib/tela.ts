import { useSyncExternalStore } from "react";

/** A tela cabe nesta condição? Para o que muda de estrutura, não só de tamanho. */
export function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (f) => { const m = matchMedia(q); m.addEventListener("change", f); return () => m.removeEventListener("change", f); },
    () => matchMedia(q).matches,
    () => false,
  );
}

/** Vibração curta (Android); no iPhone não existe e não faz nada. */
export function toque(ms = 8) {
  try { navigator.vibrate?.(ms); } catch { /* sem vibração */ }
}
