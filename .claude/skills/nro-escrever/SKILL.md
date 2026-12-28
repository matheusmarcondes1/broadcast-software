---
name: nro-escrever
description: Use ao escrever ou revisar qualquer texto que a pessoa lê num sistema da NeuroDynamics, como título, botão, ajuda, erro, estado vazio, item de menu, aviso, e-mail automático ou notificação. Traz o contrato de textos, o nome certo de cada coisa e pares certo e errado.
---

<!-- Cópia de neurodynamics-dev/brand/.claude/skills/nro-escrever/SKILL.md. Mude lá e rode node scripts/levar-skills.mjs. -->

# Escrever na interface

O contrato é `_3.0/TEXTOS.md`, no repositório `membro`; a referência da marca, `fundamentos/redacao/`, no `brand`. Na dúvida, vale o mais curto.

## Título

O nome da coisa ou o ato, e nada mais. Sem artigo, sem pergunta, sem frase. Vale para tela, janela, seção, widget, item de menu e aba.

| Errado | Certo |
|---|---|
| Pedir um acesso | Solicitar acesso |
| O quadro de atividades | Quadro de atividades |
| Que pedido demora mais? | Tempo por tipo de solicitação |
| Quem entra e quem sai | Entradas e saídas |

Pergunta só na janela que confirma um ato: "Excluir o aviso?". Embaixo do título, só um fato que muda: "7 para decidir, 1 fora do prazo." A frase seria a mesma amanhã? Sai.

## Explicação

Para cada frase, nesta ordem:

1. **A pessoa faz algo diferente por ter lido?** Não: apague. "Nada aqui se apaga" e "Aqui a equipe registra o que fez" saem.
2. **Cabe no rótulo, no botão ou no exemplo do campo?** Diga lá.
3. **Sobrou uma regra ou consequência que não se vê?** Vai no (i), em uma ou duas frases: `info` em `UI.cab`, `UI.secao`, `UI.campo` e `UI.opcoes`, ou `UI.info(texto, rotulo)` ao lado do título.

À vista, sem (i), só: o erro, o prazo, a consequência de um ato sem volta (na janela que confirma) e o formato que o campo aceita ("PDF, até 20 MB").

## Botão, aviso, erro e vazio

| Errado | Certo |
|---|---|
| Abrir ticket → | Solicitar acesso |
| ✔ Membros importados. | Quadro importado, 48 registros. |
| Algo deu errado! Tente novamente. | Não foi possível salvar: informe o título. |
| Nada com você agora. O que for atribuído a você aparece aqui. | Nenhuma atividade com você. |
| Tem certeza? Botões "Sim" e "Não" | Excluir o aviso? Ele sai da tela de todos. Botões "Excluir" e "Cancelar" |

- Botão é verbo e objeto, e o aviso repete as palavras: "Conceder acesso", "Acesso concedido".
- Vazio é **uma linha**. O próximo passo, se houver, é o botão, não uma segunda frase.
- Item de lista ou catálogo só tem detalhe se ele distingue um item do outro, ou traz estado e prazo.
- Impessoal ou imperativo. Sem "dá para", "é só", "por enquanto", "a gente".
- Sem travessão, ponto médio, seta, emoji ou exclamação. Só a primeira letra maiúscula.
- 1.284; 0,94; 15 de outubro de 2026; 14:30. Código e protocolo não quebram a linha.

## Um nome para cada coisa

| Escreva | E não |
|---|---|
| solicitar, solicitação, Solicitações | pedir, pedido, ticket, chamado |
| conceder, liberar | dar acesso |
| revogar (quem administra), devolver (quem tem) | tirar, remover acesso |
| atividade, quadro de atividades | tarefa, card, cartão, kanban |
| entrada, saída | onboarding, offboarding |
| pessoa, membro | usuário |
| responsável (de um sistema) | dono |
| excluir | deletar, apagar |

No Projects, "tarefa" é o nome certo do item do plano. Rota (`#/pedidos`), função, arquivo, classe, tabela e coluna não mudam. O que uma pessoa escreveu (motivo, comentário, aviso) não se altera.

## Conferir

No `membro`, `node testes/textos.mjs` abre as telas. Nos outros, no `brand`: `node scripts/auditoria/marca.mjs --app projects --regra M17,M33,M34`, que lê vocabulário, títulos e vazios no código. Explicação à vista ele não acusa: leia as capturas. Palavra nova entra em `TEXTOS.md`, em `testes/textos.mjs` e em `scripts/auditoria/regras.json`.
