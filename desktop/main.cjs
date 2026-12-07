// NeuroDynamics Broadcaster — Desktop (Windows).
// Liga o celular pelo cabo (adb) ou pela rede, configura o OBS, cuida do Lark
// no PC e leva as gravações para a pasta Mídia do OneDrive.
"use strict";
const { app, BrowserWindow, ipcMain, dialog, session, shell, Menu } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { Adb } = require("./src/adb.cjs");
const { Discovery } = require("./src/discovery.cjs");
const { Phone } = require("./src/phone.cjs");
const { Obs } = require("./src/obs.cjs");
const onedrive = require("./src/onedrive.cjs");

const LARK_VENDOR = 0x3547;
let win = null;

/* ---------------- configuração ---------------- */
const cfgFile = () => path.join(app.getPath("userData"), "config.json");
const defaults = { obs: { host: "127.0.0.1", port: 4455, password: "" }, mediaRoot: null, autoSync: true, larkOnPc: false, larkDelayMs: 400, network: null, autoObs: true };
let cfg = defaults;
function loadCfg() { try { cfg = Object.assign({}, defaults, JSON.parse(fs.readFileSync(cfgFile(), "utf8"))); } catch { cfg = Object.assign({}, defaults); } if (!cfg.mediaRoot) cfg.mediaRoot = onedrive.guessMediaRoot(); }
function saveCfg() { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(cfg, null, 2)); }

/* ---------------- estado ---------------- */
const S = {
  adb: { available: false, devices: [], active: null, error: null },
  discovered: [],
  link: null,          // { mode: "usb" | "rede", base, name, version }
  phoneState: null,    // o EngineState do celular (resumido)
  phoneError: null,
  appVersion: null,
  apk: null,           // o APK que veio no instalador
  obs: { connected: false, error: null, status: null, setup: null },
  sync: { running: false, progress: null, last: null, error: null },
};
const logs = [];
function log(msg, kind = "info") {
  const l = { t: Date.now(), msg, kind };
  logs.push(l); if (logs.length > 500) logs.shift();
  win && win.webContents.send("log", l);
}
let pushTimer = null;
function push() {
  if (pushTimer) return;
  pushTimer = setTimeout(() => { pushTimer = null; win && win.webContents.send("state", view()); }, 50);
}
function view() { return Object.assign({}, S, { cfg: Object.assign({}, cfg, { obs: Object.assign({}, cfg.obs, { password: cfg.obs.password ? "••••" : "" }) }), logs: logs.slice(-200) }); }

/* ---------------- celular ---------------- */
let phone = null;
const adb = new Adb(process.resourcesPath);
const disco = new Discovery();

function usePhone(link, token) {
  S.link = link;
  phone = link ? new Phone(link.base, token) : null;
  S.phoneState = null; S.phoneError = null;
  push();
}

adb.on("change", (st) => {
  S.adb = st;
  if (!st.active && S.link && S.link.mode === "usb") { usePhone(null); log("Celular desconectado do cabo"); tryNetwork(); }
  push();
});
adb.on("forwarded", async (d) => {
  log(`Celular no cabo: ${d.model || d.serial}; portas 8080 e 8554 encaminhadas`);
  usePhone({ mode: "usb", base: "http://127.0.0.1:8080", name: d.model || d.serial });
  try { S.appVersion = await adb.appVersion(); } catch { S.appVersion = null; }
  push();
});
disco.on("change", (list) => { S.discovered = list; push(); tryNetwork(); });
disco.on("error", (e) => log("Descoberta na rede: " + e.message, "aviso"));

function tryNetwork() {
  if (S.link && S.link.mode === "usb") return;
  if (!cfg.network) return;
  const d = S.discovered.find((x) => x.ip === cfg.network.ip);
  const ip = d ? d.ip : cfg.network.ip;
  if (S.link && S.link.base === `http://${ip}:8080`) return;
  usePhone({ mode: "rede", base: `http://${ip}:8080`, name: d ? d.name : ip }, cfg.network.token);
}

async function pollPhone() {
  if (phone) {
    try {
      const st = await phone.state();
      const wasNull = !S.phoneState;
      S.phoneState = {
        name: st.settings.deviceName, version: st.device.version, battery: st.device.battery, charging: st.device.charging,
        temperature: st.device.temperature, ip: st.device.ip, record: st.record, live: st.live, rtspClients: st.rtspClients,
        cover: st.cover, pin: st.settings.pin, youtubeKey: st.settings.stream.youtubeKey, larkProfile: st.settings.audio.lark,
        larkOnPhone: st.lark.connected, pasta: st.pasta, freeBytes: st.device.freeBytes, scene: st.director.activeScene,
        format: st.settings.video.format, camera: { width: st.camera.width, height: st.camera.height, fps: st.camera.fps, error: st.camera.error },
      };
      S.phoneError = null;
      if (wasNull) { log(`Broadcaster ${st.device.version} respondeu (${S.link.mode === "usb" ? "cabo" : "rede"})`); if (cfg.autoObs && obs.connected) setupObs().catch(() => {}); }
    } catch (e) {
      S.phoneState = null;
      S.phoneError = e.code === "pin" ? "pin" : S.link && S.link.mode === "usb" ? "O app Broadcaster não está aberto no celular" : e.message;
    }
    push();
  }
  setTimeout(pollPhone, 2000);
}

