# Vitrine do Broadcast

As telas de verdade (`src/`) rodando no navegador, sem celular: a moldura traz o celular de mentira (`mock/celular.mjs`), desenha a câmera e entrega estado, imagem e níveis para as telas, que ficam em quadros separados. O estúdio e o controle mexem no mesmo celular.

```bash
node vitrine/montar.mjs
```

Sai em `vitrine/dist/`: páginas soltas, que abrem em qualquer servidor de arquivos. Não entra no APK nem no app do computador.
