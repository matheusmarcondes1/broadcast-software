import { useEffect, useState } from "react";
import { IdCard } from "lucide-react";
import { cmd } from "@/lib/link";
import { Toaster } from "@/ui/toaster";
import { TarjaEditor } from "@/shared/TarjaEditor";
import { Audio } from "./Audio";
import { Cenas, Manual, Movimentos } from "./Cenas";
import { Computador } from "./Computador";
import { Imagem, type Previa } from "./Imagem";
import { Celular, Galeria, Live, Pessoas } from "./Lado";
import { Painel, TILE } from "./Painel";
import { Telas } from "./Telas";
import { Topo } from "./Topo";

/*
 * O estúdio do computador: tudo o que o controle faz e mais (as cenas no
 * mapa do gimbal, movimentos, as duas imagens, o áudio com sugestões, a
 * live, quem está conectado). Três colunas de widgets, sem abas.
 */
const K_PREVIA = "nd.previa";

export function Estudio() {
  const [previa, setPrevia] = useState<Previa>(() => {
    try { return { fps: 10, size: 960, ...JSON.parse(localStorage.getItem(K_PREVIA) ?? "{}") }; } catch { return { fps: 10, size: 960 }; }
  });
  useEffect(() => localStorage.setItem(K_PREVIA, JSON.stringify(previa)), [previa]);
  useAtalhos();

  return (
    <div className="flex min-h-dvh flex-col bg-black">
      <Topo />
      <main className="mx-auto grid w-full max-w-[2200px] flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-2 2xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Imagem previa={previa} setPrevia={setPrevia} />
          <Telas />
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <Cenas />
          <Manual />
          <Movimentos />
          <Painel title="Tarja de nome" icon={<IdCard />} tile={TILE.visual}><TarjaEditor compact /></Painel>
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-2 lg:grid lg:grid-cols-2 lg:items-start 2xl:col-span-1 2xl:flex">
          <Audio />
          <Live />
          <Pessoas />
          <Computador />
          <Galeria />
          <Celular />
        </div>
      </main>
      <footer className="nd-network" aria-label="NeuroDynamics">
        <a href="https://neurodynamics.dev">NeuroDynamics</a>
        <a href="https://selecao.neurodynamics.dev">Processo seletivo</a>
        <a href="https://brand.neurodynamics.dev">Manual da marca</a>
        <a href="https://membro.neurodynamics.dev">Portal do Membro</a>
        <a href="mailto:hello@neurodynamics.dev">hello@neurodynamics.dev</a>
      </footer>
      <Toaster position="bottom-right" />
    </div>
  );
}

/** Setas movem o gimbal, + e − o zoom, 1 a 9 vão para as cenas (fora dos campos de texto). */
function useAtalhos() {
  useEffect(() => {
    const keys = new Set<string>();
    let timer: number | undefined;
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      return t.closest("input, textarea, select, [contenteditable], [role=slider], [role=menu], [role=dialog]") !== null;
    };
    const joy = () => {
      const x = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
      const y = (keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0);
      const z = (keys.has("+") || keys.has("=") ? 1 : 0) - (keys.has("-") ? 1 : 0);
      cmd("gimbal.joy", { x: x * 0.6, y: y * 0.6 });
      cmd("zoom.rate", { r: z * 0.6 });
      if (!x && !y && !z) { window.clearInterval(timer); timer = undefined; }
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-9]$/.test(e.key)) {
        const btn = document.querySelectorAll<HTMLButtonElement>("[data-cena]")[Number(e.key) - 1];
        btn?.click();
        return;
      }
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-"].includes(e.key)) return;
      e.preventDefault();
      if (keys.has(e.key)) return;
      keys.add(e.key);
      joy();
      if (!timer) timer = window.setInterval(joy, 80);
    };
    const up = (e: KeyboardEvent) => { if (keys.delete(e.key)) joy(); };
    const blur = () => { if (keys.size) { keys.clear(); joy(); } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);
}
