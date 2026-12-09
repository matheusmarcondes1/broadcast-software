import { useEffect, useRef, useState, type ReactNode } from "react";
import { BatteryCharging, Cable, Clapperboard, FolderOpen, HardDriveDownload, Loader2, Mic, Radio, RefreshCw, ScrollText, Smartphone, Sparkles, Thermometer, Usb, Wifi } from "lucide-react";
import { bridge, chamar, useDesktop, type DesktopView } from "@/lib/desktop";
import { celsius } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Field, Input } from "@/ui/field";
import { Segmented } from "@/ui/segmented";
import { Toaster, aviso } from "@/ui/toaster";
import { Computador } from "@/estudio/Computador";
import { Painel, TILE } from "@/estudio/Painel";
import { guardarPerfil, larkPc, perfilGuardado, useLarkPc, type LarkPcProfile } from "./lark";

async function call(name: string, args?: object) {
  const e = await chamar(name, args);
  if (e) aviso(e, "erro");
  return e;
}

/*
 * A página do app do computador quando o estúdio não está aberto: o estado
 * do celular (cabo ou rede), o que fazer a seguir, o OBS, o OneDrive, o
 * Lark no PC e o registro. Quando o celular responde, o app abre o estúdio
 * que o próprio celular serve.
 */
export function Conexao() {
  const d = useDesktop();
  if (!bridge) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center text-nevoa">
        Esta página faz parte do app do computador do Broadcaster.
      </div>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="vidro sticky top-0 z-30 flex h-16 shrink-0 items-center gap-4 px-5">
        <span className="nd-signature"><span className="nd-brand-name">NeuroDynamics </span>Broadcaster</span>
        <div className="min-w-0">

          <div className="truncate text-xs text-nevoa">App do computador{d?.version ? `, versão ${d.version}` : ""}</div>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-[1320px] flex-1 grid-cols-1 items-start gap-3 p-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {d ? (
          <>
            <div className="flex min-w-0 flex-col gap-3">
              <Celular d={d} />
              <Rede d={d} />
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <Computador noEstudio={false} />
              <LarkNoPc />
              <Registro d={d} />
            </div>
          </>
        ) : (
          <div className="esqueleto h-80 rounded-lg lg:col-span-2" />
        )}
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

/* ---------------- o celular ---------------- */

interface Etapa { titulo: string; texto: ReactNode; tom: "ok" | "espera" | "aviso"; acoes?: ReactNode; guia?: boolean }

function etapa(d: DesktopView): Etapa {
  const apk = d.apk;
  const a = d.antigo;
  if (d.adb.active && a?.conflito) {
    if (!a.copia) {
      return {
        titulo: "Primeiro, guarde o que está no app antigo",
        texto: "O app antigo foi assinado com outra chave, então o novo não instala por cima. Desinstalar apaga o que ele guardava dentro dele. Copie para este computador antes; nada é apagado no celular.",
        tom: "aviso",
        acoes: <Button variant="primario" size="lg" disabled={a.copiando} onClick={() => call("antigo.copiar")}>{a.copiando ? <Loader2 className="gira" /> : <HardDriveDownload />}{a.copiando ? "Copiando" : "Copiar o app antigo para o computador"}</Button>,
      };
    }
    return {
      titulo: a.copia.files ? `${a.copia.files} arquivo(s) guardados no computador` : "O app antigo não tinha arquivos",
      texto: "Agora, no celular, segure o ícone do Broadcaster antigo e toque em Desinstalar. Depois volte aqui e instale o app novo.",
      tom: "espera",
      acoes: (
        <>
          <Button variant="primario" size="lg" onClick={() => call("apk.install")}><Cable />Instalar o app {apk?.version ?? ""}</Button>
          {a.copia.files ? <Button variant="contorno" size="lg" onClick={() => call("antigo.abrir")}><FolderOpen />Ver os arquivos</Button> : null}
        </>
      ),
    };
  }
  if (d.phoneError === "antigo") {
    return {
      titulo: "O celular está com o app antigo",
      texto: d.adb.active ? "O estúdio novo precisa do app novo. Instale por cima pelo cabo." : "O estúdio novo precisa do app novo. Ligue o celular no cabo para instalar.",
      tom: "aviso",
      acoes: d.adb.active && apk ? <Button variant="primario" size="lg" onClick={() => call("apk.install")}><Cable />Instalar o app {apk.version ?? ""}</Button> : null,
    };
  }
  if (d.phone) {
    const via = d.link?.mode === "usb" ? "Pelo cabo" : `Pela rede, ${d.link?.base.replace(/^https?:\/\//, "") ?? ""}`;
    return {
      titulo: `${d.phone.name ?? "Celular"} conectado`,
      texto: `${via}. App ${d.phone.version ?? "?"}.`,
      tom: "ok",
      acoes: (
        <>
          <Button variant="primario" size="lg" onClick={() => call("nav.studio")}><Clapperboard />Abrir o estúdio</Button>
          {d.adb.active && apk?.version && apk.version !== d.appVersion ? <Button variant="contorno" size="lg" onClick={() => call("apk.install")}><Cable />Atualizar o app para {apk.version}</Button> : null}
        </>
      ),
    };
  }
  if (d.link?.mode === "usb") {
    if (!d.appVersion) {
      return {
        titulo: "Falta o app no celular",
        texto: apk ? "Instale pelo cabo. Se o celular perguntar, confirme na tela dele." : "Este instalador veio sem o APK. Baixe o Broadcaster na página de versões do projeto.",
        tom: "aviso",
        acoes: apk ? <Button variant="primario" size="lg" onClick={() => call("apk.install")}><Cable />Instalar o app {apk.version ?? ""}</Button> : null,
      };
    }
    return {
      titulo: "Abra o Broadcaster no celular",
      texto: `O app ${d.appVersion} está instalado, mas ainda não respondeu.`,
      tom: "espera",
      acoes: (
        <>
          <Button variant="primario" size="lg" onClick={() => call("apk.launch")}><Smartphone />Abrir o app no celular</Button>
          {apk?.version && apk.version !== d.appVersion ? <Button variant="contorno" size="lg" onClick={() => call("apk.install")}><Cable />Atualizar para {apk.version}</Button> : null}
        </>
      ),
    };
  }
  if (d.link?.mode === "rede") {
    if (d.phoneError === "pin") return { titulo: "O celular pediu o PIN de novo", texto: "O PIN mudou. Digite o novo, que está na tela do celular, em Pela rede.", tom: "aviso" };
    return { titulo: "Procurando o celular na rede", texto: d.phoneError ?? "Esperando o celular responder.", tom: "espera" };
  }
  if (!d.adb.available && d.adb.error) {
    return {
      titulo: "O cabo não está disponível",
      texto: d.adb.error === "adb não encontrado" ? "Falta o adb, que vem no instalador. Reinstale o app do computador; pela rede funciona mesmo assim." : d.adb.error,
      tom: "aviso",
    };
  }
  if (d.adb.error) return { titulo: "Autorize este computador no celular", texto: d.adb.error, tom: "aviso", guia: true };
  if (!d.adb.available) return { titulo: "Preparando o cabo", texto: "Ligando o adb deste computador.", tom: "espera" };
  return { titulo: "Ligue o celular no cabo", texto: "Use o cabo USB-C, com a depuração USB ativada. Sem cabo, conecte pela rede.", tom: "espera", guia: true };
}

const tomRing = { ok: "bg-cortex text-cortex-medium", espera: "bg-veil-2 text-nevoa", aviso: "bg-warn-dark text-warn" };

function Celular({ d }: { d: DesktopView }) {
  const e = etapa(d);
  const p = d.phone;
  return (
    <section aria-label="Celular" className="painel flex flex-col gap-5 p-6">
      <div className="flex items-start gap-5">
        <span className={cn("grid size-16 shrink-0 place-items-center rounded-lg [&_svg]:size-8", tomRing[e.tom])} aria-hidden>
          {e.tom === "ok" ? (d.link?.mode === "usb" ? <Usb /> : <Wifi />) : e.tom === "espera" ? <Smartphone className="pulsa" /> : <Smartphone />}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-semibold leading-tight [overflow-wrap:break-word]">{e.titulo}</h1>
          <p className="mt-1.5 text-base text-nevoa">{e.texto}</p>
        </div>
      </div>
      {p ? (
        <dl className="grid grid-cols-3 gap-2">
          <Dado icon={<BatteryCharging />} rotulo="Bateria" valor={`${p.battery ?? "?"}%${p.charging ? ", carregando" : ""}`} />
          <Dado icon={<Thermometer />} rotulo="Temperatura" valor={p.temperature != null ? celsius(p.temperature) : "?"} />
          <Dado icon={<Radio />} rotulo="No OBS" valor={p.rtspClients ? `${p.rtspClients} recebendo` : "Ninguém"} />
        </dl>
      ) : null}
      {e.acoes ? <div className="flex flex-wrap gap-2">{e.acoes}</div> : null}
      {e.guia ? <Guia /> : null}
    </section>
  );
}

function Dado({ icon, rotulo, valor }: { icon: ReactNode; rotulo: string; valor: string }) {
  return (
    <div className="rounded-md bg-veil p-3 shadow-[inset_0_0_0_1px_var(--nd-line)]">
      <dt className="flex items-center gap-1.5 text-sm text-nevoa [&_svg]:size-4">{icon}{rotulo}</dt>
      <dd className="valor mt-1 truncate text-lg">{valor}</dd>
    </div>
  );
}

/** A primeira vez: como deixar o celular falar com o computador pelo cabo. */
function Guia() {
  return (
    <ol className="flex flex-col gap-3 border-t border-line pt-4 text-[15px]">
      {[
        ["Ative as opções do desenvolvedor", "No celular: Configurações, Sobre o telefone, Informações do software. Toque 7 vezes em Número de compilação."],
        ["Ligue a depuração USB", "Configurações, Opções do desenvolvedor, Depuração USB."],
        ["Ligue o cabo e autorize", "Na pergunta do celular, marque Sempre permitir deste computador e toque em Permitir."],
        ["Instale o app", "O botão aparece aqui assim que o celular for reconhecido."],
      ].map(([t, x], i) => (
        <li key={t} className="flex gap-3">
          <span className="valor grid size-7 shrink-0 place-items-center rounded-full bg-veil-2 text-sm text-ink">{i + 1}</span>
          <div className="min-w-0"><div className="text-ink">{t}</div><div className="text-sm text-nevoa">{x}</div></div>
        </li>
      ))}
    </ol>
  );
}

/* ---------------- pela rede ---------------- */

function Rede({ d }: { d: DesktopView }) {
  const [ip, setIp] = useState(d.cfg.network?.ip ?? "");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pinRef = useRef<HTMLInputElement>(null);
  const usb = d.link?.mode === "usb";

  async function conectar(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErro(null);
    const r = await chamar("net.connect", { ip, pin });
    setBusy(false);
    if (r) setErro(r === "PIN errado" ? "PIN errado. Confira na tela do celular." : r);
    else setPin("");
  }

  return (
    <Painel title="Pela rede" icon={<Wifi />} tile={TILE.telas} actions={d.cfg.network ? <Button variant="fantasma" size="sm" onClick={() => call("net.forget")}>Esquecer {d.cfg.network.ip}</Button> : null}>
      {usb ? <p className="text-sm text-nevoa">Com o cabo ligado, o app usa o cabo, que não depende do Wi-Fi.</p> : null}
      {d.discovered.length ? (
        <ul className="divide-y divide-line">
          {d.discovered.map((x) => (
            <li key={x.ip} className="flex min-h-14 items-center gap-3 py-2">
              <Smartphone className="size-5 shrink-0 text-nevoa" aria-hidden />
              <div className="min-w-0 flex-1"><div className="truncate">{x.name}</div><div className="valor text-sm text-nevoa">{x.ip}{x.version ? `, app ${x.version}` : ""}</div></div>
              <Button variant="contorno" size="sm" onClick={() => { setIp(x.ip); pinRef.current?.focus(); }}>Usar este</Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-sm text-nevoa"><Loader2 className="gira size-4" aria-hidden />Procurando o Broadcaster nesta rede. O app precisa estar aberto no celular.</p>
      )}
      <form onSubmit={conectar} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-end gap-2">
        <Field label="IP do celular"><Input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.0.23" inputMode="decimal" autoComplete="off" spellCheck={false} /></Field>
        <Field label="PIN"><Input ref={pinRef} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="off" className="valor tracking-wide" /></Field>
        <Button type="submit" variant="contorno" size="lg" disabled={busy || !ip || pin.length < 4}>{busy ? <Loader2 className="gira" /> : null}Conectar</Button>
      </form>
      {erro ? <p role="alert" className="text-sm text-bad-tx">{erro}</p> : <p className="text-sm text-grafite">O IP e o PIN aparecem na tela do celular quando ele não está no cabo.</p>}
    </Painel>
  );
}

/* ---------------- o Lark no PC ---------------- */

function LarkNoPc() {
  const l = useLarkPc();
  const [p, setP] = useState<LarkPcProfile>(perfilGuardado);
  const [busy, setBusy] = useState(false);

  async function aplicar(n: LarkPcProfile) {
    setP(n); guardarPerfil(n);
    try { await larkPc.apply(n); } catch (e) { aviso((e as Error).message, "erro"); }
  }
  async function procurar() {
    setBusy(true);
    const ok = await larkPc.connect(true);
    setBusy(false);
    if (ok) await aplicar(p);
  }

  return (
    <Painel title="Receptor do Lark no PC" icon={<Mic />} tile={TILE.audio} actions={l.connected ? <Button variant="fantasma" size="sm" onClick={() => void larkPc.refresh().catch(() => {})} aria-label="Ler o receptor de novo"><RefreshCw /></Button> : null}>
      {!l.supported ? (
        <p className="text-sm text-nevoa">Este computador não oferece WebHID; o receptor funciona, mas os ajustes ficam no aparelho.</p>
      ) : !l.connected ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-nevoa">{l.error ?? "Ligue o receptor numa porta USB deste computador para ajustar o ganho e a redução de ruído daqui."}</p>
          <Button variant="contorno" onClick={procurar} disabled={busy}>{busy ? <Loader2 className="gira" /> : <Usb />}Procurar o receptor</Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(l.status?.mics ?? []).map((m, i) => (
              <div key={i} className="rounded-md bg-veil p-3 shadow-[inset_0_0_0_1px_var(--nd-line)]">
                <div className="text-sm text-nevoa">Transmissor {i + 1}</div>
                <div className="valor mt-1 text-lg">{m.connected ? `${m.battery ?? "?"}%${m.muted ? ", mudo" : ""}` : "Desligado"}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-2 text-sm">
            <span className="text-nevoa">Ganho</span>
            <Segmented label="Ganho do receptor" value={String(p.gain)} onChange={(v) => void aplicar({ ...p, gain: Number(v) })} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} />
            <span className="text-nevoa">Redução de ruído</span>
            <Segmented label="Redução de ruído do receptor" value={String(p.noise)} onChange={(v) => void aplicar({ ...p, noise: Number(v) })} options={[{ value: "-1", label: "Sem" }, { value: "0", label: "Baixa" }, { value: "1", label: "Média" }, { value: "2", label: "Alta" }]} />
            <span className="text-nevoa">Equalização</span>
            <Segmented label="Equalização do receptor" value={String(p.eq)} onChange={(v) => void aplicar({ ...p, eq: Number(v) })} options={[{ value: "1", label: "Equilibrada" }, { value: "2", label: "Grave" }, { value: "3", label: "Brilhante" }]} />
          </div>
          <Button variant="fantasma" size="sm" className="self-start" onClick={() => void larkPc.identify().catch(() => {})}><Sparkles />Piscar os transmissores</Button>
        </>
      )}
    </Painel>
  );
}

/* ---------------- o registro ---------------- */

const tomLog: Record<string, string> = { erro: "text-bad-tx", aviso: "text-warn-tx", ok: "text-cortex-medium" };

function Registro({ d }: { d: DesktopView }) {
  const ref = useRef<HTMLOListElement>(null);
  const linhas = d.logs.slice(-80);
  const ultimo = linhas.at(-1)?.t;
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [ultimo]);
  return (
    <Painel title="Registro" icon={<ScrollText />} tile={TILE.neutro}>
      {linhas.length ? (
        <ol ref={ref} className="rolar flex max-h-64 flex-col gap-1 overflow-y-auto text-sm" aria-live="polite">
          {linhas.map((l, i) => (
            <li key={`${l.t}-${i}`} className="flex gap-3">
              <span className="valor shrink-0 text-grafite">{new Date(l.t).toLocaleTimeString("pt-BR")}</span>
              <span className={cn("min-w-0 [overflow-wrap:anywhere]", tomLog[l.kind] ?? "text-nevoa")}>{l.msg}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-nevoa">Nada ainda.</p>
      )}
    </Painel>
  );
}
