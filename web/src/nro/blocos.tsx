/* Os blocos da NRO UI em React. Cada um só escreve a marcação e as classes
   de nro-ui.css; nenhum traz estilo, e nenhum conhece os dados do app. O
   que é de um sistema só (o rosto pelo registro, as saúdes de um projeto)
   fica no sistema, em volta destes. As classes também valem soltas no JSX. */

import {
  type ComponentProps, type CSSProperties, type KeyboardEvent as KE, type ReactNode, type Ref, useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Ic, MarcaEstado, type NomeEstado, type NomeIcone } from './icones';
import { junta } from './junta';

/** o que um estado quer dizer, na cor de função da biblioteca */
export type Tom = 'ok' | 'atencao' | 'erro' | 'info' | 'neutro';
const daCor = (t?: Tom) => (t && t !== 'neutro' ? t : null);

/* ---------------- botões ---------------- */

/** solid: a ação da tela, uma só. confirma: o ato que conclui (Synapse) */
export function Botao({ tipo, mini, grande, cheio, ocupado, className, ...p }: ComponentProps<'button'> & {
  tipo?: 'solid' | 'ghost' | 'confirma' | 'perigo'; mini?: boolean; grande?: boolean; cheio?: boolean; ocupado?: boolean;
}) {
  return <button {...p} className={junta('btn', tipo, mini && 'mini', grande && 'grande', cheio && 'cheio', className)} aria-busy={ocupado || undefined} />;
}

/** o botão redondo de um ícone só; o nome aparece na dica */
export function BotaoIcone({ n, rotulo, p, className, children, ...props }: Omit<ComponentProps<'button'>, 'aria-label'> & {
  n: NomeIcone; rotulo: string; p?: boolean;
}) {
  return (
    <button type="button" data-dica={rotulo} {...props} aria-label={rotulo} className={junta('n-bic', p && 'p', className)}>
      <Ic n={n} />{children}
    </button>
  );
}

/* ---------------- a tela ---------------- */

const nomeDe = (t: ReactNode) => (typeof t === 'string' ? t : 'esta tela');

/** (i): a única morada da explicação. Uma ou duas frases, e só quando mudam o
    que a pessoa faz. Quem abre e fecha é nro-ui.js. */
export function Info({ children, sobre }: { children: string; sobre: string }) {
  return <button type="button" className="n-info" data-dica={children} aria-label={`Sobre ${sobre}`} aria-expanded="false"><Ic n="info" /></button>;
}

export function Cabecalho({ voltar, trilha, titulo, info, aposTitulo, codigo, meta, acoes, lead }: {
  voltar?: { href: string; rotulo: string };
  /** o caminho até aqui; o último é a própria tela, sem endereço */
  trilha?: { rotulo: string; href?: string }[];
  titulo: ReactNode;
  info?: string;
  /** um controle junto do título (editar o nome), fora do h1 para não entrar no nome dele */
  aposTitulo?: ReactNode;
  codigo?: string | null;
  meta?: ReactNode;
  acoes?: ReactNode;
  lead?: ReactNode;
}) {
  return (
    <header className="n-cab">
      {trilha ? <nav className="n-trilha" aria-label="Trilha">{trilha.map(t => t.href ? <a key={t.rotulo} href={t.href}>{t.rotulo}</a> : <span key={t.rotulo} aria-current="page">{t.rotulo}</span>)}</nav>
        : voltar && <a className="n-voltar" href={voltar.href}><Ic n="voltar" tam="p" />{voltar.rotulo}</a>}
      <div className="n-cab-linha">
        {info ? <div className="n-tit"><h1>{titulo}</h1><Info sobre={nomeDe(titulo)}>{info}</Info>{aposTitulo}</div>
          : aposTitulo ? <div className="n-cab-tit"><h1>{titulo}</h1>{aposTitulo}</div> : <h1>{titulo}</h1>}
        {acoes && <div className="n-cab-acoes">{acoes}</div>}
      </div>
      {lead && <p className="n-guia">{lead}</p>}
      {(codigo || meta) && <div className="n-cab-meta">{codigo && <span className="n-cod">{codigo}</span>}{meta}</div>}
    </header>
  );
}

