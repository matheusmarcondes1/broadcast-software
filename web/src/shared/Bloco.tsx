import type { ReactNode } from "react";
import type { PcView } from "@/lib/desktop";
import { Barrinhas, type OpcoesBarrinhas } from "@/nro/blocos";

/** Um bloco do sinóptico. no é o nome dele para os fios. */
export function Bloco({ titulo, no, luz, fim, children, className }: { titulo: string; no?: string; /** acende quando algo está saindo por aqui */ luz?: string; fim?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`bc-painel bc-bloco ${className ?? ""}`} data-no={no} aria-label={titulo}>
      <header><i className="bc-luz" data-luz={luz} aria-hidden="true" /><h2>{titulo}</h2>{fim}</header>
      {children}
    </section>
  );
}

/** Uma medida numa linha: o nome, as barrinhas e o número. */
export function Medida({ nome, valor, tom, ...o }: OpcoesBarrinhas & { nome: string; valor: ReactNode }) {
  return <div className="bc-medida"><span>{nome}</span><Barrinhas {...o} tom={tom} casas={o.casas ?? 24} /><b>{valor}</b></div>;
}

const CHEIO: OpcoesBarrinhas = { zonas: [[0.8, "atencao"], [0.93, "erro"]] };
/** O computador em quatro linhas. O que o sistema não diz não aparece. */
export function MedidasPc({ c }: { c: PcView }) {
  const mem = c.memUsed / c.memTotal, disco = c.diskTotal && c.diskFree != null ? 1 - c.diskFree / c.diskTotal : null;
  return (
    <>
      {c.battery != null ? <Medida nome={c.charging ? "Carregando" : "Bateria"} valor={`${c.battery}%`} v={c.battery} ate={100} zonas={c.charging ? undefined : [[25, "atencao"], [10, "erro"]]} inverso /> : null}
      <Medida nome="Processador" valor={`${Math.round(c.cpu * 100)}%`} v={c.cpu} {...CHEIO} />
      <Medida nome="Memória" valor={`${Math.round(mem * 100)}%`} v={mem} {...CHEIO} />
      {disco != null ? <Medida nome="Disco" valor={`${Math.round(disco * 100)}%`} v={disco} {...CHEIO} /> : null}
    </>
  );
}
