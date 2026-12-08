# NeuroDynamics Broadcaster

O Galaxy Note10+ vira a câmera de um evento. Ele grava em 4K e recorta o
quadro em 1080p com zoom digital, segue o palestrante e troca de cena
suavemente. Também grava sozinho, transmite e entrega o programa ao
computador. O Google Meet e o YouTube recebem pelo OBS, e outro aparelho
na mesma rede dirige tudo pelo navegador.

O plano completo está em [PLANO.md](PLANO.md).

```
 Celular (Broadcaster)  ── cabo USB-C ou Wi-Fi ──>  Computador (Broadcaster Desktop)
 câmera 4K, cenas,          RTSP + controle          OBS: câmera virtual (Meet),
 rastreio, telas,                                    YouTube, gravação
 gravação, termos                                    Lark no PC, OneDrive (Mídia)
        │
        └── http://celular:8080 ── controle no navegador (celular, tablet, notebook)
```

## Instalar

Cada envio para o GitHub gera uma **pré-release** com os dois arquivos:

- `Broadcaster-0.1.N.apk`: o app do celular;
- `Broadcaster-Desktop-Setup-0.1.N.exe`: o programa do Windows. Ele já
  traz o adb e o mesmo APK.

**Do jeito mais curto:** instale o Desktop no PC, ligue o Note10+ no cabo
com a depuração USB ativada e toque em **Celular → Instalar ou atualizar
o app no celular**. Aceite o pedido de depuração na tela do celular, se
aparecer.

Ou baixe o APK direto no celular e instale (o Android pede para permitir
fontes desconhecidas).

> As atualizações instalam por cima só quando todos os builds são
> assinados com a mesma chave (veja [Assinatura](#assinatura)). O Desktop
> nunca desinstala o app: as gravações ficam dentro dele até irem para o
> OneDrive.

## Usar num evento (palestrante ao lado da tela)

1. Abra o Broadcaster no celular, no tripé ou no OM7, e entre com a
   conta do SOMA (ou siga sem conta).
2. No notebook ou tablet, leia o QR da tela do celular. O controle abre
   no navegador já com o PIN.
3. Em **Câmera inteira**, toque em **Marcar a tela** e arraste em volta da
   tela projetada.
4. Cenas prontas: **Palestrante** (segue a pessoa), **Palestrante e
   tela**, **Tela** e **Geral**. Salve outras posições com o joystick e
   **Salvar posição atual**.
5. **Automático**: troca sozinho para "Palestrante e tela" quando a pessoa
   chega perto da tela, e para "Tela" quando não há ninguém. Também pode
   trocar quando o slide muda.
6. **Telas**: papel de parede, Voltamos já, Começa já, Intervalo,
   Encerramento, logo passando, preto, vinheta, logo no canto e nomes
   na tela.
7. **Gravar** grava o programa (vídeo e áudio) em MP4, na pasta do dia (ou na
   pasta escolhida em Pastas). **YouTube** transmite direto do celular.

### Meet, YouTube e gravação pelo computador

Com o celular no cabo e o OBS aberto (WebSocket ligado em Ferramentas →
Configurações do servidor WebSocket), o Desktop monta a cena
"Broadcaster" sozinho. Na aba **OBS**:

- **Câmera virtual**: no Meet, escolha a câmera "OBS Virtual Camera";
- **YouTube pelo OBS**, com a chave salva no celular;
- **Gravar no PC**.

### Áudio: Hollyland Lark A1

- No celular (gravando sozinho ou transmitindo por Wi-Fi): o receptor vai
  no USB-C do celular. Ganho, redução de ruído, EQ, reverberação,
  bateria e mudo dos transmissores aparecem no controle, e o assistente
  descobre qual canal é cada microfone.
- No PC (quando o celular está no cabo): o receptor vai no PC. A aba
  **Lark no PC** aplica os mesmos ajustes e põe o áudio no OBS com o
  atraso que casa com o vídeo.

### Termo de imagem e pastas

**Termo** (no celular) gera o PDF NRO-MKT-006 assinado com a S Pen
(pressão, palma ignorada) dentro da pasta do evento, em
`Termos/`. As pastas seguem o NRO Docs (`Mídia/AAAA/AAAA-MM-DD Nome`, com
`pasta.json`), e o Desktop copia tudo para a pasta **Mídia** do OneDrive.
Ele nunca apaga nada no celular e nunca sobrescreve um arquivo diferente.

### Studio

Com a conta do SOMA, a aba **Studio** traz as publicações de vídeo com kit:
os takes (com a fala), as pessoas (que viram nomes na tela) e a orientação
(16:9 ou 9:16). **Gravar take** nomeia o arquivo pelo take. Na aba
Pastas, os arquivos marcados vão para o banco de imagens do Studio.

### DJI Osmo Mobile 7

Em laboratório: veja [docs/om7.md](docs/om7.md). O Broadcaster funciona sem
ele.

## Privacidade e segurança

- O controle pede o PIN do celular. Pelo cabo (127.0.0.1) não pede.
- Nada sai do celular sem um comando: o YouTube e o envio ao Studio são
  manuais, e a cópia para o OneDrive vai só para o computador ligado.
- Registros Bluetooth brutos, chaves, credenciais e backups não vão para o
  repositório. O `.gitignore` bloqueia os formatos comuns.
- Nada no projeto mexe em firmware, bootloader, root ou restauração.

## Assinatura

O APK do CI é assinado com a chave dos segredos do repositório:
`BROADCASTER_KEYSTORE_BASE64`, `BROADCASTER_KEYSTORE_PASSWORD`,
`BROADCASTER_KEY_ALIAS` e `BROADCASTER_KEY_PASSWORD`. Sem eles, cada build
sai com uma chave de depuração nova e não instala por cima do anterior. A
nota da pré-release avisa quando é esse o caso.

## Desenvolvimento

```
android/   app do celular (Kotlin, Compose, Camera2, OpenGL ES, MediaCodec, Ktor)
  app/src/main/assets/remote/   o controle web (HTML/CSS/JS, sem dependências)
desktop/   Broadcaster Desktop (Electron): adb, OBS (obs-websocket 5), Lark (WebHID), OneDrive
docs/      protocolo do controle e o OM7
scripts/   preparar-assets.sh (fotos do banco, wallpapers, vinheta, fontes, modelo)
```

```bash
cd android && ./gradlew :app:testDebugUnitTest :app:assembleDebug
```

```bash
cd desktop && npm ci && npm test && npm start
```

O protocolo do controle está em [docs/protocolo.md](docs/protocolo.md).
