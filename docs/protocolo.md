# O protocolo do controle

O celular serve tudo na porta **8080** (HTTP e WebSocket) e o programa em
**RTSP na 8554**. Pelo cabo, o Desktop encaminha as duas portas com o adb
e a conexão chega de 127.0.0.1, que não pede PIN. Na rede, é preciso o
token do PIN.

## Entrada

- `GET /api/info` → `{app, name, version, rtsp, auth}` (aberto)
- `POST /api/login {pin}` → `{token}`; o token muda quando o PIN muda.
- Em todo o resto: `Authorization: Bearer <token>` ou `?token=`.

## HTTP

| Rota | O que faz |
|---|---|
| `GET /api/state` | O estado completo (`EngineState`) |
| `POST /api/cmd {c, …}` | Um comando (a lista abaixo) |
| `GET /api/pastas` | As pastas de mídia (`PastaResumo`) |
| `GET /api/arquivos?caminho=` | Os arquivos de uma pasta |
| `GET /media/<caminho>` | Baixa um arquivo (com `Range`) |
| `POST /api/marcar {caminho, nomes, onde}` | Marca como copiado (`onedrive` ou `studio`) |
| `GET /api/publicacoes` | As publicações de vídeo do Studio |
| `GET /api/teste.wav` | O último teste de áudio |
| `GET /api/programa.jpg` | A última prévia do programa |
| `GET /api/logs`, `GET /api/om7.txt` | Diagnóstico |

## WebSocket `/ws`

Texto (JSON): `{"t":"state"}`, `{"t":"levels"}`, `{"t":"tracking"}`,
`{"t":"toast","text","kind"}`. Binário: o primeiro byte diz o tipo:
`1` JPEG do programa, `2` JPEG da câmera inteira, `3` PCM 16 kHz mono
(escuta). O cliente pede o que quer com
`{"c":"want","program":true,"full":true,"monitor":false}`.

## Comandos

Os mesmos pelo WebSocket e por `POST /api/cmd`:

- **Cenas**: `scene.go {id, ms?}`, `scene.save {id?, name?}`,
  `scenes.set {scenes}`, `ptz.nudge {dx, dy, dz}`,
  `ptz.set {cx, cy, zoom, immediate?}`, `ptz.release`,
  `track.target {id}`, `track.next`, `board.set {box}`, `auto.set {auto}`
- **Telas**: `cover.show {kind, sting?}`, `cover.hide {sting?}`,
  `sting.play`, `lt.show {name, role}`, `lt.hide`, `lts.set {list}`,
  `logo.bug {on}`
- **Saídas**: `rec.start {take?}`, `rec.take`, `rec.stop`, `live.start`,
  `live.stop`
- **Ajustes**: `video.set`, `stream.set`, `record.set`, `audio.set`,
  `covers.set`, `device.name`
- **Áudio**: `audio.test`, `audio.mute {on}`, `audio.wizard.start`,
  `audio.wizard.finish`, `lark.profile {profile}`, `lark.identify`,
  `lark.refresh`
- **Pastas e Studio**: `pasta.select {caminho}`,
  `pasta.create {tipo, nome, data?, local, pessoas, retratados}`,
  `studio.pub {id}`, `studio.take {index}`, `studio.send {caminho, nomes}`
- **OM7**: `om7.scan`, `om7.connect {name}`, `om7.disconnect`,
  `om7.neutral {ack}`, `om7.motion {speed, tenths}`,
  `om7.speed {yaw, pitch, tenths}`, `om7.stop`

## Descoberta na rede

UDP: o Desktop manda `NDB?` para a porta 47800 e o celular responde com
`{app, name, version, http, rtsp, ip}`. O celular também anuncia o mesmo
JSON em broadcast na 47801, a cada 5 s.
