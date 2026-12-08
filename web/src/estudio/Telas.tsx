import { useEffect, useRef, useState } from "react";
import { Clapperboard, ImagePlus, Loader2, MonitorX, Sparkles, Type } from "lucide-react";
import { apiFetch, cmd, useEngine } from "@/lib/link";
import type { CoverSettings, CoverText } from "@/lib/types";
import { Button } from "@/ui/button";
import { Field, Input } from "@/ui/field";
import { Segmented } from "@/ui/segmented";
import { Switch } from "@/ui/switch";
import { aviso } from "@/ui/toaster";
import { cn } from "@/lib/utils";
import { Fundos } from "@/shared/Fundos";
import { TELAS } from "@/shared/telas";
import { TelaThumb } from "@/shared/Thumb";
import { Painel, TILE } from "./Painel";

/** As telas: todas à vista com a miniatura real; um clique põe no ar. Os textos e o fundo ficam aqui. */
export function Telas() {
  const covers = useEngine((s) => s.covers, null as CoverSettings | null);
  const cover = useEngine((s) => s.cover?.kind ?? null, null);
  const coverMuted = useEngine((s) => s.audio.coverMuted, false);
  const [sting, setSting] = useState(false);
  const [v, setV] = useState(0);
  if (!covers) return <Painel title="Telas" icon={<Clapperboard />} tile={TILE.telas} className="h-full"><div className="esqueleto h-48 rounded-md" /></Painel>;

  return (
    <Painel
      title="Telas"
      icon={<Clapperboard />}
      tile={TILE.telas}
      className="h-full min-h-0"
      actions={cover ? <Button variant="primario" size="sm" onClick={() => cmd("cover.hide", { sting })}><MonitorX />Tirar a tela</Button> : null}
    >
      <div className="grid grid-cols-5 gap-2">
        {TELAS.map((t) => {
          const on = cover === t.kind;
          return (
            <button
              key={t.kind}
              type="button"
              aria-pressed={on}
              onClick={() => cmd(on ? "cover.hide" : "cover.show", { kind: t.kind, sting })}
              className={cn("group overflow-hidden rounded-sm text-left outline-none shadow-[inset_0_0_0_1px_var(--nd-line-2)] transition-shadow duration-[var(--dur-micro)]", on && "shadow-[0_0_0_2px_var(--nd-synapse)]")}
            >
              <TelaThumb kind={t.kind} w={320} lang={covers.lang} v={`${v}${covers.background}`} />
              <span className={cn("block truncate px-2 py-1.5 text-sm font-medium", on && "text-synapse")} title={t.text}>{on ? `${t.label}, no ar` : t.label}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex min-h-11 items-center gap-3 text-sm"><Switch checked={sting} onCheckedChange={setSting} />Entrar e sair com a vinheta</label>
        <Button variant="fantasma" size="sm" onClick={() => cmd("sting.play")}><Sparkles />Tocar a vinheta</Button>
        <div className="ml-auto w-56"><Segmented label="Idioma das telas de espera" value={covers.lang} onChange={(lang) => cmd("covers.set", { covers: { ...covers, lang } })} options={[{ value: "pt", label: "Português" }, { value: "en", label: "Inglês" }]} /></div>
      </div>
      {coverMuted ? <p className="text-sm text-nevoa">Os microfones ficam mudos enquanto uma tela de espera está no ar.</p> : null}
      <div className="flex min-h-0 flex-1 flex-col gap-2 border-t border-line pt-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Fundo de todas as telas<span className="font-normal text-nevoa">, por trás dos avisos, do texto e da abertura</span></h3>
          <Enviar onDone={() => setV((x) => x + 1)} />
        </div>
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-1"><Fundos className="grid-cols-4 min-[1500px]:grid-cols-6" onRemove={(b) => cmd("background.remove", { id: b.id })} /></div>
      </div>
    </Painel>
  );
}

/** Os textos das telas que se escrevem no estúdio (texto livre e abertura). */
export function TextosTelas() {
  const covers = useEngine((s) => s.covers, null as CoverSettings | null);
  const [, setV] = useState(0);
  if (!covers) return null;
  return (
    <Painel title="Textos das telas" icon={<Type />} tile={TILE.telas} className="min-h-0 overflow-y-auto">
      <div className="flex flex-col gap-5">
        <Textos kind="texto" label="Texto livre" covers={covers} onSaved={() => setV((x) => x + 1)} />
        <Textos kind="abertura" label="Abertura" covers={covers} onSaved={() => setV((x) => x + 1)} extra />
      </div>
    </Painel>
  );
}

function Textos({ kind, label, covers, onSaved, extra }: { kind: string; label: string; covers: CoverSettings; onSaved: () => void; extra?: boolean }) {
  const cur: CoverText = covers.texts[kind] ?? { title: "", subtitle: "", extra: "" };
  const [t, setT] = useState(cur);
  const dirty = t.title !== cur.title || t.subtitle !== cur.subtitle || t.extra !== cur.extra;
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setT(cur); }, [cur.title, cur.subtitle, cur.extra]); // eslint-disable-line react-hooks/exhaustive-deps
  function save() {
    editing.current = false;
    cmd("covers.set", { covers: { ...covers, texts: { ...covers.texts, [kind]: t } } });
    onSaved();
  }
  const on = (k: keyof CoverText) => (e: React.ChangeEvent<HTMLInputElement>) => { editing.current = true; setT({ ...t, [k]: e.target.value }); };
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <h3 className="text-sm font-semibold">{label}</h3>
      <Field label="Título"><Input value={t.title} onChange={on("title")} maxLength={60} /></Field>
      <Field label="Linha de baixo"><Input value={t.subtitle} onChange={on("subtitle")} maxLength={90} /></Field>
      {extra ? <Field label="Data ou local"><Input value={t.extra} onChange={on("extra")} maxLength={40} placeholder="8 de dezembro de 2026" /></Field> : null}
      <Button type="submit" variant={dirty ? "primario" : "contorno"} size="sm" disabled={!dirty} className="self-start">Salvar o texto</Button>
    </form>
  );
}

function Enviar({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [indo, setIndo] = useState(false);
  async function send(f: File) {
    if (f.size > 25 * 1024 * 1024) { aviso("A imagem passa de 25 MB", "erro"); return; }
    setIndo(true);
    try {
      const r = await apiFetch(`/api/background?name=${encodeURIComponent(f.name.replace(/\.[^.]+$/, ""))}`, { method: "POST", body: f });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) aviso(j.erro ?? "A imagem não foi", "erro");
      else { aviso("Fundo enviado ao celular", "ok"); onDone(); }
    } catch { aviso("O celular não respondeu", "erro"); }
    setIndo(false);
  }
  return (
    <>
      <input ref={input} type="file" accept="image/jpeg,image/png" className="sr-only" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); e.target.value = ""; }} />
      <Button variant="contorno" size="sm" disabled={indo} onClick={() => input.current?.click()}>{indo ? <Loader2 className="gira" /> : <ImagePlus />}Enviar imagem</Button>
    </>
  );
}