/** Um assunto numa superfície: o nome à esquerda, o que se faz com ele à direita. */
export function Secao({ titulo, info, acoes, className, children, id, ...p }: Omit<ComponentProps<'section'>, 'title'> & { titulo?: ReactNode; info?: string; acoes?: ReactNode }) {
  const gerado = useId(), h = id ?? gerado;
  return (
    <section {...p} className={junta('n-secao', className)} aria-labelledby={titulo && !p['aria-label'] ? h : undefined}>
      {(titulo || acoes) && <div className="n-secao-topo">{titulo && (info ? <div className="n-tit"><h2 id={h}>{titulo}</h2><Info sobre={nomeDe(titulo)}>{info}</Info></div> : <h2 id={h}>{titulo}</h2>)}{acoes}</div>}
      {children}
    </section>
  );
}

/** Seções trocadas na própria tela (role tab). As que têm endereço são links em .n-secoes. */
export function Abas<K extends string>({ rotulo, itens, atual, onMudar, className }: {
  rotulo: string; itens: { k: K; rotulo: string; n?: number }[]; atual: K; onMudar: (k: K) => void; className?: string;
}) {
  return (
    <div className={junta('n-secoes', className)} role="tablist" aria-label={rotulo}>
      {itens.map(i => (
        <button key={i.k} type="button" role="tab" aria-selected={i.k === atual} onClick={() => onMudar(i.k)}>
          {i.rotulo}{!!i.n && <> <span className="n">{i.n}</span></>}
        </button>
      ))}
    </div>
  );
}

/** Dois a cinco modos da mesma lista. */
export function Recorte<K extends string>({ rotulo, itens, atual, onMudar, className }: {
  rotulo: string; itens: { k: K; rotulo: ReactNode; desligado?: boolean }[]; atual: K; onMudar: (k: K) => void; className?: string;
}) {
  return (
    <div className={junta('n-recorte', className)} role="group" aria-label={rotulo}>
      {itens.map(i => <button key={i.k} type="button" aria-pressed={i.k === atual} disabled={i.desligado} onClick={() => onMudar(i.k)}>{i.rotulo}</button>)}
    </div>
  );
}

/** Uma escolha que liga e desliga, sozinha ou entre várias. */
export function Marcavel({ ligada, onMudar, children, className, ...p }: Omit<ComponentProps<'button'>, 'onClick'> & { ligada: boolean; onMudar: (v: boolean) => void }) {
  return <button type="button" {...p} className={junta('n-escolha', className)} aria-pressed={ligada} onClick={() => onMudar(!ligada)}>{children}</button>;
}

/** O campo de busca da barra: a lupa dentro, o nome só para o leitor de tela. */
export function Busca({ rotulo, valor, onMudar, ...p }: Omit<ComponentProps<'input'>, 'onChange' | 'value'> & { rotulo: string; valor: string; onMudar: (v: string) => void }) {
  return (
    <div className="n-busca">
      <Ic n="busca" />
      <input type="search" aria-label={rotulo} placeholder={rotulo} {...p} value={valor} onChange={e => onMudar(e.target.value)} />
    </div>
  );
}

/* ---------------- estados da tela ---------------- */

export function Carregando({ texto = 'Carregando' }: { texto?: string }) {
  return <div className="carregando" role="status"><span className="spin" aria-hidden="true" />{texto}</div>;
}

const LARGURAS = [52, 38, 61, 45];
export function Esqueleto({ linhas = 6 }: { linhas?: number }) {
  return (
    <div className="n-superficie n-esqueleto" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => <span key={i} className="n-esq" style={{ width: `${LARGURAS[i % 4]}%` }} />)}
    </div>
  );
}

/** Nada aqui ainda: uma frase e o próximo passo. solto: direto na mesa, ganha a própria superfície. */
export function Vazio({ titulo, texto, children, solto }: { titulo: string; texto?: ReactNode; children?: ReactNode; solto?: boolean }) {
  const v = (
    <div className="n-vazio">
      <b>{titulo}</b>
      {texto && <p>{texto}</p>}
      {children && <div className="n-acoes">{children}</div>}
    </div>
  );
  return solto ? <div className="n-superficie">{v}</div> : v;
}

