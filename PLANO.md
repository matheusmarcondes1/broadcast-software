# NeuroDynamics Broadcaster · o plano

O plano anterior (o do MBS, em dez fases) começava por um ano de engenharia:
Android Studio no Windows, engenharia reversa do DJI Osmo Mobile 7 e um
motor de composição inspirado no OBS. Este é o plano encurtado: chegar ao
uso real (o palestrante ao lado da tela) na primeira versão, sem
desenvolvimento Android no seu computador.

## Em uma frase

O celular é a câmera inteligente (enquadra, rastreia, troca de cena, grava e
transmite), o computador distribui (Meet, YouTube, gravação, OneDrive) e
qualquer aparelho na mesma rede controla tudo pelo navegador.

```
 Note 10+ no OM7                       Computador (Windows)
 ┌──────────────────────┐  USB-C (adb)  ┌────────────────────────────────┐
 │ Broadcaster (APK)    │──────────────>│ Broadcaster Desktop            │
 │ câmera 4K, zoom      │  ou Wi-Fi     │  ├ OBS (configurado sozinho)   │
 │ digital, rastreio,   │  RTSP + WS    │  │   ├ câmera virtual → Meet   │
 │ cenas, telas, Lark,  │               │  │   ├ YouTube                 │
 │ gravação, termos     │               │  │   └ gravação                │
 └──────────▲───────────┘               │  ├ Lark no PC (do Aurora)     │
            │ http://celular:8080       │  └ Mídia → OneDrive (Docs)     │
 ┌──────────┴───────────┐               └────────────────────────────────┘
 │ Controle: celular,   │
 │ tablet ou notebook,  │  sem instalar nada: abre o endereço do QR
 │ no navegador         │
 └──────────────────────┘
```

## O que mudou em relação ao plano anterior

| Antes | Agora | Por quê |
|---|---|---|
| Android Studio, SDK, Gradle e drivers no Windows | O APK e o instalador saem da nuvem (GitHub Actions); você só instala | Você pediu para não desenvolver Android no computador |
| Fase 00 dirigida pelo agente (backup, reset, ambiente) | Uma lista de 6 passos de 20 minutos, feita por você no celular | O backup é do aparelho do seu pai: Smart Switch faz melhor e com mais garantia |
| Engenharia reversa do OM7 antes de tudo | **Zoom digital em 4K** já na primeira versão; o motor do OM7 vira a fase 3, opcional | Para palestrante + tela, recortar o quadro 4K dá cortes e transições suaves, sem ruído de motor e sem depender de protocolo fechado. O OM7 fica como estabilizador e tripé |
| Motor de composição próprio (OBS dentro do Android) | Composição simples no celular (cenas, telas, barras de nome) + **OBS no PC**, configurado pelo Desktop | O OBS já faz câmera virtual, YouTube e gravação. O Desktop o configura via obs-websocket, sem você abrir as telas do OBS |
| App de controle à parte | O celular serve o controle no navegador | Nada para instalar no aparelho que controla |
| Dez fases até a v1.0 | Quatro fases curtas | Cada fase termina em algo que você usa num evento |

## As fases

| Fase | O que entrega | Quem faz |
|---|---|---|
| **0. Preparar o celular** | Backup, restauração, instalar o APK (ver abaixo) | Você, 20 min |
| **1. v0.1 (esta entrega)** | Tudo da lista "O que a v0.1 faz" | Claude, na nuvem |
| **2. Primeiro evento** | Calibrar latência, temperatura e enquadramentos num uso real; corrigir o que aparecer | Você usa, Claude ajusta pelo relatório de diagnóstico |
| **3. Motor do OM7 (opcional)** | Pan físico quando o palestrante sai do alcance do zoom digital; joystick no controle | Investigação por BLE com o registro HCI do Android (ver `docs/om7.md`) |

### Fase 0: preparar o celular (você)

1. **Backup**: no Windows, instale o *Samsung Smart Switch*, ligue o Note 10+ no
   USB e clique em *Backup*. Ele leva fotos, vídeos, contatos, mensagens,
   registros de chamadas, Samsung Notes e configurações. WhatsApp: backup no
   próprio app (Google Drive). Autenticadores: transfira antes, cada um pelo
   seu app.
2. Confira no PC que a pasta do backup abre e tem as fotos.
3. **Contas**: em *Configurações › Contas*, remova a conta Google e a Samsung
   do seu pai (evita o bloqueio de fábrica, o FRP, depois do reset).
4. **Restauração**: *Configurações › Gerenciamento geral › Restaurar ›
   Restaurar padrão de fábrica*.
5. Configure com a sua conta (ou nenhuma) e ligue o Wi-Fi.
6. **Instale o Broadcaster**: abra o link da última versão no celular, baixe
   o APK e permita *instalar apps desconhecidos* para o navegador.

Para o cabo USB-C funcionar como ligação com o PC, ligue a *depuração USB*
uma vez: *Configurações › Sobre o telefone › Informações do software*, toque 7
vezes em *Número de compilação*; depois *Opções do desenvolvedor › Depuração
USB*. O Desktop traz o adb embutido e faz o resto.

## O que a v0.1 faz

**No celular (Broadcaster)**

- Câmera traseira em 4K com **zoom digital** para a saída em 1080p (até 2×
  sem perder resolução, até 4× com ampliação), em 16:9 ou 9:16 (Reels).
- **Cenas** gravadas com transição suave (ease-in-out, tempo por cena):
  - fixa (um enquadramento salvo);
  - rastrear a pessoa (rosto, busto, cintura ou corpo inteiro);
  - pessoa + área (o palestrante e a tela no mesmo quadro);
  - grupo (todos que aparecem).
