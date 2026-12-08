// Leva as gravações e as fotos do celular (a galeria) para a pasta Mídia do
// OneDrive (Mídia/AAAA/AAAA-MM-DD Broadcaster/...). Nunca apaga nada no
// celular e nunca sobrescreve um arquivo diferente no computador.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

/** As pastas do OneDrive deste computador (a da empresa primeiro). */
function oneDriveRoots(env = process.env) {
  const c = [env.OneDriveCommercial, env.OneDrive, env.OneDriveConsumer, path.join(os.homedir(), "OneDrive")].filter(Boolean);
  return [...new Set(c)].filter((p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } });
}

/** Um palpite para a pasta Mídia: a primeira "Mídia" que existir no OneDrive (ou numa biblioteca sincronizada ao lado). */
function guessMediaRoot(env = process.env) {
  for (const r of oneDriveRoots(env)) {
    const tries = [path.join(r, "Mídia"), path.join(r, "Midia")];
    // bibliotecas do SharePoint sincronizadas ficam ao lado: "NeuroDynamics - Documentos"
    const parent = path.dirname(r);
    try {
      for (const d of fs.readdirSync(parent)) if (/ - /.test(d)) tries.push(path.join(parent, d, "Mídia"));
    } catch { /* sem acesso */ }
    const hit = tries.find((p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } });
    if (hit) return hit;
  }
  return null;
}

/** O caminho de destino de um arquivo do celular ("2026/2026-12-07 Nome/arquivo.mp4"), sem sair da pasta Mídia. */
function destFor(mediaRoot, caminho) {
  const parts = caminho.split("/").filter((p) => p && p !== "." && p !== "..");
  const d = path.join(mediaRoot, ...parts);
  if (!path.resolve(d).startsWith(path.resolve(mediaRoot) + path.sep)) throw new Error("Caminho fora da pasta Mídia: " + caminho);
  return d;
}

/** "nome.mp4" → "nome (celular 2).mp4" livre. */
function freeName(dest) {
  const ext = path.extname(dest), base = dest.slice(0, dest.length - ext.length);
  for (let i = 1; i < 100; i++) {
    const c = `${base} (celular${i > 1 ? " " + i : ""})${ext}`;
    if (!fs.existsSync(c)) return c;
  }
  throw new Error("Nomes demais para " + dest);
}

/** A pasta de um item da galeria: "AAAA/AAAA-MM-DD Broadcaster", pela data da gravação. */
function folderFor(item) {
  const d = new Date(item.dateMs || Date.now());
  const p = (n) => String(n).padStart(2, "0");
  const y = d.getFullYear();
  return `${y}/${y}-${p(d.getMonth() + 1)}-${p(d.getDate())} Broadcaster`;
}

/** A chave de um item já copiado (o mesmo arquivo do celular nunca volta). */
const keyOf = (item) => `${item.kind}:${item.id}:${item.bytes}`;

/**
 * Copia o que falta das gravações e fotos do celular (a galeria) para a pasta
 * Mídia. [done] guarda o que já foi copiado neste computador (um Set): se a
 * pessoa mover ou apagar o arquivo no PC, ele não volta. Confere o tamanho
 * de cada arquivo antes de dar como copiado. [progress] recebe
 * {feitos, total, bytes, totalBytes, arquivo}.
 */
async function sync(phone, mediaRoot, { done = new Set(), log = () => {}, progress = () => {}, shouldStop = () => false, onDone = () => {} } = {}) {
  if (!mediaRoot || !fs.existsSync(mediaRoot)) throw new Error("Escolha a pasta Mídia do OneDrive");
  const items = await phone.gallery();
  const plano = [];
  for (const item of items) {
    const key = keyOf(item);
    if (done.has(key)) continue;
    const dest = destFor(mediaRoot, `${folderFor(item)}/${item.name}`);
    const exists = fs.existsSync(dest);
    if (exists && fs.statSync(dest).size === item.bytes) { done.add(key); onDone(key); continue; }
    plano.push({ item, key, dest: exists ? freeName(dest) : dest });
  }
  const total = plano.reduce((s, x) => s + x.item.bytes, 0);
  let bytes = 0, feitos = 0, copiados = 0;
  for (const { item, key, dest } of plano) {
    if (shouldStop()) { log("Parado a pedido"); break; }
    progress({ feitos, total: plano.length, bytes, totalBytes: total, arquivo: item.name });
    const { tmp, bytes: n } = await phone.downloadItem(item, dest, (k) => { bytes += k; progress({ feitos, total: plano.length, bytes, totalBytes: total, arquivo: item.name }); });
    const got = fs.statSync(tmp).size;
    if (got !== item.bytes || n !== item.bytes) { fs.rmSync(tmp, { force: true }); throw new Error(`${item.name}: chegaram ${got} de ${item.bytes} bytes; tente de novo`); }
    fs.renameSync(tmp, dest);
    done.add(key); onDone(key);
    copiados++; feitos++;
    log(`Copiado: ${path.relative(mediaRoot, dest)}`);
  }
  progress({ feitos, total: plano.length, bytes, totalBytes: total, arquivo: null });
  return { copiados, pendentes: plano.length - feitos };
}

module.exports = { sync, oneDriveRoots, guessMediaRoot, destFor, freeName, folderFor, keyOf };