/** O aviso dentro da página. */
export function Nota({ tom = 'info', titulo, children, acao, className }: { tom?: Tom; titulo?: ReactNode; children?: ReactNode; acao?: ReactNode; className?: string }) {
  return (
    <div className={junta('n-nota', tom === 'neutro' ? 'neutra' : tom === 'info' ? null : tom, className)} role={tom === 'erro' ? 'alert' : 'status'}>
      {titulo && <b>{titulo}</b>}
      {children && <p>{children}</p>}
      {acao && <div className="n-acoes">{acao}</div>}
    </div>
  );
}

export function Erro({ erro, tentar }: { erro: unknown; tentar?: () => void }) {
  const msg = erro instanceof Error ? erro.message : String(erro ?? 'Algo falhou.');
  return <Nota tom="erro" titulo="Não foi possível carregar" acao={tentar && <Botao tipo="ghost" mini onClick={tentar}>Tentar de novo</Botao>}>{msg}</Nota>;
}

/* ---------------- estado, número, pessoa ---------------- */

const MARCA: Record<Tom, NomeEstado> = { ok: 'aprovado', atencao: 'espera', erro: 'vencido', info: 'andamento2', neutro: 'rascunho' };

/** Um estado: a marca, a cor e a palavra, sempre as três. */
export function Estado({ tom = 'neutro', marca, fraco, children, ...p }: ComponentProps<'span'> & { tom?: Tom; marca?: NomeEstado; fraco?: boolean }) {
  return <span {...p} className={junta('n-estado', daCor(tom), fraco && 'fraco', p.className)}><MarcaEstado n={marca ?? MARCA[tom]} />{children}</span>;
}

/** O andamento de 0 a 100. */
export function Progresso({ valor, tom, rotulo }: { valor: number; tom?: Tom; rotulo?: string }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className={junta('n-prog', daCor(tom) && `t-${tom}`)} role="progressbar" aria-label={rotulo} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ '--p': `${v}%` } as CSSProperties} />
    </div>
  );
}

/** Um número: o rótulo, o valor com a unidade e, no pé, o que ele quer dizer. */
export function Metrica({ rotulo, valor, un, children, pe, dica, className }: {
  rotulo: ReactNode; valor: ReactNode; un?: ReactNode; children?: ReactNode; pe?: ReactNode; dica?: string; className?: string;
}) {
  return (
    <div className={junta('n-metrica', className)}>
      <span className="rot">{rotulo}</span>
      <b className="val" title={dica}>{valor}{un && <i> {un}</i>}</b>
      {children}
      {pe && <div className="n-pe">{pe}</div>}
    </div>
  );
}

export interface Gente { nome: string; foto_url?: string | null }

/** 'Ana de Souza Lima' → 'AL' */
export const iniciais = (nome: string | null | undefined) => {
  const p = String(nome ?? '').trim().split(/\s+/).filter(x => x && !/^(d[aeo]s?|e)$/i.test(x));
  return p.length ? ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1]?.[0] ?? '' : '')).toUpperCase() : '?';
};

/** O rosto (ou as iniciais) de alguém. Sem pessoa, o lugar fica vago. Ao lado
    do nome escrito, é decorativo: o leitor de tela não lê o nome duas vezes. */
export function Retrato({ pessoa, tam, dica = true, decorativo }: {
  pessoa: Gente | null | undefined; tam?: 'p' | 'g' | 'gg'; dica?: boolean; decorativo?: boolean;
}) {
  const [falhou, setFalhou] = useState(false);
  const nome = pessoa?.nome ?? 'Sem responsável';
  const rotulo = decorativo ? { 'aria-hidden': true } : { 'aria-label': nome, role: 'img', 'data-dica': dica ? nome : undefined };
  return (
    <span className={junta('n-retrato', tam, !pessoa && 'vago')} {...rotulo}>
      {pessoa?.foto_url && !falhou ? <img src={pessoa.foto_url} alt="" loading="lazy" onError={() => setFalhou(true)} /> : pessoa ? iniciais(pessoa.nome) : '?'}
    </span>
  );
}