/* ---------------- OBS ---------------- */
const obs = new Obs();
obs.onClose = () => { S.obs = Object.assign({}, S.obs, { connected: false, status: null }); push(); };

let obsConnecting = false;
async function connectObs() {
  if (obsConnecting) return;
  obsConnecting = true;
  try {
    await obs.connect(cfg.obs);
    S.obs = Object.assign({}, S.obs, { connected: true, error: null });
    log("OBS conectado");
    if (cfg.autoObs && S.phoneState) await setupObs().catch(() => {});
  } catch (e) {
    S.obs = Object.assign({}, S.obs, { connected: false, error: e.message });
  } finally { obsConnecting = false; }
  push();
}

function rtspUrl() {
  if (S.link && S.link.mode === "usb") return "rtsp://127.0.0.1:8554/";
  const ip = (S.phoneState && S.phoneState.ip) || (cfg.network && cfg.network.ip);
  return ip ? `rtsp://${ip}:8554/` : null;
}

async function setupObs() {
  const url = rtspUrl();
  if (!url) throw new Error("Conecte o celular antes");
  try {
    const done = await obs.setup({ rtspUrl: url, larkOnPc: cfg.larkOnPc, larkDelayMs: cfg.larkDelayMs });
    S.obs = Object.assign({}, S.obs, { setup: done, error: null });
    log("OBS configurado: " + done.join("; "), "ok");
  } catch (e) {
    S.obs = Object.assign({}, S.obs, { error: e.message });
    log("OBS: " + e.message, "erro");
    throw e;
  } finally { push(); }
}

async function pollObs() {
  if (obs.connected) { try { S.obs = Object.assign({}, S.obs, { status: await obs.status() }); push(); } catch { /* fechou */ } }
  else if (!S.obs.error || Date.now() % 15000 < 3000) connectObs();
  setTimeout(pollObs, 3000);
}

/* ---------------- OneDrive ---------------- */
let stopSync = false;
async function runSync() {
  if (S.sync.running) return;
  if (!phone || !S.phoneState) throw new Error("Celular desconectado");
  if (S.link.mode === "rede" && (S.phoneState.record.active || S.phoneState.live.state === "ao_vivo")) throw new Error("Pela rede, a cópia espera acabar a gravação e a transmissão");
  stopSync = false;
  S.sync = { running: true, progress: null, last: S.sync.last, error: null }; push();
  try {
    const r = await onedrive.sync(phone, cfg.mediaRoot, {
      log: (m) => log(m),
      progress: (p) => { S.sync.progress = p; push(); },
      shouldStop: () => stopSync,
    });
    S.sync.last = { at: Date.now(), ...r };
    if (r.copiados) log(`OneDrive: ${r.copiados} arquivo(s) copiado(s)`, "ok");
  } catch (e) {
    S.sync.error = e.message; log("OneDrive: " + e.message, "erro");
  } finally { S.sync.running = false; push(); }
}
async function autoSync() {
  try {
    if (cfg.autoSync && phone && S.phoneState && cfg.mediaRoot && !S.sync.running) {
      const p = S.phoneState.pasta;
      const pending = !p || p.sincronizados < p.arquivos;
      if (pending && !(S.link.mode === "rede" && (S.phoneState.record.active || S.phoneState.live.state === "ao_vivo"))) await runSync();
    }
  } catch { /* o erro já foi para o registro */ }
  setTimeout(autoSync, 60000);
}

