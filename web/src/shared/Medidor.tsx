import { useEffect, useRef } from "react";
import { som } from "@/lib/medidas";
import { Barrinhas, type ElBarrinhas, type Zona } from "@/nro/blocos";

/*
 * O som, desenhado fora do React umas 10 a 15 vezes por segundo. A escala é
 * fixa, de −60 a 0 dB: âmbar a partir de −18, vermelho a partir de −6. O
 * traço alto é o pico.
 */
export const ZONAS_SOM: Zona[] = [[0.7, "atencao"], [0.9, "impulso"]];

/** O nível de agora, deitado ou em pé. */
export function Medidor({ id, mudo, empe, alto, passo }: { id: string; mudo?: boolean; empe?: boolean; alto?: number; passo?: number }) {
  const el = useRef<ElBarrinhas>(null);
  useEffect(() => som.ouvir(() => { const l = som.de(id); el.current?.pinta({ v: l[l.length - 1] ?? 0, pico: som.pico(id) }); }), [id]);
  return <Barrinhas refEl={el} forma="regua" zonas={ZONAS_SOM} porRisco jato empe={empe} vazia={mudo} alto={alto} passo={passo} className="bc-medidor" />;
}

/** Os últimos segundos: o som nasce à esquerda e corre para a direita, para o fio que leva ao programa. */
export function Onda({ id, mudo }: { id: string; mudo?: boolean }) {
  const el = useRef<ElBarrinhas>(null);
  useEffect(() => { const pinta = () => el.current?.pinta({ dados: som.de(id) }); pinta(); return som.ouvir(pinta); }, [id]);
  return <Barrinhas refEl={el} forma="onda" nasce="inicio" zonas={ZONAS_SOM} vazia={mudo} className="bc-onda" />;
}

/** O pico em número, ao lado do desenho. Muda quatro vezes por segundo, para dar para ler. */
export function Nivel({ id, mudo }: { id: string; mudo?: boolean }) {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    let ultima = 0;
    return som.ouvir(() => {
      const t = performance.now();
      if (t - ultima < 250 || !el.current) return;
      ultima = t;
      const d = som.db(id);
      el.current.textContent = d === null ? "–" : String(d).replace("-", "−");
    });
  }, [id]);
  return <b className="bc-nivel" aria-hidden="true">{mudo ? "Mudo" : <><span ref={el}>–</span><small>dB</small></>}</b>;
}
