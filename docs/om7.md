# DJI Osmo Mobile 7 por Bluetooth (laboratório)

O OM7 não tem API pública. Este documento junta o que o **MBS OM7 Lab**
observou no aparelho real, o que foi conferido contra dados públicos e o
que o módulo `gimbal/` do Broadcaster faz com isso. O Broadcaster não
depende do OM7: o enquadramento é digital (recorte do 4K). O gimbal é um
extra para seguir a pessoa quando ela sai do quadro inteiro.

> **Segurança.** Nada aqui mexe em firmware, faz pareamento forçado ou
> restauração. O firmware do OM7 (V01.06.00.02) não deve ser atualizado
> sem autorização. Registros Bluetooth brutos e endereços BLE não vão para
> o repositório: o `.gitignore` bloqueia `*.btsnoop`, `*.log` e `om7-*.txt`.

## O que o OM7 Lab viu no aparelho

- Nome anunciado: `OM7-` seguido de um sufixo. O endereço BLE foi omitido
  de propósito.
- Serviços: 1800, 1801, 180A, 1812 (HID), 180F (bateria), **FFF0**, FF65 e
  `15F1E600-A277-43FC-A484-DD39EF8A9100`.
- Em FFF0: **FFF4** (notify), **FFF5** (write) e **FFF3** (write e notify).
- Em 15F1E600: `15F1E603` (notify) e `15F1E602` (write).
- Com as notificações de FFF4 ligadas, chegaram mais de 10 mil quadros,
  quase todos começando com `55` (DUML), muitos do par **04/57**
  (batimento do gimbal).
- Uma única trama `rotate()` neutra (velocidade zero), escrita em FFF5,
  voltou `GATT_SUCCESS` (status 0).
- O travamento no cálculo do CRC foi corrigido (o tamanho certo é
  `packet.length - 2 - 4`, CRC sobre os bytes 4..18, gravado em 19 e 20).

**Ainda não confirmado:** se o OM7 interpreta os comandos (o status 0 do
GATT só diz que a escrita chegou), qual é a resposta específica, se há
movimento, e o que FFF3 e 15F1E6xx fazem.

## O formato DUML

```
55 | LL VV | CRC8 | SND RCV | SEQ (LE) | TIPO | SET | ID | dados… | CRC16 (LE)
```

- `LL VV`: comprimento total em 10 bits (`LL | (VV & 3) << 8`) e versão
  (`VV >> 2`, sempre 1).
- **CRC8** do cabeçalho (bytes 0..2): polinômio 0x31 refletido (0x8C),
  início 0x77.
- **CRC16** do pacote inteiro menos os 2 últimos bytes: polinômio 0x1021
  refletido (0x8408), início 0x3692. É o mesmo que o início 0xDF0C, a
  partir do byte 4, que o `om-research` usa.
- Remetente 0x02 (app), destinatário 0x04 (gimbal).
- Tipo: `0x00` pedido, `0x40` pedido com confirmação, `0x80` resposta.
- Giro: set `0x04`, id `0x0C` (velocidade) ou `0x14` (posição), com dados
  `yaw, roll, pitch` (s16 LE, décimos de grau ou de grau/s), `modo`
  (0x80 velocidade, 0x04 relativo, 0x05 absoluto) e `tempo` (décimos de
  segundo).
- Bateria: set `0x05`, id `0x06`. Batimento: `04/57`.

### Conferência contra dados públicos

`android/app/src/test/.../DumlTest.kt` confere, sem o aparelho:

- o CRC8 dos cabeçalhos publicados (`55 15 04 → a9`, `55 0e 04 → 66`,
  `55 13 04 → 03`, `55 31 04 → 53`, `55 17 04 → 38`, `55 14 04 → 6d`,
  `55 0f 04 → a2`);
- o CRC16 de `55 15 04 a9` = `0xdf0c`;
- duas tramas de giro byte a byte iguais às do `alkersan/om-research`
  (neutra com tempo 1,0 s e yaw 300 com tempo 0,3 s);
- a remontagem de quadros picados e com lixo no meio, e a recusa de um
  quadro com CRC errado.

## O módulo do Broadcaster (`gimbal/Om7.kt`, `gimbal/Duml.kt`)

Segue os passos combinados, na ordem:

1. **Decodificar e agrupar** os quadros de FFF4 por `set/id` e
   remetente, com contagem, quadros por segundo e os últimos dados.
2. **Marcar cada escrita** (sequência, hora, status do GATT) e procurar a
   resposta com a mesma sequência e o mesmo `set/id`, com o tempo até ela.
   As escritas de teste usam o tipo 0x40, que pede confirmação.
3. FFF3 e 15F1E6xx são **listados, não escritos**.
4. **Teste de movimento curto**: yaw 300 (30 °/s) por 0,3 s, parada,
   volta, parada. Sempre termina com velocidade zero, e o botão Parar
   manda zero a qualquer momento. O teste só roda com o OM7 conectado e
   as notificações ligadas, e o controle pede confirmação antes.

Onde usar: **Ajustes → OM7 (laboratório)** no celular, ou a aba **OM7**
do controle. O relatório (`/api/om7.txt`, ou "Relatório" no controle)
traz o estado, os grupos e as escritas com as respostas, sem o endereço
BLE. É ele que deve voltar para a próxima rodada.

## Como testar no Note10+

1. Ligue o OM7 e deixe-o procurando o celular (sem o app Mimo conectado).
2. Broadcaster → Ajustes → OM7 → **Buscar** → toque no `OM7-…`.
3. Espere o estado **pronto** (notificações ligadas) e veja os grupos
   chegando (o `04/57` deve aparecer em segundos).
4. **Trama neutra**: confira se a escrita ganha `gatt=0` e se aparece uma
   resposta `04/0c` com o tempo em ms.
5. Com o celular bem preso e espaço livre: **Teste de movimento**.
6. Baixe o relatório e mande de volta.

Se o OM7 pedir pareamento (o OSMO Mobile SE pede criptografia LE, segundo
capturas públicas), o Android mostra o pedido do sistema. Nada é forçado
pelo app.

## Próximos passos

- Se a resposta `04/0c` aparecer e o gimbal mexer: ligar o joystick do
  controle ao rastreio (o gimbal segue só quando a pessoa encosta na borda
  do quadro 4K).
- Se não houver resposta: comparar com o comando de rastreio `23/09`
  visto em capturas do Mimo (≈25 Hz), ainda sem escrever.