export function Retratos({ pessoas, max = 4 }: { pessoas: Gente[]; max?: number }) {
  return (
    <span className="n-pessoas">
      {pessoas.slice(0, max).map((p, i) => <Retrato key={p.nome + i} pessoa={p} tam="p" />)}
      {pessoas.length > max && <span className="mais">+{pessoas.length - max}</span>}
    </span>
  );
}

/** O rosto e o nome, na mesma linha. */
export function Pessoa({ pessoa, nome, sub, href }: { pessoa: Gente | null | undefined; nome?: ReactNode; sub?: ReactNode; href?: string }) {
  const dentro = <><Retrato pessoa={pessoa} tam="p" decorativo /><span><b>{nome ?? pessoa?.nome}</b>{sub && <small>{sub}</small>}</span></>;
  return href ? <a className="n-pessoa" href={href}>{dentro}</a> : <span className="n-pessoa">{dentro}</span>;
}

/* ---------------- campos ---------------- */

/** O rótulo à vista, a ajuda embaixo e o erro que diz o que fazer. */
export function Campo({ rotulo, info, htmlFor, opcional, ajuda, erro, children, className }: {
  rotulo: string; info?: string; htmlFor?: string; opcional?: boolean; ajuda?: ReactNode; erro?: string | null; children: ReactNode; className?: string;
}) {
  const nome = <label htmlFor={htmlFor}>{rotulo}{opcional && <> <span className="n-opcional">opcional</span></>}</label>;
  return (
    <div className={junta('fld', erro && 'erro', className)}>
      {info ? <div className="n-tit">{nome}<Info sobre={rotulo}>{info}</Info></div> : nome}
      {children}
      {erro ? <p className="n-erro">{erro}</p> : ajuda ? <p className="n-ajuda">{ajuda}</p> : null}
    </div>
  );
}

export interface Opcao<T> { valor: T; rotulo: string; sub?: string; desativada?: boolean }

/** A escolha de uma opção numa lista: o botão tem a forma do campo e a lista,
    a do menu. Aberta de dentro de uma janela, nasce nela para ficar por cima. */
