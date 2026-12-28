import { useState } from "react";
import { bridge, chamar, useDesktop } from "@/lib/desktop";
import { hora, tamanho } from "@/lib/format";
import { Botao, Esqueleto, Estado, Progresso, Secao } from "@/nro/blocos";
import { Linha, LinhaChave } from "@/ui/controles";
import { aviso } from "@/ui/recado";

export async function chama(nome: string, args?: object) { const e = await chamar(nome, args); if (e) aviso(e, "erro"); return e; }

/** O que só o app do computador faz: o cabo, o OBS, a cópia para o OneDrive e o diagnóstico. */
export function Computador({ semCelular }: { semCelular?: boolean }) {
  const d = useDesktop(), [senha, setSenha] = useState("");
  if (!bridge) return null;
  if (!d) return <Esqueleto linhas={6} />;
  const p = d.sync.progress, copia = d.sync.error ?? (d.sync.last ? `Última às ${hora(d.sync.last.at)}, ${d.sync.last.copiados} ${d.sync.last.copiados === 1 ? "arquivo" : "arquivos"}` : undefined);
  return (
    <>
      {semCelular ? null : (
        <Secao titulo="Celular" acoes={<Botao mini onClick={() => chama("nav.local")}>Abrir a conexão</Botao>}>
          <Linha titulo={d.link?.mode === "usb" ? "Pelo cabo" : "Pela rede"} sub={d.adb.active ? `${d.adb.active.model ?? d.adb.active.serial}, app ${d.appVersion ?? "não instalado"}` : d.link?.base.replace(/^https?:\/\//, "") ?? "Sem celular"}>
            {d.apk?.version && d.adb.active && d.apk.version !== d.appVersion ? <Botao tipo="ghost" mini onClick={() => chama("apk.install")}>Atualizar o app</Botao> : null}
          </Linha>
        </Secao>
      )}
      <Secao titulo="OBS" acoes={<Estado tom={d.obs.connected ? "ok" : "neutro"}>{d.obs.connected ? "Conectado" : "Desconectado"}</Estado>}>
        {d.obs.connected ? (
          <>
            <Linha titulo="Cena do Broadcaster" info="Cria no OBS a cena com a imagem do celular." sub={d.obs.setup?.length ? "Montada" : undefined}><Botao tipo="ghost" mini disabled={!d.phone} onClick={() => chama("obs.setup")}>{d.obs.setup?.length ? "Montar de novo" : "Montar"}</Botao></Linha>
            <LinhaChave titulo="Câmera virtual" info="A imagem do OBS vira câmera no Meet, no Zoom e no Teams." ligada={!!d.obs.status?.virtualcam} onMudar={(on) => chama("obs.virtualcam", { on })} />
          </>
        ) : (
          <form className="fld" onSubmit={(e) => { e.preventDefault(); void chama("obs.config", { ...d.cfg.obs, password: senha }); }}>
            <label htmlFor="obs-senha">Senha do WebSocket do OBS</label>
            <span className="bc-em-linha"><input id="obs-senha" type="password" autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} /><Botao type="submit" tipo="ghost">Conectar</Botao></span>
            <p className="n-ajuda">{d.obs.error ?? "No OBS: Ferramentas, Configurações do servidor WebSocket."}</p>
          </form>
        )}
        <LinhaChave titulo="Lark ligado no computador" info="O som do receptor entra no OBS atrasado, para casar com a imagem." ligada={d.cfg.larkOnPc} onMudar={(larkOnPc) => chama("cfg.set", { larkOnPc })} />
      </Secao>
      <Secao titulo="Cópia para o OneDrive">
        <Linha titulo="Pasta" sub={d.cfg.mediaRoot ?? "Nenhuma pasta escolhida"}><Botao tipo="ghost" mini onClick={() => chama("media.pick")}>{d.cfg.mediaRoot ? "Trocar" : "Escolher"}</Botao></Linha>
        <LinhaChave titulo="Copiar sozinho" info="Copia o que for novo a cada minuto, fora da gravação e da transmissão." ligada={d.cfg.autoSync} onMudar={(autoSync) => chama("cfg.set", { autoSync })} />
        <Linha titulo="Copiar agora" sub={copia}>{d.sync.running ? <Botao tipo="ghost" mini onClick={() => chama("sync.stop")}>Parar</Botao> : <Botao tipo="ghost" mini disabled={!d.cfg.mediaRoot || !d.phone} onClick={() => chama("sync.now")}>Copiar</Botao>}</Linha>
        {p && d.sync.running ? <div className="bc-copia"><span>{p.arquivo ?? "Conferindo"}</span><span>{tamanho(p.bytes)} de {tamanho(p.totalBytes)}</span><Progresso rotulo="Cópia para o OneDrive" valor={p.totalBytes ? (p.bytes / p.totalBytes) * 100 : 0} /></div> : null}
      </Secao>
      <div><Botao mini onClick={() => chama("diag.save")}>Salvar diagnóstico</Botao></div>
    </>
  );
}
