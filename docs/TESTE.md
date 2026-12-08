# Testar pela primeira vez

Um passo de cada vez. Em cada um está o que deve acontecer; se algo
for diferente, pare ali e me conte em que passo parou e o que apareceu.

## 1. Guardar a chave de assinatura no GitHub (uma vez só)

Ela faz cada versão nova do app instalar por cima da anterior.

1. Abra o arquivo `segredos-do-github.txt` (veio junto com o
   `broadcaster-assinatura.jks`).
2. No GitHub, abra o repositório **broadcast-software** e vá em
   **Settings**, depois **Secrets and variables**, depois **Actions**.
3. Para cada um dos quatro segredos do arquivo, toque em **New repository
   secret**, cole o nome em **Name** e o valor em **Secret**, e salve.
4. Guarde os dois arquivos num lugar seguro, fora do repositório (um
   gerenciador de senhas serve). Sem eles, nenhuma versão nova instala
   por cima.

Depois, gere uma versão nova: **Actions**, **Build**, **Run workflow**,
escolha o ramo `claude/sleepy-hamilton-l4tlit` e confirme. Leva uns 15
minutos.

**Deve acontecer:** em **Releases** aparece uma pré-release nova
"Broadcaster 0.1.N" com o `.apk` e o `.exe`, sem o aviso de "chave de
depuração temporária" na descrição.

## 2. Instalar o app do computador (Windows)

1. Na pré-release, baixe `Broadcaster-Desktop-Setup-0.1.N.exe` e abra.
2. O Windows pode avisar "O Windows protegeu o computador", porque o
   instalador não tem certificado. Toque em **Mais informações** e em
   **Executar assim mesmo**.

**Deve acontecer:** abre a janela preta do Broadcaster com "Ligue o
celular no cabo" e os quatro passos da depuração USB.

## 3. Preparar o celular (uma vez só)

Siga os passos que a janela mostra:

1. No Note10+: **Configurações**, **Sobre o telefone**, **Informações do
   software**. Toque 7 vezes em **Número de compilação** (o celular pede o
   PIN dele e diz que as opções do desenvolvedor foram ativadas).
2. **Configurações**, **Opções do desenvolvedor**, ligue **Depuração
   USB**.
3. Ligue o cabo USB-C no computador. No celular, marque **Sempre permitir
   deste computador** e toque em **Permitir**.

**Deve acontecer:** a janela do computador muda para "Falta o app no
celular" com o botão **Instalar o app**.

## 4. Instalar o app do celular

Toque em **Instalar o app**. Se o celular perguntar algo, confirme.

**Deve acontecer:** o app abre sozinho no celular (tela de entrada) e,
alguns segundos depois, o computador abre o **estúdio**, com a imagem da
câmera.

### Se aparecer "Primeiro, guarde o que está no app antigo"

Quer dizer que uma versão antiga do Broadcaster está no celular, assinada
com outra chave. Ela guardava gravações dentro dela, e desinstalar apaga
isso. Então:

1. Toque em **Copiar o app antigo para o computador** e espere. Os arquivos
   vão para a pasta Mídia do OneDrive (ou para Documentos), numa pasta
   "Broadcaster antigo" com a data.
2. Quando aparecer quantos arquivos foram guardados, toque em **Ver os
   arquivos** e confira que estão lá.
3. Só então, no celular, segure o ícone do Broadcaster e toque em
   **Desinstalar**. (O app do computador nunca desinstala sozinho.)
4. Volte ao computador e toque em **Instalar o app**.

## 5. Abrir o app no celular

Entre com a conta do SOMA ou toque em **Seguir sem conta**. (Deitado ou em
pé se escolhe depois, no controle, em Visual.)

**Deve acontecer:** a tela fica preta, com um status pulsando bem de leve.
Um toque mostra o QR, o PIN, a foto, o gravar e os ajustes; sem toque, ela
apaga de novo em uns 25 segundos.

## 6. O controle no iPhone

1. O iPhone precisa estar no mesmo Wi-Fi que o celular gravador.
2. Toque na tela preta do gravador para ver o QR e leia com a câmera do
   iPhone. Abra o link.

**Deve acontecer:** o controle abre no Safari já com o PIN, com o
programa no topo e os painéis embaixo. A tela não dá zoom com dois dedos.

## 7. O que conferir

Marque o que funcionou e anote o que não funcionou:

- [ ] **Programa**: a imagem no topo do controle se mexe (uns 10 quadros
      por segundo).
- [ ] **Foto**: o botão da câmera pisca a tela e a foto aparece na galeria
      do celular.
- [ ] **Gravar**: grave uns 30 segundos e pare. O vídeo aparece na galeria
      do celular, na pasta "NeuroDynamics Broadcaster", com som.
- [ ] **Cenas**: no painel Manual, mude o zoom com a alavanca; em Cenas,
      salve a posição e troque entre duas cenas.
- [ ] **Gimbal** (com o OM7 ligado e conectado): o joystick move o gimbal.
      O app não atualiza o firmware do gimbal; se o app da DJI oferecer
      atualização, recuse.
- [ ] **Microfones** (com o receptor do Lark no celular): os dois
      transmissores aparecem, o mudo de cada um funciona.
- [ ] **Telas**: "Voltamos já" cobre o programa, com o papel de parede da
      marca por trás; "Tirar" volta à câmera. No estúdio, em Telas, troque
      o fundo e veja a tela no ar mudar.
- [ ] **Seguir a pessoa**: vá para a cena "Seguindo quem fala" e ande na
      frente da câmera. O recorte (e o gimbal, se estiver conectado) vai
      junto. Na câmera inteira do estúdio aparecem caixas nas pessoas;
      clique em outra para trocar. Desligue **Seguir pessoas** e a cena
      fica parada.
- [ ] **Tela cheia**: o app do celular não mostra a barra do Android; para
      sair, é preciso voltar duas vezes (e não sai gravando ou ao vivo).
- [ ] **Nome na tela**: em Visual, escreva um nome e mostre. A tarja da
      marca aparece no programa.
- [ ] **Bateria**: tocar na barra de status do controle abre a curva da
      bateria e da temperatura.
- [ ] **Estúdio no computador**: abre maximizado e nada rola; as abas da
      direita trocam o painel. As mesmas coisas funcionam por lá, e a aba
      Live mostra o iPhone em "Quem está conectado".
- [ ] **OBS** (opcional): com o OBS aberto e o WebSocket ligado
      (Ferramentas, Configurações do servidor WebSocket), o painel "Este
      computador" mostra "Conectado e com a cena montada".
- [ ] **Calor**: depois de 10 minutos gravando, a temperatura na barra de
      status fica abaixo do aviso.

## Se algo der errado

No app do computador, toque em **Salvar o diagnóstico** e guarde o
arquivo. Ele traz o registro do app do computador e do celular (o que o
app fez e os erros), sem fotos, vídeos nem senhas. Antes de mandar para
alguém, abra e confira se está tudo bem compartilhar.
