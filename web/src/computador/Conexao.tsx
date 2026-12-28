import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { bridge, chamar, useDesktop, type DesktopView } from "@/lib/desktop";
import { Botao, Esqueleto, Estado, Html, Item, Nota, Secao, Vazio } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { chama, Computador } from "@/estudio/preparar/Computador";
import { PerfilLark } from "@/estudio/preparar/Audio";
import { Bateria } from "@/shared/Canais";
import { CampoPin } from "@/shared/Entrada";
import { aviso } from "@/ui/recado";
import marca from "@/nro-ui/marca/broadcaster.svg";
import { Ligacoes } from "./Ligacoes";
import { guardarPerfil, larkPc, perfilGuardado, useLarkPc, type LarkPcProfile } from "./lark";

/*
 * O app do computador antes do estúdio: em que passo a ligação com o celular
 * está e o que fazer agora. Quando o celular responde, o botão abre o
 * estúdio que o próprio celular serve.
 */
export function Conexao() {
  const d = useDesktop();
  if (!bridge) return <main className="bc-conexao"><Vazio solto titulo="Só no app do computador" texto="Abra esta página pelo Broadcaster instalado." /></main>;
  return (
    <main className="bc-conexao">
      <header><img src={marca} alt="NeuroDynamics Broadcaster" width="203" height="22" />{d?.version ? <small>Versão {d.version}</small> : null}</header>
      {d ? (
        <>
          <Celular d={d} />
          <Ligacoes d={d} />
          <div className="bc-conexao-resto">
            <div><Rede d={d} /><LarkNoPc /></div>
            <div><Computador semCelular /><Registro d={d} /></div>
          </div>
        </>
      ) : <Esqueleto linhas={6} />}
    </main>
  );
}

/* ---------------- o celular ---------------- */
type Passo = 0 | 1 | 2 | 3 | 4;
/** passo: onde parou (0 cabo, 1 autorizar, 2 app, 3 abrir, 4 pronto). parou: precisa de alguém. */
interface Etapa { passo: Passo; titulo: string; texto: ReactNode; parou?: boolean; acoes?: ReactNode; guia?: "tudo" | "autorizar" }