- **Rastreio** de pessoas (MediaPipe, no aparelho, sem internet), com a
  escolha de quem seguir tocando na pessoa no controle; foco e exposição
  seguem o que está no ar.
- **Diretor automático** para o caso palestrante + tela: perto da tela →
  "Palestrante e tela"; longe → "Palestrante"; ninguém → "Tela"; slide
  mudou → mostra a tela por alguns segundos.
- **Telas** que fecham a câmera com fusão: papéis de parede de vidro da
  marca, "Voltamos já", "Começa em instantes", "Encerramento", texto livre e
  a logo passando (o sting); vinheta entre cenas; barras de nome; logo no canto.
- **Saídas**: servidor RTSP para o OBS (pelo cabo ou Wi-Fi), transmissão
  direta para o YouTube (RTMP, sem o PC) e gravação MP4 no celular, com
  bitrate próprio.
- **Áudio**: microfone do celular ou o **Lark A1** no USB-C, com tudo que o
  Aurora já faz: Estéreo e luzes de identificação automáticos, ganho, redução
  de ruído, EQ, eco, status (bateria e mudo de cada mic), avisos, assistente
  que descobre qual canal é cada mic e detecta o modo Mono. Mais: mudo geral
  e por mic, mistura (os dois, só Mic 1, só Mic 2, estéreo), medidores,
  gravação de teste de 5 s e escuta ao vivo no controle.
- **Pastas de mídia no modelo do Docs** (evento, sessão de fotos, gravação):
  os arquivos já saem com o nome do padrão (`Nome AAAA-MM-DD NNN.mp4`) e o
  `pasta.json` com os direitos de imagem e as pessoas retratadas.
- **Termo de autorização de uso de imagem (NRO-MKT-006) assinado com a S
  Pen**: o texto do Docs, os dados da pessoa, a assinatura com pressão, PDF
  com o traço vetorial e o SHA-256 do registro. O código NRO-MKT-006-N é
  dado pelo Docs quando ele tiver servidor.
- **Studio**: login com a conta do SOMA (a mesma do Studio), as publicações
  com kit de vídeo (roteiro em takes, barras de nome, orientação) e o envio
  de um take para o banco de imagens do Studio, para a avaliação.
- Tela de login com fotos do banco de imagens da marca.

**No computador (Broadcaster Desktop)**

- Acha o celular pelo cabo (adb embutido) ou pela rede.
- Configura o OBS sozinho: a cena com a câmera do celular, a câmera virtual
  (para o Meet), o YouTube (a chave da transmissão, uma vez) e a gravação.
- O Lark ligado no PC, com o mesmo controle do Aurora.
- Copia as gravações e os termos para `OneDrive/Mídia/AAAA/AAAA-MM-DD Nome`,
  o caminho que o Docs usa.

**No controle (navegador de qualquer aparelho)**

- Prévia do que está no ar e a visão do quadro inteiro, com o recorte e as
  pessoas detectadas: tocar na pessoa passa a segui-la; arrastar e pinçar
  muda o enquadramento; salvar como cena.
- Cenas, rastreio, diretor automático, áudio e Lark, telas, saídas (gravar,
  YouTube, OBS, câmera virtual), roteiro do Studio, barras de nome.

## O caso real: palestrante ao lado da tela

1. Ponha o celular no OM7 (ou no tripé dele) de modo que o quadro inteiro
   pegue o palestrante e a tela, com folga.
2. No controle, em **Cenas**, ajuste a área da tela arrastando o retângulo
   na visão geral. As três cenas já vêm prontas:
   - **Cena 1, Palestrante**: rastrear, busto;
   - **Cena 2, Palestrante e tela**: pessoa + área;
   - **Cena 3, Tela**: fixa na área da tela.
3. Ligue o **Diretor automático**, ou toque nas cenas: a troca é suave.

## Decisões técnicas

| Decisão | Escolha |
|---|---|
| Linguagem e interface do app | Kotlin, Jetpack Compose |
| Captura | Camera2, 4K a 30 fps, OIS ligado, EIS desligado |
| Composição | OpenGL ES 2 próprio (recorte, telas, barras), sem biblioteca de efeitos |
| Codificação | MediaCodec H.264 (dois codificadores: transmissão e gravação) e AAC |
| Protocolos | RTSP servidor e RTMP cliente do RootEncoder (Apache 2.0); MP4 com MediaMuxer |
| Visão | MediaPipe Object Detector (EfficientDet-Lite0, só "pessoa"), no aparelho |
| Movimento | Mola criticamente amortecida + zona morta + limite de velocidade, em espaço log para o zoom |
| Controle | Servidor Ktor no celular (HTTP + WebSocket), interface web Preact |
| Ligação USB | adb forward (o Desktop traz o adb); alternativa: Wi-Fi ou ancoragem USB |
| Distribuição no PC | OBS Studio via obs-websocket 5 |
| Desktop | Electron, como o Aurora |
| Build | GitHub Actions: APK assinado e instalador do Windows, numa pré-release |

## Riscos e o que fazer

| Risco | Mitigação |
|---|---|
| Aquecimento em 4K por horas | Captura em 1080p como opção; temperatura e estado térmico no controle |
| Latência do RTSP no OBS (0,3 a 0,6 s) | Áudio do Lark no PC com atraso ajustável no Desktop; para o YouTube não importa |
| O Lark com um único USB-C no celular | Lark no celular para gravar sozinho ou transmitir por Wi-Fi; no PC quando o celular está no cabo |
| Sem acesso a um Note 10+ na nuvem | Testes de unidade da matemática de enquadramento, do protocolo do Lark e do padrão do Docs; relatório de diagnóstico no app para o próximo ajuste |
| O motor do OM7 sem API pública | Fica para a fase 3; nada da v0.1 depende dele |
