---
name: nro-revisar-interface
description: Use antes de juntar qualquer mudança visível num sistema da NeuroDynamics, ou quando pedirem para revisar uma tela, um diff ou uma captura. Roda os auditores de marca, acesso e carga, olha as capturas e responde ao que nenhum script vê.
---

<!-- Cópia de neurodynamics-dev/brand/.claude/skills/nro-revisar-interface/SKILL.md. Mude lá e rode node scripts/levar-skills.mjs. -->

# Revisar uma interface

## 1. Rode

Com `brand/` ao lado do sistema, na pasta `brand`:

```bash
node scripts/auditoria/tudo.mjs --app membro --rotas /pedidos --base ultima --capturas /tmp/telas
```

Troque `membro` pelo sistema: os nomes são as pastas de `scripts/auditoria/apps/`. Sistema com build pede `npm run build` antes. Sem `--rotas`, abre as telas principais, em cerca de um minuto por auditor. Sem `--base`, mostra também o que já existia. O que significa cada código: `marca.mjs --regras`, `acesso.mjs --verificacoes`, `carga.mjs --medidas`.

No `membro`, rode também `node testes/textos.mjs /pedidos`, com o portal em `http://localhost:8765`: título, vocabulário, vazio e explicação à vista.

Confirme um achado no código antes de repassar. O auditor erra: se errou, diga e proponha a correção em `scripts/auditoria/`. Não cale com `auditar: ok` o que é desvio.

## 2. Olhe as capturas

Abra as quatro: computador e celular, claro e escuro. Com os olhos semicerrados:

- Dá para contar os assuntos? Cada um tem uma superfície e um título.
- O primeiro lugar em que o olho cai é a pergunta principal?
- As bordas se alinham? Superfícies vizinhas têm a mesma altura?
- Dá para reconhecer a Neuro, ou podia ser o painel de qualquer empresa?

## 3. Pergunte o que o script não pega

1. A tela termina num próximo passo, também quando está vazia, com erro ou pronta?
2. Todo estado diz com quem está e desde quando?
3. O número grande muda alguma decisão? Se não, sai.
4. A ação sem volta pergunta antes, dizendo o que se perde?
5. O que a tela fazia antes continua lá?
6. Com nome comprido, 200 itens ou nenhum, ela se sustenta?

## 4. Responda

Uma linha por achado: **impede**, **corrigir** ou **sugestão**; arquivo e linha; o que a pessoa sofre; o conserto. No fim, o veredito: pode subir, pode subir com ressalva ou não pode. E o que não foi conferido.
