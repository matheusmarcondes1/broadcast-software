# NeuroDynamics Broadcaster

O Galaxy Note10+ no gimbal vira a câmera de um evento: ele grava, faz as
cenas com o gimbal e o zoom digital, mostra as telas de espera e os nomes
na tela da marca, transmite e entrega o programa ao computador. Outro
celular dirige tudo pelo navegador, e o computador abre um estúdio com
tudo isso e mais um pouco.

```
 Celular gravador (Note10+ no OM7)        Computador (Windows)
 tela preta, só grava              ─cabo─> app do computador
 câmera, gimbal, cenas, telas,     ou Wi-Fi  estúdio completo, OBS
 Lark, gravação, YouTube                     (Meet, YouTube), OneDrive
        │
        └── http://celular:8080 ── controle no navegador de outro celular
```

- **O celular gravador** fica com a tela preta e um status pulsando bem de
  leve (gravando, ao vivo, bateria, temperatura). Um toque acorda a tela
  e mostra o QR dos controles, a foto, o gravar e os ajustes.
- **O controle** (no iPhone ou em outro Android, pelo navegador) é uma
  tela só: o programa fixo no topo e, embaixo, os painéis que deslizam:
  Cenas e telas, Manual (joystick do gimbal e zoom), Microfones e Visual
  (fundos, nomes na tela, orientação, calibrar o gimbal). Tocar na barra
  de status abre a curva da bateria e da temperatura.
- **O estúdio** (no app do computador) ocupa a tela toda, sem rolar: à
  esquerda, sempre à vista, o programa com as cenas e a câmera inteira; à
  direita, abas com o mapa das cenas, o manual e os movimentos, as telas,
  os textos e a tarja, o áudio com dicas de ganho e ruído, a live e quem
  está conectado, o celular e a galeria, e o computador. F11 deixa em
  tela cheia.
- **Seguir a pessoa**: numa cena marcada para seguir (vem uma pronta,
  "Seguindo quem fala"), o celular acha as pessoas na imagem e o recorte e
  o gimbal acompanham a escolhida. No estúdio, o interruptor **Seguir
  pessoas** fica no alto da câmera inteira; clicar numa caixa escolhe quem
  seguir. Fora dessas cenas, nada disso roda (poupa bateria e calor).

## Instalar e testar

Cada envio para o GitHub gera uma **pré-release** com:

- `Broadcaster-0.1.N.apk`: o app do celular;
- `Broadcaster-Desktop-Setup-0.1.N.exe`: o app do Windows, que já traz o
  adb e o mesmo APK.

O passo a passo da primeira vez, do zero, está em
[docs/TESTE.md](docs/TESTE.md).

## Usar num evento

1. Ligue o celular no gimbal e abra o Broadcaster. A tela fica preta.
2. No outro celular, toque na tela preta do gravador para ver o QR e leia
   com a câmera. O controle abre no navegador, já com o PIN.
3. Em **Cenas**, salve as posições (o gimbal e o zoom de agora viram uma
   cena) e troque entre elas com um toque. O **Manual** tem o joystick e
   a alavanca de zoom.
4. **Telas** cobre o programa com Voltamos já, Começa já, Intervalo,
   Encerramento e outras, com a vinheta da marca se quiser. Por trás delas
   vai um dos papéis de parede da marca (escolha no estúdio, em Telas). **Visual**
   põe o nome de quem fala na tela.
5. **Gravar** grava o programa em MP4 na galeria do celular. O botão da
   câmera tira uma foto na hora.
6. No computador, o app abre o estúdio sozinho quando o celular responde.
   Com o OBS aberto, ele monta a cena: câmera virtual para o Meet,
   YouTube e gravação no PC. As gravações vão para a pasta Mídia do
   OneDrive, fora da gravação e da live.

### Áudio: Hollyland Lark A1

- No celular: o receptor vai no USB-C do celular. Cada microfone tem mudo
  e ganho no controle; o estúdio mostra os medidores e sugere filtro de
  graves, redução de ruído do Lark ou mais ganho quando precisa.
- No computador: o receptor vai no PC, o app do computador ajusta o
  ganho, a redução de ruído e a equalização e põe o áudio no OBS com o
  atraso que casa com o vídeo.

### DJI Osmo Mobile 7

O controle do gimbal é experimental: veja [docs/om7.md](docs/om7.md). O
Broadcaster não atualiza o firmware do gimbal e funciona sem ele (as
cenas ficam só no zoom digital).

## Privacidade e segurança

- O controle pede o PIN do celular. Pelo cabo (127.0.0.1) não pede. O
  estúdio pode trocar o PIN e tirar um controle por 30 minutos.
- Nada sai do celular sem um comando: o YouTube é manual, e a cópia vai só
  para o computador ligado a ele.
- A chave do YouTube fica no celular e nunca volta para as páginas.
- O app do computador só atende à página dele e ao estúdio do celular
  conectado; outras páginas abrem no navegador.
- Registros Bluetooth brutos, chaves, credenciais e backups não vão para o
  repositório. O `.gitignore` bloqueia os formatos comuns.
- Nada no projeto mexe em firmware, bootloader, root ou restauração, e o
  app do computador nunca desinstala o app do celular.

## Assinatura

O APK do CI é assinado com a chave guardada nos segredos do repositório:
`BROADCASTER_KEYSTORE_BASE64`, `BROADCASTER_KEYSTORE_PASSWORD`,
`BROADCASTER_KEY_ALIAS` e `BROADCASTER_KEY_PASSWORD`. Sem eles, cada build
sai com uma chave de depuração nova e não instala por cima do anterior; a
nota da pré-release avisa quando é esse o caso. Guarde uma cópia da
keystore fora do repositório: sem ela, nenhuma versão nova instala por
cima.

## Desenvolvimento

```
android/   app do celular (Kotlin, Compose, Camera2, OpenGL ES, MediaCodec, Ktor)
web/       controle, estúdio e a página de conexão do desktop
           (Vite, React, Tailwind, componentes ObsidianUI com as cores da marca)
desktop/   app do computador (Electron): adb, OBS (obs-websocket 5), Lark (WebHID), OneDrive
docs/      protocolo, OM7 e o guia de teste
scripts/   preparar-assets.sh (fotos do banco, wallpapers, vinheta, fontes)
```

A interface web vai dentro do APK: compile o `web/` antes do Android.

```bash
cd web && npm ci && npm run build
```

```bash
cd android && ./gradlew :app:testDebugUnitTest :app:assembleDebug
```

Para mexer na interface sem o celular, use o simulador:

```bash
cd web && npm run mock
```

```bash
cd web && npm run dev
```

O app do computador usa a página de conexão gerada do `web/`:

```bash
cd web && npm run build:desktop
```

```bash
cd desktop && npm ci && npm test && npm start
```

O protocolo do controle está em [docs/protocolo.md](docs/protocolo.md).
