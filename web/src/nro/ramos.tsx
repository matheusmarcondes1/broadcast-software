/* O mapa de ramos: o que está em curso, visto de uma vez. O tronco é o que
   vale hoje; cada ramo é uma proposta. A linha do agora separa os dois
   tempos: em cima, tracejado, o que espera decisão; embaixo, cheio, o que
   já aconteceu, com o rosto de quem fez em cima do ramo.
   O bloco só desenha. Quem decide o que é ramo, espera e ato é o sistema. */

import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Gente, Retrato } from './blocos';
import { Ic, type NomeIcone } from './icones';
import { junta } from './junta';

export interface Ramo {
  id: string;
  /** o nome curto que vai na etiqueta: o código */
  nome: string;
  /** 0 a 5: a cor de série. Dê pela ordem de abertura, para não mudar com o filtro */
  cor: number;
  /** alguém trabalha nele agora: o ponto na linha do agora fica vivo */
  vivo?: boolean;
}
export interface PontoDoMapa {
  id: string;
  ramo: string;
  /** inicio: sai do tronco. ato: um passo. entra: volta ao tronco. fim: encerrou sem entrar */
  tipo: 'inicio' | 'ato' | 'entra' | 'fim';
  /** o dia, na coluna da esquerda: só aparece quando muda */
  dia: string;
  hora?: string;
  pessoa?: Gente | null;
  titulo: ReactNode;
  /** leva a outro lugar; sem href, a linha é só leitura */
  href?: string;
  ato?: { n: NomeIcone; rotulo: string; tom?: 'ok' | 'atencao' | 'erro' };
}
export interface EsperaDoMapa {
  id: string;
  ramo: string;
  dia: string;
  pessoa?: Gente | null;
  titulo: ReactNode;
  sub?: ReactNode;
  /** o botão que abre o cartão. principal: a decisão é de quem está olhando */
  acao: string;
  principal?: boolean;
  andamento?: ReactNode;
}

interface Medida { y: Record<string, number>; agora: number; alto: number; passo: number }

/** Quem nasceu antes fica por fora: assim a saída de um ramo não cruza os outros. */
function faixas(ramos: Ramo[], topo: (id: string) => number, pe: (id: string) => number) {
  const dada = new Map<string, number>(), ocupadas: Array<Array<[number, number]>> = [];
  for (const r of [...ramos].sort((a, b) => pe(a.id) - pe(b.id))) {
    const de = topo(r.id), ate = pe(r.id);
    let f = 0;
    while (ocupadas[f]?.some(([a, b]) => de <= b && ate >= a)) f++;
    (ocupadas[f] ??= []).push([de, ate]);
    dada.set(r.id, f + 1);
  }
  return { dada, quantas: ocupadas.length };
}

