/* Os globais de nro-ui.js, carregado na página antes do app. Os de ícone
   estão em nomes.d.ts, gerado junto com o conjunto. */

export interface ItemMenu {
  texto?: string;
  detalhe?: string;
  icone?: string;
  href?: string;
  fora?: boolean;
  fazer?: () => void;
  perigo?: boolean;
  marcado?: boolean;
  atalho?: string;
  /** o nome de um grupo */
  titulo?: string;
  /** quem é, no alto do menu da conta */
  eu?: { nome: string; foto_url?: string | null };
  seloHtml?: string;
  /** uma escolha na própria linha: a aparência */
  linha?: string;
  opcoes?: [string, string][];
  valor?: string;
  aoMudar?: (v: string) => void;
}

export interface Pergunta {
  titulo: string;
  texto?: string;
  botao?: string;
  cancelar?: string;
  confirma?: boolean;
  perigo?: boolean;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      /** a luz da casa atrás de um widget (blocos/pintura.js) */
      'n-pintura': { cena: 'veu' | 'horizonte' | 'fitas' | 'seda' | 'ceu'; v?: string; vivo?: string; noite?: string; semente?: string; hora?: string };
      /** os traços de blocos/barrinhas.js; use <Barrinhas> */
      'n-barrinhas': HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement>; class?: string; 'data-o'?: string };
      /** os fios de blocos/sinoptico.js; use <Fios> */
      'n-fios': HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement>; class?: string; 'data-o'?: string };
    }
  }
}

declare global {
  /** os blocos que devolvem HTML em texto. Num app React, entram por <Html> */
  var UI: Record<string, (...a: any[]) => string>;
  var NRO: {
    menu(botao: HTMLElement, itens: (ItemMenu | '-')[], op?: { rotulo?: string }): HTMLElement | undefined;
    recado(texto: string, op?: { erro?: boolean; acao?: { rotulo: string; fazer: () => void }; tempo?: number }): HTMLElement;
    perguntar(p: Pergunta): Promise<boolean>;
    tema(t: 'claro' | 'escuro' | 'sistema'): void;
    temaEscolhido(): 'claro' | 'escuro' | 'sistema';
  };
}
