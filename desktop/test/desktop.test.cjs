"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseDevices } = require("../src/adb.cjs");
const { authString, phoneSourceSettings } = require("../src/obs.cjs");
const onedrive = require("../src/onedrive.cjs");

test("lê a lista do adb devices -l", () => {
  const out = "List of devices attached\nR58M12ABCDE            device usb:1-1 product:d2sxx model:SM_N975F device:d2s transport_id:3\n192.168.0.23:5555      unauthorized transport_id:4\n\n";
  const d = parseDevices(out);
  assert.equal(d.length, 2);
  assert.deepEqual([d[0].serial, d[0].state, d[0].model, d[0].usb], ["R58M12ABCDE", "device", "SM N975F", true]);
  assert.equal(d[1].state, "unauthorized");
  assert.equal(d[1].usb, false);
});

test("senha do obs-websocket 5 bate com o exemplo do protocolo", () => {
  assert.equal(
    authString("supersecretpassword", "lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=", "+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY="),
    "1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=",
  );
});

test("a fonte do OBS puxa o RTSP por TCP e não fecha quando escondida", () => {
  const s = phoneSourceSettings("rtsp://127.0.0.1:8554/");
  assert.equal(s.input, "rtsp://127.0.0.1:8554/");
  assert.equal(s.is_local_file, false);
  assert.match(s.ffmpeg_options, /rtsp_transport=tcp/);
  assert.equal(s.close_when_inactive, false);
});

test("o destino fica dentro da pasta Mídia", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  assert.equal(onedrive.destFor(root, "2026/2026-12-07 Oficina/a.mp4"), path.join(root, "2026", "2026-12-07 Oficina", "a.mp4"));
  // ".." é descartado, nunca sobe
  assert.equal(onedrive.destFor(root, "../../x/a.mp4"), path.join(root, "x", "a.mp4"));
});

test("nome livre quando já existe um arquivo diferente", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  const f = path.join(root, "v.mp4");
  fs.writeFileSync(f, "x");
  assert.equal(onedrive.freeName(f), path.join(root, "v (celular).mp4"));
  fs.writeFileSync(path.join(root, "v (celular).mp4"), "y");
  assert.equal(onedrive.freeName(f), path.join(root, "v (celular 2).mp4"));
});

/** Um celular de mentira com uma pasta e três arquivos. */
function fakePhone(files) {
  const marcados = [];
  return {
    marcados,
    pastas: async () => [{ caminho: "2026/2026-12-07 Oficina" }],
    arquivos: async () => files.map((f) => Object.assign({ caminho: "2026/2026-12-07 Oficina/" + f.nome }, f)),
    marcar: async (caminho, nomes) => { marcados.push(...nomes); },
    download: async (caminho, dest, onBytes) => {
      const f = files.find((x) => caminho.endsWith("/" + x.nome));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const tmp = dest + ".parcial";
      const data = Buffer.alloc(f.realBytes ?? f.bytes, 7);
      fs.writeFileSync(tmp, data); onBytes(data.length);
      return { tmp, bytes: data.length };
    },
  };
}

test("copia o que falta, confere o tamanho e marca no celular", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  const files = [
    { nome: "2026-12-07 Oficina 001.mp4", bytes: 1000, sincronizado: false },
    { nome: "Termos/Termo de imagem Ana 2026-12-07.pdf", bytes: 300, sincronizado: false },
    { nome: "pasta.json", bytes: 50, sincronizado: false },
    { nome: "velho.mp4", bytes: 10, sincronizado: true },
  ];
  const ph = fakePhone(files);
  const r = await onedrive.sync(ph, root);
  assert.equal(r.copiados, 3);
  assert.equal(fs.statSync(path.join(root, "2026", "2026-12-07 Oficina", "2026-12-07 Oficina 001.mp4")).size, 1000);
  assert.ok(fs.existsSync(path.join(root, "2026", "2026-12-07 Oficina", "Termos", "Termo de imagem Ana 2026-12-07.pdf")));
  assert.ok(!fs.existsSync(path.join(root, "2026", "2026-12-07 Oficina", "velho.mp4")), "já sincronizado não volta");
  assert.deepEqual(ph.marcados.sort(), files.slice(0, 3).map((f) => f.nome).sort());
  // de novo: nada a copiar
  files.forEach((f) => (f.sincronizado = true));
  const r2 = await onedrive.sync(fakePhone(files), root);
  assert.equal(r2.copiados, 0);
});

test("download incompleto não vira arquivo nem marca", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  const ph = fakePhone([{ nome: "a.mp4", bytes: 1000, realBytes: 400, sincronizado: false }]);
  await assert.rejects(onedrive.sync(ph, root), /chegaram 400 de 1000/);
  assert.equal(ph.marcados.length, 0);
  assert.ok(!fs.existsSync(path.join(root, "2026", "2026-12-07 Oficina", "a.mp4")));
  assert.ok(!fs.existsSync(path.join(root, "2026", "2026-12-07 Oficina", "a.mp4.parcial")));
});

test("arquivo diferente no PC com o mesmo nome é preservado", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  const d = path.join(root, "2026", "2026-12-07 Oficina");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "a.mp4"), "do pc");
  await onedrive.sync(fakePhone([{ nome: "a.mp4", bytes: 20, sincronizado: false }]), root);
  assert.equal(fs.readFileSync(path.join(d, "a.mp4"), "utf8"), "do pc");
  assert.equal(fs.statSync(path.join(d, "a (celular).mp4")).size, 20);
});
