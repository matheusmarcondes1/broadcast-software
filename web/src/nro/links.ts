/* Para o app cujo endereço é um caminho (/acervo), e não um # (#/acervo).
   A casca e os blocos usam <a href>; sem isto, cada clique recarrega a
   página. Chame uma vez, no começo, com o navegar do roteador. */

/** Leva ao roteador os cliques em links do próprio app. Devolve como desligar. */
export function ligarLinks(navegar: (para: string) => void): () => void {
  const f = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return;
    if (a.getAttribute('href')!.startsWith('#')) return;
    e.preventDefault();
    navegar(a.pathname + a.search + a.hash);
  };
  document.addEventListener('click', f);
  return () => document.removeEventListener('click', f);
}