function etapa(d: DesktopView): Etapa {
  const apk = d.apk, a = d.antigo, versao = apk?.version ? ` ${apk.version}` : "", nova = !!apk?.version && apk.version !== d.appVersion;
  const instalar = apk ? <Botao tipo="solid" grande onClick={() => chama("apk.install")}>Instalar o app{versao}</Botao> : null;
  if (d.adb.active && a?.conflito) {
    if (!a.copia) return { passo: 2, parou: true, titulo: "Guarde os arquivos do app antigo", texto: a.erro ?? "O app novo não instala por cima do antigo, e desinstalar exclui o que ele guardava. Copie antes: nada sai do celular.", acoes: <Botao tipo="solid" grande ocupado={a.copiando} onClick={() => chama("antigo.copiar")}>Copiar para o computador</Botao> };
    return { passo: 2, titulo: "Desinstale o app antigo", texto: `${a.copia.files ? `${a.copia.files} arquivos já estão no computador. ` : "Ele não tinha arquivos. "}No celular, segure o ícone do Broadcaster antigo e toque em Desinstalar.`, acoes: <>{instalar}{a.copia.files ? <Botao tipo="ghost" grande onClick={() => chama("antigo.abrir")}>Ver os arquivos</Botao> : null}</> };
  }
  if (d.phoneError === "antigo") return { passo: 2, parou: true, titulo: "Atualize o app do celular", texto: d.adb.active ? "O estúdio precisa da versão nova." : "O estúdio precisa da versão nova. Ligue o celular no cabo para instalar.", acoes: d.adb.active ? instalar : null };
  if (d.phone) return {
    passo: 4, titulo: `${d.phone.name ?? "Celular"} conectado`, texto: `${d.link?.mode === "usb" ? "Pelo cabo" : `Pela rede, em ${d.link?.base.replace(/^https?:\/\//, "") ?? ""}`}. App ${d.phone.version ?? "sem versão"}.`,
    acoes: <><Botao tipo="confirma" grande onClick={() => chama("nav.studio")}>Abrir o estúdio</Botao>{d.adb.active && nova ? <Botao tipo="ghost" grande onClick={() => chama("apk.install")}>Atualizar o app para{versao}</Botao> : null}</>,
  };
  if (d.link?.mode === "usb") {
    if (!d.appVersion) return { passo: 2, parou: !apk, titulo: "Instale o app no celular", texto: apk ? "Se o celular perguntar, confirme na tela dele." : "Este instalador veio sem o app. Baixe o Broadcaster na página de versões do projeto.", acoes: instalar };
    return { passo: 3, titulo: "Abra o Broadcaster no celular", texto: `O app ${d.appVersion} está instalado e ainda não respondeu.`, acoes: <><Botao tipo="solid" grande onClick={() => chama("apk.launch")}>Abrir no celular</Botao>{nova ? <Botao tipo="ghost" grande onClick={() => chama("apk.install")}>Atualizar para{versao}</Botao> : null}</> };
  }
  if (d.link?.mode === "rede") return d.phoneError === "pin" ? { passo: 3, parou: true, titulo: "PIN alterado", texto: "Digite o novo em Pela rede. Ele está na tela do celular." } : { passo: 3, titulo: "Procurando o celular na rede", texto: d.phoneError ?? "Deixe o Broadcaster aberto no celular." };
  if (!d.adb.available && d.adb.error) return { passo: 0, parou: true, titulo: "Cabo indisponível", texto: d.adb.error === "adb não encontrado" ? "Reinstale o app do computador. Pela rede funciona mesmo assim." : d.adb.error };
  if (d.adb.error) return { passo: 1, parou: true, titulo: "Autorize este computador", texto: d.adb.error, guia: "autorizar" };
  if (!d.adb.available) return { passo: 0, titulo: "Preparando o cabo", texto: "Leva alguns segundos." };
  return { passo: 0, titulo: "Ligue o celular no cabo", texto: "Cabo USB-C, com a depuração USB ligada no celular.", guia: "tudo" };
}

function Celular({ d }: { d: DesktopView }) {
  const e = etapa(d), rede = d.link?.mode === "rede";
  const nomes = rede ? ["Rede", "PIN", "App", "Pronto"] : ["Cabo", "Autorização", "App", "Pronto"];
  const em = Math.min(3, e.passo >= 3 ? e.passo - 1 : e.passo);
  const passos = nomes.map((nome, i) => ({ nome, situacao: e.passo === 4 || i < em ? "feito" : i > em ? "falta" : e.parou ? "parou" : "agora" }));
  return (
    <section className="n-secao bc-conexao-celular" aria-label="Celular">
      <Html html={UI.caminho(passos, "Ligação com o celular")} />
      <div className="bc-conexao-agora">
        <div role="status"><h1>{e.titulo}</h1><p className="n-guia">{e.texto}</p></div>
        {e.acoes ? <div className="n-acoes">{e.acoes}</div> : null}
      </div>
      {e.guia ? <Guia so={e.guia} /> : null}
    </section>
  );
}

const GUIA = [
  ["Ative as opções do desenvolvedor", "Configurações, Sobre o telefone, Informações do software. Toque 7 vezes em Número de compilação."],
  ["Ligue a depuração USB", "Configurações, Opções do desenvolvedor, Depuração USB."],
  ["Ligue o cabo e autorize", "Marque Sempre permitir deste computador e toque em Permitir."],
];
/** Só na primeira vez: como deixar o celular falar com o computador pelo cabo. */
function Guia({ so }: { so: "tudo" | "autorizar" }) {
  const l = so === "tudo" ? GUIA : GUIA.slice(2);
  return <ol className="bc-guia" aria-label="Na primeira vez, no celular">{l.map(([t, x]) => <li key={t}><b>{t}</b><span>{x}</span></li>)}</ol>;
}

/* ---------------- pela rede ---------------- */
function Rede({ d }: { d: DesktopView }) {
  const [abre, setAbre] = useState(false), uso = d.link?.mode === "usb" ? "o cabo" : d.phone && d.link ? (d.phone.ip ?? d.link.base.replace(/^https?:\/\//, "")) : null;
  const [ip, setIp] = useState(d.cfg.network?.ip ?? ""), [pin, setPin] = useState(""), [indo, setIndo] = useState(false), [erro, setErro] = useState<string | null>(null);
  async function conectar(e: FormEvent) {
    e.preventDefault(); setIndo(true); setErro(null);
    const r = await chamar("net.connect", { ip, pin });
    setIndo(false);
    if (r) setErro(r === "PIN errado" ? "PIN errado. Confira na tela do celular." : r); else { setPin(""); setAbre(false); }
  }
  const escolhe = (x: string) => { setIp(x); document.getElementById("rede-pin")?.focus(); };
  if (uso && !abre) return <Secao titulo="Pela rede" acoes={<Botao tipo="ghost" mini onClick={() => setAbre(true)}>{d.link?.mode === "usb" ? "Conectar pela rede" : "Trocar de celular"}</Botao>}><p className="n-ajuda">Em uso: {uso}.</p></Secao>;
  return (
    <Secao titulo="Pela rede" info="Sem o cabo, os dois precisam estar na mesma rede. O IP e o PIN aparecem na tela do celular." acoes={d.cfg.network ? <Botao mini onClick={() => chama("net.forget")}>Esquecer {d.cfg.network.ip}</Botao> : null}>
      {d.discovered.length ? (
        <ul className="n-lista">{d.discovered.map((x) => <Item key={x.ip} antes={<Ic n="celular" />} titulo={x.name} sub={`${x.ip}${x.version ? `, app ${x.version}` : ""}`} fim={<Botao mini tipo="ghost" onClick={() => escolhe(x.ip)}>{ip === x.ip ? "Escolhido" : "Escolher"}</Botao>} />)}</ul>
      ) : <p className="bc-procura" role="status"><span className="spin" aria-hidden="true" />Procurando nesta rede</p>}
      <form onSubmit={conectar} className="bc-rede">
        <div className="fld"><label htmlFor="rede-ip">IP do celular</label><input id="rede-ip" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.0.23" inputMode="decimal" autoComplete="off" spellCheck={false} /></div>
        <div className="fld"><label htmlFor="rede-pin">PIN</label><CampoPin id="rede-pin" valor={pin} onMudar={(v) => { setPin(v); setErro(null); }} erro={!!erro} /></div>
        <Botao type="submit" tipo="ghost" ocupado={indo} disabled={!ip || pin.length < 6}>Conectar</Botao>
        {erro ? <p role="alert" className="n-erro">{erro}</p> : null}
      </form>
    </Secao>
  );
}

/* ---------------- o Lark no computador ---------------- */
function LarkNoPc() {
  const l = useLarkPc(), [p, setP] = useState<LarkPcProfile>(perfilGuardado), [indo, setIndo] = useState(false);
  async function aplicar(n: LarkPcProfile) { setP(n); guardarPerfil(n); try { await larkPc.apply(n); } catch (e) { aviso((e as Error).message, "erro"); } }
  async function procurar() { setIndo(true); const ok = await larkPc.connect(true); setIndo(false); if (ok) await aplicar(p); }
  return (
    <Secao titulo="Lark no computador" info="Com o receptor numa porta USB deste computador, o ganho e a redução de ruído se ajustam daqui." acoes={l.connected ? <span className="bc-em-linha"><Botao mini onClick={() => void larkPc.identify().catch(() => {})}>Piscar</Botao><Botao mini onClick={() => void larkPc.refresh().catch(() => {})}>Ler de novo</Botao></span> : l.supported ? <Botao tipo="ghost" mini ocupado={indo} onClick={procurar}>Procurar o receptor</Botao> : null}>
      {!l.supported ? <Nota tom="neutro">Neste computador os ajustes ficam no próprio receptor.</Nota> : !l.connected ? (l.error ? <Nota tom="atencao">{l.error}</Nota> : <Estado>Nenhum receptor ligado</Estado>) : (
        <>
          <ul className="n-lista">{(l.status?.mics ?? []).map((m, i) => <Item key={i} antes={<Ic n={m.muted ? "microfone-fora" : "microfone"} />} titulo={`Transmissor ${i + 1}`} sub={m.connected ? (m.muted ? "Mudo" : "Ligado") : "Desligado"} fim={m.connected && m.battery != null ? <Bateria pct={m.battery} /> : null} />)}</ul>
          <PerfilLark p={p} onMudar={(n) => void aplicar(n)} />
        </>
      )}
    </Secao>
  );
}

/* ---------------- o registro ---------------- */
function Registro({ d }: { d: DesktopView }) {
  const ref = useRef<HTMLOListElement>(null), linhas = d.logs.slice(-80), ultima = linhas.at(-1)?.t;
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [ultima]);
  return (
    <Secao titulo="Registro">
      {linhas.length ? <ol ref={ref} className="bc-registro" tabIndex={0} aria-label="Registro">{linhas.map((l, i) => <li key={`${l.t}-${i}`} data-tom={l.kind}><time>{new Date(l.t).toLocaleTimeString("pt-BR")}</time><span>{l.msg}</span></li>)}</ol> : <Vazio titulo="Nada ainda" />}
    </Secao>
  );
}
