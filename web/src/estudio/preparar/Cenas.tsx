import { useRef, useState, type PointerEvent } from "react";
import { graus, zoomTx } from "@/lib/format";
import { cmd, useEngine } from "@/lib/link";
import { useRetratos } from "@/lib/retratos";
import type { GimbalState, Scene, ViewState } from "@/lib/types";
import { Botao, BotaoIcone, Campo, Esqueleto, Secao, Vazio } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { DesenhoCena, NovaCena } from "@/shared/Cenas";
import { LinhaAjuste, LinhaChave } from "@/ui/controles";
import { perguntar } from "@/ui/recado";

export const segundos = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;

/*
 * O mapa do gimbal: o giro na horizontal, a inclinação na vertical. Cada cena
 * é o quadro que ela enxerga, com o número da lista; o nome aparece só na
 * escolhida, para nada se sobrepor. O quadro em Synapse é o que está no ar.
 */
function Mapa({ cenas, g, v, fov, sel, onSel }: { cenas: Scene[]; g: GimbalState; v: ViewState; fov: number; sel: string | null; onSel: (id: string) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [puxa, setPuxa] = useState<{ id: string; yaw: number; pitch: number } | null>(null);
  const alcance = Math.max(90, ...cenas.map((s) => Math.abs(s.yaw) + fov / 2 / s.zoom + 10), Math.abs(g.yaw) + 20);
  const Y = Math.min(180, Math.ceil(alcance / 30) * 30), P = 45, L = 900, A = 300;
  const x = (a: number) => ((a + Y) / (2 * Y)) * L, y = (a: number) => ((P - a) / (2 * P)) * A;
  const larg = (z: number) => (fov / z / (2 * Y)) * L, alt = (z: number) => ((fov * 9) / 16 / z / (2 * P)) * A;
  const grau = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect(), lim = (a: number, m: number) => Math.round(Math.max(-m, Math.min(m, a)));
    return { yaw: lim(((e.clientX - r.left) / r.width) * 2 * Y - Y, Y), pitch: lim(P - ((e.clientY - r.top) / r.height) * 2 * P, P) };
  };
  function solta() {
    if (!puxa) return;
    const s = cenas.find((k) => k.id === puxa.id);
    if (s && (s.yaw !== puxa.yaw || s.pitch !== puxa.pitch)) cmd("scenes.set", { scenes: cenas.map((k) => (k.id === puxa.id ? { ...k, yaw: puxa.yaw, pitch: puxa.pitch } : k)) });
    setPuxa(null);
  }
  const linhas: number[] = []; for (let a = -Y; a <= Y; a += 30) linhas.push(a);
  // a escolhida por último, por cima das outras
  const ordem = [...cenas].sort((a, b) => Number(a.id === sel) - Number(b.id === sel));
  return (
    <svg ref={svg} className="bc-mapa" viewBox={`0 0 ${L} ${A}`} role="group" aria-label="Mapa do gimbal: as cenas e para onde a câmera aponta agora" onPointerMove={(e) => puxa && setPuxa({ id: puxa.id, ...grau(e) })} onPointerUp={solta} onPointerLeave={solta}>
      <g className="grade">
        {linhas.map((a) => <g key={a}><path d={`M${x(a)} 0V${A}`} data-meio={a === 0 || undefined} />{Math.abs(a) < Y ? <text x={x(a) + 5} y={A - 7}>{graus(a)}</text> : null}</g>)}
        {[-30, 0, 30].map((a) => <path key={a} d={`M0 ${y(a)}H${L}`} data-meio={a === 0 || undefined} />)}
      </g>
      {ordem.map((s) => {
        const d = puxa?.id === s.id ? puxa : s, on = sel === s.id, l = larg(s.zoom), a = alt(s.zoom), px = x(d.yaw) - l / 2, py = y(d.pitch) - a / 2;
        return (
          <g key={s.id} className="cena" data-on={on || undefined} role="button" aria-label={`${s.name}, ${graus(d.yaw)} e ${graus(d.pitch)}, zoom ${zoomTx(s.zoom)}`}
            onPointerDown={(e) => { svg.current!.setPointerCapture(e.pointerId); onSel(s.id); setPuxa({ id: s.id, yaw: s.yaw, pitch: s.pitch }); }} onDoubleClick={() => cmd("scene.go", { id: s.id })}>
            <rect x={px} y={py} width={l} height={a} rx="4" />
            <circle cx={x(d.yaw)} cy={y(d.pitch)} r="11" /><text x={x(d.yaw)} y={y(d.pitch) + 4.5} textAnchor="middle">{cenas.indexOf(s) + 1}</text>
            {on ? <text className="nome" x={x(d.yaw)} y={Math.min(A - 6, Math.max(16, py - 8))} textAnchor="middle">{s.name}</text> : null}
          </g>
        );
      })}
      <g className="agora"><rect x={x(g.yaw) - larg(v.zoom) / 2} y={y(g.pitch) - alt(v.zoom) / 2} width={larg(v.zoom)} height={alt(v.zoom)} rx="4" /></g>
    </svg>
  );
}

