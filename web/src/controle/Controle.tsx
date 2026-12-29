import { useState } from "react";
import { cmd, useEngine, useLink } from "@/lib/link";
import { toque } from "@/lib/tela";
import type { GimbalSettings } from "@/lib/types";
import { BotaoIcone, Recorte } from "@/nro/blocos";
import { Ic, type NomeIcone } from "@/nro/icones";
import { ControleCamera } from "@/shared/Camera";
import { Canais, Dicas, Ouvir, Saida } from "@/shared/Canais";
import { Cenas } from "@/shared/Cenas";
import { Medidor } from "@/shared/Medidor";
import { Monitor } from "@/shared/Monitor";
import { EstiloTarja, ListaTarjas, NovaTarja, PorCima } from "@/shared/Tarja";
import { Fundos, Telas, Vinheta } from "@/shared/Telas";
import { nomeDaTela } from "@/shared/listaDeTelas";
import { Transporte } from "@/shared/Transporte";
import { BotaoVitais, FolhaVitais } from "@/shared/Vitais";
import { LinhaAjuste, LinhaChave } from "@/ui/controles";
import { Ajustes, type AjusteK } from "./Ajustes";

/*
 * O controle no celular. Em cima, o que se olha: a imagem que está saindo.
 * Embaixo, o que se toca: gravar e transmitir logo abaixo dela e as quatro
 * abas no polegar. Deitado, a imagem fica à esquerda e o resto à direita.
 */
type Aba = "cenas" | "camera" | "audio" | "telas";
const ABAS: { k: Aba; rotulo: string; n: NomeIcone }[] = [{ k: "cenas", rotulo: "Cenas", n: "grade" }, { k: "camera", rotulo: "Câmera", n: "manche" }, { k: "audio", rotulo: "Áudio", n: "microfone" }, { k: "telas", rotulo: "Telas", n: "claquete" }];

export function Controle() {
  const { status, state: s } = useLink();
  const [aba, setAba] = useState<Aba>("cenas"), [vitais, setVitais] = useState(false), [ajustes, setAjustes] = useState<AjusteK | null>(null);
  const [vinheta, setVinheta] = useState(false), [flash, setFlash] = useState(0);
  const ligado = status === "online" && !!s, tela = s?.cover?.kind;
  return (
    <div className="bc-controle" data-vertical={s?.video.orientation === "vertical" || undefined}>
      <header className="bc-ctopo">
        <span className="bc-celular" data-fora={!ligado || undefined} role="status"><Ic n={ligado ? "wifi" : "wifi-fora"} tam="p" /><b>{ligado ? s.device.name : status === "conectando" ? "Conectando" : "Sem conexão"}</b></span>
        <BotaoVitais onAbrir={() => setVitais(true)} />
        <BotaoIcone n="ajustes" rotulo="Ajustes" data-dica={undefined} onClick={() => setAjustes("inicio")} />
      </header>
      <div className="bc-cprog" data-ar={(ligado && (s.record.active || s.live.state === "ao_vivo")) || undefined}>
        <Monitor rotulo="A imagem que está saindo" fps={8} tam={640}>{flash ? <i key={flash} className="bc-flash" /> : null}<PorCima vinheta={vinheta} tela={nomeDaTela(tela, s?.covers.custom)} /></Monitor>
        <Medidor id="saida0" mudo={!ligado || s.audio.masterMuted || s.audio.coverMuted} alto={9} />
      </div>
      <Transporte ligado={ligado} onSemChave={() => setAjustes("transmissao")} onFoto={() => setFlash((f) => f + 1)} />
      <main className="bc-cmeio" inert={!ligado} id="painel" role="tabpanel" aria-label={ABAS.find((a) => a.k === aba)!.rotulo} key={aba}>
        {ligado && s.live.state === "erro" ? <p className="bc-alerta largo" data-tom="erro" role="status"><Ic n="alerta" tam="p" /><span>A transmissão caiu. {s.live.detail}</span></p> : null}
        {ligado && s.vitals.reason && s.vitals.level !== "ok" ? <p className="bc-alerta largo" data-tom={s.vitals.level === "critico" ? "erro" : "atencao"} role="status"><Ic n="alerta" tam="p" /><span>{s.vitals.reason}</span></p> : null}
        {aba === "cenas" ? <Cenas className="bc-grade-cenas" /> : aba === "camera" ? <AbaCamera /> : aba === "audio" ? <div className="bc-aba-audio"><Canais /><Saida /><Dicas /><Ouvir /></div> : <AbaTelas vinheta={vinheta} onVinheta={setVinheta} />}
      </main>
      <nav className="bc-abas" role="tablist" aria-label="Controle">
        {ABAS.map((a) => <button key={a.k} type="button" role="tab" aria-selected={aba === a.k} aria-controls="painel" onClick={() => { toque(6); setAba(a.k); }}><Ic n={a.n} tam="g" />{a.rotulo}</button>)}
      </nav>
      <FolhaVitais aberta={vitais} onFechar={() => setVitais(false)} />
      <Ajustes em={ajustes} onFechar={() => setAjustes(null)} />
    </div>
  );
}

function AbaCamera() {
  const gs = useEngine((s) => s.gimbalSettings, null as GimbalSettings | null);
  return (
    <div className="bc-aba-camera">
      <ControleCamera />
      {gs ? <LinhaAjuste titulo="Velocidade" valor={`${Math.round(gs.speed * 100)}%`} key={gs.speed} min={0.15} max={1} step={0.05} defaultValue={[gs.speed]} onValueCommit={([speed]) => cmd("gimbal.settings", { gimbal: { ...gs, speed } })} /> : null}
    </div>
  );
}

function AbaTelas({ vinheta, onVinheta }: { vinheta: boolean; onVinheta: (v: boolean) => void }) {
  const [que, setQue] = useState<"telas" | "tarja" | "fundo">("telas"), logo = useEngine((s) => s.covers.logoBug, false);
  return (
    <div className="bc-aba-telas">
      <Recorte className="bc-recorte" rotulo="O que mostrar" atual={que} onMudar={setQue} itens={[{ k: "telas", rotulo: "Telas" }, { k: "tarja", rotulo: "Tarja" }, { k: "fundo", rotulo: "Fundo" }]} />
      {que === "telas" ? <><Telas vinheta={vinheta} className="bc-grade-telas" /><Vinheta ligada={vinheta} onMudar={onVinheta} /></>
        : que === "tarja" ? <><ListaTarjas onApagar /><NovaTarja /><EstiloTarja /></>
        : <><Fundos /><LinhaChave titulo="Logo no canto" ligada={logo} onMudar={(on) => cmd("logo.bug", { on })} /></>}
    </div>
  );
}
