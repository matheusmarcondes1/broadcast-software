import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Crosshair, Gamepad2, LayoutGrid, MapPin, Play, Plus, Route, Save, Square, Trash2, UserRoundSearch } from "lucide-react";
import { cmd, useEngine } from "@/lib/link";
import { graus, zoomTx } from "@/lib/format";
import type { FollowState, GimbalSettings, GimbalState, Move, MoveStep, Scene, ViewState } from "@/lib/types";
import { Button } from "@/ui/button";
import { Field, Input } from "@/ui/field";
import { Slider } from "@/ui/slider";
import { Switch } from "@/ui/switch";
import { cn } from "@/lib/utils";
import { GimbalStatus } from "@/controle/Widgets";
import { Joystick } from "@/shared/Joystick";
import { ZoomRocker } from "@/shared/ZoomRocker";
import { Painel, TILE } from "./Painel";

/* ============================================================
 * O mapa do gimbal: o plano de giro (horizontal) e inclinação
 * (vertical) com cada cena como o quadro que ela enxerga, e o
 * quadro de agora em Synapse. Arrastar uma cena muda para onde ela
 * aponta; clicar seleciona; clique duplo vai até ela.
 * ============================================================ */
function Mapa({ scenes, g, view, fov, selected, onSelect }: { scenes: Scene[]; g: GimbalState; view: ViewState; fov: number; selected: string | null; onSelect: (id: string) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; yaw: number; pitch: number } | null>(null);
  const reach = Math.max(90, ...scenes.map((s) => Math.abs(s.yaw) + fov / 2 / s.zoom + 10), Math.abs(g.yaw) + 20);
  const Y = Math.min(180, Math.ceil(reach / 30) * 30), P = 50;
  const W = 640, H = Math.round((W * (2 * P)) / (2 * Y));
  const x = (yaw: number) => ((yaw + Y) / (2 * Y)) * W;
  const y = (pitch: number) => ((P - pitch) / (2 * P)) * H;
  const fw = (z: number) => (fov / z / (2 * Y)) * W;
  const fh = (z: number) => ((fov * 9) / 16 / z / (2 * P)) * H;

  function toDeg(e: React.PointerEvent) {
    const r = svg.current!.getBoundingClientRect();
    const yaw = ((e.clientX - r.left) / r.width) * 2 * Y - Y;
    const pitch = P - ((e.clientY - r.top) / r.height) * 2 * P;
    return { yaw: Math.round(Math.max(-Y, Math.min(Y, yaw))), pitch: Math.round(Math.max(-P, Math.min(P, pitch))) };
  }
  function drop() {
    if (!drag) return;
    const s = scenes.find((k) => k.id === drag.id);
    if (s && (s.yaw !== drag.yaw || s.pitch !== drag.pitch)) cmd("scenes.set", { scenes: scenes.map((k) => (k.id === drag.id ? { ...k, yaw: drag.yaw, pitch: drag.pitch } : k)) });
    setDrag(null);
  }

  const ticksY = useMemo(() => { const t: number[] = []; for (let a = -Y; a <= Y; a += 30) t.push(a); return t; }, [Y]);
  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full touch-none rounded-md bg-black select-none"
      role="group"
      aria-label="Mapa do gimbal: as cenas e para onde a câmera aponta agora"
      onPointerMove={(e) => drag && setDrag({ id: drag.id, ...toDeg(e) })}
      onPointerUp={drop}
      onPointerLeave={drop}
    >
      {ticksY.map((a) => (
        <g key={a}>
          <line x1={x(a)} x2={x(a)} y1={0} y2={H} stroke={a === 0 ? "var(--nd-line-2)" : "var(--nd-line)"} />
          <text x={x(a) + 4} y={H - 6} fontSize="11" fill="var(--nd-grafite)">{graus(a)}</text>
        </g>
      ))}
      {[-30, 0, 30].map((p) => (
        <g key={p}>
          <line x1={0} x2={W} y1={y(p)} y2={y(p)} stroke={p === 0 ? "var(--nd-line-2)" : "var(--nd-line)"} />
          {p ? <text x={4} y={y(p) - 4} fontSize="11" fill="var(--nd-grafite)">{graus(p)}</text> : null}
        </g>
      ))}
      {scenes.map((s) => {
        const d = drag?.id === s.id ? drag : null;
        const yaw = d?.yaw ?? s.yaw, pitch = d?.pitch ?? s.pitch;
        const sel = selected === s.id;
        const w = fw(s.zoom), h = fh(s.zoom);
        return (
          <g
            key={s.id}
            className="cursor-grab"
            onPointerDown={(e) => { (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId); onSelect(s.id); setDrag({ id: s.id, yaw: s.yaw, pitch: s.pitch }); }}
            onDoubleClick={() => cmd("scene.go", { id: s.id })}
            role="button"
            aria-label={`Cena ${s.name}, ${graus(yaw)} ${graus(pitch)}, zoom ${zoomTx(s.zoom)}`}
          >
            <rect x={x(yaw) - w / 2} y={y(pitch) - h / 2} width={w} height={h} rx="4" fill={sel ? "var(--nd-retina-dark)" : "transparent"} fillOpacity={sel ? 0.55 : 0} stroke="var(--nd-retina-medium)" strokeWidth={sel ? 2 : 1.25} strokeOpacity={sel ? 1 : 0.7} />
            <circle cx={x(yaw)} cy={y(pitch)} r="5" fill="var(--nd-retina-medium)" stroke="var(--nd-black)" strokeWidth="2" />
            <text x={x(yaw) - w / 2 + 6} y={y(pitch) - h / 2 + 15} fontSize="12" fontWeight="600" fill="var(--nd-ink)">{s.name}</text>
          </g>
        );
      })}
      {/* para onde a câmera aponta agora */}
      <g pointerEvents="none">
        <rect x={x(g.yaw) - fw(view.zoom) / 2} y={y(g.pitch) - fh(view.zoom) / 2} width={fw(view.zoom)} height={fh(view.zoom)} rx="4" fill="none" stroke="var(--nd-synapse)" strokeWidth="2" />
        <line x1={x(g.yaw) - 9} x2={x(g.yaw) + 9} y1={y(g.pitch)} y2={y(g.pitch)} stroke="var(--nd-synapse)" strokeWidth="2" />
        <line x1={x(g.yaw)} x2={x(g.yaw)} y1={y(g.pitch) - 9} y2={y(g.pitch) + 9} stroke="var(--nd-synapse)" strokeWidth="2" />
      </g>
    </svg>
  );
}

