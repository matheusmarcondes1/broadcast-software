import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { entrar, getToken, info, nome, pinDoEndereco, setNome, temNome, tokenDoEndereco } from "@/lib/auth";
import { link, useLink, type Kind } from "@/lib/link";
import { Botao, Campo } from "@/nro/blocos";
import marca from "@/nro-ui/marca/broadcaster.svg";

/*
 * A porta de entrada: confere se o celular pede PIN (no cabo não pede), usa o
 * PIN do QR, pede o PIN quando falta e mostra o que fazer quando a ligação
 * foi tomada por outra aba ou o estúdio tirou este controle.
 */
export function Porta({ kind, children }: { kind: Kind; children: ReactNode }) {
  const [fase, setFase] = useState<"checando" | "pin" | "ok">("checando");
  const [erro, setErro] = useState<string | null>(null);
  const [aparelho, setAparelho] = useState("");
  const { status } = useLink();

  useEffect(() => {
    let vivo = true;
    (async () => {
      tokenDoEndereco();
      const pin = pinDoEndereco(), e = pin ? await entrar(pin) : null;
      if (e) setErro(e);
      const i = await info();
      if (!vivo) return;
      if (i) setAparelho(i.name);
      if (i?.auth && !getToken()) { setFase("pin"); return; }
      setFase("ok"); link.start(kind);
    })();
    return () => { vivo = false; };
  }, [kind]);

  const ok = () => { setErro(null); setFase("ok"); if (link.started) link.relogin(); else link.start(kind); };
  useEffect(() => { if (status === "pin") setFase("pin"); }, [status]);

  // o QR lido com a página já aberta só muda o #pin=
  useEffect(() => {
    const muda = async () => {
      const pin = pinDoEndereco();
      if (!pin) return;
      const e = await entrar(pin);
      if (e) { setErro(e); setFase("pin"); } else ok();
    };
    window.addEventListener("hashchange", muda);
    return () => window.removeEventListener("hashchange", muda);
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  if (fase === "checando") return <Fundo><div className="bc-procura" role="status"><span className="spin" aria-hidden="true" />Procurando o celular</div></Fundo>;
  if (fase === "pin") return <EntrarPin kind={kind} aparelho={aparelho} erroInicial={erro} onOk={ok} />;
  if (status === "removido") return <Fundo><Parou titulo="Controle removido" texto="O estúdio tirou este aparelho. Ele volta a entrar em 30 minutos."><Botao tipo="ghost" grande cheio onClick={() => link.retake()}>Tentar de novo</Botao></Parou></Fundo>;
  if (status === "substituido") return <Fundo><Parou titulo="Aberto em outra aba" texto="O controle funciona em uma aba por vez."><Botao tipo="confirma" grande cheio onClick={() => link.retake()}>Usar aqui</Botao></Parou></Fundo>;
  return <>{children}</>;
}

const Fundo = ({ children }: { children: ReactNode }) => (
  <main className="bc-porta">
    <n-pintura cena="horizonte" vivo="" />
    <div className="bc-porta-caixa"><img src={marca} alt="NeuroDynamics Broadcaster" width="185" height="20" />{children}</div>
  </main>
);
const Parou = ({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) => <><h1>{titulo}</h1><p className="n-guia bc-porta-texto">{texto}</p>{children}</>;

/** O PIN em seis casas: um campo só por baixo, para colar, apagar e preencher sozinho funcionarem. */
export function CampoPin({ id, valor, onMudar, erro, autoFocus }: { id: string; valor: string; onMudar: (v: string) => void; erro?: boolean; autoFocus?: boolean }) {
  return (
    <span className="bc-pin" data-erro={erro || undefined}>
      <input id={id} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={valor} onChange={(e) => onMudar(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-invalid={erro} autoFocus={autoFocus} />
      {Array.from({ length: 6 }, (_, i) => <i key={i} data-vez={i === Math.min(5, valor.length) || undefined} aria-hidden="true">{valor[i] ?? ""}</i>)}
    </span>
  );
}

function EntrarPin({ kind, aparelho, erroInicial, onOk }: { kind: Kind; aparelho: string; erroInicial: string | null; onOk: () => void }) {
  const [pin, setPin] = useState(""), [quem, setQuem] = useState(temNome() ? nome() : "");
  const [erro, setErro] = useState(erroInicial), [indo, setIndo] = useState(false);
  const campoNome = useRef<HTMLInputElement>(null);
  async function vai(p: string) {
    if (p.length < 6) { setErro("O PIN tem 6 números."); return; }
    setIndo(true);
    if (quem.trim()) setNome(quem);
    const r = await entrar(p);
    setIndo(false);
    if (r) { setErro(r); setPin(""); } else onOk();
  }
  // o sexto número já entra, se o nome está preenchido; se não, pede o nome
  function muda(v: string) { setPin(v); setErro(null); if (v.length === 6 && !indo) { if (quem.trim()) void vai(v); else campoNome.current?.focus(); } }
  return (
    <Fundo>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void vai(pin); }} noValidate>
        <h1>{kind === "estudio" ? "Entrar no estúdio" : "Entrar no controle"}</h1>
        <Campo rotulo="PIN" htmlFor="pin" info={`Está na tela do celular que grava${aparelho ? `, ${aparelho}` : ""}. A câmera também lê o QR dele.`} erro={erro ?? undefined}><CampoPin id="pin" valor={pin} onMudar={muda} erro={!!erro} autoFocus /></Campo>
        <Campo rotulo="Seu nome" htmlFor="quem" info="Aparece no estúdio, para saberem quem está no controle."><input id="quem" ref={campoNome} value={quem} onChange={(e) => setQuem(e.target.value)} autoComplete="given-name" maxLength={40} /></Campo>
        <Botao type="submit" tipo="confirma" grande cheio ocupado={indo}>Entrar</Botao>
      </form>
    </Fundo>
  );
}
