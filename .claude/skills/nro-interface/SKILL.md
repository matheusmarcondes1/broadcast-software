---
name: nro-interface
description: Use ao criar ou mudar qualquer tela, janela, menu, lista, formulário, gráfico ou widget de um sistema da NeuroDynamics (SOMA, Projects, Broadcast, Docs, Studio e os próximos). Monta a tela com a biblioteca NRO UI, no lugar de HTML e CSS próprios, e termina com os auditores passando.
---

<!-- Cópia de neurodynamics-dev/brand/.claude/skills/nro-interface/SKILL.md. Mude lá e rode node scripts/levar-skills.mjs. -->

# Montar uma tela com a NRO UI

Leia antes `_biblioteca/LEIAME.md`, no repositório `brand`: as regras em uma página e as pinturas. A lista viva dos blocos está em `#/interface`, no SOMA.

O sistema ainda não tem a pasta `ui/` (ou `public/ui/`)? Instale antes: em `brand`, `node scripts/preparar-sistema.mjs ../<repositório>`. O passo a passo está em `scripts/auditoria/LEIAME.md`, "Sistema novo".

## Na ordem

1. **A pergunta.** Diga em uma frase o que a pessoa vem fazer: "o que espera por mim?", "o que acontece agora?", "quem está com isto?". Não tem pergunta, não precisa de tela. Ela orienta você e não aparece: o título é o nome da coisa.
2. **O modelo.** Escolha um, sem misturar:
   - *Painel*: grade `n-widgets`, a luz na pergunta principal.
   - *Lista*: cabeçalho e **uma** superfície, com filtros em cima e a tabela embaixo.
   - *Objeto*: estado no cabeçalho, etapas e conteúdo à esquerda, ficha à direita.
   - *Formulário*: coluna `.n-coluna`, uma superfície por passo.
   - *Caixa*: lista à esquerda, detalhe à direita.
3. **Os blocos.** `UI.cab`, `UI.secao`, `UI.widget`, `UI.lista`, `UI.pares`, `UI.caminho`, `UI.metricas`, `UI.vazio`. Janela, menu e pergunta vêm de `NRO.*`. Com React, os mesmos blocos são componentes de `src/nro` (`Cabecalho`, `Secao`, `Ic`): é cópia da biblioteca, não edite ali. O que ainda não tem componente entra por `<Html html={UI.caminho(etapas)} />`.
4. **Os quatro estados:** carregando (`UI.esqueleto`, do tamanho do que vem), vazio, erro e cheio.
5. **O texto**, com a skill `nro-escrever`. Explicação não fica à vista: ou sai, ou vai para o (i), com `info` em `UI.cab`, `UI.secao`, `UI.campo` e `UI.opcoes`, ou `UI.info(texto, rotulo)`.
6. **A prova**, com a skill `nro-revisar-interface`.

Numa tela que já existe, liste antes o que ela faz: nada disso pode sumir. Depois troque os blocos de uma vez, sem deixar metade no CSS antigo.

Falta um bloco? Proponha na biblioteca. Não crie outro na tela.

## Certo e errado

| Errado | Certo |
|---|---|
| `<p style="font-size:11.5px;color:var(--dim)">` | `<p class="n-ajuda">` |
| `<span class="eyebrow">Manual da marca</span><h2>Logos…` | `UI.secao({ titulo:'Logos e cores' })` |
| `<div class="n-widget"><div class="card">` | `<div class="n-widget"><div class="n-miolo">` |
| `border-radius:12px`, `14px` ou `999px` | `var(--raio-g)`, `--raio-m`, `--raio` ou `--raio-p` |
| `color:var(--ritmo)` numa classe da tela | `UI.quadro('patrimonio')` ou `.tom-ritmo` com `--tt` |
| `UI.secao({ titulo:'Quem decide no meu lugar', corpoHtml:'<p>Só vale durante…' })` | `UI.secao({ titulo:'Substituto', info:'Vale durante um afastamento aprovado.' })` |
| `UI.pintura('veu', { v:.7 })` sem o número | a pintura e "70 de 100" no mesmo bloco |

## Nunca

- Superfície dentro de superfície, nem linha ou borda solta na mesa.
- Mais de uma `.luz` por tela, ou de uma `UI.pintura` por bloco. Pintura atrás de tabela, lista ou quadro.
- Pílula fora de `UI.escolhas({ varias:true })`: nem em botão, aba, etapa, estado ou etiqueta.
- Synapse em botão comum ou enfeite. É do contador, do "agora" e de `.btn.confirma`.
- Mais de um `.btn.solid` por tela.
- Hachura no que já aconteceu, ou cheio no que falta.
- Parágrafo que explica a tela. Vazio com mais de uma linha.
- Editar `ui/`: é cópia. Edite `_biblioteca/fonte/` e rode `node scripts/distribuir-biblioteca.mjs`.

Exceção só com motivo, na mesma linha: `/* auditar: ok, cor do mapa oficial */`.
