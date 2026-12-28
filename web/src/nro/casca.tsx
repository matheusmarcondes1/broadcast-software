/* A casca: a mesma em todas as plataformas. Barra no alto (menu,
   plataformas, busca, sino, aparência e conta) e o menu à esquerda, que
   recolhe para os ícones; no celular ele vira gaveta e os lugares do dia
   ficam na barra de baixo. O sistema diz os lugares, quem é a pessoa e o
   que a busca acha; o resto é daqui. */

import { type KeyboardEvent as KE, type ReactNode, useEffect, useRef, useState } from 'react';
import { BotaoIcone, Camada, Carregando, type Gente, Retrato, Vazio } from './blocos';
import { Ic, type NomeIcone } from './icones';
import { junta } from './junta';
import type { ItemMenu } from './nro';
import { useTema } from './tema';

export interface Filho { rot: string; href: string; atual: boolean; n?: number; dica?: string }
/** curto: o nome na barra de baixo do celular */
export interface Espaco { k: string; rot: string; curto?: string; n: NomeIcone; href: string; aberto: boolean; filhos?: Filho[]; nomeDosFilhos?: string; conta?: number }
export interface Bloco { nome: string; itens: Espaco[] }

/** quem tem assinatura em ui/marca/ */
export type Sistema = 'soma' | 'projects' | 'studio' | 'docs' | 'broadcaster' | 'brand' | 'auth' | 'patrimonio';

/** Os sistemas da casa, na ordem do menu. Quem abre um deles o vê marcado. */
export const SISTEMAS: { k: string; texto: string; detalhe: string; href: string }[] = [
  { k: 'soma', texto: 'SOMA', detalhe: 'Pessoas, acessos, solicitações e bens', href: 'https://membro.neurodynamics.dev' },
  { k: 'projects', texto: 'Projects', detalhe: 'Projetos, do escopo à entrega', href: 'https://projects.neurodynamics.dev' },
  { k: 'studio', texto: 'Studio', detalhe: 'Publicações e banco de imagens', href: 'https://studio.neurodynamics.dev' },
  { k: 'docs', texto: 'Docs', detalhe: 'Documentos, mudanças e mídia', href: 'https://docs.neurodynamics.dev' },
  { k: 'labbio', texto: 'LABBIO', detalhe: 'O laboratório e a sala', href: 'https://membro.neurodynamics.dev/labbio' },
  { k: 'brand', texto: 'Brand', detalhe: 'Manual e peças da marca', href: 'https://brand.neurodynamics.dev' },
  { k: 'auth', texto: 'Auth', detalhe: 'Conferir documentos emitidos', href: 'https://auth.neurodynamics.dev' },
  { k: 'site', texto: 'Site', detalhe: 'neurodynamics.dev', href: 'https://neurodynamics.dev' },
];

const CHAVE_MENU = 'nd.menu';
const MOVEL = window.matchMedia('(max-width:900px)');

function comecaFino(): boolean {
  try { const v = localStorage.getItem(CHAVE_MENU); if (v) return v === 'recolhido'; } catch { /* sem armazenamento */ }
  return window.innerWidth < 1180;
}

const Numero = ({ n }: { n?: number }) => (n ? <span className="n-n">{n > 99 ? '99+' : n}</span> : null);

function Filhos({ filhos }: { filhos: Filho[] }) {
  return filhos.map(f => (
    <a key={f.href} href={f.href} aria-current={f.atual ? 'page' : undefined}>
      {f.rot}{!!f.n && <span className="n-n" title={f.dica}>{f.n}</span>}
    </a>
  ));
}

function LugarDoMenu({ e, fino }: { e: Espaco; fino: boolean }) {
  const filhoAtual = e.filhos?.some(f => f.atual);
  return (
    <div>
      <a className={junta('n-espaco', e.aberto && 'aberto')} href={e.href} aria-current={e.aberto && (!filhoAtual || fino) ? 'page' : undefined}
        aria-label={fino ? e.rot : undefined} data-dica={fino ? e.rot : undefined} data-dica-lado="direita">
        <Ic n={e.n} /><span className="rot">{e.rot}</span><Numero n={e.conta} />
      </a>
      {e.aberto && !!e.filhos?.length && !fino && (
        <div className="n-filhos" role="navigation" aria-label={e.nomeDosFilhos}><Filhos filhos={e.filhos} /></div>
      )}
    </div>
  );
}

