/* Os ícones e as marcas de estado do conjunto da casa. Um ícone novo entra
   em brand/_biblioteca/icones/svg; nenhum é desenhado no app. */

import { junta } from './junta';
import type { ApelidoIcone, NomeEstado as Marca, NomeIcone as Nome } from './nomes';

export type NomeIcone = Nome | ApelidoIcone;
export type NomeEstado = Marca;

/** o ícone de traço, 20 px (p: 16, g: 24). Decorativo: quem dá nome é o botão */
export function Ic({ n, tam, className }: { n: NomeIcone; tam?: 'p' | 'g'; className?: string }) {
  return <svg className={junta('n-ic', tam, className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: NRO_ICONES[n] }} />;
}

/** a marca de um estado: a forma diz tanto quanto a cor */
export function MarcaEstado({ n, className }: { n: NomeEstado; className?: string }) {
  return <svg className={className} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: NRO_ESTADOS[n] }} />;
}
