/*
 * A conversa entre a moldura (onde mora o celular de mentira) e cada tela, por
 * postMessage: o mesmo que o WebSocket e a API do celular fariam.
 */
export type Para = /** da tela para a moldura */
  | { v: "abre"; id: string; kind: string; name: string }
  | { v: "diz"; texto: string }
  | { v: "fecha" }
  | { v: "login"; n: number; pin: string }
  | { v: "vai"; tela: string };
export type De = /** da moldura para a tela */
  | { v: "texto"; texto: string }
  | { v: "quadro"; buf: ArrayBuffer }
  | { v: "caiu"; cod: number }
  | { v: "volta" }
  | { v: "login"; n: number; ok: boolean }
  | { v: "etapa"; etapa: string };
export const dizer = (m: Para) => parent.postMessage(m, "*");
export const ouvir = (f: (m: De) => void) => addEventListener("message", (e) => { if (e.source === parent && e.data?.v) f(e.data as De); });
