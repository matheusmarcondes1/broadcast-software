import { useEffect, useRef, useState } from "react";
import { nome, setNome, setToken } from "@/lib/auth";
import { cmd, link, useLink } from "@/lib/link";
import type { VideoSettings } from "@/lib/types";
import { Botao, Folha, Secao } from "@/nro/blocos";
import { ChaveYoutube, mandar } from "@/estudio/preparar/Transmissao";
import { gimbalOk } from "@/shared/Camera";
import { Linha, LinhaChave, Opcoes } from "@/ui/controles";
import { perguntar } from "@/ui/recado";

export type AjusteK = "inicio" | "transmissao";

/** O que não se usa toda hora: quem é você, a imagem, o gimbal, a transmissão e a saída. */
export function Ajustes({ em, onFechar }: { em: AjusteK | null; onFechar: () => void }) {
  return <Folha aberto={!!em} onFechar={onFechar} titulo="Ajustes"><Corpo em={em} /></Folha>;
}
function Corpo({ em }: { em: AjusteK | null }) {
  const { state: s } = useLink(), [quem, setQuem] = useState(nome()), live = useRef<HTMLDivElement>(null);
  useEffect(() => { if (em === "transmissao") { live.current?.scrollIntoView({ block: "start" }); live.current?.querySelector("input")?.focus(); } }, [em]);
  if (!s) return null;
  const v = s.video, g = s.gimbal, ok = gimbalOk(g), preso = s.record.active || s.live.state !== "parado";
  const set = (p: Partial<VideoSettings>) => cmd("video.set", { video: { ...v, ...p } });
  async function sair() { if (await perguntar("Sair do controle?", "Para voltar, vai precisar do PIN.", { sim: "Sair" })) { setToken(null); location.reload(); } }
  return (
    <>
      <Secao titulo="Seu nome" info="Aparece no estúdio, para saberem quem está no controle.">
        <form className="bc-em-linha" onSubmit={(e) => { e.preventDefault(); setNome(quem); link.hello(); }}><input value={quem} onChange={(e) => setQuem(e.target.value)} aria-label="Seu nome" maxLength={40} /><Botao type="submit" tipo="ghost" disabled={!quem.trim() || quem === nome()}>Salvar</Botao></form>
      </Secao>
      <Secao titulo="Imagem" info={preso ? "Resolução e orientação mudam com a gravação e a transmissão paradas." : undefined}>
        <Linha alta titulo="Orientação"><Opcoes rotulo="Orientação" atual={v.orientation} onMudar={(orientation) => set({ orientation })} itens={[{ k: "horizontal", rotulo: "Deitada", desligado: preso }, { k: "vertical", rotulo: "Em pé", desligado: preso }]} /></Linha>
        <Linha alta titulo="Resolução" info="Em 4K, o zoom até 2× não perde nitidez. Em 1080p o celular esquenta menos."><Opcoes rotulo="Resolução" atual={v.capture4k ? "4k" : "1080"} onMudar={(k) => set({ capture4k: k === "4k" })} itens={[{ k: "4k", rotulo: "4K", desligado: preso }, { k: "1080", rotulo: "1080p", desligado: preso }]} /></Linha>
        <LinhaChave titulo="Girar 180°" ligada={v.flip} onMudar={(flip) => set({ flip })} />
        <LinhaChave titulo="Economia no calor" info="Cai para 1080p sozinho quando esquenta, fora da gravação e da transmissão." ligada={v.thermalSaver} onMudar={(thermalSaver) => set({ thermalSaver })} />
      </Secao>
      <Secao titulo="Gimbal">
        <Linha titulo={ok ? g.name ?? "OM7" : "Desconectado"} sub={ok && g.battery != null ? `Bateria ${g.battery}%` : g.error ?? undefined}>{ok ? <Botao tipo="ghost" mini onClick={() => cmd("gimbal.disconnect")}>Desconectar</Botao> : <Botao tipo="ghost" mini onClick={() => cmd("gimbal.scan")}>Procurar</Botao>}</Linha>
        {!ok && g.found.map((n) => <Linha key={n} titulo={n}><Botao tipo="ghost" mini onClick={() => cmd("gimbal.connect", { name: n })}>Conectar</Botao></Linha>)}
        <Linha titulo="Centro" info="Aponte a câmera para o meio da cena antes de calibrar."><Botao tipo="ghost" mini disabled={!ok} onClick={() => cmd("gimbal.calibrate")}>Calibrar aqui</Botao></Linha>
      </Secao>
      <div ref={live}>
        <Secao titulo="Transmissão">
          <ChaveYoutube l={s.live} />
          <Linha alta titulo="Qualidade" info="Quanto mais alta, mais internet o celular precisa para enviar."><Opcoes rotulo="Qualidade da transmissão" atual={String(s.live.bitrateKbps)} onMudar={(k) => mandar(s.live, { bitrateKbps: Number(k) })} itens={[{ k: "4500", rotulo: "Leve" }, { k: "6000", rotulo: "Média" }, { k: "8000", rotulo: "Alta" }, { k: "12000", rotulo: "Máxima" }]} /></Linha>
        </Secao>
      </div>
      {s.audio.larkConnected ? <Secao titulo="Lark"><Linha titulo="Achar os transmissores"><Botao tipo="ghost" mini onClick={() => cmd("lark.identify", { on: true })}>Piscar</Botao></Linha></Secao> : null}
      <Secao titulo="Este aparelho"><Linha titulo={`${s.device.name}, versão ${s.device.version}`}><Botao tipo="perigo" mini onClick={sair}>Sair</Botao></Linha></Secao>
    </>
  );
}
