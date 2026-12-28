import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { tamanho } from "@/lib/format";
import { cmd, useLink } from "@/lib/link";
import type { VideoSettings } from "@/lib/types";
import { Botao, Esqueleto, Nota, Secao } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { gimbalOk } from "@/shared/Camera";
import { Linha, LinhaAjuste, LinhaChave, Opcoes } from "@/ui/controles";
import { usePrevia } from "../previa";

export function Camera() {
  const { state: s } = useLink(), { previa, muda } = usePrevia();
  const [nome, setNome] = useState(s?.device.name ?? "");
  const de = s?.device.name ?? "";
  useEffect(() => setNome(de), [de]);
  if (!s) return <Esqueleto linhas={8} />;
  const v = s.video, c = s.camera, g = s.gimbal, gs = s.gimbalSettings, preso = s.record.active || s.live.state !== "parado";
  const set = (p: Partial<VideoSettings>) => cmd("video.set", { video: { ...v, ...p } });
  const [emin, emax] = c.exposureRange.length === 2 ? c.exposureRange : [-8, 8];
  const [exp, setExp] = [v.exposure, (exposure: number) => set({ exposure })];
  return (
    <>
      {preso ? <Nota tom="neutro">Câmera, resolução e orientação mudam com a gravação e a transmissão paradas.</Nota> : null}
      <Secao titulo="Imagem">
        <Linha titulo="Câmera"><Opcoes rotulo="Câmera" atual={v.cameraId ?? c.id ?? ""} onMudar={(cameraId) => set({ cameraId })} itens={c.options.map((o) => ({ k: o.id, rotulo: o.label, desligado: preso }))} /></Linha>
        <Linha titulo="Resolução" sub={`Agora em ${c.width}×${c.height}, ${Math.round(c.fps)} quadros${c.saver ? ", em economia" : ""}`}><Opcoes rotulo="Resolução" atual={v.capture4k ? "4k" : "1080"} onMudar={(k) => set({ capture4k: k === "4k" })} itens={[{ k: "4k", rotulo: "4K", desligado: preso }, { k: "1080", rotulo: "1080p", desligado: preso }]} /></Linha>
        <Linha titulo="Orientação"><Opcoes rotulo="Orientação" atual={v.orientation} onMudar={(orientation) => set({ orientation })} itens={[{ k: "horizontal", rotulo: "Deitada, 16:9", desligado: preso }, { k: "vertical", rotulo: "Em pé, 9:16", desligado: preso }]} /></Linha>
        <LinhaChave titulo="Girar 180°" info="Para quando o celular está de cabeça para baixo no gimbal." ligada={v.flip} onMudar={(flip) => set({ flip })} />
        <LinhaAjuste titulo="Exposição" valor={exp ? `${exp > 0 ? "+" : "−"}${Math.abs(exp)}` : "Automática"} key={exp} min={emin} max={emax} step={1} defaultValue={[exp]} onValueCommit={([x]) => setExp(x)} />
        <LinhaChave titulo="Travar exposição e branco" info="A imagem não muda quando alguém passa na frente." ligada={v.aeLock && v.awbLock} onMudar={(t) => set({ aeLock: t, awbLock: t })} />
        <LinhaChave titulo="Economia no calor" info="Cai para 1080p sozinho quando esquenta, fora da gravação e da transmissão." ligada={v.thermalSaver} onMudar={(thermalSaver) => set({ thermalSaver })} />
      </Secao>
      <Secao titulo="Gimbal">
        <Linha titulo={gimbalOk(g) ? g.name ?? "OM7" : "Desconectado"} sub={g.battery != null && gimbalOk(g) ? `Bateria ${g.battery}%` : undefined}>{gimbalOk(g) ? <Botao tipo="ghost" mini onClick={() => cmd("gimbal.disconnect")}>Desconectar</Botao> : <Botao tipo="ghost" mini onClick={() => cmd("gimbal.scan")}>Procurar</Botao>}</Linha>
        <Linha titulo="Centro" info="Aponte a câmera para o meio da cena antes de calibrar."><Botao tipo="ghost" mini disabled={!gimbalOk(g)} onClick={() => cmd("gimbal.calibrate")}><Ic n="alvo" />Calibrar aqui</Botao></Linha>
        <LinhaAjuste titulo="Velocidade" valor={`${Math.round(gs.speed * 100)}%`} key={gs.speed} min={0.15} max={1} step={0.05} defaultValue={[gs.speed]} onValueCommit={([speed]) => cmd("gimbal.settings", { gimbal: { ...gs, speed } })} />
        <LinhaChave titulo="Inverter a vertical" ligada={gs.invertPitch} onMudar={(invertPitch) => cmd("gimbal.settings", { gimbal: { ...gs, invertPitch } })} />
        <Linha titulo="Pelo teclado" sub={<><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> movem, <kbd>+</kbd> <kbd>−</kbd> zoom, <kbd>1</kbd> a <kbd>9</kbd> cenas</>} />
      </Secao>
      <Secao titulo="Celular">
        <Linha titulo="Nome"><form className="bc-em-linha" onSubmit={(e) => { e.preventDefault(); cmd("device.name", { name: nome.trim() }); }}><input value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome do celular" maxLength={40} /><Botao type="submit" tipo="ghost" disabled={!nome.trim() || nome === de}>Salvar</Botao></form></Linha>
        <Linha titulo="Imagens por segundo neste computador" info="Menos imagens esquentam menos o celular. O que é gravado e transmitido não muda."><Opcoes rotulo="Imagens por segundo" atual={String(previa.fps)} onMudar={(k) => muda({ ...previa, fps: Number(k) })} itens={["2", "5", "10", "15"].map((k) => ({ k, rotulo: k }))} /></Linha>
        <Linha titulo="Diagnóstico" sub={`Versão ${s.device.version}, ${tamanho(s.device.freeBytes)} livres`}><span className="bc-em-linha"><a className="btn ghost mini" href={api("/api/logs")} target="_blank" rel="noreferrer">Registro</a><a className="btn ghost mini" href={api("/api/om7.txt")} target="_blank" rel="noreferrer">Gimbal</a></span></Linha>
      </Secao>
    </>
  );
}
