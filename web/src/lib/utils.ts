import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Vibração curta (Android); no iPhone não existe e não faz nada. */
export function toque(ms = 8) {
  try { navigator.vibrate?.(ms); } catch { /* sem vibração */ }
}
