"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseDevices } = require("../src/adb.cjs");
const { authString, phoneSourceSettings } = require("../src/obs.cjs");
const onedrive = require("../src/onedrive.cjs");
const { Maquina, lerWindows, lerMac, lerLinux, usoCpu } = require("../src/maquina.cjs");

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

/** Um celular de mentira com a galeria dada. */
function fakePhone(items) {
  return {
    gallery: async () => items,
    downloadItem: async (item, dest, onBytes) => {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const tmp = dest + ".parcial";
      const data = Buffer.alloc(item.realBytes ?? item.bytes, 7);
      fs.writeFileSync(tmp, data); onBytes(data.length);
      return { tmp, bytes: data.length };
    },
  };
}

const DIA = new Date(2026, 11, 7, 15, 30).getTime();
const pasta = (root) => path.join(root, "2026", "2026-12-07 Broadcaster");

test("copia a galeria para Mídia/AAAA/AAAA-MM-DD Broadcaster e não copia de novo", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  const items = [
    { id: 1, kind: "video", name: "Broadcaster 2026-12-07 15.30.00.mp4", bytes: 1000, dateMs: DIA },
    { id: 2, kind: "foto", name: "Broadcaster 2026-12-07 15.40.00.jpg", bytes: 300, dateMs: DIA },
  ];
  const done = new Set();
  const r = await onedrive.sync(fakePhone(items), root, { done });
  assert.equal(r.copiados, 2);
  assert.equal(fs.statSync(path.join(pasta(root), items[0].name)).size, 1000);
  assert.equal(done.size, 2);
  // apagado no PC de propósito: não volta
  fs.rmSync(path.join(pasta(root), items[0].name));
  const r2 = await onedrive.sync(fakePhone(items), root, { done });
  assert.equal(r2.copiados, 0);
  assert.ok(!fs.existsSync(path.join(pasta(root), items[0].name)));
});

test("download incompleto não vira arquivo nem conta como copiado", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  const done = new Set();
  const items = [{ id: 3, kind: "video", name: "a.mp4", bytes: 1000, realBytes: 400, dateMs: DIA }];
  await assert.rejects(onedrive.sync(fakePhone(items), root, { done }), /chegaram 400 de 1000/);
  assert.equal(done.size, 0);
  assert.ok(!fs.existsSync(path.join(pasta(root), "a.mp4")));
  assert.ok(!fs.existsSync(path.join(pasta(root), "a.mp4.parcial")));
});

test("arquivo diferente no PC com o mesmo nome é preservado", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  fs.mkdirSync(pasta(root), { recursive: true });
  fs.writeFileSync(path.join(pasta(root), "a.mp4"), "do pc");
  await onedrive.sync(fakePhone([{ id: 4, kind: "video", name: "a.mp4", bytes: 20, dateMs: DIA }]), root);
  assert.equal(fs.readFileSync(path.join(pasta(root), "a.mp4"), "utf8"), "do pc");
  assert.equal(fs.statSync(path.join(pasta(root), "a (celular).mp4")).size, 20);
});

test("o mesmo arquivo já no PC só é dado como copiado", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "midia-"));
  fs.mkdirSync(pasta(root), { recursive: true });
  fs.writeFileSync(path.join(pasta(root), "b.mp4"), Buffer.alloc(50, 7));
  const done = new Set();
  const r = await onedrive.sync(fakePhone([{ id: 5, kind: "video", name: "b.mp4", bytes: 50, dateMs: DIA }]), root, { done });
  assert.equal(r.copiados, 0);
  assert.ok(done.has("video:5:50"));
});

/* ---------------- o app antigo (protocolo 1, outra chave) ---------------- */
const { Adb } = require("../src/adb.cjs");