export function Cenas() {
  const cenas = useEngine((s) => s.scenes, [] as Scene[]), ativa = useEngine((s) => s.activeScene, null);
  const g = useEngine((s) => s.gimbal, null as GimbalState | null), v = useEngine((s) => s.view, null as ViewState | null);
  const fov = useEngine((s) => s.camera.options.find((o) => o.id === (s.video.cameraId ?? s.camera.id))?.fovDeg ?? 70, 70);
  const [sel, setSel] = useState<string | null>(ativa ?? cenas[0]?.id ?? null), [nova, setNova] = useState(false);
  const img = useRetratos(), atual = cenas.find((s) => s.id === sel) ?? null;
  if (!g || !v) return <Esqueleto linhas={8} />;
  function mover(i: number, d: number) { const l = [...cenas]; [l[i], l[i + d]] = [l[i + d], l[i]]; cmd("scenes.set", { scenes: l }); }
  return (
    <>
      <Secao titulo="Cenas" info="Arraste uma cena no mapa para mudar para onde ela aponta. Dois cliques levam a câmera até ela." acoes={<Botao tipo="ghost" mini onClick={() => setNova(true)}><Ic n="mais" />Guardar posição de agora</Botao>}>
        {cenas.length ? <Mapa cenas={cenas} g={g} v={v} fov={fov} sel={sel} onSel={setSel} /> : <Vazio titulo="Nenhuma cena" texto="Aponte a câmera com o manche ao lado e guarde a posição." />}
      </Secao>
      <div className="bc-dupla">
        <section className="n-secao" aria-label="Lista de cenas">
          <ol className="bc-ordem">
            {cenas.map((s, i) => {
              const on = s.id === ativa, foto = img(s);
              return (
                <li key={s.id} data-on={sel === s.id || undefined}>
                  <button type="button" className="bc-ordem-tx" aria-pressed={sel === s.id} onClick={() => setSel(s.id)}>
                    <span className="bc-ordem-img">{foto ? <img src={foto} alt="" /> : <DesenhoCena s={s} />}<kbd>{i + 1}</kbd></span>
                    <span><b>{s.name}</b><small>{zoomTx(s.zoom)}{s.useGimbal ? "" : ", só zoom"}, {segundos(s.transitionMs)}</small></span>
                  </button>
                  <BotaoIcone n="cima" p rotulo={`Subir ${s.name}`} disabled={i === 0} onClick={() => mover(i, -1)} />
                  <BotaoIcone n="baixo" p rotulo={`Descer ${s.name}`} disabled={i === cenas.length - 1} onClick={() => mover(i, 1)} />
                  <Botao data-cena={s.id} mini tipo={on ? undefined : "ghost"} className={on ? "no-ar" : undefined} aria-label={on ? `${s.name}, no ar` : `Ir para ${s.name}`} onClick={() => cmd("scene.go", { id: s.id })}>{on ? "No ar" : "Ir"}</Botao>
                </li>
              );
            })}
          </ol>
        </section>
        {atual ? <Editor key={atual.id} s={atual} cenas={cenas} max={v.maxZoom} onSair={() => setSel(null)} /> : <section className="n-secao"><Vazio titulo="Escolha uma cena" /></section>}
      </div>
      <NovaCena aberta={nova} n={cenas.length + 1} onFechar={() => setNova(false)} onFeita={setSel} />
    </>
  );
}

function Editor({ s, cenas, max, onSair }: { s: Scene; cenas: Scene[]; max: number; onSair: () => void }) {
  const [e, setE] = useState(s);
  // a posição pode mudar por fora: arrastar no mapa ou pegar a de agora
  const de = `${s.yaw}|${s.pitch}|${s.zoom}`, [visto, setVisto] = useState(de);
  if (de !== visto) { setVisto(de); setE({ ...e, yaw: s.yaw, pitch: s.pitch, zoom: s.zoom }); }
  const salva = (p: Partial<Scene>) => { const n = { ...e, ...p }; setE(n); cmd("scenes.set", { scenes: cenas.map((k) => (k.id === s.id ? n : k)) }); };
  const liga = (k: "yaw" | "pitch" | "zoom" | "transitionMs") => ({ value: [e[k]], onValueChange: ([v]: number[]) => setE({ ...e, [k]: v }), onValueCommit: ([v]: number[]) => salva({ [k]: v }) });
  async function excluir() { if (await perguntar(`Excluir ${s.name}?`, "Ela sai também do controle no celular.", { sim: "Excluir cena", perigo: true })) { cmd("scenes.set", { scenes: cenas.filter((k) => k.id !== s.id) }); onSair(); } }
  return (
    <Secao titulo={s.name} acoes={<BotaoIcone n="excluir" p rotulo="Excluir cena" onClick={excluir} />}>
      <Campo rotulo="Nome" htmlFor="cena-nome"><input id="cena-nome" value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} onBlur={() => e.name.trim() && e.name !== s.name && salva({ name: e.name.trim() })} maxLength={32} /></Campo>
      <LinhaAjuste titulo="Giro" valor={graus(e.yaw)} min={-170} max={170} step={1} disabled={!e.useGimbal} {...liga("yaw")} />
      <LinhaAjuste titulo="Inclinação" valor={graus(e.pitch)} min={-50} max={50} step={1} disabled={!e.useGimbal} {...liga("pitch")} />
      <LinhaAjuste titulo="Zoom" valor={zoomTx(e.zoom)} min={1} max={max} step={0.1} {...liga("zoom")} />
      <LinhaAjuste titulo="Transição" valor={segundos(e.transitionMs)} min={300} max={8000} step={100} {...liga("transitionMs")} />
      <LinhaChave titulo="Mover o gimbal" info="Desligado, a cena só muda o zoom." ligada={e.useGimbal} onMudar={(useGimbal) => salva({ useGimbal })} />
      <div className="n-acoes"><Botao tipo="ghost" onClick={() => cmd("scene.save", { id: s.id, name: e.name })}><Ic n="alvo" />Usar a posição de agora</Botao></div>
    </Secao>
  );
}