export function Escolha<T extends string | number | null>({ valor, opcoes, onMudar, rotulo, id, desativado, vazio = 'Escolha', className }: {
  valor: T;
  opcoes: Opcao<T>[];
  onMudar: (v: T) => void;
  /** nome acessível quando não há <label for> */
  rotulo?: string;
  id?: string;
  desativado?: boolean;
  vazio?: string;
  className?: string;
}) {
  const [aberta, setAberta] = useState(false);
  const [hi, setHi] = useState(0);
  const bt = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const idLista = useId();
  const busca = useRef({ texto: '', t: 0 });
  const atual = opcoes.find(o => o.valor === valor);

  const posicionar = useCallback(() => {
    const r = bt.current?.getBoundingClientRect(), l = lista.current;
    if (!r || !l) return;
    l.style.minWidth = `${Math.max(r.width, 180)}px`;
    l.style.maxHeight = '';
    const abaixo = innerHeight - r.bottom - 14, acima = r.top - 14, quer = Math.min(l.scrollHeight + 2, 340);
    const desce = abaixo >= quer || abaixo >= acima, alto = Math.min(quer, desce ? abaixo : acima);
    l.style.maxHeight = `${alto}px`;
    l.style.top = `${desce ? r.bottom + 4 : r.top - 4 - alto}px`;
    l.style.left = `${Math.max(8, Math.min(r.left, innerWidth - l.offsetWidth - 8))}px`;
  }, []);

  useLayoutEffect(() => {
    if (!aberta) return;
    lista.current?.showPopover?.();
    posicionar();
  }, [aberta, posicionar]);
  useEffect(() => {
    if (!aberta) return;
    const fora = (e: MouseEvent) => {
      if (!lista.current?.contains(e.target as Node) && !bt.current?.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener('mousedown', fora);
    window.addEventListener('resize', posicionar);
    window.addEventListener('scroll', posicionar, true);
    return () => { document.removeEventListener('mousedown', fora); window.removeEventListener('resize', posicionar); window.removeEventListener('scroll', posicionar, true); };
  }, [aberta, posicionar]);
  useEffect(() => {
    if (aberta) lista.current?.querySelectorAll<HTMLElement>('[role=option]')[hi]?.scrollIntoView({ block: 'nearest' });
  }, [aberta, hi]);

  const abrir = () => { setHi(Math.max(0, opcoes.findIndex(o => o.valor === valor))); setAberta(true); };
  const escolher = (o: Opcao<T>) => { if (o.desativada) return; onMudar(o.valor); setAberta(false); bt.current?.focus(); };
  const mover = (d: number) => {
    let i = hi;
    for (let k = 0; k < opcoes.length; k++) { i = (i + d + opcoes.length) % opcoes.length; if (!opcoes[i]?.desativada) break; }
    setHi(i);
  };
  const tecla = (e: KE) => {
    if (desativado) return;
    if (!aberta) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); mover(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1); }
    else if (e.key === 'Home') { e.preventDefault(); setHi(0); }
    else if (e.key === 'End') { e.preventDefault(); setHi(opcoes.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (opcoes[hi]) escolher(opcoes[hi]); }
    // com a lista aberta, o Esc fecha só a lista, não a janela em volta
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } setAberta(false); }
    else if (e.key.length === 1) {
      const b = busca.current;
      b.texto = (Date.now() - b.t < 700 ? b.texto : '') + e.key.toLowerCase();
      b.t = Date.now();
      const i = opcoes.findIndex(o => o.rotulo.toLowerCase().startsWith(b.texto));
      if (i >= 0) setHi(i);
    }
  };

  return (
    <>
      <button ref={bt} id={id} type="button" className={junta('n-campo n-seletor', className)} disabled={desativado}
        aria-haspopup="listbox" aria-expanded={aberta} aria-controls={aberta ? idLista : undefined} aria-label={rotulo}
        aria-activedescendant={aberta ? `${idLista}-${hi}` : undefined}
        onClick={() => (aberta ? setAberta(false) : abrir())} onKeyDown={tecla}>
        <span className={atual ? undefined : 'dim'}>{atual ? atual.rotulo : vazio}</span><Ic n="baixo" tam="p" />
      </button>
      {aberta && createPortal(
        <div ref={lista} id={idLista} className="n-menu" role="listbox" aria-label={rotulo} popover="manual">
          {opcoes.map((o, i) => (
            <button key={String(o.valor) + i} id={`${idLista}-${i}`} type="button" role="option" tabIndex={-1}
              aria-selected={o.valor === valor} disabled={o.desativada} data-hi={i === hi || undefined}
              onMouseEnter={() => setHi(i)} onMouseDown={e => e.preventDefault()} onClick={() => escolher(o)}>
              <span>{o.rotulo}{o.sub && <small>{o.sub}</small>}</span>
              {o.valor === valor && <span className="atalho"><Ic n="check" tam="p" /></span>}
            </button>
          ))}
        </div>,
        bt.current?.closest('dialog') ?? document.body,
      )}
    </>
  );
}

/* ---------------- camadas ---------------- */

