import { useEffect, useState } from "react";
import { Eye, EyeOff, Plus, X } from "lucide-react";
import { api, cmd, useEngine } from "@/lib/link";
import type { LowerThird, LowerThirdStyle } from "@/lib/types";
import { Button } from "@/ui/button";
import { Input } from "@/ui/field";
import { Segmented } from "@/ui/segmented";
import { cn, toque } from "@/lib/utils";
import { TarjaPreview } from "./Tarja";

/*
 * A tarja de nome: a prévia com o CSS do kit, o nome e o título, os nomes
 * guardados (um toque põe no ar) e o estilo (escuro ou claro, esquerda ou
 * direita). Uma tarja por vez, como no kit.
 */
export function TarjaEditor({ compact }: { compact?: boolean }) {
  const list = useEngine((s) => s.lowerThirds, [] as LowerThird[]);
  const onAir = useEngine((s) => s.lowerThird, null);
  const style = useEngine((s) => s.lowerThirdStyle, { estilo: "escuro", position: "esq" } as LowerThirdStyle);
  const vertical = useEngine((s) => s.video.orientation === "vertical", false);
  // a tarja aparece sobre um quadro da câmera de agora
  const [fundo] = useState(() => api("/api/program.jpg", { t: Date.now() }));
  const [name, setName] = useState(onAir?.name ?? list[0]?.name ?? "");
  const [role, setRole] = useState(onAir?.role ?? list[0]?.role ?? "");
  useEffect(() => { if (onAir) { setName(onAir.name); setRole(onAir.role); } }, [onAir]);
  // a lista chega depois do primeiro desenho: começa com o primeiro nome guardado
  const first = list[0];
  useEffect(() => { if (first && !onAir) { setName((n) => n || first.name); setRole((r) => r || first.role); } }, [first, onAir]);

  const same = (a: LowerThird) => a.name === name.trim() && a.role === role.trim();
  const saved = list.some(same);
  const live = !!onAir && onAir.name === name.trim() && onAir.role === role.trim();

  function show(lt?: LowerThird) {
    const n = (lt?.name ?? name).trim();
    if (!n) return;
    toque(12);
    cmd("lt.show", { name: n, role: (lt?.role ?? role).trim() });
  }
  function save() {
    const n = name.trim();
    if (!n || saved) return;
    cmd("lts.set", { list: [...list, { name: n, role: role.trim() }] });
  }
  function remove(lt: LowerThird) {
    cmd("lts.set", { list: list.filter((x) => !(x.name === lt.name && x.role === lt.role)) });
  }
  const setStyle = (p: Partial<LowerThirdStyle>) => cmd("lt.style", { style: { ...style, ...p } });

  return (
    <div className="flex flex-col gap-3">
      <TarjaPreview name={name} role={role} estilo={style.estilo} pos={style.position} vertical={false} animate fundo={fundo} className={cn(compact ? "" : "max-h-72", vertical && "aspect-video")} />
      <div className="grid grid-cols-1 gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" aria-label="Nome" maxLength={48} enterKeyHint="next" />
        <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Título ou cargo" aria-label="Título" maxLength={64} enterKeyHint="done" onKeyDown={(e) => e.key === "Enter" && show()} />
      </div>
      <div className="flex gap-2">
        {live ? (
          <Button variant="primario" size="lg" className="flex-1" onClick={() => cmd("lt.hide")}><EyeOff />Tirar a tarja</Button>
        ) : (
          <Button variant="primario" size="lg" className="flex-1" disabled={!name.trim()} onClick={() => show()}><Eye />{onAir ? "Trocar a tarja" : "Mostrar a tarja"}</Button>
        )}
        {onAir && !live ? <Button variant="contorno" size="lg" onClick={() => cmd("lt.hide")} aria-label="Tirar a tarja do ar"><EyeOff /></Button> : null}
        <Button variant="contorno" size="icone-lg" disabled={!name.trim() || saved} onClick={save} aria-label="Guardar este nome na lista"><Plus /></Button>
      </div>
      {list.length ? (
        <div className="flex flex-wrap gap-2" aria-label="Nomes guardados">
          {list.map((lt) => {
            const on = onAir?.name === lt.name && onAir?.role === lt.role;
            return (
              <span key={`${lt.name}|${lt.role}`} className={cn("inline-flex max-w-full items-center rounded-sm shadow-[inset_0_0_0_1px_var(--nd-line-2)]", on ? "bg-syn-soft shadow-[inset_0_0_0_1px_var(--nd-synapse)]" : "bg-veil")}>
                <button type="button" className="min-h-10 min-w-0 truncate py-1.5 pr-1 pl-3 text-left text-sm outline-none" onClick={() => { setName(lt.name); setRole(lt.role); show(lt); }}>
                  <span className={cn("font-medium", on && "text-synapse")}>{lt.name}</span>
                  {lt.role ? <span className="text-nevoa">, {lt.role}</span> : null}
                </button>
                <button type="button" className="grid size-10 shrink-0 place-items-center text-grafite outline-none hover:text-ink" aria-label={`Apagar ${lt.name} da lista`} onClick={() => remove(lt)}><X className="size-4" /></button>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-nevoa">Os nomes guardados aparecem aqui para entrar com um toque.</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Segmented label="Cor da tarja" value={style.estilo} onChange={(v) => setStyle({ estilo: v })} options={[{ value: "escuro", label: "Escura" }, { value: "claro", label: "Clara" }]} />
        <Segmented label="Lado da tarja" value={style.position} onChange={(v) => setStyle({ position: v })} options={[{ value: "esq", label: "Esquerda" }, { value: "dir", label: "Direita" }]} />
      </div>
    </div>
  );
}
