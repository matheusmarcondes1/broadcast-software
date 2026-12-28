/* Claro, escuro ou o do aparelho. Quem guarda e aplica é a biblioteca
   (NRO.tema), com as mesmas chaves do SOMA: quem escolheu num lado entra
   igual no outro. Aqui fica só o que o React precisa saber. */

import { useCallback, useSyncExternalStore } from 'react';

export type Tema = 'claro' | 'escuro';

const raiz = document.documentElement;
const ler = (): Tema => (raiz.dataset.tema === 'escuro' ? 'escuro' : 'claro');

/** a barra do navegador acompanha a mesa */
function pintarNavegador() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(raiz).getPropertyValue('--fundo').trim());
}

function assinar(cb: () => void) {
  const o = new MutationObserver(() => { pintarNavegador(); cb(); });
  o.observe(raiz, { attributes: true, attributeFilter: ['data-tema', 'data-base'] });
  pintarNavegador();
  return () => o.disconnect();
}

export function useTema(): [Tema, () => void] {
  const tema = useSyncExternalStore(assinar, ler, () => 'claro' as Tema);
  const alternar = useCallback(() => NRO.tema(ler() === 'claro' ? 'escuro' : 'claro'), []);
  return [tema, alternar];
}
