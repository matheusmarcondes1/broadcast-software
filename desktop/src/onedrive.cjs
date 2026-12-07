// Leva as gravações e os termos do celular para a pasta Mídia do OneDrive,
// no mesmo caminho do NRO Docs (Mídia/AAAA/AAAA-MM-DD Nome/...). Nunca apaga
// nada no celular e nunca sobrescreve um arquivo diferente no computador.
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

/**
 * Copia o que falta. [phone] é um Phone; [log] recebe mensagens; [progress]
 * recebe {feitos, total, bytes, arquivo}. Verifica o tamanho de cada arquivo
 * antes de marcar no celular como copiado.
 */
async function sync(phone, mediaRoot, { log = () => {}, progress = () => {}, shouldStop = () => false } = {}) {
  if (!mediaRoot || !fs.existsSync(mediaRoot)) throw new Error("Escolha a pasta Mídia do OneDrive");
  const pastas = await phone.pastas();
  const plano = [];
  for (const p of pastas) {
    const files = await phone.arquivos(p.caminho);
    for (const f of files) {
      const dest = destFor(mediaRoot, f.caminho);
      const exists = fs.existsSync(dest);
      const size = exists ? fs.statSync(dest).size : -1;
      if (f.nome === "pasta.json") { if (size !== f.bytes || !f.sincronizado) plano.push({ p, f, dest, overwrite: true }); continue; }
      if (exists && size === f.bytes) { if (!f.sincronizado) plano.push({ p, f, dest, markOnly: true }); continue; }
      // já copiado uma vez: se sumiu do PC, foi alguém que moveu ou apagou de propósito
      if (f.sincronizado) continue;
      plano.push({ p, f, dest: exists ? freeName(dest) : dest });
    }
  }
  const total = plano.filter((x) => !x.markOnly).reduce((s, x) => s + x.f.bytes, 0);
  let bytes = 0, feitos = 0, copiados = 0;
  const marcar = new Map();
  for (const item of plano) {
    if (shouldStop()) { log("Parado a pedido"); break; }
    const { p, f, dest } = item;
    if (!item.markOnly) {
      progress({ feitos, total: plano.length, bytes, totalBytes: total, arquivo: f.nome });
      const { tmp, bytes: n } = await phone.download(f.caminho, dest, (k) => { bytes += k; progress({ feitos, total: plano.length, bytes, totalBytes: total, arquivo: f.nome }); });
      const got = fs.statSync(tmp).size;
      if (got !== f.bytes || n !== f.bytes) { fs.rmSync(tmp, { force: true }); throw new Error(`${f.nome}: chegaram ${got} de ${f.bytes} bytes; tente de novo`); }
      if (item.overwrite && fs.existsSync(dest)) fs.rmSync(dest);
      fs.renameSync(tmp, dest);
      copiados++;
      log(`Copiado: ${path.relative(mediaRoot, dest)}`);
    }
    if (!marcar.has(p.caminho)) marcar.set(p.caminho, []);
    marcar.get(p.caminho).push(f.nome);
    feitos++;
  }
  for (const [caminho, nomes] of marcar) await phone.marcar(caminho, nomes, "onedrive");
  progress({ feitos, total: plano.length, bytes, totalBytes: total, arquivo: null });
  return { copiados, marcados: feitos, pendentes: plano.length - feitos };
}

module.exports = { sync, oneDriveRoots, guessMediaRoot, destFor, freeName };
