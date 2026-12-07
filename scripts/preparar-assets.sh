#!/usr/bin/env bash
# Gera os assets do app a partir do repositório da marca (neurodynamics-dev/brand).
# Uso: scripts/preparar-assets.sh ../brand
# Precisa de: ffmpeg, ImageMagick (convert), node (para ler o banco de imagens), curl, python3.
# O resultado fica em android/app/src/main/assets e é versionado: o CI não precisa da marca.
set -euo pipefail
BRAND="${1:?caminho do repositório da marca}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
A="$ROOT/android/app/src/main/assets"
mkdir -p "$A/wallpapers" "$A/sting" "$A/logos" "$A/fotos" "$A/fonts" "$A/models"

echo "== Wallpapers de vidro (16:9 e 9:16, 1080p)"
for f in "$BRAND"/downloads/wallpapers/vidro/*-desktop.jpg; do
  slug="$(basename "$f" -desktop.jpg)"
  convert "$f" -resize 1920x1080^ -gravity center -extent 1920x1080 -strip -quality 84 "$A/wallpapers/$slug-16x9.jpg"
  cel="$BRAND/downloads/wallpapers/vidro/$slug-celular.jpg"
  [ -f "$cel" ] && convert "$cel" -resize 1080x1920^ -gravity center -extent 1080x1920 -strip -quality 84 "$A/wallpapers/$slug-9x16.jpg"
done
python3 - "$A/wallpapers" <<'PY'
import json, os, sys
d = sys.argv[1]
slugs = sorted({f.rsplit('-', 1)[0] for f in os.listdir(d) if f.endswith('.jpg')})
nome = lambda s: s.replace('-', ' ').capitalize()
json.dump([{"slug": s, "nome": nome(s)} for s in slugs], open(os.path.join(d, 'index.json'), 'w'), ensure_ascii=False, indent=1)
PY

echo "== Vinheta (sting) em 1080p30, sem áudio no vídeo; o áudio vai em PCM 48 kHz estéreo"
for tom in escuro claro; do
  for asp in 16x9 9x16; do
    src="$BRAND/assets/sting/NeuroDynamics-sting-$tom-$asp-4K.mp4"
    [ -f "$src" ] || src="$BRAND/assets/sting/NeuroDynamics-sting-$tom-$asp-8K.mp4"
    if [ "$asp" = 16x9 ]; then sz=1920:1080; else sz=1080:1920; fi
    ffmpeg -loglevel error -y -i "$src" -an -vf "scale=$sz:flags=lanczos,fps=30,format=yuv420p" \
      -c:v libx264 -profile:v high -preset slow -crf 22 -g 30 -movflags +faststart "$A/sting/$tom-$asp.mp4"
  done
  ffmpeg -loglevel error -y -i "$BRAND/assets/sting/NeuroDynamics-sting-$tom-16x9-4K.mp4" -vn -ac 2 -ar 48000 -f s16le "$A/sting/$tom.pcm"
done

echo "== Logos"
convert "$BRAND/assets/logo-imagotipo-white.png" -resize 1200x "$A/logos/imagotipo-branco.png"
convert "$BRAND/assets/logo-imagotipo-cortex-dark.png" -resize 1200x "$A/logos/imagotipo-cortex.png"
convert "$BRAND/assets/icon-colored-transparent.png" -resize 600x600 "$A/logos/simbolo.png"

echo "== Fotos do banco de imagens (tela de entrada)"
# As fotos aprovadas no SOMA; a lista é lida na hora (o banco muda).
IDS="VTZ4PVhLFFg UThaHAc8wh0 BuD00MfwvFY Im_cQ6hQo10 Kile7-U74s0"
(cd "$BRAND" && node scripts/fotos.mjs --json) > "$A/fotos/.banco.json"
python3 - "$A/fotos" $IDS <<'PY'
import json, os, re, subprocess, sys
d, ids = sys.argv[1], sys.argv[2:]
banco = json.load(open(os.path.join(d, '.banco.json')))['fotos']
creditos = []
for i in ids:
    f = next((x for x in banco if x.get('banco_id') == i and x.get('imagem')), None)
    if not f:
        print('  fora do banco agora:', i); continue
    url = re.sub(r'([?&])w=\d+', r'\1w=1600', f['imagem'])
    out = os.path.join(d, i + '.jpg')
    subprocess.run(['curl', '-sSfL', '-o', out, url], check=True)
    subprocess.run(['convert', out, '-resize', '1600x1600>', '-strip', '-quality', '82', out], check=True)
    creditos.append({k: f.get(k) for k in ('banco_id', 'descricao', 'autor', 'banco', 'licenca', 'pagina', 'familia')} | {'arquivo': i + '.jpg'})
json.dump(creditos, open(os.path.join(d, 'creditos.json'), 'w'), ensure_ascii=False, indent=1)
os.remove(os.path.join(d, '.banco.json'))
PY

echo "== Fontes (Archivo e Instrument Sans, OFL)"
curl -sSfL -o "$A/fonts/Archivo.ttf" "https://raw.githubusercontent.com/google/fonts/main/ofl/archivo/Archivo%5Bwdth,wght%5D.ttf"
curl -sSfL -o "$A/fonts/InstrumentSans.ttf" "https://raw.githubusercontent.com/google/fonts/main/ofl/instrumentsans/InstrumentSans%5Bwdth,wght%5D.ttf"
mkdir -p "$ROOT/android/app/src/main/res/font"
cp "$A/fonts/Archivo.ttf" "$ROOT/android/app/src/main/res/font/archivo.ttf"
cp "$A/fonts/InstrumentSans.ttf" "$ROOT/android/app/src/main/res/font/instrument_sans.ttf"

echo "== Modelo de detecção de pessoas (MediaPipe, EfficientDet-Lite0 int8)"
curl -sSfL -o "$A/models/efficientdet_lite0.tflite" \
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/efficientdet_lite0.tflite"

du -sh "$A"/*