/** <dialog> nativo: o foco preso, o Esc e o fundo inerte vêm do navegador. */
export function Camada({ classe, onFechar, rotulo, idTitulo, children }: { classe?: string; onFechar: () => void; rotulo?: string; idTitulo: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  const baixou = useRef(false);
  useEffect(() => {
    const d = ref.current!, antes = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    // o foco começa no primeiro campo, não no botão de fechar
    (d.querySelector<HTMLElement>('[autofocus],input:not([type=hidden]):not(:disabled),textarea:not(:disabled),.n-seletor:not(:disabled)')
      ?? d.querySelector<HTMLElement>('.n-janela-corpo button:not(:disabled),.n-janela-corpo a[href],.n-acoes button:not(:disabled)'))?.focus();
    return () => { if (d.open) d.close(); antes?.focus?.(); };
  }, []);
  return createPortal(
    <dialog ref={ref} className={classe} aria-label={rotulo} aria-labelledby={rotulo ? undefined : idTitulo}
      onCancel={e => { e.preventDefault(); if (e.target === ref.current) fechar.current(); }}
      onClose={() => { if (!ref.current?.open) fechar.current(); }}
      onPointerDown={e => { baixou.current = e.target === ref.current; }}
      onClick={e => {
        if (e.target !== ref.current || !baixou.current) return;
        const r = ref.current!.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fechar.current();
      }}>
      {children}
    </dialog>,
    document.body,
  );
}

/** A janela sobre a tela: o título com o fechar, o corpo e as ações embaixo. */
export function Janela({ aberto, onFechar, titulo, tamanho, children, rodape, rotulo }: {
  aberto: boolean; onFechar: () => void; titulo: ReactNode; tamanho?: 'pequena' | 'larga' | 'imensa'; children?: ReactNode; rodape?: ReactNode; rotulo?: string;
}) {
  const id = useId();
  if (!aberto) return null;
  return (
    <Camada classe={junta('n-janela', tamanho)} onFechar={onFechar} rotulo={rotulo} idTitulo={id}>
      <div className="n-janela-topo">
        <h2 id={id}>{titulo}</h2>
        <BotaoIcone n="fechar" rotulo="Fechar" p onClick={onFechar} data-dica={undefined} />
      </div>
      <div className="n-janela-corpo">{children}</div>
      {rodape && <div className="n-acoes">{rodape}</div>}
    </Camada>
  );
}

/** A folha que entra pela direita: o objeto inteiro sem sair da tela. */
export function Folha({ aberto, onFechar, titulo, larga, children, rodape }: {
  aberto: boolean; onFechar: () => void; titulo: ReactNode; larga?: boolean; children?: ReactNode; rodape?: ReactNode;
}) {
  const id = useId();
  if (!aberto) return null;
  return (
    <Camada classe={junta('n-folha', larga && 'larga')} onFechar={onFechar} idTitulo={id}>
      <div className="n-folha-topo">
        <h2 id={id}>{titulo}</h2>
        <BotaoIcone n="fechar" rotulo="Fechar" onClick={onFechar} data-dica={undefined} />
      </div>
      <div className="n-folha-corpo n-janela-corpo">{children}</div>
      {rodape && <div className="n-folha-pe">{rodape}</div>}
    </Camada>
  );
}

/* ---------------- listas e widgets ---------------- */

/** Uma linha de lista, dentro de <ul className="n-lista">. Com href, a linha inteira abre. */
export function Item({ href, antes, titulo, sub, fim, className }: { href?: string; antes?: ReactNode; titulo: ReactNode; sub?: ReactNode; fim?: ReactNode; className?: string }) {
  return (
    <li className={junta('n-item', href && 'clica', className)}>
      {antes}
      <span className="n-item-tx"><b>{href ? <a className="n-cobre" href={href}>{titulo}</a> : titulo}</b>{sub && <small>{sub}</small>}</span>
      {fim && <span className="n-item-fim">{fim}</span>}
    </li>
  );
}

/** a marca de estado no começo da linha */
export const Marca = ({ tom, n }: { tom: Tom; n?: NomeEstado }) => <MarcaEstado n={n ?? MARCA[tom]} className={`n-marca-estado t-${tom}`} />;

export type Familia = 'cortex' | 'ion' | 'neuron' | 'glia' | 'retina' | 'nexo' | 'lumen' | 'ritmo' | 'impulso' | 'plexo';

/** Um assunto na grade de doze (.n-mosaico): o ícone na cor da família, o
    número com o que ele conta e a leitura no pé. veu enche até a proporção,
    e só uma por tela: o número continua escrito. */
export function Widget({ titulo, n, tom, cols = 4, grande, href, valor, un, children, pe, veu }: {
  titulo: string; n?: NomeIcone; tom?: Familia; cols?: number; grande?: boolean; href?: string;
  valor?: ReactNode; un?: ReactNode; children?: ReactNode; pe?: ReactNode; veu?: number;
}) {
  const id = useId();
  return (
    <section className={junta('n-widget n-mz', grande ? 'g' : cols <= 3 ? 'p' : 'm', veu !== undefined && junta('com-veu', tom && `tom-${tom}`))} style={{ gridColumn: `span ${cols}` }} aria-labelledby={id}>
      {veu !== undefined && <n-pintura cena="veu" v={String(Math.max(0, Math.min(1, veu)))} vivo="" />}
      <header>{n && <span className={junta('n-quadro p', tom && `tom-${tom}`)}><Ic n={n} /></span>}<h2 id={id}>{href ? <a href={href}>{titulo}</a> : titulo}</h2></header>
      {valor !== undefined && <p className="n-mz-n"><span className="val">{valor}</span>{un && <small>{un}</small>}</p>}
      {children}
      {pe && <div className="n-mz-pe">{pe}</div>}
    </section>
  );
}

/* ---------------- o que a biblioteca já desenha ---------------- */

/** Um bloco de UI.* dentro do React: gráfico, etapas, linha do tempo, onda.
    UI.* escapa todo texto que recebe; nunca passe aqui HTML de outra origem. */
export function Html({ html, ...p }: Omit<ComponentProps<'div'>, 'children'> & { html: string }) {
  return <div {...p} dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ---------------- barrinhas e sinóptico ---------------- */

export type Zona = [de: number, tom: string];
/** O que UI.barrinhas recebe (blocos/barrinhas.js). */
export interface OpcoesBarrinhas {
  forma?: 'regua' | 'historico' | 'arco' | 'onda'; v?: number; de?: number; ate?: number; dados?: (number | null)[];
  zonas?: Zona[]; limites?: [number, string?][]; inverso?: boolean; porRisco?: boolean; tom?: string; passo?: number; casas?: number;
  meta?: number; pico?: number; marcas?: [number, string, (boolean | string)?][]; previsto?: number; cheio?: boolean; vazia?: boolean; empe?: boolean;
  volta?: [number, number]; agulha?: boolean; faixa?: [number, number]; alvo?: number; raio?: number; traco?: number; riscos?: number; nasce?: 'inicio' | 'fim'; jato?: boolean;
}
/** n: quantos traços cabem agora */
export interface ElBarrinhas extends HTMLElement { pinta(o: OpcoesBarrinhas): void; n?: number }

/** Um gráfico de barrinhas. O que muda dez vezes por segundo entra por
    ref.pinta({ … }), fora do React; o resto, por propriedade. */
export function Barrinhas({ rotulo, alto, className, refEl, ...o }: OpcoesBarrinhas & { rotulo?: string; alto?: number; className?: string; refEl?: Ref<ElBarrinhas> }) {
  return (
    <n-barrinhas ref={refEl as never} class={junta(o.forma ?? 'regua', o.empe && 'empe', className)} style={alto ? ({ '--ba': `${alto}px` } as CSSProperties) : undefined}
      data-o={JSON.stringify(o)} role={rotulo ? 'img' : undefined} aria-label={rotulo} aria-hidden={rotulo ? undefined : true} />
  );
}

/** O nome, o número e o gráfico: o número é o dado, o gráfico repete. */
export function Instrumento({ rotulo, valor, un, nota, tom, arco, className, children }: {
  rotulo?: ReactNode; valor: ReactNode; un?: ReactNode; nota?: ReactNode; tom?: string; arco?: boolean; className?: string; children?: ReactNode;
}) {
  return (
    <div className={junta('n-inst', arco && 'arco', className)} data-tom={tom && tom !== 'ok' ? tom : undefined}>
      <div className="n-inst-tx">{rotulo ? <span>{rotulo}</span> : null}<b>{valor}{un ? <small>{un}</small> : null}</b>{nota ? <em>{nota}</em> : null}</div>
      {children}
    </div>
  );
}

export interface Fio { de: string; para: string; estado?: 'vivo' | 'parado' | 'cortado'; tom?: string; sinal?: string; zonas?: Zona[] }
export interface ElFios extends HTMLElement { pinta(o: { sinais?: Record<string, number[]>; salto?: number; fios?: Fio[] }): void }

/** Os fios no vão entre duas colunas de um [data-sinoptico]; cada bloco diz quem é com data-no. */
export function Fios({ fios, className, refEl }: { fios: Fio[]; className?: string; refEl?: Ref<ElFios> }) {
  return <n-fios ref={refEl as never} class={className} aria-hidden data-o={JSON.stringify({ fios })} />;
}
