import { useEffect, useState } from "react";
import { AudioLines, Clapperboard, Gamepad2, IdCard, LayoutGrid, Laptop, Radio, Smartphone, Type } from "lucide-react";
import { cmd } from "@/lib/link";
import { bridge } from "@/lib/desktop";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/ui/tabs";
import { Toaster } from "@/ui/toaster";
import { TarjaEditor } from "@/shared/TarjaEditor";
import { Audio } from "./Audio";
import { Cenas, Manual, Movimentos, Seguimento } from "./Cenas";
import { Computador } from "./Computador";
import { CameraInteira, Programa, type Previa } from "./Imagem";
import { Celular, Galeria, Live, Pessoas } from "./Lado";
import { Painel, TILE } from "./Painel";
import { Telas, TextosTelas } from "./Telas";
import { Topo } from "./Topo";

/*
 * O estúdio do computador, do tamanho da janela e sem rolar a página: à
 * esquerda, sempre à vista, o programa com as cenas e a câmera inteira com o
 * seguimento; à direita, o resto em abas. Só listas longas rolam por dentro.
 */
const K_PREVIA = "nd.previa";
const K_ABA = "nd.aba";

const ABAS = [
  { id: "cenas", label: "Cenas", icon: <LayoutGrid /> },
  { id: "manual", label: "Manual", icon: <Gamepad2 /> },
  { id: "telas", label: "Telas", icon: <Clapperboard /> },
  { id: "textos", label: "Textos", icon: <Type /> },
  { id: "audio", label: "Áudio", icon: <AudioLines /> },
  { id: "live", label: "Live", icon: <Radio /> },
  { id: "celular", label: "Celular", icon: <Smartphone /> },
  ...(bridge ? [{ id: "computador", label: "Computador", icon: <Laptop /> }] : []),
];

export function Estudio() {
  const [previa, setPrevia] = useState<Previa>(() => {
    try { return { fps: 10, size: 960, ...JSON.parse(localStorage.getItem(K_PREVIA) ?? "{}") }; } catch { return { fps: 10, size: 960 }; }
  });
  const [aba, setAba] = useState(() => {
    const a = localStorage.getItem(K_ABA);
    return ABAS.some((x) => x.id === a) ? a! : "cenas";
  });
  useEffect(() => localStorage.setItem(K_PREVIA, JSON.stringify(previa)), [previa]);
  useEffect(() => localStorage.setItem(K_ABA, aba), [aba]);
  useAtalhos();

  return (
    <div className="flex min-h-dvh flex-col bg-black lg:h-dvh lg:overflow-hidden">
      <Topo />
      <main className="grid w-full flex-1 grid-cols-1 gap-3 p-3 lg:min-h-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-h-[640px] min-w-0 flex-col gap-3 lg:min-h-0">
          <Programa previa={previa} setPrevia={setPrevia} />
          <CameraInteira previa={previa} />
        </div>
        <Tabs value={aba} onValueChange={setAba} className="flex min-w-0 flex-col gap-3 lg:min-h-0">
          <TabsList aria-label="Partes do estúdio">
            {ABAS.map((a) => (
              <TabsTrigger key={a.id} value={a.id}>
                <span className="hidden min-[1600px]:contents">{a.icon}</span>
                {a.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="cenas" className="flex-1"><Cenas /></TabsContent>
          <TabsContent value="manual" className="flex-1">
            <div className="grid h-full min-h-0 grid-cols-2 gap-3">
              <div className="flex min-h-0 flex-col gap-3 overflow-y-auto"><Manual /></div>
              <div className="flex min-h-0 flex-col gap-3"><Seguimento /><Movimentos /></div>
            </div>
          </TabsContent>
          <TabsContent value="telas" className="flex-1"><Telas /></TabsContent>
          <TabsContent value="textos" className="flex-1">
            <div className="grid h-full min-h-0 grid-cols-2 gap-3">
              <TextosTelas />
              <Painel title="Tarja de nome" icon={<IdCard />} tile={TILE.visual} className="min-h-0 overflow-y-auto"><TarjaEditor compact /></Painel>
            </div>
          </TabsContent>
          <TabsContent value="audio" className="flex-1"><Audio /></TabsContent>
          <TabsContent value="live" className="flex flex-1 flex-col gap-3"><Live /><Pessoas /></TabsContent>
          <TabsContent value="celular" className="flex flex-1 flex-col gap-3"><Celular /><Galeria /></TabsContent>
          {bridge ? <TabsContent value="computador" className="flex-1 overflow-y-auto"><Computador /></TabsContent> : null}
        </Tabs>
      </main>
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
