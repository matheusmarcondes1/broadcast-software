import { useState } from "react";
import { useLink } from "@/lib/link";
import { Abas, Botao, Info } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { Transporte } from "@/shared/Transporte";
import { BotaoVitais, FolhaVitais } from "@/shared/Vitais";
import { Pessoas } from "./Pessoas";
import simbolo from "@/nro-ui/marca/simbolo.svg";

export type Aba = "mesa" | "preparar" | "gravacoes";

/** A barra: o celular e a conexão, as abas e, sempre no mesmo lugar, gravar e transmitir. */
export function Topo({ aba, onAba, onSemChave }: { aba: Aba; onAba: (a: Aba) => void; onSemChave: () => void }) {
  const { status, state: s } = useLink();
  const [folha, setFolha] = useState<"vitais" | "pessoas" | null>(null);
  const ligado = status === "online" && !!s, fecha = () => setFolha(null);
  return (
    <header className="bc-topo">
      <img src={simbolo} alt="NeuroDynamics Broadcaster" width="26" height="26" />
      <div className="bc-celular" data-fora={!ligado || undefined} role="status">
        <Ic n={ligado ? (s.device.usb ? "cabo" : "wifi") : "wifi-fora"} tam="p" />
        <span><b>{ligado ? s.device.name : status === "conectando" ? "Conectando" : "Sem conexão"}</b>{ligado ? <small>{s.device.usb ? "Pelo cabo" : s.device.ip ?? "Pela rede"}</small> : null}</span>
      </div>
      <Abas rotulo="Estúdio" atual={aba} onMudar={onAba} itens={[{ k: "mesa", rotulo: "Mesa" }, { k: "preparar", rotulo: "Preparar" }, { k: "gravacoes", rotulo: "Gravações" }]} />
      <div className="bc-topo-fim">
        {ligado && s.live.state === "erro" ? <span className="bc-alerta" data-tom="erro" role="status"><Ic n="alerta" tam="p" />A transmissão caiu{s.live.detail ? <Info sobre="a queda">{s.live.detail}</Info> : null}</span> : null}
        {ligado && s.vitals.reason ? <span className="bc-alerta" data-tom={s.vitals.level === "critico" ? "erro" : "atencao"} role="status"><Ic n="alerta" tam="p" />{s.vitals.level === "critico" ? "Celular no limite" : "Atenção ao celular"}<Info sobre="o aviso do celular">{s.vitals.reason}</Info></span> : null}
        {aba === "mesa" ? null : <BotaoVitais autonomia onAbrir={() => setFolha("vitais")} />}
        <Botao className="bc-pessoas" disabled={!ligado} onClick={() => setFolha("pessoas")} aria-label={`Pessoas conectadas: ${s?.people.length ?? 0}`} data-dica="Pessoas conectadas"><Ic n="pessoas" />{s?.people.length ?? 0}</Botao>
        <Transporte ligado={ligado} onSemChave={onSemChave} />
      </div>
      <FolhaVitais aberta={folha === "vitais"} onFechar={fecha} />
      <Pessoas aberta={folha === "pessoas"} onFechar={fecha} />
    </header>
  );
}
