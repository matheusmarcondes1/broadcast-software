// NeuroDynamics Broadcaster — Desktop (Windows).
// Liga o celular pelo cabo (adb) ou pela rede e abre o estúdio que o próprio
// celular serve; cuida do OBS, do Lark no PC e leva as gravações para a
// pasta Mídia do OneDrive.
"use strict";
const { app, BrowserWindow, ipcMain, dialog, session, shell, Menu } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const { Adb } = require("./src/adb.cjs");
const { Discovery } = require("./src/discovery.cjs");
const { Phone } = require("./src/phone.cjs");
const { Obs } = require("./src/obs.cjs");
const onedrive = require("./src/onedrive.cjs");

const LARK_VENDOR = 0x3547;
const RENDERER_DIR = path.join(__dirname, "renderer");
const LOCAL_PAGE = path.join(RENDERER_DIR, "computador.html");
/** Quanto tempo o estúdio espera o celular voltar antes de trocar pela página de conexão. */
const LOST_MS = 20000;
let win = null;

/* ---------------- configuração ---------------- */
const userFile = (n) => path.join(app.getPath("userData"), n);
const defaults = { obs: { host: "127.0.0.1", port: 4455, password: "" }, mediaRoot: null, autoSync: true, larkOnPc: false, larkDelayMs: 400, network: null, autoObs: true };
let cfg = defaults;
function loadCfg() { try { cfg = Object.assign({}, defaults, JSON.parse(fs.readFileSync(userFile("config.json"), "utf8"))); } catch { cfg = Object.assign({}, defaults); } if (!cfg.mediaRoot) cfg.mediaRoot = onedrive.guessMediaRoot(); }
function saveCfg() { fs.mkdirSync(path.dirname(userFile("config.json")), { recursive: true }); fs.writeFileSync(userFile("config.json"), JSON.stringify(cfg, null, 2)); }

/** O que já foi copiado para este computador: se a pessoa apagar ou mover no PC, não volta. */
let copied = new Set();
function loadCopied() { try { copied = new Set(JSON.parse(fs.readFileSync(userFile("copiados.json"), "utf8"))); } catch { copied = new Set(); } }
let copiedTimer = null;
function saveCopied() {
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => { try { fs.writeFileSync(userFile("copiados.json"), JSON.stringify([...copied])); } catch (e) { log("Não deu para guardar a lista de copiados: " + e.message, "aviso"); } }, 500);
}

/* ---------------- estado ---------------- */
const S = {
  adb: { available: false, devices: [], active: null, error: null },
  discovered: [],
  link: null,          // { mode: "usb" | "rede", base, name }
  phone: null,         // o resumo do estado do celular
  phoneError: null,    // "pin" | texto
  appVersion: null,    // a versão do app instalado no celular (pelo cabo)
  apk: null,           // o APK que veio no instalador
  obs: { connected: false, error: null, status: null, setup: null },
  sync: { running: false, progress: null, last: null, error: null },
  view: "local",       // "local" (esta página) | "estudio" (a do celular)
  // a versão antiga do app (protocolo 1, outra chave): o que ela guardava é copiado antes de desinstalar
  antigo: { conflito: false, copiando: false, copia: null, erro: null },
};
const logs = [];
function log(msg, kind = "info") {
  const l = { t: Date.now(), msg, kind };
  logs.push(l); if (logs.length > 500) logs.shift();
  send("log", l);
}
function send(ch, v) { if (win && !win.isDestroyed()) win.webContents.send(ch, v); }
let pushTimer = null;
function push() {
  if (pushTimer) return;
  pushTimer = setTimeout(() => { pushTimer = null; send("state", view()); }, 50);
}
/** O que a janela vê: sem a senha do OBS e sem o token da rede. */
function view() {
  return Object.assign({}, S, {
    cfg: Object.assign({}, cfg, { obs: Object.assign({}, cfg.obs, { password: cfg.obs.password ? "••••" : "" }), network: cfg.network ? { ip: cfg.network.ip } : null }),
    link: S.link && { mode: S.link.mode, base: S.link.base, name: S.link.name },
    logs: logs.slice(-200),
    version: app.getVersion(),
  });
}

/* ---------------- a janela: esta página ou o estúdio do celular ---------------- */
let stayLocal = false;     // a pessoa voltou para a conexão: o estúdio não abre sozinho
let lostSince = null;

const phoneOrigin = () => (S.link ? new URL(S.link.base).origin : null);

