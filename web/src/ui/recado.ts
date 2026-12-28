import { avisar } from "@/nro/recados";

/** O recado da NRO UI: um de cada vez, lido pelo leitor de tela. */
export function aviso(texto: string, tipo: string) { avisar(texto, { erro: tipo === "erro" }); }

/** Pergunta antes do que não se desfaz. confirma: o ato que conclui, em Synapse. */
export const perguntar = (titulo: string, texto: string, op: { sim: string; perigo?: boolean; confirma?: boolean }) =>
  NRO.perguntar({ titulo, texto, botao: op.sim, perigo: op.perigo, confirma: op.confirma });
