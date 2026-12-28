import { cmd, useEngine } from "@/lib/link";
import { tempo } from "@/lib/format";
import { toque } from "@/lib/tela";
import type { LiveState, RecordState } from "@/lib/types";
import { Botao } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { perguntar } from "@/ui/recado";

const PARADO: RecordState = { active: false, seconds: 0, bytes: 0 };
const FORA: LiveState = { state: "parado", seconds: 0, hasKey: false, bitrateKbps: 8000, rtmpUrl: "" };

/*
 * Gravar, transmitir e fotografar. Cada botão tem o mesmo lugar e a mesma
 * largura em todos os estados: muda a cor e o que está escrito. Parar e
 * entrar no ar perguntam antes.
 */
export function Transporte({ onSemChave, onFoto, ligado }: { onSemChave: () => void; onFoto?: () => void; ligado: boolean }) {
  const rec = useEngine((s) => s.record, PARADO), live = useEngine((s) => s.live, FORA);
  const noAr = live.state !== "parado" && live.state !== "erro";
  async function gravar() {
    if (!rec.active) { toque(20); cmd("rec.start"); return; }
    if (await perguntar("Parar a gravação?", "O arquivo vai para a galeria do celular.", { sim: "Parar gravação" })) cmd("rec.stop");
  }
  async function transmitir() {
    if (noAr) { if (await perguntar("Encerrar a transmissão?", "Quem está assistindo deixa de ver.", { sim: "Encerrar transmissão", perigo: true })) cmd("live.stop"); return; }
    if (!live.hasKey) { onSemChave(); return; }
    if (await perguntar("Transmitir no YouTube?", "A imagem de agora vai ao ar.", { sim: "Transmitir", confirma: true })) cmd("live.start");
  }
  return (
    <div className="bc-transporte" role="group" aria-label="Gravação e transmissão">
      <Botao tipo="ghost" className="bc-gravar" disabled={!ligado} data-ligado={rec.active || undefined} onClick={gravar}>
        {rec.active ? <><i className="quadrado" /><span className="sr">Gravação:</span><span>Parar</span><b>{tempo(rec.seconds)}</b></> : <><i /><span>Gravar</span></>}
      </Botao>
      <Botao tipo="ghost" className="bc-transmitir" disabled={!ligado} data-ligado={live.state === "ao_vivo" || undefined} data-indo={(noAr && live.state !== "ao_vivo") || undefined} data-erro={live.state === "erro" || undefined} onClick={transmitir}>
        <Ic n="transmitir" />{live.state === "ao_vivo" ? <span className="sr">Transmissão:</span> : null}<span>{live.state === "ao_vivo" ? "Encerrar" : live.state === "reconectando" ? "Reconectando" : noAr ? "Conectando" : live.state === "erro" ? "Voltar ao ar" : "Transmitir"}</span>{live.state === "ao_vivo" ? <b>{tempo(live.seconds)}</b> : null}
      </Botao>
      <Botao tipo="ghost" className="so-ic bc-foto" disabled={!ligado} aria-label="Tirar foto" data-dica="Tirar foto" onClick={() => { toque(20); if (cmd("photo")) onFoto?.(); }}><Ic n="camera" /></Botao>
    </div>
  );
}