/* ============================== as cenas ============================== */
export function Cenas() {
  const scenes = useEngine((s) => s.scenes, [] as Scene[]);
  const active = useEngine((s) => s.activeScene, null);
  const g = useEngine((s) => s.gimbal, null as GimbalState | null);
  const view = useEngine((s) => s.view, null as ViewState | null);
  const fov = useEngine((s) => s.camera.options.find((o) => o.id === (s.video.cameraId ?? s.camera.id))?.fovDeg ?? 70, 70);
  const [sel, setSel] = useState<string | null>(null);
  const cur = scenes.find((s) => s.id === sel) ?? null;
  if (!g || !view) return <Painel title="Cenas" icon={<LayoutGrid />} tile={TILE.cenas} className="h-full"><div className="esqueleto h-64 rounded-md" /></Painel>;

  function nova() {
    const n = scenes.length + 1;
    const id = `cena-${Date.now().toString(36)}`;
    cmd("scene.save", { id, name: `Cena ${n}` });
    setSel(id);
  }
  const mover = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= scenes.length) return;
    const l = [...scenes];
    [l[i], l[j]] = [l[j], l[i]];
    cmd("scenes.set", { scenes: l });
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-3">
    <Painel title="Cenas" icon={<LayoutGrid />} tile={TILE.cenas} className="min-h-0" actions={<Button variant="contorno" size="sm" onClick={nova}><Plus />Nova da posição de agora</Button>}>
      <Mapa scenes={scenes} g={g} view={view} fov={fov} selected={sel} onSelect={setSel} />
      <p className="text-xs text-nevoa">Arraste uma cena no mapa para mudar para onde ela aponta. Clique duplo leva a câmera até ela.</p>
      <ol className="-mx-1 flex min-h-24 flex-1 flex-col gap-1.5 overflow-y-auto px-1">
        {scenes.map((s, i) => {
          const on = s.id === active;
          return (
            <li key={s.id} className={cn("flex min-h-12 items-center gap-2 rounded-sm bg-veil px-2 shadow-[inset_0_0_0_1px_var(--nd-line)]", sel === s.id && "shadow-[inset_0_0_0_1.5px_var(--nd-retina-medium)]")}>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-1.5 text-left outline-none" onClick={() => setSel(sel === s.id ? null : s.id)} aria-expanded={sel === s.id}>
                {s.follow ? <UserRoundSearch className="size-4 shrink-0 text-ion" aria-label="Segue a pessoa" /> : <MapPin className={cn("size-4 shrink-0", on ? "text-synapse" : "text-retina-medium")} aria-hidden />}
                <span className="min-w-0 flex-1">
                <span className={cn("block truncate font-medium", on && "text-synapse")}>{s.name}</span>
                <span className="block truncate text-xs text-nevoa">{zoomTx(s.zoom)}{s.follow ? ", segue a pessoa" : s.useGimbal ? `, ${graus(s.yaw)} ${graus(s.pitch)}` : ", só zoom"}, {(s.transitionMs / 1000).toFixed(1).replace(".", ",")} s</span>
                </span>
              </button>
              <Button variant="fantasma" size="icone-sm" aria-label={`Subir ${s.name}`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp /></Button>
              <Button variant="fantasma" size="icone-sm" aria-label={`Descer ${s.name}`} disabled={i === scenes.length - 1} onClick={() => mover(i, 1)}><ArrowDown /></Button>
              <Button variant={on ? "selecao" : "contorno"} size="sm" onClick={() => cmd("scene.go", { id: s.id })} aria-label={`Ir para ${s.name}`}>{on ? "No ar" : "Ir"}</Button>
            </li>
          );
        })}
      </ol>
    </Painel>
    <Painel title={cur ? cur.name : "Editar a cena"} icon={<Crosshair />} tile={TILE.cenas} className="min-h-0 overflow-y-auto">
      {cur ? <EditorCena key={cur.id} s={cur} scenes={scenes} max={view.maxZoom} onClose={() => setSel(null)} />
        : <p className="text-sm text-nevoa">Escolha uma cena na lista ou no mapa para mudar o nome, a posição, o zoom, a transição e se ela segue a pessoa.</p>}
    </Painel>
    </div>
  );
}

