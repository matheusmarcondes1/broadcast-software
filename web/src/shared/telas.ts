/* As telas que cobrem a câmera, na ordem do menu. As de espera são os laços do kit da marca. */
export interface TelaInfo { kind: string; label: string; text: string; espera?: boolean }

export const TELAS: TelaInfo[] = [
  { kind: "voltamos", label: "Voltamos já", text: "Fique por aqui.", espera: true },
  { kind: "breve", label: "Começa em breve", text: "Antes de começar.", espera: true },
  { kind: "pausa", label: "Intervalo", text: "Voltamos em instantes.", espera: true },
  { kind: "tecnico", label: "Ajustando o sinal", text: "Quando algo deu errado.", espera: true },
  { kind: "fim", label: "Obrigado por assistir", text: "O encerramento.", espera: true },
  { kind: "abertura", label: "Abertura", text: "O título da conversa." },
  { kind: "texto", label: "Texto livre", text: "Escrito no estúdio." },
  { kind: "fundo", label: "Só o fundo", text: "A imagem, sem texto." },
  { kind: "preto", label: "Preto", text: "Tela escura e muda." },
];

export const telaInfo = (kind: string | null | undefined) => TELAS.find((t) => t.kind === kind);

export const ESPERA_KINDS = TELAS.filter((t) => t.espera).map((t) => t.kind);
