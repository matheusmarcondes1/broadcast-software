import { useEffect } from "react";
import { cmd } from "@/lib/link";

/** Setas movem o gimbal, + e − o zoom, 1 a 9 vão para as cenas (fora dos campos de texto). */
export function useAtalhos() {
  useEffect(() => {
    const teclas = new Set<string>();
    let relogio: number | undefined;
    const digita = (e: KeyboardEvent) => (e.target as HTMLElement).closest?.("input:not([type=checkbox]), textarea, select, [contenteditable], [role=slider], [role=menu], dialog") != null || document.querySelector("dialog[open]") !== null;
    const move = () => {
      const x = (teclas.has("ArrowRight") ? 1 : 0) - (teclas.has("ArrowLeft") ? 1 : 0), y = (teclas.has("ArrowUp") ? 1 : 0) - (teclas.has("ArrowDown") ? 1 : 0);
      const z = (teclas.has("+") || teclas.has("=") ? 1 : 0) - (teclas.has("-") ? 1 : 0);
      cmd("gimbal.joy", { x: x * 0.6, y: y * 0.6 });
      cmd("zoom.rate", { r: z * 0.6 });
      if (!x && !y && !z) { window.clearInterval(relogio); relogio = undefined; }
    };
    const desce = (e: KeyboardEvent) => {
      if (digita(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-9]$/.test(e.key)) { document.querySelectorAll<HTMLButtonElement>("[data-cena]")[Number(e.key) - 1]?.click(); return; }
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-"].includes(e.key)) return;
      e.preventDefault();
      if (teclas.has(e.key)) return;
      teclas.add(e.key); move();
      if (!relogio) relogio = window.setInterval(move, 80);
    };
    const sobe = (e: KeyboardEvent) => { if (teclas.delete(e.key)) move(); };
    const larga = () => { if (teclas.size) { teclas.clear(); move(); } };
    window.addEventListener("keydown", desce); window.addEventListener("keyup", sobe); window.addEventListener("blur", larga);
    return () => { window.clearInterval(relogio); window.removeEventListener("keydown", desce); window.removeEventListener("keyup", sobe); window.removeEventListener("blur", larga); };
  }, []);
}