function EditorCena({ s, scenes, max, onClose }: { s: Scene; scenes: Scene[]; max: number; onClose: () => void }) {
  const [e, setE] = useState(s);
  const save = (p: Partial<Scene>) => {
    const n = { ...e, ...p };
    setE(n);
    cmd("scenes.set", { scenes: scenes.map((k) => (k.id === s.id ? n : k)) });
  };
  return (
    <div className="flex flex-col gap-3">
      <Field label="Nome"><Input value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} onBlur={() => e.name.trim() && e.name !== s.name && save({ name: e.name.trim() })} maxLength={32} /></Field>
      <Button variant="contorno" className="self-start" onClick={() => cmd("scene.save", { id: s.id, name: e.name })}><Crosshair />Pegar a posição de agora</Button>
      <Linha label="Giro" valor={graus(e.yaw)}><Slider min={-170} max={170} step={1} value={[e.yaw]} onValueChange={([v]) => setE({ ...e, yaw: v })} onValueCommit={([v]) => save({ yaw: v })} tone="nevoa" aria-label="Giro" /></Linha>
      <Linha label="Inclinação" valor={graus(e.pitch)}><Slider min={-50} max={50} step={1} value={[e.pitch]} onValueChange={([v]) => setE({ ...e, pitch: v })} onValueCommit={([v]) => save({ pitch: v })} tone="nevoa" aria-label="Inclinação" /></Linha>
      <Linha label="Zoom" valor={zoomTx(e.zoom)}><Slider min={1} max={max} step={0.1} value={[e.zoom]} onValueChange={([v]) => setE({ ...e, zoom: v })} onValueCommit={([v]) => save({ zoom: v })} aria-label="Zoom" /></Linha>
      <Linha label="Transição" valor={`${(e.transitionMs / 1000).toFixed(1).replace(".", ",")} s`}><Slider min={300} max={8000} step={100} value={[e.transitionMs]} onValueChange={([v]) => setE({ ...e, transitionMs: v })} onValueCommit={([v]) => save({ transitionMs: v })} tone="nevoa" aria-label="Duração da transição" /></Linha>
      <div className="flex flex-col">
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>Usar o gimbal<span className="block text-xs text-nevoa">Desligado, só muda o zoom</span></span>
          <Switch checked={e.useGimbal} onCheckedChange={(v) => save({ useGimbal: v })} />
        </label>
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>Seguir a pessoa<span className="block text-xs text-nevoa">No ar, acompanha quem está no quadro</span></span>
          <Switch checked={!!e.follow} onCheckedChange={(v) => save({ follow: v })} />
        </label>
      </div>
      <div className="flex gap-2">
        <Button variant="primario" size="sm" onClick={() => cmd("scene.go", { id: s.id })}><Play />Ir para a cena</Button>
        <Button variant="fantasma" size="sm" onClick={onClose}>Fechar</Button>
        <Button variant="perigo" size="sm" className="ml-auto" onClick={() => { cmd("scenes.set", { scenes: scenes.filter((k) => k.id !== s.id) }); onClose(); }}><Trash2 />Apagar</Button>
      </div>
    </div>
  );
}

