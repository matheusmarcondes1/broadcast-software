# O protocolo do controle (versão 2)

O celular serve tudo na porta **8080** (HTTP e WebSocket) e o programa em
**RTSP na 8554**. Pelo cabo, o app do computador encaminha as duas portas
com o adb e a conexão chega de 127.0.0.1: não pede PIN e vê o PIN atual.
Na rede, é preciso o token do PIN.

As páginas também vêm do celular: `/` é o controle (para o celular que
dirige) e `/estudio` o estúdio (para o computador). O código delas está em
`web/` e vai dentro do APK.

## Entrada

- `GET /api/info` → `{app, name, version, protocol, rtsp, auth}` (aberto)
- `POST /api/login {pin}` → `{token}`. Depois de 8 erros em 5 minutos, o
  mesmo IP recebe `429`.
- Em todo o resto: `Authorization: Bearer <token>` ou `?token=`.
- O app do computador abre o estúdio com `#token=<token>` no endereço; a
  página guarda o token e limpa o endereço. O QR do celular leva
  `#pin=<pin>`.

## HTTP

| Rota | O que faz |
|---|---|
| `GET /api/state` | O estado completo (`EngineState`, em `web/src/lib/types.ts`) |
| `POST /api/cmd {c, …}` | Um comando (a lista abaixo) |
| `GET /api/vitals` | A curva da bateria e da temperatura (`{points}`) |
| `GET /api/program.jpg`, `GET /api/camera.jpg` | A última imagem do programa e da câmera inteira |
| `GET /api/cover.jpg?kind&lang&w&title&subtitle&bg&extra&content` | A prévia de uma tela. O que não vem no endereço sai das configurações |
| `POST /api/background?name=` | Envia uma imagem de fundo (corpo: o arquivo) |
| `GET /api/gallery` | As gravações e fotos do Broadcaster na galeria: `[{id, name, kind, bytes, dateMs, durationMs}]` |
| `GET /api/gallery/{kind}/{id}` | Baixa um item (com `Range`) |
| `GET /api/gallery/{kind}/{id}/thumb.jpg` | A miniatura |
| `GET /api/pin` | `{pin, ip, port}`; só pelo cabo |
| `GET /api/logs`, `GET /api/om7.txt` | Diagnóstico |

As gravações e as fotos ficam na galeria do celular (Filmes e Imagens,
pasta "NeuroDynamics Broadcaster"): não somem se o app for desinstalado.

## WebSocket `/ws?id&kind&name&token`

`kind` é `controle` ou `estudio`. Logo ao abrir, o cliente manda
`{"c":"hello","kind","name","soma"}` (o `soma` é o token do SOMA, quando a
pessoa entrou; o celular confere e mostra o nome verificado).

Do celular, texto (JSON, campo `t`):

- `hello {you, trusted, version}`: `trusted` é o cabo;
- `state`: o `EngineState` inteiro, a cada mudança;
- `levels {levels: {mics, out, clip}}`: os medidores, várias vezes por segundo;
- `stats {stats}`: as médias de cada microfone, para as dicas de áudio;
- `vitals {points}`: a curva da bateria e da temperatura;
- `toast {text, kind}`: um aviso para mostrar.

Do celular, binário (o primeiro byte diz o tipo): `1` JPEG do programa,
`2` JPEG da câmera inteira, `3` PCM 16 bits, 16 kHz, mono, em blocos de
100 ms (a escuta).

O cliente pede o que quer ver:
`{"c":"want","program":true,"camera":false,"monitor":false,"fps":10,"size":640}`
(`fps` de 1 a 15, `size` de 320 a 1280). Uma aba escondida pede nada.

Fechamentos: `4001` falta o PIN (ou ele mudou), `4003` o estúdio tirou
este controle, `4000` outra aba do mesmo aparelho tomou o lugar.

Só no WebSocket: `pin.new` (troca o PIN e derruba quem não está no
cabo), `person.kick {id, min}` e `person.unban`.

## Comandos

Os mesmos pelo WebSocket e por `POST /api/cmd`:

- **Cenas e movimentos**: `scene.go {id}`, `scene.save {id?, name?}`,
  `scenes.set {scenes}`, `moves.set {moves}`, `move.run {id}`, `move.stop`
- **Gimbal**: `gimbal.joy {x, y}` (−1 a 1, mandado umas 15 vezes por
  segundo enquanto o dedo está no joystick), `gimbal.calibrate`,
  `gimbal.scan`, `gimbal.connect {name}`, `gimbal.disconnect`,
  `gimbal.settings {gimbal}`
- **Zoom**: `zoom.rate {r}` (a alavanca, −1 a 1), `zoom.set {zoom, ms}`
- **Telas**: `cover.show {kind, sting?}`, `cover.hide {sting?}`,
  `covers.set {covers}`, `background.remove {id}`, `sting.play`,
  `cover.save {cover}`, `cover.remove {id}`
- **Nomes na tela**: `lt.show {name, role}`, `lt.hide`, `lts.set {list}`,
  `lt.style {style}`, `logo.bug {on}`
- **Saídas**: `rec.start`, `rec.stop`, `photo`, `live.start`, `live.stop`
- **Áudio**: `mic.set {id, mic}`, `audio.set`, `audio.mute {on}`,
  `lark.profile {profile}`, `lark.identify {on}`, `lark.refresh`
- **Ajustes**: `video.set {video}`, `stream.set {stream}` (chave do YouTube
  em branco mantém a atual; o celular nunca devolve a chave),
  `stream.clearKey`, `record.set`, `device.name {name}`

## Fundos e combinações

O fundo (`covers.background`) é `ceu`, `preto`, uma imagem enviada ou a
linha animada da marca (`linha-verde`, `linha-preta`, `linha-branca`), que o
celular desenha na GPU. Com a linha, todas as telas ficam sobre ela, menos a
`preto`; com os outros, as de espera são os vídeos do kit.

Uma combinação é uma tela que o estúdio monta: `{id, name, background,
content, title, subtitle, mute}`. O `id` começa com `mix-` e vale como o
`kind` em `cover.show`; `content` é `logo`, `texto`, `logo+texto` ou `nada`;
`mute` cala os microfones enquanto ela está no ar. Ficam em `covers.custom`
(até 24) e só mudam por `cover.save` e `cover.remove`: `covers.set` não mexe
nelas. A que está no ar não pode ser excluída.

## Descoberta na rede

UDP: o app do computador manda `NDB?` para a porta 47800 e o celular
responde com `{app, name, version, http, rtsp, ip}`. O celular também
anuncia o mesmo JSON em broadcast na 47801, a cada 5 s.

## O simulador

`cd web && npm run mock` sobe um celular de mentira na porta 8090 (PIN
246810), com o estado, as imagens, os medidores e a galeria. `npm run dev`
abre o controle e o estúdio ligados a ele.
