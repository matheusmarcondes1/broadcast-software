import { useState, type FormEvent } from "react";
import { tempo } from "@/lib/format";
import { cmd, useEngine, useLink } from "@/lib/link";
import type { LiveState } from "@/lib/types";
import { Botao, Campo, Esqueleto, Estado, Nota, Secao } from "@/nro/blocos";
import { Linha, Opcoes } from "@/ui/controles";
import { aviso, perguntar } from "@/ui/recado";

const DIZ = { parado: ["neutro", "Fora do ar"], conectando: ["info", "Conectando"], ao_vivo: ["erro", "Ao vivo"], reconectando: ["atencao", "Reconectando"], erro: ["erro", "Caiu"] } as const;
/** A chave nunca volta do celular: mudar a qualidade manda em branco, e ele mantém a que tem. */
export const mandar = (l: LiveState, p: Partial<{ bitrateKbps: number; youtubeKey: string }>) => cmd("stream.set", { stream: { bitrateKbps: l.bitrateKbps, rtmpUrl: l.rtmpUrl, youtubeKey: "", ...p } });

export function ChaveYoutube({ l }: { l: LiveState }) {
  const [k, setK] = useState("");
  function guardar(e: FormEvent) { e.preventDefault(); if (k.trim().length < 8) return; mandar(l, { youtubeKey: k.trim() }); setK(""); aviso("Chave guardada no celular", "ok"); }
  return (
    <form onSubmit={guardar}>
      <Campo rotulo="Chave da transmissão" htmlFor="chave" info="Está no YouTube Studio, em Transmitir ao vivo. Fica só no celular e ninguém consegue ler de volta.">
        <span className="bc-em-linha">
          <input id="chave" type="password" autoComplete="off" value={k} onChange={(e) => setK(e.target.value)} placeholder={l.hasKey ? "Guardada. Cole outra para trocar" : ""} />
          <Botao type="submit" tipo={l.hasKey ? "ghost" : "solid"} disabled={k.trim().length < 8}>Guardar</Botao>
          {l.hasKey ? <Botao type="button" onClick={async () => { if (await perguntar("Excluir a chave?", "Sem ela, a transmissão não abre.", { sim: "Excluir chave", perigo: true })) cmd("stream.clearKey"); }}>Excluir</Botao> : null}
        </span>
      </Campo>
    </form>
  );
}

export function Transmissao() {
  const l = useEngine((s) => s.live, null as LiveState | null), puxam = useEngine((s) => s.rtspClients, 0), ip = useEngine((s) => s.device.ip, null as string | null), cabo = useLink().trusted;
  if (!l) return <Esqueleto linhas={5} />;
  const [tom, diz] = DIZ[l.state as keyof typeof DIZ] ?? ["neutro", l.state];
  const url = cabo ? "rtsp://127.0.0.1:8554/" : ip ? `rtsp://${ip}:8554/` : null;
  return (
    <>
      <Secao titulo="YouTube" acoes={<Estado tom={tom}>{diz}{l.state === "ao_vivo" ? `, ${tempo(l.seconds)}` : ""}</Estado>}>
        {l.detail ? <Nota tom={l.state === "erro" ? "erro" : "neutro"}>{l.detail}</Nota> : null}
        <ChaveYoutube l={l} />
        <Linha titulo="Qualidade" info="Quanto mais alta, mais internet o celular precisa para enviar."><Opcoes rotulo="Qualidade da transmissão, em megabits por segundo" atual={String(l.bitrateKbps)} onMudar={(k) => mandar(l, { bitrateKbps: Number(k) })} itens={[{ k: "4500", rotulo: "4,5 Mb/s" }, { k: "6000", rotulo: "6" }, { k: "8000", rotulo: "8" }, { k: "12000", rotulo: "12" }]} /></Linha>
      </Secao>
      <Secao titulo="OBS" info="No OBS, crie uma Fonte de mídia com este endereço." acoes={<Estado tom={puxam ? "ok" : "neutro"}>{puxam ? `${puxam} recebendo` : "Ninguém recebendo"}</Estado>}>
        {url ? <div className="bc-endereco"><code>{url}</code><Botao tipo="ghost" mini onClick={() => copiar(url)}>Copiar</Botao></div> : <Nota tom="neutro">O celular está sem rede.</Nota>}
      </Secao>
    </>
  );
}

/** Em http:// da rede local o navegador não dá a área de transferência: vai pela seleção. */
async function copiar(t: string) {
  try { await navigator.clipboard.writeText(t); aviso("Endereço copiado", "ok"); return; } catch { /* segue pela seleção */ }
  const c = document.querySelector(".bc-endereco code"), s = getSelection();
  if (!c || !s) return;
  const r = document.createRange(); r.selectNodeContents(c); s.removeAllRanges(); s.addRange(r);
  aviso(document.execCommand("copy") ? "Endereço copiado" : "Endereço selecionado: use Ctrl+C", "ok");
}