function isLocalUrl(u) {
  if (!u || !u.startsWith("file:")) return false;
  try {
    const p = path.resolve(fileURLToPath(u.split("#")[0]));
    const rel = path.relative(RENDERER_DIR, p);
    return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
  } catch { return false; }
}
function isPhoneUrl(u) {
  const o = phoneOrigin();
  try { return !!o && new URL(u).origin === o; } catch { return false; }
}

function openLocal(stay = false) {
  if (stay) stayLocal = true;
  S.view = "local"; lostSince = null;
  if (win) win.loadFile(LOCAL_PAGE).catch(() => {});
  push();
}
function openStudio() {
  if (!S.link || !win) return;
  stayLocal = false; lostSince = null;
  S.view = "estudio";
  const token = S.link.mode === "rede" && S.link.token ? "#token=" + encodeURIComponent(S.link.token) : "";
  win.loadURL(`${S.link.base}/estudio${token}`).catch(() => {});
  push();
}

/* ---------------- celular ---------------- */
let phone = null;
const adb = new Adb(process.resourcesPath);
const disco = new Discovery();

function usePhone(link) {
  const changed = (S.link && S.link.base) !== (link && link.base);
  S.link = link ? { mode: link.mode, base: link.base, name: link.name, token: link.token || null } : null;
  phone = link ? new Phone(link.base, link.token || null) : null;
  S.phone = null; S.phoneError = null;
  if (changed) { stayLocal = false; if (S.view === "estudio") openLocal(); }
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
  if (process.env.BROADCASTER_PHONE) {
    // desenvolvimento: um celular (ou o simulador do web/mock) num endereço fixo
    if (!S.link) usePhone({ mode: "rede", base: process.env.BROADCASTER_PHONE, name: "Simulador", token: process.env.BROADCASTER_TOKEN || null });
    return;
  }
  if (!cfg.network) return;
  const d = S.discovered.find((x) => x.ip === cfg.network.ip);
  const ip = d ? d.ip : cfg.network.ip;
  if (S.link && S.link.base === `http://${ip}:8080`) return;
  usePhone({ mode: "rede", base: `http://${ip}:8080`, name: d ? d.name : ip, token: cfg.network.token });
}

/** O resumo do estado do celular (protocolo 2) que esta página e o OBS usam. */
function summary(st) {
  const d = st.device || {};
  return {
    name: d.name, version: d.version, protocol: d.protocol, battery: d.battery, charging: d.charging, temperature: d.temperature,
    ip: d.ip, usb: d.usb, freeBytes: d.freeBytes, rtspPort: d.rtspPort || 8554,
    record: { active: !!(st.record && st.record.active), seconds: (st.record && st.record.seconds) || 0 },
    live: { state: (st.live && st.live.state) || "parado", seconds: (st.live && st.live.seconds) || 0 },
    rtspClients: st.rtspClients || 0,
    people: (st.people || []).length,
    orientation: st.video && st.video.orientation,
    camera: st.camera ? { width: st.camera.width, height: st.camera.height, fps: st.camera.fps, error: st.camera.error } : null,
  };
}

