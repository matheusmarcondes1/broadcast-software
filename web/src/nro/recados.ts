/* O que a biblioteca faz fora da árvore do React: o recado no pé da tela e
   a pergunta antes do que não se desfaz. */

/** O recado que some. Erro fica até ser lido e é anunciado na hora. */
export function avisar(texto: string, op: { erro?: boolean; acao?: { rotulo: string; fazer: () => void } } = {}) {
  const r = NRO.recado(texto, op);
  if (op.erro) r.setAttribute('role', 'alert');
}

export const falhou = (e: unknown) => avisar(e instanceof Error ? e.message : String(e), { erro: true });

/** Pergunta e espera: resolve com true ou false. O botão diz o que acontece ("Excluir documento"). */
export const confirmar = (titulo: string, texto: string, op: { sim?: string; perigo?: boolean } = {}) =>
  NRO.perguntar({ titulo, texto, botao: op.sim ?? 'Confirmar', perigo: op.perigo });