export function Casca({ sistema, nome, versao, caminho, blocos, pe, sistemas = SISTEMAS, pessoa, papel, itensConta = [], aoSair, busca, sino, rodape, children }: {
  sistema: Sistema;
  /** o nome do sistema, como aparece na aba e no rodapé */
  nome: string;
  versao?: string;
  /** o endereço da tela: ao mudar, a gaveta fecha */
  caminho: string;
  blocos: Bloco[];
  /** as chaves dos lugares da barra de baixo do celular, até cinco. Sem elas, os cinco primeiros */
  pe?: string[];
  sistemas?: typeof SISTEMAS;
  pessoa: Gente | null;
  papel?: string;
  /** entre a pessoa e a aparência, no menu da conta */
  itensConta?: (ItemMenu | '-')[];
  aoSair?: () => void;
  /** o que se procura aqui e a janela da busca */
  busca?: { rotulo: string; janela: (fechar: () => void) => ReactNode };
  sino?: { novas: number; painel: (fechar: () => void) => ReactNode };
  rodape?: ReactNode;
  children: ReactNode;
}) {
  const [tema, alternarTema] = useTema();
  const [fino, setFino] = useState(comecaFino);
  const [movel, setMovel] = useState(MOVEL.matches);
  const [gaveta, setGaveta] = useState(false);
  const [comSino, setSino] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const trilho = useRef<HTMLElement>(null);
  const lugar = useRef<HTMLElement>(null);
  const temBusca = !!busca;

  useEffect(() => { const f = () => setMovel(MOVEL.matches); MOVEL.addEventListener('change', f); return () => MOVEL.removeEventListener('change', f); }, []);
  useEffect(() => { setGaveta(false); setSino(false); }, [caminho]);
  // a gaveta fechada fica fora do alcance do teclado e do leitor de tela
  useEffect(() => { if (trilho.current) trilho.current.inert = movel && !gaveta; }, [movel, gaveta]);
  useEffect(() => {
    if (!gaveta) return;
    trilho.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setGaveta(false); document.getElementById('burger')?.focus(); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [gaveta]);
  // a barra abre a busca de qualquer lugar, menos de onde se escreve
  useEffect(() => {
    if (!temBusca) return;
    const f = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      if ((e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable="true"]')) return;
      e.preventDefault();
      setBuscando(true);
    };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [temBusca]);

  const itens = blocos.flatMap(b => b.itens);
  const aberto = itens.find(e => e.aberto);
  const faixa = aberto?.filhos && aberto.filhos.length > 1 && aberto.filhos.some(f => f.atual) ? aberto : null;
  const estreito = fino || movel;
  const noPe = pe ? pe.flatMap(k => itens.find(e => e.k === k) ?? []) : itens.slice(0, 5);

  // numa faixa que não cabe na largura, o item atual fica à vista
  useEffect(() => {
    const nav = lugar.current, at = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && at && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = at.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + at.offsetWidth / 2;
  }, [caminho, estreito, faixa]);

  const recolher = () => {
    const f = !fino;
    setFino(f);
    try { localStorage.setItem(CHAVE_MENU, f ? 'recolhido' : 'aberto'); } catch { /* ok */ }
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  };
  const abrirSistemas = (bt: HTMLElement) => NRO.menu(bt, [
    { titulo: 'Plataformas' },
    ...sistemas.map(({ k, ...i }): ItemMenu => (k === sistema ? { texto: i.texto, detalhe: i.detalhe, marcado: true, fazer: () => {} } : i)),
  ], { rotulo: 'Plataformas da NeuroDynamics' });
  const abrirConta = (bt: HTMLElement) => NRO.menu(bt, [
    ...(pessoa ? [{ eu: { nome: pessoa.nome, foto_url: pessoa.foto_url }, detalhe: papel }, '-' as const] : []),
    ...itensConta, ...(itensConta.length ? ['-' as const] : []),
    { linha: 'Aparência', opcoes: [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Auto']], valor: NRO.temaEscolhido(), aoMudar: v => NRO.tema(v as 'claro') },
    ...(aoSair ? ['-' as const, { texto: 'Sair da conta', icone: 'sair', fazer: aoSair }] : []),
  ], { rotulo: 'Sua conta' });

  return (
    <>
      <a className="salto" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Pular para o conteúdo</a>
      <div className={junta('n-app', fino && 'fino', gaveta && 'gaveta')} id="app">
        <header className="n-topo">
          <button type="button" id="burger" className="n-bic" onClick={() => setGaveta(g => !g)} aria-controls="lateral" aria-expanded={gaveta}
            aria-label={gaveta ? 'Fechar o menu' : 'Abrir o menu'}><Ic n="menu" /></button>
          <button type="button" id="lt-recolher" className="n-bic" onClick={recolher} aria-controls="lateral" aria-expanded={!fino}
            aria-label={fino ? 'Expandir o menu' : 'Recolher o menu'} data-dica={fino ? 'Expandir o menu' : 'Recolher o menu'}><Ic n={fino ? 'expandir' : 'recolher'} /></button>
          <button type="button" className="n-marca" aria-haspopup="menu" aria-label={`NeuroDynamics ${nome}, trocar de plataforma`} onClick={e => abrirSistemas(e.currentTarget)}>
            <img src={`${import.meta.env.BASE_URL}ui/marca/${sistema}.svg`} alt="" height="22" /><Ic n="baixo" />
          </button>
          {busca && (
            <button type="button" className="n-pedir" aria-haspopup="dialog" aria-label={busca.rotulo} aria-keyshortcuts="/" onClick={() => setBuscando(true)}>
              <Ic n="buscar" /><span>{busca.rotulo}</span><kbd aria-hidden="true">/</kbd>
            </button>
          )}
          {sino && (
            <button type="button" id="sino" className="n-bic" onClick={() => setSino(v => !v)} aria-expanded={comSino} aria-haspopup="dialog"
              aria-label={sino.novas ? `Notificações, ${sino.novas} novas` : 'Notificações'} data-dica={comSino ? undefined : 'Notificações'}>
              <Ic n="sino" /><Numero n={sino.novas} />
            </button>
          )}
          <BotaoIcone className="so-largo" n={tema === 'claro' ? 'lua' : 'sol'} rotulo={tema === 'claro' ? 'Usar o tema escuro' : 'Usar o tema claro'} onClick={alternarTema} />
          <button type="button" className="n-conta" aria-haspopup="menu" onClick={e => abrirConta(e.currentTarget)}>
            <Retrato pessoa={pessoa} decorativo /><span className="sr">Sua conta{pessoa && `, ${pessoa.nome}`}</span>
          </button>
        </header>

        <aside className="n-trilho" id="lateral" ref={trilho}>
          <nav aria-label="Menu principal">
            {blocos.map(b => (
              <div key={b.nome} className="n-bloco" role="group" aria-label={b.nome}>
                <span className="n-bloco-nome" aria-hidden="true">{b.nome}</span>
                {b.itens.map(e => <LugarDoMenu key={e.k} e={e} fino={fino && !movel} />)}
              </div>
            ))}
          </nav>
        </aside>
        <div className="n-gaveta-veu" onClick={() => setGaveta(false)} aria-hidden="true" />

        <div className="n-principal">
          {/* as seções do lugar aberto, quando o menu está recolhido ou na gaveta */}
          {faixa && estreito && <nav className="n-secoes n-lugar" aria-label={faixa.nomeDosFilhos} ref={lugar}><Filhos filhos={faixa.filhos!} /></nav>}
          <main id="main" tabIndex={-1}>{children}</main>
          <footer className="n-rodape"><span>{nome}{versao && ` ${versao}`}</span>{rodape}</footer>
        </div>

        <nav className="n-pe-m" aria-label="Atalhos">
          {noPe.map(e => <a key={e.k} href={e.href} aria-current={e.aberto ? 'page' : undefined}><Ic n={e.n} />{e.curto ?? e.rot}<Numero n={e.conta} /></a>)}
        </nav>
      </div>
      {comSino && sino?.painel(() => setSino(false))}
      {buscando && busca?.janela(() => setBuscando(false))}
    </>
  );
}

/* ---------------- a busca ---------------- */

export interface Achado { titulo: string; sub?: string; n?: NomeIcone; pessoa?: Gente; para: string; /** o verbo à direita; sem ele, Abrir */ faz?: string }
export interface GrupoDeAchados { rotulo: string; itens: Achado[] }

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** 100 no começo, 60 no começo de uma palavra, 30 em qualquer lugar, 0 fora */
export function notaDaBusca(termo: string, ...textos: (string | null | undefined)[]): number {
  const alvo = semAcento(termo.trim());
  let m = 0;
  for (const t of textos) {
    if (!t) continue;
    const x = semAcento(t), i = x.indexOf(alvo);
    if (i === 0) m = Math.max(m, 100);
    else if (i > 0) m = Math.max(m, /[^a-z0-9]/.test(x.charAt(i - 1)) ? 60 : 30);
  }
  return m;
}
/** os melhores de uma lista, na ordem da nota */
export const melhores = <T,>(termo: string, l: T[], textos: (x: T) => (string | null | undefined)[], faz: (x: T) => Achado, max = 6) => l
  .map(x => ({ x, v: notaDaBusca(termo, ...textos(x)) })).filter(x => x.v).sort((a, b) => b.v - a.v).slice(0, max).map(({ x }) => faz(x));

/** A busca que também leva. procurar('') devolve o que se vê antes de escrever.
    Quando a resposta vem do servidor, aoEscrever guarda o texto no app, a
    consulta roda lá e procurar devolve o que já chegou. */
export function Paleta({ exemplo, vazio, procurar, aoEscrever, buscando, aoAbrir, onFechar }: {
  /** o que dá para procurar: "Plano, tarefa, pessoa ou tela" */
  exemplo: string;
  vazio: { titulo: string; texto?: string };
  procurar: (q: string) => GrupoDeAchados[];
  aoEscrever?: (q: string) => void;
  /** a consulta ainda não voltou: não diz que não achou */
  buscando?: boolean;
  aoAbrir: (para: string) => void;
  onFechar: () => void;
}) {
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  const grupos = procurar(q).filter(g => g.itens.length);
  const todos = grupos.flatMap(g => g.itens);
  const no = Math.min(hi, Math.max(0, todos.length - 1));
  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => { lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [no, q]);

  const abrir = (a: Achado | undefined) => { if (!a) return; onFechar(); aoAbrir(a.para); };
  const tecla = (e: KE) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(Math.min(no + 1, todos.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(Math.max(no - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); abrir(todos[no]); }
  };

  return (
    <Camada classe="n-paleta" onFechar={onFechar} rotulo="Buscar" idTitulo="">
      <div className="n-paleta-topo">
        <Ic n="buscar" />
        <input type="text" role="combobox" aria-label="Buscar" aria-expanded="true" aria-controls="pl-res" aria-activedescendant={todos.length ? `pl-${no}` : undefined}
          autoComplete="off" spellCheck={false} placeholder={exemplo} value={q} onChange={e => { setQ(e.target.value); aoEscrever?.(e.target.value); }} onKeyDown={tecla} />
      </div>
      <div className="n-paleta-res" id="pl-res" role="listbox" aria-label="Resultados" ref={lista}>
        {!todos.length && (buscando ? <Carregando texto="Procurando" /> : <Vazio titulo={vazio.titulo} texto={vazio.texto} />)}
        {grupos.map(g => (
          <div key={g.rotulo} role="group" aria-label={g.rotulo}>
            <p className="grupo" aria-hidden="true">{g.rotulo}</p>
            {g.itens.map(a => {
              const i = todos.indexOf(a);
              return (
                <div key={a.para + a.titulo} id={`pl-${i}`} role="option" aria-selected={i === no} onMouseMove={() => { if (i !== no) setHi(i); }} onClick={() => abrir(a)}>
                  {a.pessoa ? <Retrato pessoa={a.pessoa} tam="p" decorativo /> : <Ic n={a.n ?? 'direita'} />}
                  <span><b>{a.titulo}</b>{a.sub && <small>{a.sub}</small>}</span>
                  <span className="faz">{a.faz ?? 'Abrir'}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="n-paleta-pe" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> escolher</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span>
      </div>
    </Camada>
  );
}

/* ---------------- as notificações ---------------- */

/** O painel preso ao sino. Fecha com Esc, com um clique fora e ao trocar de tela. */
export function PainelDoSino({ onFechar, acao, children }: { onFechar: () => void; acao?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const fora = (e: MouseEvent) => { const t = e.target as HTMLElement; if (!ref.current?.contains(t) && !t.closest('#sino')) fechar.current(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { fechar.current(); document.getElementById('sino')?.focus(); } };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    ref.current?.focus();
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, []);
  return (
    <div className="n-menu n-painel-sino" ref={ref} role="dialog" aria-label="Notificações" tabIndex={-1}>
      <div className="n-sup-topo"><h2>Notificações</h2>{acao}</div>
      {children}
    </div>
  );
}

/* ---------------- a entrada ---------------- */

/** A entrada é sempre no escuro, com a imagem da casa ao lado. */
export function Porta({ sistema, nome, frase, children }: { sistema: Sistema; nome: string; frase: string; children: ReactNode }) {
  return (
    <div className="login-wrap noite">
      <div className="lg-fundo" aria-hidden="true" />
      <div className="lg-frase" aria-hidden="true"><p>{frase}</p></div>
      <main className="login">
        <div className="lg"><img src={`${import.meta.env.BASE_URL}ui/marca/${sistema}.svg`} alt={`NeuroDynamics ${nome}`} height="26" /></div>
        {children}
      </main>
    </div>
  );
}