function Linha({ label, valor, children }: { label: string; valor: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[80px_minmax(0,1fr)_56px] items-center gap-3">
      <span className="text-sm text-nevoa">{label}</span>
      {children}
      <span className="valor text-right text-sm">{valor}</span>
    </div>
  );
}

/* ============================== manual ============================== */
export function Manual() {
  const g = useEngine((s) => s.gimbal, null as GimbalState | null);
  const view = useEngine((s) => s.view, null as ViewState | null);
  const gs = useEngine((s) => s.gimbalSettings, null as GimbalSettings | null);
  if (!g || !view || !gs) return null;
  const ok = g.state === "pronto" || g.state === "conectado";
  return (
    <Painel title="Manual" icon={<Gamepad2 />} tile={TILE.manual} actions={<Button variant="contorno" size="sm" disabled={!ok} onClick={() => cmd("gimbal.calibrate")}><Crosshair />Calibrar o centro</Button>}>
      <GimbalStatus g={g} />
      <div className="flex flex-wrap items-stretch justify-center gap-6">
        <Joystick disabled={!ok} className="w-[200px] shrink-0" />
        <ZoomRocker zoom={view.zoom} max={view.maxZoom} lossless={view.losslessZoom} />
        <div className="flex min-w-[200px] flex-1 flex-col justify-center gap-3 text-sm">
          <div><span className="text-nevoa">Giro </span><span className="valor">{graus(g.yaw)}</span></div>
          <div><span className="text-nevoa">Inclinação </span><span className="valor">{graus(g.pitch)}</span></div>
          <label className="flex flex-col gap-1">
            <span className="text-nevoa">Velocidade</span>
            <Slider min={0.15} max={1} step={0.05} value={[gs.speed]} onValueCommit={([v]) => cmd("gimbal.settings", { gimbal: { ...gs, speed: v } })} tone="nevoa" aria-label="Velocidade do joystick" />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span className="text-nevoa">Inverter vertical</span>
            <Switch checked={gs.invertPitch} onCheckedChange={(v) => cmd("gimbal.settings", { gimbal: { ...gs, invertPitch: v } })} />
          </label>
        </div>
      </div>
      <p className="text-xs text-nevoa">No teclado: as setas movem o gimbal, + e − mudam o zoom e os números de 1 a 9 vão para as cenas.</p>
    </Painel>
  );
}

