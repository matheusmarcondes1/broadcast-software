import { useEffect, useState, type ReactNode } from "react";
import { Loader2, LogOut, UserRound } from "lucide-react";
import { conta, entrar, entrarSoma, getToken, info, nome, pinDoEndereco, sairSoma, setNome, temNome, tokenDoEndereco } from "@/lib/auth";
import { link, useLink, type Kind } from "@/lib/link";
import { Button } from "@/ui/button";
import { Field, Input } from "@/ui/field";
import { cn } from "@/lib/utils";

/*
 * A porta de entrada: confere se o celular pede PIN (no cabo não pede), usa
 * o PIN do QR, pede o PIN quando falta e mostra as telas de quando a
 * ligação cai, foi tomada por outra aba ou o estúdio removeu este controle.
 */
export function Porta({ kind, children }: { kind: Kind; children: ReactNode }) {
  const [fase, setFase] = useState<"checando" | "pin" | "ok">("checando");
  const [erro, setErro] = useState<string | null>(null);
  const [aparelho, setAparelho] = useState<string>("");
  const { status } = useLink();

  useEffect(() => {
    let vivo = true;
    (async () => {
      tokenDoEndereco();
      const pin = pinDoEndereco();
      if (pin) {
        const e = await entrar(pin);
        if (e) setErro(e);
      }
      const i = await info();
      if (!vivo) return;
      if (i) setAparelho(i.name);
      if (i && !i.auth) { setFase("ok"); link.start(kind); return; }
      if (getToken()) { setFase("ok"); link.start(kind); return; }
      setFase(i ? "pin" : "ok");
      if (!i) link.start(kind);
    })();
    return () => { vivo = false; };
  }, [kind]);

  useEffect(() => { if (status === "pin") setFase("pin"); }, [status]);

  // o QR lido com a página já aberta só muda o #pin=
  useEffect(() => {
    const on = async () => {
      const pin = pinDoEndereco();
      if (!pin) return;
      const e = await entrar(pin);
      if (e) { setErro(e); setFase("pin"); return; }
      setFase("ok");
      if (link.started) link.relogin();
      else link.start(kind);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [kind]);

  if (fase === "checando") return <Fundo><Loader2 className="gira size-6 text-nevoa" aria-label="Procurando o celular" /></Fundo>;
  if (fase === "pin") {
    return (
      <EntrarPin
        aparelho={aparelho}
        erroInicial={erro}
        onOk={() => {
          setFase("ok");
          if (link.started) link.relogin();
          else link.start(kind);
        }}
      />
    );
  }
  if (status === "removido") {
    return (
      <Fundo>
        <Aviso titulo="O estúdio tirou este controle" texto="Por 30 minutos este aparelho não entra. Se foi engano, peça a quem está no computador para liberar.">
          <Button variant="contorno" onClick={() => link.retake()}>Tentar de novo</Button>
        </Aviso>
      </Fundo>
    );
  }
  if (status === "substituido") {
    return (
      <Fundo>
        <Aviso titulo="Aberto em outra aba" texto="O controle só funciona numa aba por vez neste aparelho.">
          <Button variant="primario" onClick={() => link.retake()}>Usar aqui</Button>
        </Aviso>
      </Fundo>
    );
  }
  return <>{children}</>;
}

function Fundo({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn("relative grid min-h-dvh place-items-center overflow-hidden bg-black px-6 pt-[var(--safe-t)] pb-[var(--safe-b)]", className)}>
      <div aria-hidden className="pointer-events-none absolute -top-1/3 left-1/2 aspect-square w-[160%] max-w-[1100px] -translate-x-1/2 rounded-full" style={{ background: "radial-gradient(closest-side, var(--nd-glow), transparent)" }} />
      <div className="relative w-full max-w-sm">{children}</div>
    </main>
  );
}

function Aviso({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <span className="nd-signature"><span className="nd-brand-name">NeuroDynamics </span>Broadcaster</span>
      <h1 className="text-2xl">{titulo}</h1>
      <p className="text-nevoa">{texto}</p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function EntrarPin({ aparelho, erroInicial, onOk }: { aparelho: string; erroInicial: string | null; onOk: () => void }) {
  const [pin, setPin] = useState("");
  const [quem, setQuem] = useState(temNome() ? nome() : "");
  const [erro, setErro] = useState<string | null>(erroInicial);
  const [indo, setIndo] = useState(false);
  const [soma, setSoma] = useState(false);
  const c = conta();

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (pin.length < 4) { setErro("O PIN tem 6 números."); return; }
    setIndo(true);
    if (quem.trim()) setNome(quem);
    const r = await entrar(pin);
    setIndo(false);
    if (r) setErro(r);
    else onOk();
  }

  return (
    <Fundo>
      <form onSubmit={go} className="flex flex-col gap-5" noValidate>
        <div>
          <span className="nd-signature"><span className="nd-brand-name">NeuroDynamics </span>Broadcaster</span>
          <h1 className="text-3xl">Entrar no controle</h1>
          <p className="mt-2 text-nevoa">
            Digite o PIN que aparece no celular que grava{aparelho ? ` (${aparelho})` : ""}, ou leia o QR dele com a câmera.
          </p>
        </div>
        <Field label="PIN">
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={8}
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setErro(null); }}
            className="valor h-14 text-center text-2xl tracking-[0.3em]"
            aria-invalid={!!erro}
            autoFocus
          />
        </Field>
        {c ? (
          <div className="painel flex items-center gap-3 p-3">
            <UserRound className="size-5 text-cortex-medium" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">{c.nome}</div>
              <div className="truncate text-xs text-nevoa">Conta do SOMA</div>
            </div>
            <Button size="icone-sm" variant="fantasma" aria-label="Sair da conta do SOMA" onClick={() => { sairSoma(); setSoma(false); setQuem(""); }}><LogOut /></Button>
          </div>
        ) : (
          <Field label="Seu nome" hint="Aparece no estúdio, para saber quem está no controle.">
            <Input value={quem} onChange={(e) => setQuem(e.target.value)} autoComplete="given-name" maxLength={40} placeholder={nome()} />
          </Field>
        )}
        {erro ? <p className="text-sm text-bad-tx" role="alert">{erro}</p> : null}
        <Button type="submit" variant="primario" size="lg" disabled={indo}>{indo ? <Loader2 className="gira" /> : null}Entrar</Button>
        {!c ? (
          <Button variant="fantasma" onClick={() => setSoma(true)}>Entrar com a conta do SOMA</Button>
        ) : null}
      </form>
      {soma && !c ? <SomaForm onDone={() => setSoma(false)} /> : null}
    </Fundo>
  );
}

/** O login do SOMA (opcional): só dá nome a quem opera. A senha vai direto para o SOMA. */
export function SomaForm({ onDone, inline }: { onDone: () => void; inline?: boolean }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setIndo(true);
    const r = await entrarSoma(email, senha);
    setIndo(false);
    if (r) { setErro(r); return; }
    void link.hello();
    onDone();
  }
  return (
    <form onSubmit={go} className={cn("flex flex-col gap-4", inline ? "" : "mt-6 border-t border-line pt-6")}>
      <Field label="E-mail do SOMA"><Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
      <Field label="Senha"><Input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></Field>
      {erro ? <p className="text-sm text-bad-tx" role="alert">{erro}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="contorno" onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primario" disabled={indo}>{indo ? <Loader2 className="gira" /> : null}Entrar</Button>
      </div>
    </form>
  );
}