function fakeAdb(files, { pullOk = true, installOut = "Success" } = {}) {
  const a = new Adb(os.tmpdir());
  a.state = Object.assign({}, a.state, { active: { serial: "R58TESTE" } });
  a.calls = [];
  a.run = async (args) => {
    a.calls.push(args);
    if (args[2] === "shell" && args[3] === "find") return files.map((f) => `/sdcard/Android/data/dev.neurodynamics.broadcaster/files/${f}\n`).join("");
    if (args[2] === "pull") {
      const dest = args[4];
      for (const f of pullOk ? files : files.slice(1)) { fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true }); fs.writeFileSync(path.join(dest, f), "x".repeat(10)); }
      return "pulled";
    }
    if (args[2] === "install") { const e = new Error("falhou"); e.stdout = installOut; throw e; }
    throw new Error("comando inesperado: " + args.join(" "));
  };
  return a;
}

test("copia tudo o que o app antigo guardava e confere a contagem", async () => {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), "nd-antigo-"));
  const a = fakeAdb(["Mídia/2026/2026-12-01 Evento/video.mp4", "Mídia/2026/2026-12-01 Evento/Termos/termo.pdf"]);
  const r = await a.pullOld(dest);
  assert.equal(r.files, 2);
  assert.equal(r.bytes, 20);
  // só lê e copia: nenhum comando de apagar ou desinstalar
  assert.ok(a.calls.every((c) => !c.includes("rm") && !c.includes("uninstall")));
});

test("avisa quando a cópia do app antigo chega incompleta", async () => {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), "nd-antigo-"));
  const a = fakeAdb(["a.mp4", "b.mp4"], { pullOk: false });
  await assert.rejects(a.pullOld(dest), /Chegaram 1 de 2/);
});

test("sem arquivos no app antigo não cria pasta", async () => {
  const a = fakeAdb([]);
  const r = await a.pullOld(path.join(os.tmpdir(), "nd-nao-existe-" + Date.now()));
  assert.equal(r.files, 0);
  assert.equal(r.dest, null);
});

test("chave diferente vira o erro com código, e nunca desinstala", async () => {
  const a = fakeAdb([], { installOut: "Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package signatures do not match]" });
  await assert.rejects(a.install("/tmp/x.apk"), (e) => e.code === "assinatura" && /Não desinstale/.test(e.message));
  assert.ok(a.calls.every((c) => !c.includes("uninstall")));
});

test("a bateria do computador, em cada sistema", () => {
  assert.deepEqual(lerWindows('{"EstimatedChargeRemaining":71,"BatteryStatus":1}'), { battery: 71, charging: false });
  assert.deepEqual(lerWindows('[{"EstimatedChargeRemaining":60,"BatteryStatus":2},{"EstimatedChargeRemaining":80,"BatteryStatus":2}]'), { battery: 70, charging: true });
  assert.equal(lerWindows(""), null, "computador sem bateria");
  assert.deepEqual(lerMac("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t87%; discharging; 4:12 remaining"), { battery: 87, charging: false });
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "nd-bat-"));
  assert.equal(lerLinux(d), null);
  fs.mkdirSync(path.join(d, "BAT0")); fs.writeFileSync(path.join(d, "BAT0", "capacity"), "42\n"); fs.writeFileSync(path.join(d, "BAT0", "status"), "Charging\n");
  assert.deepEqual(lerLinux(d), { battery: 42, charging: true });
});

test("o uso do processador sai da diferença entre duas leituras", () => {
  assert.equal(usoCpu({ livre: 100, total: 200 }, { livre: 125, total: 300 }), 0.75);
  assert.equal(usoCpu({ livre: 100, total: 200 }, { livre: 100, total: 200 }), 0);
});

test("a medida do computador traz memória e disco de verdade", async () => {
  let visto = null;
  const m = new Maquina({ pasta: () => os.tmpdir(), mudou: (v) => { visto = v; } });
  await m.liga(); m.desliga();
  assert.ok(visto.memTotal > visto.memUsed && visto.memUsed > 0);
  assert.ok(visto.diskTotal > 0 && visto.diskFree <= visto.diskTotal);
});
