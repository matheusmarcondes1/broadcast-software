import { useDesktop } from "@/lib/desktop";
import { duracao, tamanho } from "@/lib/format";
import { useLink } from "@/lib/link";
import { media, megabits, useMedidas } from "@/lib/medidas";
import type { EngineState } from "@/lib/types";
import { Barrinhas, Instrumento, type OpcoesBarrinhas } from "@/nro/blocos";
import { Bloco, Medida, MedidasPc } from "@/shared/Bloco";
import { TEMP, tomBateria, tomTemperatura, zonasBat, zonasTemp } from "@/shared/Vitais";

/* O lado direito do sinóptico: para onde o programa vai e como estão os aparelhos. */

const teto = (l: number[], min: number) => Math.max(min, ...l) * 1.15;

export function Gravacao({ s }: { s: EngineState }) {
  const { gravacao: g } = useMedidas(), on = s.record.active, taxa = media(g);
  return (
    <Bloco titulo="Gravação" no="gravacao" luz={on ? "impulso" : undefined} fim={<small>{on ? (taxa ? `${megabits(taxa)} Mb/s` : "Medindo") : "Parada"}</small>}>
      <Instrumento valor={on ? tamanho(s.record.bytes).split(" ")[0] : tamanho(s.device.freeBytes).split(" ")[0]} un={on ? `${tamanho(s.record.bytes).split(" ")[1]} no celular` : `${tamanho(s.device.freeBytes).split(" ")[1]} livres`}>
        <Barrinhas forma="historico" cheio dados={g} ate={teto(g, 4000)} tom="impulso" rotulo={on && taxa ? `Taxa da gravação no último minuto: ${megabits(taxa)} megabits por segundo` : undefined} />
      </Instrumento>
    </Bloco>
  );
}

const NO_AR: Record<string, string> = { parado: "Fora do ar", conectando: "Conectando", ao_vivo: "No ar", reconectando: "Reconectando", erro: "Caiu" };
export function Envio({ s }: { s: EngineState }) {
  const { envio: e } = useMedidas(), l = s.live, on = l.state === "ao_vivo", taxa = media(e), baixa = taxa != null && taxa < l.bitrateKbps * 0.7;
  /* app do celular sem a contagem: mostra a taxa pedida, e diz que é a pedida */
  return (
    <Bloco titulo="Transmissão" no="envio" luz={on ? "impulso" : l.state === "erro" ? "erro" : l.state === "parado" ? undefined : "atencao"} fim={<small data-tom={l.state === "erro" ? "erro" : undefined}>{NO_AR[l.state] ?? l.state}{l.dropped ? `, ${l.dropped} quadros perdidos` : ""}</small>}>
      <Instrumento tom={on && baixa ? "atencao" : undefined} valor={on && taxa ? megabits(taxa) : megabits(l.bitrateKbps)} un={on && taxa ? `de ${megabits(l.bitrateKbps)} Mb/s` : "Mb/s ajustados"}>
        <Barrinhas forma="historico" cheio dados={on ? e : []} ate={l.bitrateKbps * 1.25} tom="impulso" limites={[[l.bitrateKbps, "tinta-3"]]} rotulo={on && taxa ? `Envio no último minuto: ${megabits(taxa)} de ${megabits(l.bitrateKbps)} megabits por segundo` : undefined} />
      </Instrumento>
    </Bloco>
  );
}

export function Obs({ s }: { s: EngineState }) {
  const d = useDesktop(), o = d?.obs.status, n = s.rtspClients;
  const faz = o ? [o.streaming && "transmitindo", o.recording && "gravando", o.virtualcam && "câmera virtual"].filter(Boolean).join(", ") : "";
  return <Bloco titulo="OBS" no="obs" className="linha" luz={n ? "acento" : undefined} fim={<small>{n ? `${n} recebendo${faz ? `, ${faz}` : ""}` : "Ninguém recebendo"}</small>}>{null}</Bloco>;
}

/** Até quanto a escala de tempo vai, em minutos: quatro horas cobrem um evento. */
const ESCALA = 240;
export function Celular({ s, onHistorico }: { s: EngineState; onHistorico: () => void }) {
  const { gravacao } = useMedidas(), taxa = media(gravacao, 10), v = s.vitals, d = s.device;
  const bat = v.etaMin != null && v.etaKind === "descarga" ? v.etaMin : null, cabe = taxa ? (d.freeBytes * 8) / 1000 / taxa / 60 : null;
  const rumo = v.tempTrend == null ? undefined : Math.abs(v.tempTrend) < 0.3 ? "Estável" : v.tempTrend > 0 ? "Subindo" : "Descendo";
  const cedo: OpcoesBarrinhas = { ate: ESCALA, zonas: [[45, "atencao"], [20, "erro"]], inverso: true };
  return (
    <Bloco titulo="Celular" className="bc-aparelho" fim={<button type="button" className="btn mini" onClick={onHistorico}>Histórico</button>}>
      <div className="bc-dois">
        <Instrumento arco tom={tomTemperatura(s)} valor={d.temperature.toFixed(0)} un="°C" nota={rumo}><Barrinhas forma="arco" v={d.temperature} {...TEMP} zonas={zonasTemp(s)} rotulo={`Temperatura: ${d.temperature.toFixed(0)} graus. Atenção em ${v.tempWarn}`} /></Instrumento>
        <Instrumento tom={tomBateria(s)} rotulo={d.charging ? "Carregando" : "Bateria"} valor={d.battery} un="%"><Barrinhas v={d.battery} ate={100} alto={26} zonas={zonasBat(s)} inverso rotulo={`Bateria do celular: ${d.battery}%`} /></Instrumento>
      </div>
      {bat != null ? <Medida nome="Bateria dura" valor={duracao(bat)} v={Math.min(ESCALA, bat)} {...cedo} /> : null}
      {cabe != null ? <Medida nome="Ainda cabe" valor={cabe > ESCALA ? `${Math.round(cabe / 60)} h` : duracao(cabe)} v={Math.min(ESCALA, cabe)} {...cedo} /> : null}
      {v.headroom != null ? <Medida nome="Folga térmica" valor={`${Math.round((1 - Math.min(1, v.headroom)) * 100)}%`} v={1 - Math.min(1, v.headroom)} zonas={[[0.25, "atencao"], [0.1, "erro"]]} inverso /> : null}
    </Bloco>
  );
}

/** Só no app do computador: o navegador não sabe a bateria nem o processador. */
export function Computador() {
  const c = useDesktop()?.pc;
  return c ? <Bloco titulo="Computador" className="bc-aparelho"><MedidasPc c={c} /></Bloco> : null;
}

/** O que chega aqui do celular, contado neste navegador. */
export function Ligacao() {
  const { state: s } = useLink(), { quadros, rede } = useMedidas(), q = media(quadros), r = media(rede);
  return (
    <Bloco titulo={s?.device.usb ? "Ligação pelo cabo" : "Ligação pela rede"} className="bc-aparelho" fim={<small>{r != null ? `${megabits(r)} Mb/s` : null}</small>}>
      <Instrumento valor={q != null ? Math.round(q) : "–"} un="quadros por segundo"><Barrinhas forma="historico" cheio dados={quadros} ate={teto(quadros, 8)} alto={24} rotulo={q != null ? `Imagem recebida no último minuto: ${Math.round(q)} quadros por segundo` : undefined} /></Instrumento>
    </Bloco>
  );
}
