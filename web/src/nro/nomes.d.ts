/* Gerado por _biblioteca/icones/gerar.mjs a partir de svg/. Não edite aqui. */
export type NomeIcone =
  'inicio' | 'caixa' | 'agenda' | 'atividades' | 'pedidos' | 'pessoas' | 'acessos' | 'recursos' | 'projetos' | 'gestao' | 'afastar' | 'agente' | 'ajuda'
  | 'ajustes' | 'alerta' | 'alvo' | 'anexo' | 'aparelhos' | 'aparencia' | 'aproximar' | 'arquivar' | 'arrastar' | 'assinatura' | 'atendimento' | 'atualizar'
  | 'avancar' | 'baixar' | 'baixo' | 'bancada' | 'bandeira' | 'bateria-baixa' | 'bateria-carga' | 'bateria' | 'biometria' | 'bug' | 'buscar' | 'cabo'
  | 'cadeado-aberto' | 'cadeado' | 'calendario' | 'camadas' | 'camera' | 'capelo' | 'carga' | 'carimbo' | 'celular' | 'cerquilha' | 'certificado' | 'chave'
  | 'checklist' | 'chuva' | 'cima' | 'citacao' | 'claquete' | 'codigo' | 'cofre' | 'compartilhar' | 'computador' | 'configuracoes' | 'conta' | 'conversa'
  | 'copiar' | 'cracha' | 'cronograma' | 'dado' | 'desfazer' | 'dinheiro' | 'direita' | 'documento' | 'documentos' | 'editar' | 'eeg' | 'eletrodo' | 'email'
  | 'enquadrar' | 'entrar' | 'enviar' | 'escrever' | 'escudo' | 'esquerda' | 'estrela' | 'etiqueta' | 'evento' | 'excluir' | 'expandir' | 'externo' | 'fechar'
  | 'filtrar' | 'fixar' | 'fluxo' | 'fogo' | 'fone' | 'formulario' | 'grade' | 'grafico' | 'grupo' | 'historico' | 'hoje' | 'ideia' | 'imagem' | 'imprimir'
  | 'info' | 'italico' | 'jaleco' | 'labbio' | 'ler-codigo' | 'link' | 'lista-numerada' | 'lista' | 'livro' | 'local' | 'lua' | 'mais' | 'manche' | 'marca'
  | 'marco' | 'megafone' | 'mencao' | 'menos' | 'menu' | 'microfone-fora' | 'microfone' | 'modelo' | 'mundo' | 'neblina' | 'negrito' | 'nuvem' | 'ocultar'
  | 'opcoes-verticais' | 'opcoes' | 'ordenar' | 'organograma' | 'ortese' | 'painel' | 'parar' | 'pasta' | 'patrimonio' | 'pausar' | 'pessoa-mais'
  | 'pessoa-menos' | 'pessoa-visto' | 'pessoa' | 'porta' | 'presenca' | 'publicacao' | 'qr' | 'quadro' | 'recalcular' | 'recolher' | 'recuar' | 'rede'
  | 'registro' | 'relatorio' | 'relogio' | 'repetir' | 'reproduzir' | 'revisao' | 'revogar' | 'risco' | 'rosto' | 'sair' | 'sala-limpa' | 'selecao' | 'senha'
  | 'seta-baixo' | 'seta-cima' | 'seta-direita' | 'seta-esquerda' | 'sinal' | 'sino' | 'sistema' | 'sol-nuvem' | 'sol' | 'som-fora' | 'som' | 'studio'
  | 'subir' | 'tabela' | 'tarefa' | 'tarja' | 'tempestade' | 'termometro' | 'texto' | 'transmitir' | 'trocar' | 'trofeu' | 'ver' | 'video' | 'visto'
  | 'wifi-fora' | 'wifi';
export type ApelidoIcone = 'ir' | 'voltar' | 'abrir-fora' | 'aviso' | 'pedido' | 'treinamento' | 'criar' | 'acesso' | 'back' | 'plus' | 'pencil' | 'x' | 'check' | 'key' | 'users' | 'shield' | 'doc' | 'servicos' | 'engrenagem' | 'chevron' | 'projeto' | 'molde' | 'ramo' | 'refazer' | 'mail' | 'copy' | 'down' | 'trash' | 'eye' | 'chat' | 'cal' | 'lampada' | 'play' | 'galeria' | 'lupa' | 'selo' | 'olho_fechado' | 'pino' | 'mais_zoom' | 'menos_zoom' | 'votar' | 'upload' | 'seta' | 'olho' | 'bandeira2' | 'partilhar' | 'mais_q' | 'pontos' | 'pontos_h' | 'ok' | 'carteira' | 'tarefas' | 'horas' | 'plano' | 'soma' | 'busca' | 'lixo' | 'ligar' | 'filtro' | 'calcular' | 'riscos' | 'status' | 'visao' | 'zoomMais' | 'zoomMenos' | 'listaNum' | 'arroba';
export type NomeEstado = 'rascunho' | 'aberto' | 'andamento1' | 'andamento2' | 'andamento3' | 'espera' | 'aprovado' | 'recusado' | 'cancelado' | 'vencido' | 'andamento';
export interface OpcoesIcone {
  /** Lado em px. Sem ele, vale o CSS da página (20 px nos ícones e 16 px nos estados, se não houver). */
  tamanho?: number;
  /** Nome acessível. Sem ele, o ícone é decorativo e o leitor de tela o pula. */
  titulo?: string;
  classe?: string;
}
export type FazIcone = (nome: NomeIcone | ApelidoIcone, opcoes?: OpcoesIcone | string) => string;
export type FazEstado = (nome: NomeEstado, opcoes?: OpcoesIcone) => string;
declare global {
  /** nome → miolo do SVG, em viewBox 0 0 24 24 */
  var NRO_ICONES: Record<NomeIcone | ApelidoIcone, string>;
  /** nome → miolo do SVG, em viewBox 0 0 16 16 */
  var NRO_ESTADOS: Record<NomeEstado, string>;
  /** nome → miolo do SVG, em viewBox 0 0 20 20 */
  var NRO_ESTADOS_20: Record<NomeEstado, string>;
  var NRO_APELIDOS: Record<ApelidoIcone, NomeIcone>;
  var ic: FazIcone;
  var estadoIcone: FazEstado;
}