/* ============================== seguimento ============================== */
export function Seguimento() {
  const f = useEngine((s) => s.follow ?? null, null as FollowState | null);
  const scenes = useEngine((s) => s.scenes.filter((x) => x.follow).map((x) => x.name), [] as string[]);
  if (!f) return null;
  const set = (p: Partial<FollowState["settings"]>) => cmd("follow.set", { follow: { ...f.settings, ...p } });
  return (
    <Painel
      title="Seguimento de pessoa"
      icon={<UserRoundSearch />}
      tile={TILE.audio}
      actions={<label className="flex h-9 items-center gap-2.5 text-sm"><Switch checked={f.settings.enabled} onCheckedChange={(v) => set({ enabled: v })} />Ligado</label>}
    >
      <p className="text-sm text-nevoa">
        Nas cenas marcadas para seguir{scenes.length ? ` (${scenes.join(", ")})` : ""}, o celular acha as pessoas na imagem e a câmera acompanha a escolhida. Fora delas, nada disso roda.
      </p>
      <div className="grid grid-cols-[110px_minmax(0,1fr)_72px] items-center gap-3 text-sm">
        <span className="text-nevoa">Rapidez</span>
        <Slider min={0} max={1} step={0.05} value={[f.settings.smoothness]} onValueCommit={([v]) => set({ smoothness: v })} tone="nevoa" aria-label="Rapidez do seguimento" />
        <span className="text-right text-nevoa">{f.settings.smoothness < 0.34 ? "Suave" : f.settings.smoothness < 0.67 ? "Média" : "Rápida"}</span>
      </div>
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
        <span>O gimbal acompanha<span className="block text-xs text-nevoa">Desligado, só o recorte anda dentro da imagem</span></span>
        <Switch checked={f.settings.useGimbal} onCheckedChange={(v) => set({ useGimbal: v })} />
      </label>
      {!f.available ? <p className="rounded-md bg-warn-dark p-3 text-sm text-warn-tx">O detector de pessoas não abriu neste celular. O registro do celular diz o motivo.</p> : null}
    </Painel>
  );
}

/* ============================== movimentos ============================== */
export function Movimentos() {
  const moves = useEngine((s) => s.moves, [] as Move[]);
  const running = useEngine((s) => s.gimbal.runningMove ?? null, null);
  const pos = useEngine((s) => ({ yaw: Math.round(s.gimbal.yaw), pitch: Math.round(s.gimbal.pitch), zoom: Math.round(s.view.zoom * 10) / 10 }), { yaw: 0, pitch: 0, zoom: 1 });
  const [sel, setSel] = useState<string | null>(null);
  const cur = moves.find((m) => m.id === sel) ?? null;
  const save = (m: Move) => cmd("moves.set", { moves: moves.map((k) => (k.id === m.id ? m : k)) });

  function novo() {
    const id = `mov-${Date.now().toString(36)}`;
    cmd("moves.set", { moves: [...moves, { id, name: `Movimento ${moves.length + 1}`, loop: false, steps: [{ ...pos, ms: 3000, holdMs: 0 }] }] });
    setSel(id);
  }
  return (
    <Painel title="Movimentos programados" icon={<Route />} tile={TILE.manual} className="min-h-0 flex-1 overflow-y-auto" actions={<Button variant="contorno" size="sm" onClick={novo}><Plus />Novo</Button>}>
      {moves.length === 0 ? (
        <p className="text-sm text-nevoa">Um movimento é uma sequência de posições do gimbal, com o tempo de cada trecho. Crie um, leve a câmera a cada ponto e toque em Adicionar a posição de agora.</p>
      ) : (
        <ul className="-mx-1 flex min-h-12 flex-col gap-1.5 overflow-y-auto px-1">
          {moves.map((m) => {
            const on = running === m.id;
            return (
              <li key={m.id} className={cn("flex min-h-12 items-center gap-2 rounded-sm bg-veil px-2 shadow-[inset_0_0_0_1px_var(--nd-line)]", sel === m.id && "shadow-[inset_0_0_0_1.5px_var(--nd-ritmo)]")}>
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left outline-none" onClick={() => setSel(sel === m.id ? null : m.id)} aria-expanded={sel === m.id}>
                  <span className="truncate font-medium">{m.name}</span>
                  <span className="truncate text-xs text-nevoa">{m.steps.length} passos, {(m.steps.reduce((a, s) => a + s.ms + s.holdMs, 0) / 1000).toFixed(0)} s{m.loop ? ", repete" : ""}</span>
                </button>
                <Button variant={on ? "selecao" : "contorno"} size="sm" onClick={() => cmd(on ? "move.stop" : "move.run", { id: m.id })}>{on ? <><Square />Parar</> : <><Play />Rodar</>}</Button>
              </li>
            );
          })}
        </ul>
      )}
      {cur ? <EditorMov key={cur.id} m={cur} pos={pos} onSave={save} onDelete={() => { cmd("moves.set", { moves: moves.filter((k) => k.id !== cur.id) }); setSel(null); }} /> : null}
    </Painel>
  );
}