/* ---------------- comandos da janela ---------------- */
const calls = {
  async "obs.config"({ host, port, password }) {
    cfg.obs = { host: host || "127.0.0.1", port: +port || 4455, password: password === "••••" ? cfg.obs.password : (password || "") };
    saveCfg(); await connectObs();
  },
  "obs.setup": () => setupObs(),
  "obs.virtualcam": ({ on }) => obs.call(on ? "StartVirtualCam" : "StopVirtualCam"),
  "obs.record": ({ on }) => obs.call(on ? "StartRecord" : "StopRecord"),
  async "obs.stream"({ on }) {
    if (on) {
      const key = S.phoneState && S.phoneState.youtubeKey;
      if (key) await obs.setYoutubeKey(key);
      return obs.call("StartStream");
    }
    return obs.call("StopStream");
  },
  "obs.open": () => shell.openExternal("https://obsproject.com/download"),
  async "cfg.set"(p) {
    for (const k of ["autoSync", "larkOnPc", "larkDelayMs", "autoObs"]) if (k in p) cfg[k] = p[k];
    saveCfg(); push();
    if (("larkOnPc" in p || "larkDelayMs" in p) && obs.connected && S.phoneState) await setupObs().catch(() => {});
  },
  async "media.pick"() {
    const r = await dialog.showOpenDialog(win, { title: "A pasta Mídia do OneDrive (a do NRO Docs)", properties: ["openDirectory"], defaultPath: cfg.mediaRoot || onedrive.oneDriveRoots()[0] });
    if (!r.canceled && r.filePaths[0]) { cfg.mediaRoot = r.filePaths[0]; saveCfg(); push(); }
  },
  "media.open": () => cfg.mediaRoot && shell.openPath(cfg.mediaRoot),
  "sync.now": () => runSync(),
  "sync.stop": () => { stopSync = true; },
  async "net.connect"({ ip, pin }) {
    const p = new Phone(`http://${ip}:8080`);
    const token = await p.login(pin);
    cfg.network = { ip, token }; saveCfg();
    usePhone({ mode: "rede", base: `http://${ip}:8080`, name: ip }, token);
    log("Conectado pela rede a " + ip);
  },
  "net.forget": () => { cfg.network = null; saveCfg(); if (S.link && S.link.mode === "rede") usePhone(null); },
  async "apk.install"() {
    if (!S.apk) throw new Error("Este instalador não trouxe o APK");
    log("Instalando o Broadcaster no celular… confirme na tela do celular se ele pedir");
    const out = await adb.install(S.apk.path);
    log("Instalado: " + out, "ok");
    S.appVersion = await adb.appVersion().catch(() => null);
    await adb.launch().catch(() => {});
    push();
  },
  "apk.launch": () => adb.launch(),
  async "diag.save"() {
    const r = await dialog.showSaveDialog(win, { title: "Salvar o diagnóstico", defaultPath: `broadcaster-diagnostico-${new Date().toISOString().slice(0, 10)}.txt` });
    if (r.canceled) return;
    const parts = ["# Desktop", JSON.stringify(Object.assign({}, view(), { logs: undefined }), null, 2), "", "# Registro do desktop", logs.map((l) => new Date(l.t).toISOString() + " " + l.msg).join("\n")];
    if (phone) {
      for (const [t, p] of [["Registro do celular", "/api/logs"], ["OM7", "/api/om7.txt"]]) {
        try { parts.push("", "# " + t, await (await phone.get(p)).text()); } catch (e) { parts.push("", "# " + t, "indisponível: " + e.message); }
      }
    }
    if (S.adb.active) { try { parts.push("", "# logcat", await adb.logcat()); } catch { /* sem adb */ } }
    fs.writeFileSync(r.filePath, parts.join("\n"));
    log("Diagnóstico salvo em " + r.filePath, "ok");
  },
  "controller.url": () => {
    if (!S.link) return null;
    return S.link.mode === "usb" ? S.link.base + "/" : S.link.base + "/?pin=" + encodeURIComponent((S.phoneState && S.phoneState.pin) || "");
  },
};

/* ---------------- janela ---------------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 640, backgroundColor: "#0B1210", title: "NeuroDynamics Broadcaster",
    icon: path.join(__dirname, "branding", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
}

app.whenReady().then(() => {
  loadCfg();
  const apkDir = path.join(process.resourcesPath || "", "apk");
  try {
    const f = fs.readdirSync(apkDir).find((x) => x.endsWith(".apk"));
    if (f) S.apk = { path: path.join(apkDir, f), name: f };
  } catch { /* sem APK */ }
  // o receptor do Lark (WebHID): só o fabricante dele é liberado
  session.defaultSession.on("select-hid-device", (event, details, callback) => {
    event.preventDefault();
    const d = details.deviceList.find((x) => x.vendorId === LARK_VENDOR);
    callback(d && d.deviceId);
  });
  session.defaultSession.setDevicePermissionHandler((d) => d.deviceType === "hid" && d.device.vendorId === LARK_VENDOR);
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === "hid" || permission === "media");
  ipcMain.handle("state", () => view());
  ipcMain.handle("call", async (_e, name, args) => {
    const f = calls[name];
    if (!f) throw new Error("Comando desconhecido: " + name);
    try { return await f(args || {}); } catch (e) { log(e.message, "erro"); throw e; }
  });
  createWindow();
  adb.start();
  disco.start();
  pollPhone();
  pollObs();
  setTimeout(autoSync, 15000);
  tryNetwork();
});

app.on("window-all-closed", () => { adb.stop(); disco.stop(); obs.close(); app.quit(); });