export function MapaDeRamos({ tronco, titulo, ramos, espera, historico, agora, vazio, aberto, onAbrir, cartao, extra, mais, rotulo }: {
  /** o nome do que vale hoje */
  tronco: string;
  titulo: string;
  /** do que abriu primeiro ao mais novo */
  ramos: Ramo[];
  espera: EsperaDoMapa[];
  historico: PontoDoMapa[];
  agora: string;
  /** o que dizer quando nada espera decisão */
  vazio: string;
  aberto?: string;
  onAbrir: (id: string | undefined) => void;
  /** o conteúdo do cartão aberto */
  cartao: (id: string) => ReactNode;
  extra?: ReactNode;
  /** o resto do histórico, quando a lista vem cortada */
  mais?: { n: number; mostrar: () => void };
  rotulo: string;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const [m, setM] = useState<Medida | null>(null);
  const [foco, setFoco] = useState<string>();

  const medir = () => {
    const el = raiz.current;
    if (!el) return;
    const y: Record<string, number> = {};
    for (const li of el.querySelectorAll<HTMLElement>('[data-ponto]')) y[li.dataset.ponto!] = li.offsetTop + li.querySelector<HTMLElement>('.n-ramo-no')!.offsetTop;
    const a = el.querySelector<HTMLElement>('.n-ramos-agora')!;
    const nova = { y, agora: a.offsetTop + a.offsetHeight / 2, alto: el.offsetHeight, passo: parseFloat(getComputedStyle(el).getPropertyValue('--passo')) || 16 };
    setM(antes => (antes && JSON.stringify(antes) === JSON.stringify(nova) ? antes : nova));
  };
  useLayoutEffect(medir);
  useEffect(() => {
    const o = new ResizeObserver(medir);
    o.observe(raiz.current!);
    void document.fonts?.ready.then(medir);
    return () => o.disconnect();
  }, []);

  /* em linhas, não em pixels: a faixa de cada ramo não muda quando um cartão abre */
  const linha = new Map<string, number>([...espera.map((e, i) => [`e:${e.ramo}`, i] as const), ...historico.map((p, i) => [`${p.tipo}:${p.ramo}`, espera.length + 1 + i] as const)]);
  const topo = (id: string) => linha.get(`e:${id}`) ?? linha.get(`entra:${id}`) ?? linha.get(`fim:${id}`) ?? espera.length;
  const pe = (id: string) => linha.get(`inicio:${id}`) ?? 1e6 - ramos.findIndex(r => r.id === id);
  const { dada, quantas } = faixas(ramos, topo, pe);
  const cor = (id: string) => `var(--serie-${((ramos.find(r => r.id === id)?.cor ?? 0) % 6) + 1})`;
  const nome = (id: string) => ramos.find(r => r.id === id)?.nome;
  const x = (f: number) => (m ? m.passo * f + m.passo / 2 : 0);
  const destaque = aberto ? espera.find(e => e.id === aberto)?.ramo : foco;
  const apagado = (id: string) => (destaque && destaque !== id ? '' : undefined);
  const aponta = (id: string) => ({ onPointerEnter: (e: { pointerType: string }) => e.pointerType === 'mouse' && setFoco(id), onPointerLeave: () => setFoco(undefined) });

  /* um ponto novo ainda sem medida: as linhas esperam a medida, que vem antes de a tela pintar */
  const pronto = m && [...espera.map(e => `e:${e.ramo}`), ...historico.map(p => p.id)].every(k => k in m.y);
  const caminhos = pronto && ramos.map(r => {
    const X = x(dada.get(r.id)!), X0 = x(0), q = Math.min(8, m.passo * 0.7);
    const yE = m.y[`e:${r.id}`], entra = historico.find(p => p.ramo === r.id && p.tipo === 'entra'), fim = historico.find(p => p.ramo === r.id && p.tipo === 'fim'), ini = historico.find(p => p.ramo === r.id && p.tipo === 'inicio');
    const yT = entra ? m.y[entra.id]! : fim ? m.y[fim.id]! : m.agora, yI = ini ? m.y[ini.id]! : null;
    /* embaixo: do começo do ramo até o agora, a entrada ou o fim */
    const saida = yI == null ? `M${X} ${m.alto - 8}` : `M${X0} ${yI + 14 + q}Q${X0} ${yI + 14} ${X0 + q} ${yI + 14}H${X - q}Q${X} ${yI + 14} ${X} ${yI + 14 - q}`;
    const cheio = entra ? `${saida}V${yT + 16 + q}Q${X} ${yT + 16} ${X - q} ${yT + 16}H${X0 + q}Q${X0} ${yT + 16} ${X0} ${yT + 16 - q}` : `${saida}V${yT}`;
    const futuro = yE == null ? null : `M${X} ${m.agora}V${yE + 16 + q}Q${X} ${yE + 16} ${X - q} ${yE + 16}H${X0 + q}Q${X0} ${yE + 16} ${X0} ${yE + 16 - q}V${yE + 6}`;
    return { r, X, X0, yE, cheio, futuro, encerrado: !!(entra || fim) };
  });

  const no = (tipo: string, ramo: string, dentro?: ReactNode) => (
    <span className={junta('n-ramo-no', tipo)} aria-hidden="true" data-apagado={apagado(ramo)} style={{ '--f': tipo === 'entra' ? 0 : dada.get(ramo) } as CSSProperties}>{dentro}</span>
  );
  const etiqueta = (ramo: string) => <span className="n-ramo-nome">{nome(ramo)}</span>;

  return (
    <div className="n-ramos" ref={raiz} role="group" aria-label={rotulo} style={{ '--faixas': quantas + 1 } as CSSProperties}>
      <svg className="n-ramos-linhas" aria-hidden="true" focusable="false">
        {pronto && caminhos && <>
          {caminhos.map(c => c.yE != null && <path key={`l${c.r.id}`} className="liga" d={`M${c.X0} ${c.yE}H${x(quantas) + m.passo / 2 + 4}`} style={{ stroke: cor(c.r.id) }} data-apagado={apagado(c.r.id)} />)}
          <path className="tronco adiante" d={`M${x(0)} 34V${m.agora}`} />
          <path className="tronco" d={`M${x(0)} ${m.agora}V${m.alto - 8}`} />
          {caminhos.map(c => (
            <g key={c.r.id} className={c.encerrado ? 'encerrado' : undefined} data-apagado={apagado(c.r.id)} style={{ stroke: cor(c.r.id) }}>
              {c.futuro && <><path className="vao" d={c.futuro} /><path className="adiante" d={c.futuro} /></>}
              <path className="vao" d={c.cheio} /><path d={c.cheio} />
              {!c.encerrado && <circle className={c.r.vivo ? 'vivo' : undefined} cx={c.X} cy={m.agora} r={c.r.vivo ? 4.5 : 3.5} />}
            </g>
          ))}
        </>}
      </svg>

      <div className="n-ramos-topo">
        <span className="n-ramos-tronco"><Ic n="ramo" />{tronco}</span>
        <h2>{titulo}{espera.length > 0 && <> <span className="n-n">{espera.length}</span></>}</h2>
        {extra}
      </div>
      {espera.length === 0 ? <p className="n-ramos-vazio">{vazio}</p> : (
        <ol className="n-ramos-lista">
          {espera.map(e => {
            const abre = aberto === e.id;
            return (
              <li key={e.id} className={junta('n-ramo-linha espera', abre && 'aberta')} data-ponto={`e:${e.ramo}`} style={{ '--cor': cor(e.ramo) } as CSSProperties} {...aponta(e.ramo)}>
                <time>{e.dia}</time>
                <span className="n-ramo-no espera" aria-hidden="true" data-apagado={apagado(e.ramo)} style={{ '--f': 0 } as CSSProperties} />
                <div className="n-ramo-corpo">
                  <Retrato pessoa={e.pessoa} decorativo />
                  <div className="n-ramo-tx"><b>{e.titulo}</b><small>{etiqueta(e.ramo)}<span className="n-ramo-dia">{e.dia}. </span>{e.sub}</small></div>
                  <div className="n-ramo-fim">
                    {!abre && e.andamento}
                    <button type="button" className={junta('btn mini', e.principal && !abre ? 'solid' : 'ghost')} aria-expanded={abre} aria-label={`${abre ? 'Fechar' : e.acao}: ${nome(e.ramo)}`} onClick={() => onAbrir(abre ? undefined : e.id)}><span>{abre ? 'Fechar' : e.acao}</span><Ic n={abre ? 'fechar' : 'baixo'} /></button>
                  </div>
                  {abre && <div className="n-ramo-cartao">{cartao(e.id)}</div>}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="n-ramos-agora"><time>{agora}</time><i aria-hidden="true" /></div>
      <h2 className="sr">Histórico</h2>
      <ol className="n-ramos-lista">
        {historico.map((p, i) => {
          const dentro = <><b>{p.titulo}</b><small>{etiqueta(p.ramo)}{p.pessoa?.nome}{p.hora && <span className="n-ramo-hora">, {p.hora}</span>}</small></>;
          return (
            <li key={p.id} className="n-ramo-linha" data-ponto={p.id} style={{ '--cor': cor(p.ramo) } as CSSProperties} {...aponta(p.ramo)}>
              <time>{historico[i - 1]?.dia === p.dia ? <span className="sr">{p.dia}</span> : p.dia}</time>
              {p.tipo === 'inicio' ? no('inicio', p.ramo) : p.tipo === 'entra' ? no('entra', p.ramo, <Ic n="visto" />) : p.tipo === 'fim' ? no('fim', p.ramo, <Ic n="fechar" />) : no('ato', p.ramo, <Retrato pessoa={p.pessoa} tam="p" decorativo />)}
              <div className="n-ramo-corpo">
                {p.href ? <a className="n-ramo-tx" href={p.href}>{dentro}</a> : <div className="n-ramo-tx">{dentro}</div>}
                {p.ato && <span className={junta('n-ramo-ato', p.ato.tom)}><Ic n={p.ato.n} /><span>{p.ato.rotulo}</span></span>}
              </div>
            </li>
          );
        })}
      </ol>
      {mais && mais.n > 0 && <button type="button" className="btn ghost mini n-ramos-mais" onClick={mais.mostrar}>Mostrar mais {mais.n}</button>}
    </div>
  );
}