function EditorMov({ m, pos, onSave, onDelete }: { m: Move; pos: { yaw: number; pitch: number; zoom: number }; onSave: (m: Move) => void; onDelete: () => void }) {
  const [name, setName] = useState(m.name);
  const step = (i: number, p: Partial<MoveStep>) => onSave({ ...m, steps: m.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  return (
    <div className="flex flex-col gap-3 rounded-md bg-ritmo-dark/30 p-3 shadow-[inset_0_0_0_1px_var(--nd-line-2)]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== m.name && onSave({ ...m, name: name.trim() })} maxLength={32} /></Field>
        <label className="flex h-11 items-center gap-2 text-sm"><Switch checked={m.loop} onCheckedChange={(v) => onSave({ ...m, loop: v })} />Repetir</label>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-nevoa">
            <th className="py-1 font-normal">Passo</th><th className="font-normal">Posição</th><th className="font-normal">Ida (s)</th><th className="font-normal">Parado (s)</th><th />
          </tr>
        </thead>
        <tbody>
          {m.steps.map((s, i) => (
            <tr key={i} className="border-t border-line">
              <td className="py-1.5 text-nevoa">{i + 1}</td>
              <td className="valor">{graus(s.yaw)} {graus(s.pitch)}, {zoomTx(s.zoom)}</td>
              <td><Input type="number" min={0.3} max={60} step={0.1} value={s.ms / 1000} onChange={(e) => step(i, { ms: Math.round(Number(e.target.value) * 1000) })} className="h-9 w-20 text-sm" aria-label={`Duração da ida do passo ${i + 1}`} /></td>
              <td><Input type="number" min={0} max={60} step={0.5} value={s.holdMs / 1000} onChange={(e) => step(i, { holdMs: Math.round(Number(e.target.value) * 1000) })} className="h-9 w-20 text-sm" aria-label={`Tempo parado no passo ${i + 1}`} /></td>
              <td className="text-right"><Button variant="fantasma" size="icone-sm" aria-label={`Tirar o passo ${i + 1}`} onClick={() => onSave({ ...m, steps: m.steps.filter((_, j) => j !== i) })}><Trash2 /></Button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-2">
        <Button variant="contorno" size="sm" onClick={() => onSave({ ...m, steps: [...m.steps, { ...pos, ms: 3000, holdMs: 0 }] })}><Save />Adicionar a posição de agora</Button>
        <Button variant="perigo" size="sm" className="ml-auto" onClick={onDelete}><Trash2 />Apagar</Button>
      </div>
    </div>
  );
}
