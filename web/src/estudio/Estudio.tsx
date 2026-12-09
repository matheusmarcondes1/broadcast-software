import { useEffect, useRef, useState } from "react";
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

const areas = {
  direcao: "Direção",
  transmissao: "Transmissão",
  equipamento: "Equipamento",
} as const;
type Area = keyof typeof areas;

function areaDoEndereco(): Area {
  const nome = location.hash.slice(1);
  return Object.hasOwn(areas, nome) ? nome as Area : "direcao";
}

const K_PREVIA = "nd.previa";

export function Estudio() {
  const [previa, setPrevia] = useState<Previa>(() => {
    try { return { fps: 10, size: 960, ...JSON.parse(localStorage.getItem(K_PREVIA) ?? "{}") }; } catch { return { fps: 10, size: 960 }; }
  });
  useEffect(() => localStorage.setItem(K_PREVIA, JSON.stringify(previa)), [previa]);
  useAtalhos();
  const [area, setArea] = useState(areaDoEndereco);
  const titulo = useRef<HTMLHeadingElement>(null);
  const anterior = useRef(area);
  useEffect(() => {
    const mudou = () => setArea(areaDoEndereco());
    window.addEventListener("hashchange", mudou);
    return () => window.removeEventListener("hashchange", mudou);
  }, []);
  useEffect(() => {
    document.title = areas[area] + " · Broadcaster";
    if (anterior.current !== area) {
      titulo.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
      anterior.current = area;
    }
  }, [area]);

  return (
    <div className="flex min-h-dvh flex-col bg-black">
      <a className="estudio-salto" href="#main" onClick={e => { e.preventDefault(); titulo.current?.focus(); }}>Pular para o conteúdo</a>
      <Topo />
      <main id="main" className="estudio-mesa">
        <nav className="estudio-areas" aria-label="Áreas do estúdio">
          {(Object.keys(areas) as Area[]).map(id => (
            <a key={id} href={`#${id}`} aria-current={area === id ? "page" : undefined}>{areas[id]}</a>
          ))}
        </nav>
        <h1 ref={titulo} tabIndex={-1}>{areas[area]}</h1>
        <div className="estudio-grade" data-area={area}>
          <div className="estudio-monitor"><Imagem previa={previa} setPrevia={setPrevia} /></div>
          <div className="estudio-paineis" hidden={area !== "direcao"}>
            <Cenas />
            <Telas />
            <Manual />
            <Movimentos />
            <Painel title="Tarja de nome" icon={<IdCard />} tile={TILE.visual}><TarjaEditor compact /></Painel>
          </div>
          <div className="estudio-paineis" hidden={area !== "transmissao"}>
            <Audio />
            <Live />
          </div>
          <div className="estudio-paineis" hidden={area !== "equipamento"}>
            <Celular />
            <Pessoas />
            <Computador />
            <Galeria />
          </div>
        </div>
      </main>
      <footer className="nd-network" aria-label="NeuroDynamics">
        <a href="https://neurodynamics.dev">NeuroDynamics</a>
        <a href="https://selecao.neurodynamics.dev">Processo seletivo</a>
        <a href="https://brand.neurodynamics.dev">Brand</a>
        <a href="https://membro.neurodynamics.dev">SOMA</a>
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
