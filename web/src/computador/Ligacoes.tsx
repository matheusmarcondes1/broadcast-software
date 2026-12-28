import type { DesktopView } from "@/lib/desktop";
import { Barrinhas, Fios, Instrumento, type Fio } from "@/nro/blocos";
import { Bloco, Medida, MedidasPc } from "@/shared/Bloco";

const TOM_TEMP: [number, string][] = [[40, "atencao"], [45, "erro"]];
/** O caminho da imagem depois de ligado: do celular para o computador, e dele para o OBS e a pasta. */
export function Ligacoes({ d }: { d: DesktopView }) {
  const p = d.phone;
  if (!p) return null;
  const y = d.sync, n = p.rtspClients, falta = y.last?.pendentes ?? 0;
  const pct = y.progress && y.progress.totalBytes ? y.progress.bytes / y.progress.totalBytes : null;
  const entra: Fio[] = [{ de: "celular", para: "computador", estado: "vivo" }];
  const sai: Fio[] = [{ de: "computador", para: "obs", estado: n ? "vivo" : d.obs.error ? "cortado" : "parado" }, { de: "computador", para: "pasta", estado: y.error ? "cortado" : y.running ? "vivo" : "parado" }];
  return (
    <section className="bc-ligacoes n-sinoptico" data-sinoptico="" aria-label="O caminho da imagem">
      <div className="bc-col">
        <Bloco titulo="Celular" no="celular" luz="acento" className="bc-aparelho" fim={<small>{d.link?.mode === "usb" ? "Pelo cabo" : "Pela rede"}</small>}>
          <div className="bc-dois">
            {p.temperature != null ? <Instrumento arco valor={p.temperature.toFixed(0)} un="°C"><Barrinhas forma="arco" v={p.temperature} de={20} ate={50} zonas={TOM_TEMP} rotulo={`Temperatura: ${p.temperature.toFixed(0)} graus`} /></Instrumento> : null}
            {p.battery != null ? <Instrumento rotulo={p.charging ? "Carregando" : "Bateria"} valor={p.battery} un="%"><Barrinhas v={p.battery} ate={100} alto={26} zonas={p.charging ? undefined : [[25, "atencao"], [10, "erro"]]} inverso rotulo={`Bateria do celular: ${p.battery}%`} /></Instrumento> : null}
          </div>
        </Bloco>
      </div>
      <Fios fios={entra} />
      <div className="bc-col">
        <Bloco titulo="Este computador" no="computador" luz="acento" className="bc-aparelho">{d.pc ? <MedidasPc c={d.pc} /> : null}</Bloco>
      </div>
      <Fios fios={sai} />
      <div className="bc-col">
        <Bloco titulo="OBS" no="obs" luz={n ? "acento" : d.obs.error ? "atencao" : undefined} fim={<small>{n ? `${n} recebendo` : d.obs.connected ? "Aberto" : "Fechado"}</small>}>
          <Medida nome="Imagem" valor={p.camera ? `${p.camera.height}p` : "–"} v={n ? 1 : 0} casas={24} />
        </Bloco>
        <Bloco titulo="Pasta Mídia" no="pasta" luz={y.error ? "erro" : y.running ? "acento" : undefined} fim={<small>{y.running ? "Copiando" : y.error ? "Parou" : falta ? `Faltam ${falta}` : "Em dia"}</small>}>
          <Medida nome="Cópia" valor={y.running && pct != null ? `${Math.round(pct * 100)}%` : y.last ? `${y.last.copiados}` : "–"} v={y.running ? pct ?? 0 : y.last && !falta ? 1 : 0} casas={24} />
        </Bloco>
      </div>
    </section>
  );
}