async function pollPhone() {
  if (phone) {
    try {
      const st = await phone.state();
      if (!(st.device && st.device.protocol >= 2)) {
        // o app antigo responde, mas não serve o estúdio novo
        S.phone = null; S.phoneError = "antigo";
        push(); setTimeout(pollPhone, 2000); return;
      }
      const wasNull = !S.phone;
      S.phone = summary(st);
      S.phoneError = null; lostSince = null;
      if (wasNull) {
        log(`${S.phone.name || "Broadcaster"} ${S.phone.version || ""} respondeu (${S.link.mode === "usb" ? "cabo" : "rede"})`);
        if (cfg.autoObs && obs.connected) setupObs().catch(() => {});
        if (S.view === "local" && !stayLocal) openStudio();
      }
    } catch (e) {
      S.phone = null;
      S.phoneError = e.code === "pin" ? "pin" : S.link && S.link.mode === "usb" ? "O app Broadcaster não está aberto no celular" : e.message;
      if (S.view === "estudio") {
        lostSince = lostSince || Date.now();
        if (Date.now() - lostSince > LOST_MS) { log("O celular parou de responder; voltei para a conexão", "aviso"); openLocal(); }
      }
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
    if (cfg.autoObs && S.phone) await setupObs().catch(() => {});
  } catch (e) {
    S.obs = Object.assign({}, S.obs, { connected: false, error: e.message });
  } finally { obsConnecting = false; }
  push();
}

function rtspUrl() {
  const port = (S.phone && S.phone.rtspPort) || 8554;
  if (S.link && S.link.mode === "usb") return `rtsp://127.0.0.1:${port}/`;
  if (S.link) return `rtsp://${new URL(S.link.base).hostname}:${port}/`;
  return null;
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

let obsRetryAt = 0;
async function pollObs() {
  if (obs.connected) { try { S.obs = Object.assign({}, S.obs, { status: await obs.status() }); push(); } catch { /* fechou */ } }
  else if (Date.now() >= obsRetryAt) { obsRetryAt = Date.now() + (S.obs.error ? 15000 : 3000); connectObs(); }
  setTimeout(pollObs, 3000);
}

/* ---------------- OneDrive ---------------- */
let stopSync = false;
const busy = () => S.phone && (S.phone.record.active || S.phone.live.state === "ao_vivo" || S.phone.live.state === "reconectando");

async function runSync() {
  if (S.sync.running) return;
  if (!phone || !S.phone) throw new Error("Celular desconectado");
  if (busy()) throw new Error("A cópia espera acabar a gravação e a live, para o celular não esquentar");
  stopSync = false;
  S.sync = { running: true, progress: null, last: S.sync.last, error: null }; push();
  try {
    const r = await onedrive.sync(phone, cfg.mediaRoot, {
      done: copied,
      onDone: saveCopied,
      log: (m) => log(m),
      progress: (p) => { S.sync.progress = p; push(); },
      shouldStop: () => stopSync || busy(),
    });
    S.sync.last = { at: Date.now(), copiados: r.copiados, pendentes: r.pendentes };
    if (r.copiados) log(`OneDrive: ${r.copiados} arquivo(s) copiado(s)`, "ok");
  } catch (e) {
    S.sync.error = e.message; log("OneDrive: " + e.message, "erro");
  } finally { S.sync.running = false; push(); }
}
async function autoSync() {
  try {
    if (cfg.autoSync && phone && S.phone && cfg.mediaRoot && !S.sync.running && !busy()) await runSync();
  } catch { /* o erro já foi para o registro */ }
  setTimeout(autoSync, 60000);
}

/* ---------------- comandos da janela ---------------- */
const calls = {
  async "obs.config"({ host, port, password }) {
    cfg.obs = { host: host || "127.0.0.1", port: +port || 4455, password: password === "••••" ? cfg.obs.password : (password || "") };
    saveCfg(); S.obs.error = null; await connectObs();
  },
  "obs.setup": () => setupObs(),
  "obs.virtualcam": ({ on }) => obs.call(on ? "StartVirtualCam" : "StopVirtualCam"),
  "obs.record": ({ on }) => obs.call(on ? "StartRecord" : "StopRecord"),
  // a chave do YouTube fica no OBS (o celular nunca devolve a dele)
  "obs.stream": ({ on }) => obs.call(on ? "StartStream" : "StopStream"),
  "obs.open": () => shell.openExternal("https://obsproject.com/download"),
  async "cfg.set"(p) {
    for (const k of ["autoSync", "larkOnPc", "larkDelayMs", "autoObs"]) if (k in p) cfg[k] = p[k];
    saveCfg(); push();
    if (("larkOnPc" in p || "larkDelayMs" in p) && obs.connected && S.phone) await setupObs().catch(() => {});
  },
  async "media.pick"() {
    const r = await dialog.showOpenDialog(win, { title: "A pasta Mídia do OneDrive", properties: ["openDirectory"], defaultPath: cfg.mediaRoot || onedrive.oneDriveRoots()[0] });
    if (!r.canceled && r.filePaths[0]) { cfg.mediaRoot = r.filePaths[0]; saveCfg(); push(); }
  },
  "media.open": () => cfg.mediaRoot && shell.openPath(cfg.mediaRoot),
  "sync.now": () => runSync(),
  "sync.stop": () => { stopSync = true; },
  async "net.connect"({ ip, pin }) {
    ip = String(ip || "").trim();
    if (!/^[\w.-]+$/.test(ip)) throw new Error("Endereço inválido");
    const p = new Phone(`http://${ip}:8080`);
    const token = await p.login(String(pin || "").trim());
    cfg.network = { ip, token }; saveCfg();
    usePhone({ mode: "rede", base: `http://${ip}:8080`, name: ip, token });
    log("Conectado pela rede a " + ip);
  },
  "net.forget": () => { cfg.network = null; saveCfg(); if (S.link && S.link.mode === "rede") usePhone(null); },
  async "apk.install"() {
    if (!S.apk) throw new Error("Este instalador não trouxe o APK");
    log("Instalando o Broadcaster no celular… confirme na tela do celular se ele pedir");
    let out;
    try { out = await adb.install(S.apk.path); }
    catch (e) { if (e.code === "assinatura") { S.antigo = Object.assign({}, S.antigo, { conflito: true }); push(); } throw e; }
    S.antigo = { conflito: false, copiando: false, copia: null, erro: null };
    log("Instalado: " + out, "ok");
    S.appVersion = await adb.appVersion().catch(() => null);
    await adb.launch().catch(() => {});
    push();
  },
  "apk.launch": () => adb.launch(),
  async "antigo.copiar"() {
    if (S.antigo.copiando) return;
    const base = cfg.mediaRoot && fs.existsSync(cfg.mediaRoot) ? cfg.mediaRoot : app.getPath("documents");
    const dest = path.join(base, `Broadcaster antigo ${new Date().toISOString().slice(0, 10)}`);
    S.antigo = Object.assign({}, S.antigo, { copiando: true, erro: null }); push();
    log("Copiando o que o app antigo guardava para " + dest);
    try {
      const r = await adb.pullOld(dest);
      S.antigo = Object.assign({}, S.antigo, { copia: r });
      log(r.files ? `Copiados ${r.files} arquivo(s) do app antigo para ${dest}` : "O app antigo não tinha arquivos guardados", "ok");
    } catch (e) {
      S.antigo = Object.assign({}, S.antigo, { erro: e.message });
      throw e;
    } finally { S.antigo.copiando = false; push(); }
  },
  "antigo.abrir": () => S.antigo.copia && S.antigo.copia.dest && shell.openPath(S.antigo.copia.dest),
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
  "nav.local": () => openLocal(true),
  "nav.studio": () => { if (!S.phone) throw new Error("O celular ainda não respondeu"); openStudio(); },
};

/** Só esta página e o estúdio do celular conectado falam com o app. */
function trusted(e) {
  const f = e.senderFrame;
  if (!f || f.parent) return false;
  return isLocalUrl(f.url) || isPhoneUrl(f.url);
}

/* ---------------- janela ---------------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640, backgroundColor: "#000000", title: "NeuroDynamics Broadcaster", show: false,
    icon: path.join(__dirname, "branding", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  // o estúdio ocupa a tela toda (sem rolar); F11 tira até a barra do Windows
  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  wc.on("will-navigate", (e, url) => {
    if (isLocalUrl(url) || isPhoneUrl(url)) return;
    e.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });
  wc.on("did-fail-load", (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return; // -3: trocou de página no meio
    if (isPhoneUrl(url)) { log("O estúdio do celular não abriu: " + desc, "aviso"); openLocal(); }
  });
  // F5 recarrega; Ctrl+Shift+I abre as ferramentas para o diagnóstico
  wc.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown") return;
    if (i.key === "F5") { e.preventDefault(); wc.reload(); }
    else if (i.key === "F11") { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
    else if (i.key === "Escape" && win.isFullScreen()) win.setFullScreen(false);
    else if (i.control && i.shift && i.key.toLowerCase() === "i") { e.preventDefault(); wc.toggleDevTools(); }
  });
  win.loadFile(LOCAL_PAGE);
}

app.whenReady().then(() => {
  loadCfg();
  loadCopied();
  const apkDir = path.join(process.resourcesPath || "", "apk");
  try {
    const f = fs.readdirSync(apkDir).find((x) => x.endsWith(".apk"));
    if (f) S.apk = { path: path.join(apkDir, f), name: f, version: (/(\d+\.\d+\.\d+)/.exec(f) || [])[1] || null };
  } catch { /* sem APK */ }
  // o receptor do Lark (WebHID): só o fabricante dele é liberado
  session.defaultSession.on("select-hid-device", (event, details, callback) => {
    event.preventDefault();
    const d = details.deviceList.find((x) => x.vendorId === LARK_VENDOR);
    callback(d && d.deviceId);
  });
  session.defaultSession.setDevicePermissionHandler((d) => d.deviceType === "hid" && d.device.vendorId === LARK_VENDOR);
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === "hid" || permission === "media");
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === "hid" || permission === "media" || permission === "clipboard-sanitized-write"));
  ipcMain.handle("state", (e) => { if (!trusted(e)) throw new Error("Página sem acesso"); return view(); });
  ipcMain.handle("call", async (e, name, args) => {
    if (!trusted(e)) throw new Error("Página sem acesso");
    const f = Object.prototype.hasOwnProperty.call(calls, name) ? calls[name] : null;
    if (!f) throw new Error("Comando desconhecido: " + name);
    try { return await f(args || {}); } catch (err) { log(err.message, "erro"); throw err; }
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
