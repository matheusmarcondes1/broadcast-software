/*
 * O controle remoto do NeuroDynamics Broadcaster.
 * Servido pelo próprio celular (porta 8080); fala com ele por WebSocket.
 * Sem dependências: abre em qualquer navegador da mesma rede e no app do desktop.
 */
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") el.style.cssText = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
};

/** Troca o conteúdo de um elemento, ignorando os vazios. */
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));

const params = new URLSearchParams(location.search);
let token = localStorage.getItem("nd-token") || "";
let S = null;          // o último estado do celular
let T = null;          // pessoas e recorte
let ws = null;
let built = false;
const binds = [];      // controles que se atualizam com o estado

/* ------------------------------------------------------------------ rede */

async function api(path, opts = {}) {
  const headers = Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {});
  const r = await fetch(path, Object.assign({ headers }, opts));
  if (r.status === 401) { showLogin(); throw new Error("pin"); }
  return r;
}

function withToken(url) { return token ? url + (url.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token) : url; }

function cmd(c, args = {}) {
  const m = Object.assign({ c }, args);
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
  else api("/api/cmd", { method: "POST", body: JSON.stringify(m) })
    .then((r) => r.json()).then((j) => { if (!j.ok) toast(j.erro || "Recusado", "erro"); })
    .catch(() => toast("Sem conexão com o celular", "erro"));
}

async function start() {
  let info;
  try { info = await (await fetch("/api/info")).json(); } catch { setTimeout(start, 2000); return; }
  $("#dev-name").textContent = info.name;
  const pin = params.get("pin");
  if (info.auth && pin && !token) await login(pin, true);
  if (info.auth && !token) return showLogin();
  if (pin) history.replaceState(null, "", location.pathname);
  $("#login").hidden = true;
  $("#app").hidden = false;
  connect();
}

async function login(pin, quiet) {
  const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
  if (r.ok) { token = (await r.json()).token; localStorage.setItem("nd-token", token); return true; }
  if (!quiet) $("#login-err").hidden = false;
  return false;
}

function showLogin() {
  token = ""; localStorage.removeItem("nd-token");
  if (ws) { ws.onclose = null; ws.close(); ws = null; }
  $("#app").hidden = true;
  $("#login").hidden = false;
  $("#pin").focus();
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await login($("#pin").value.trim())) start();
});

let retry = 0;
function connect() {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(withToken(`${proto}//${location.host}/ws`));
  ws.binaryType = "arraybuffer";
  ws.onopen = () => { retry = 0; $("#conn").classList.remove("off"); sendWants(); };
  ws.onclose = (e) => {
    $("#conn").classList.add("off");
    if (e.code === 4001) return showLogin();
    setTimeout(connect, Math.min(5000, 500 * 2 ** retry++));
  };
  ws.onmessage = (e) => {
    if (typeof e.data === "string") {
      const m = JSON.parse(e.data);
      if (m.t === "state") onState(m.state);
      else if (m.t === "levels") onLevels(m.levels);
      else if (m.t === "tracking") { T = m.tracking; drawMap(); }
      else if (m.t === "toast") toast(m.text, m.kind);
      return;
    }
    const b = new Uint8Array(e.data);
    const kind = b[0];
    if (kind === 1) showJpeg($("#program"), b.subarray(1), () => ($("#no-video").hidden = true));
    else if (kind === 2) showJpeg($("#full"), b.subarray(1));
    else if (kind === 3) playPcm(b.subarray(1));
  };
}

const wants = { program: true, full: true, monitor: false };
function sendWants() {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(Object.assign({ c: "want" }, wants)));
}
// sem a aba visível, para de pedir vídeo (economiza a rede e o celular)
document.addEventListener("visibilitychange", () => {
  const vis = document.visibilityState === "visible";
  wants.program = vis; wants.full = vis;
  sendWants();
});

const urls = new WeakMap();
function showJpeg(img, bytes, onShow) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
  const old = urls.get(img);
  img.onload = () => { if (old) URL.revokeObjectURL(old); onShow && onShow(); };
  urls.set(img, url);
  img.src = url;
}

/* ------------------------------------------------------------------ escuta */

let actx = null, playAt = 0;
function playPcm(bytes) {
  if (!actx) return;
  const n = bytes.length >> 1;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const buf = actx.createBuffer(1, n, 16000);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = dv.getInt16(i * 2, true) / 32768;
  const src = actx.createBufferSource();
  src.buffer = buf; src.connect(actx.destination);
  const now = actx.currentTime;
  if (playAt < now + 0.04 || playAt > now + 0.6) playAt = now + 0.12;   // reancora se atrasou ou acumulou
  src.start(playAt);
  playAt += buf.duration;
}
$("#chk-monitor").addEventListener("change", (e) => {
  wants.monitor = e.target.checked;
  if (wants.monitor && !actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  if (actx) actx.resume();
  sendWants();
});

/* ------------------------------------------------------------------ avisos */

function toast(text, kind = "info") {
  const el = h("div", { class: "toast " + kind }, text);
  $("#toasts").append(el);
  setTimeout(() => el.remove(), kind === "erro" ? 7000 : 4000);
}

function confirmar(text) {
  return new Promise((res) => {
    const d = $("#confirm");
    $("#confirm-text").textContent = text;
    $("#confirm-yes").onclick = () => { d.close(); res(true); };
    $("#confirm-no").onclick = () => { d.close(); res(false); };
    d.showModal();
  });
}

/* ------------------------------------------------------------------ utilidades */

const tempo = (s) => { s = Math.max(0, Math.floor(s)); const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60; return (hh ? hh + ":" + String(mm).padStart(2, "0") : mm) + ":" + String(ss).padStart(2, "0"); };
const tamanho = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(0) + " MB" : (b / 1e3).toFixed(0) + " kB";
const db = (v) => v <= 0.00001 ? "−∞" : (20 * Math.log10(v)).toFixed(0);
const FRAMINGS = { rosto: "Rosto", busto: "Busto", cintura: "Cintura", corpo: "Corpo inteiro", aberto: "Aberto" };
const KINDS = { fixa: "Fixa", pessoa: "Rastrear pessoa", pessoa_tela: "Pessoa e tela", tela: "Tela", grupo: "Grupo" };
const COVERS = [
  ["wallpaper", "Papel de parede"], ["voltamos", "Voltamos já"], ["comeca", "Começa já"], ["intervalo", "Intervalo"],
  ["encerramento", "Encerramento"], ["texto", "Texto livre"], ["logo", "Logo passando"], ["preto", "Preto"],
];
const TIPOS = { evento: "Evento", sessao: "Sessão de fotos", gravacao: "Gravação de vídeo", outro: "Outro" };

/** Um controle ligado a um valor do estado: só atualiza se ninguém estiver mexendo nele. */
function bind(el, get, prop = "value") {
  binds.push(() => {
    if (document.activeElement === el) return;
    const v = get(S);
    if (prop === "checked") el.checked = !!v; else if (el[prop] !== String(v ?? "")) el[prop] = v ?? "";
  });
  return el;
}

function field(label, control, cls = "") { return h("label", { class: "field " + cls }, h("span", {}, label), control); }

function check(label, get, set) {
  const el = h("input", { type: "checkbox", onchange: (e) => set(e.target.checked) });
  bind(el, get, "checked");
  return h("label", { class: "toggle" }, el, h("span", {}, label));
}

function select(label, options, get, set) {
  const el = h("select", { onchange: (e) => set(e.target.value) }, options.map(([v, t]) => h("option", { value: v }, t)));
  bind(el, (s) => String(get(s)));
  return field(label, el);
}

function range(label, min, max, step, get, set, fmt = (v) => v) {
  const out = h("span", { class: "muted small" });
  const el = h("input", { type: "range", min, max, step, oninput: (e) => (out.textContent = fmt(+e.target.value)), onchange: (e) => set(+e.target.value) });
  binds.push(() => { if (document.activeElement !== el) { el.value = get(S); out.textContent = fmt(get(S)); } });
  return h("label", { class: "field" }, h("span", {}, label, " ", out), el);
}

function text(label, get, set, attrs = {}) {
  const el = h("input", Object.assign({ onchange: (e) => set(e.target.value) }, attrs));
  bind(el, get);
  return field(label, el);
}

/** Uma fileira de botões de escolha. */
function chips(options, get, set) {
  const wrap = h("div", { class: "chips" });
  const btns = options.map(([v, t]) => h("button", { class: "small", onclick: () => set(v) }, t));
  wrap.append(...btns);
  binds.push(() => btns.forEach((b, i) => b.classList.toggle("on", String(get(S)) === String(options[i][0]))));
  return wrap;
}

const set = {
  video: (p) => cmd("video.set", { video: Object.assign({}, S.settings.video, p) }),
  stream: (p) => cmd("stream.set", { stream: Object.assign({}, S.settings.stream, p) }),
  record: (p) => cmd("record.set", { record: Object.assign({}, S.settings.record, p) }),
  audio: (p) => cmd("audio.set", { audio: Object.assign({}, S.settings.audio, p) }),
  covers: (p) => cmd("covers.set", { covers: Object.assign({}, S.settings.covers, p) }),
  auto: (p) => cmd("auto.set", { auto: Object.assign({}, S.settings.auto, p) }),
  lark: (p) => cmd("lark.profile", { profile: Object.assign({}, S.settings.audio.lark, p) }),
};

/* ------------------------------------------------------------------ abas */

$$("#tabs button").forEach((b) => b.addEventListener("click", () => {
  $$("#tabs button").forEach((x) => x.classList.toggle("on", x === b));
  $$(".panel").forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
  if (b.dataset.tab === "pastas") loadPastas();
}));

/* ------------------------------------------------------------------ estado */

function onState(st) {
  S = st;
  if (!built) { build(); built = true; }
  $("#dev-name").textContent = st.settings.deviceName;
  renderBadges();
  renderQuick();
  renderScenes();
  renderCovers();
  renderLts();
  renderOutputs();
  renderStudio();
  renderOm7();
  renderAudioInfo();
  binds.forEach((f) => f());
  const vertical = st.settings.video.format === "9:16";
  $("#program-box").classList.toggle("vertical", vertical);
  const fw = st.camera.frameW || 16, fh = st.camera.frameH || 9;
  $("#map").style.aspectRatio = `${fw}/${fh}`;
  drawMap();
}

function renderBadges() {
  const s = S, b = [];
  if (s.record.active) b.push(["rec", "REC " + tempo(s.record.seconds)]);
  if (s.live.state === "ao_vivo") b.push(["live", "AO VIVO " + tempo(s.live.seconds)]);
  else if (s.live.state !== "parado") b.push(["warn", "YouTube: " + s.live.state.replace("_", " ")]);
  if (s.cover) b.push(["", "TELA"]);
  if (s.settings.audio.masterMuted) b.push(["warn", "MUDO"]);
  if (s.rtspClients) b.push(["", "OBS " + s.rtspClients]);
  b.push([s.device.battery <= 15 && !s.device.charging ? "warn" : "", (s.device.charging ? "⚡" : "") + s.device.battery + "%"]);
  b.push([s.device.thermal >= 3 ? "warn" : "", s.device.temperature.toFixed(0) + "°C"]);
  if (s.camera.fps) b.push(["", s.camera.fps.toFixed(0) + " fps"]);
  if (s.lark.status) b.push(["", "Lark " + s.lark.status.mics.filter((m) => m.connected).map((m) => (m.battery ?? "?") + "%").join(" ")]);
  if (s.om7.state !== "desligado") b.push(["", "OM7 " + s.om7.state + (s.om7.battery != null ? " " + s.om7.battery + "%" : "")]);
  b.push([s.device.freeBytes < 4e9 ? "warn" : "", tamanho(s.device.freeBytes) + " livres"]);
  if (s.camera.error) b.push(["warn", "Câmera: " + s.camera.error]);
  if (s.camera.stalled) b.push(["warn", "Câmera parada"]);
  put($("#badges"), ...b.map(([c, t]) => h("span", { class: "badge " + c }, t)));
  const tags = [];
  if (s.record.active) tags.push(h("span", { class: "badge rec" }, "REC"));
  if (s.live.state === "ao_vivo") tags.push(h("span", { class: "badge live" }, "AO VIVO"));
  if (s.director.transitioning) tags.push(h("span", { class: "badge" }, "transição"));
  if (s.director.targetLost) tags.push(h("span", { class: "badge warn" }, "pessoa perdida"));
  if (s.director.auto && s.director.autoReason) tags.push(h("span", { class: "badge" }, "auto: " + s.director.autoReason));
  put($("#program-tags"), ...tags);
}

function renderQuick() {
  const s = S;
  const rec = $("#btn-rec");
  rec.classList.toggle("on", s.record.active);
  rec.textContent = s.record.active ? "■ Parar " + tempo(s.record.seconds) : "● Gravar";
  const live = $("#btn-live");
  const on = s.live.state !== "parado" && s.live.state !== "erro";
  live.classList.toggle("on", on);
  live.textContent = on ? "■ Encerrar YouTube" : "YouTube";
  live.disabled = !on && !s.live.hasKey;
  live.title = s.live.hasKey ? "" : "Ponha a chave de transmissão em Saídas";
  $("#btn-mute").classList.toggle("on", s.settings.audio.masterMuted);
  $("#btn-cam").classList.toggle("on", !s.cover);
  $("#chk-auto").checked = s.settings.auto.enabled;
}

$("#btn-rec").onclick = async () => {
  if (S.record.active) { if (await confirmar("Parar a gravação?")) cmd("rec.stop"); }
  else cmd("rec.start");
};
$("#btn-live").onclick = async () => {
  const on = S.live.state !== "parado" && S.live.state !== "erro";
  if (on) { if (await confirmar("Encerrar a transmissão no YouTube?")) cmd("live.stop"); }
  else if (await confirmar("Começar a transmitir no YouTube?")) cmd("live.start");
};
$("#btn-mute").onclick = () => cmd("audio.mute", { on: !S.settings.audio.masterMuted });
$("#btn-cam").onclick = () => cmd("cover.hide", { sting: $("#chk-sting").checked });
$("#chk-auto").onchange = (e) => set.auto({ enabled: e.target.checked });
$("#btn-next").onclick = () => cmd("track.next");
$("#btn-release").onclick = () => cmd("ptz.release");

/* ------------------------------------------------------------------ níveis */

const meterEls = [];
function onLevels(l) {
  const rows = [["Mic 1", l.inRms[0], l.inPeak[0]], ["Mic 2", l.inRms[1], l.inPeak[1]], ["Saída", Math.max(...(l.outRms || [0])), null]];
  if (meterEls.length === 0) {
    for (const [name] of rows) {
      const fill = h("div", { class: "fill" }), peak = h("div", { class: "peak" }), val = h("span", {});
      meterEls.push({ fill, peak, val });
      $("#meters").append(h("div", { class: "meter" }, h("span", {}, name), h("div", { class: "bar" }, fill, peak), val));
    }
  }
  rows.forEach(([, rms, pk], i) => {
    const m = meterEls[i];
    if (rms == null) return;
    const pct = (v) => Math.max(0, Math.min(100, (60 + 20 * Math.log10(Math.max(v, 1e-6))) / 60 * 100));
    m.fill.style.width = pct(rms) + "%";
    m.peak.style.left = pk != null ? pct(pk) + "%" : "-4px";
    m.val.textContent = db(rms);
  });
}

/* ------------------------------------------------------------------ cenas */

let scenesSig = "";
function renderScenes() {
  const s = S;
  const sig = JSON.stringify([s.settings.scenes, s.director.activeScene, s.director.manual]);
  if (sig === scenesSig) return;
  scenesSig = sig;
  put($("#scenes"), ...s.settings.scenes.map((sc) =>
    h("button", { class: sc.id === s.director.activeScene && !s.director.manual ? "on" : "", onclick: () => cmd("scene.go", { id: sc.id }) },
      sc.name, h("small", {}, KINDS[sc.kind] + (sc.kind === "pessoa" || sc.kind === "pessoa_tela" ? " · " + FRAMINGS[sc.framing] : "")))));
  const ed = $("#scene-edit");
  ed.replaceChildren(...s.settings.scenes.map((sc, i) => {
    const upd = (p) => { const list = S.settings.scenes.map((x, j) => (j === i ? Object.assign({}, x, p) : x)); cmd("scenes.set", { scenes: list }); };
    return h("div", { class: "item" },
      h("strong", {}, sc.name), h("span", { class: "sub" }, KINDS[sc.kind]),
      h("div", { class: "row" },
        (sc.kind === "pessoa" || sc.kind === "pessoa_tela")
          ? h("select", { onchange: (e) => upd({ framing: e.target.value }) }, Object.entries(FRAMINGS).map(([v, t]) => h("option", { value: v, selected: v === sc.framing }, t)))
          : null,
        h("select", { onchange: (e) => upd({ transitionMs: +e.target.value }) },
          [[0, "Corte seco"], [600, "Rápida (0,6 s)"], [1200, "Suave (1,2 s)"], [1500, "1,5 s"], [2500, "Lenta (2,5 s)"], [4000, "Bem lenta (4 s)"]]
            .map(([v, t]) => h("option", { value: v, selected: v === sc.transitionMs }, t))),
        sc.kind === "fixa" ? h("button", { class: "small ghost", onclick: async () => {
          if (await confirmar(`Apagar a posição "${sc.name}"?`)) cmd("scenes.set", { scenes: S.settings.scenes.filter((x) => x.id !== sc.id) });
        } }, "Apagar") : null,
        sc.kind === "fixa" ? h("button", { class: "small ghost", onclick: () => cmd("scene.save", { id: sc.id, name: sc.name }) }, "Regravar aqui") : null));
  }));
}

$("#btn-save-scene").onclick = () => { cmd("scene.save", { name: $("#scene-name").value.trim() }); $("#scene-name").value = ""; };

function buildAuto() {
  const opts = () => S.settings.scenes.map((x) => [x.id, x.name]);
  $("#auto-form").append(
    check("Ligado", (s) => s.settings.auto.enabled, (v) => set.auto({ enabled: v })),
    select("Cena principal (pessoa falando)", opts(), (s) => s.settings.auto.mainScene, (v) => set.auto({ mainScene: v })),
    check("Quando a pessoa chega perto da tela…", (s) => s.settings.auto.nearBoard, (v) => set.auto({ nearBoard: v })),
    select("…mostrar", opts(), (s) => s.settings.auto.nearScene, (v) => set.auto({ nearScene: v })),
    check("Quando não há ninguém…", (s) => s.settings.auto.whenEmpty, (v) => set.auto({ whenEmpty: v })),
    select("…mostrar", opts(), (s) => s.settings.auto.emptyScene, (v) => set.auto({ emptyScene: v })),
    check("Quando o slide muda…", (s) => s.settings.auto.onSlideChange, (v) => set.auto({ onSlideChange: v })),
    select("…mostrar", opts(), (s) => s.settings.auto.slideScene, (v) => set.auto({ slideScene: v })),
    range("Por quanto tempo", 2, 15, 1, (s) => s.settings.auto.slideHoldSec, (v) => set.auto({ slideHoldSec: v }), (v) => v + " s"),
  );
}

/* joystick de enquadramento */
function joystick(pad, knob, onMove, onEnd, periodMs) {
  let v = null, timer = null;
  const R = 53;
  const place = (e) => {
    const r = pad.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    v = { x, y };
    knob.style.transform = `translate(${x * R}px, ${y * R}px)`;
  };
  pad.addEventListener("pointerdown", (e) => {
    pad.setPointerCapture(e.pointerId); pad.classList.add("active"); place(e);
    onMove(v); timer = setInterval(() => v && onMove(v), periodMs);
  });
  pad.addEventListener("pointermove", (e) => { if (pad.classList.contains("active")) place(e); });
  const end = () => {
    if (!pad.classList.contains("active")) return;
    pad.classList.remove("active"); clearInterval(timer); v = null; knob.style.transform = ""; onEnd && onEnd();
  };
  pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end); pad.addEventListener("lostpointercapture", end);
}
// a curva deixa o centro do joystick fino e a borda rápida
const curve = (a) => Math.sign(a) * a * a;
joystick($("#pad"), $("#knob"), (v) => cmd("ptz.nudge", { dx: curve(v.x) * 0.05, dy: curve(v.y) * 0.05, dz: 0 }), null, 100);
$("#zoom-in").onclick = () => cmd("ptz.nudge", { dx: 0, dy: 0, dz: 0.25 });
$("#zoom-out").onclick = () => cmd("ptz.nudge", { dx: 0, dy: 0, dz: -0.25 });

/* ------------------------------------------------------------------ mapa da câmera */

let boardMode = false, drag = null;
const cv = $("#map-canvas");

function mapPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
}

function currentZoom() {
  if (!S || !T) return 1;
  const fa = S.camera.frameW / S.camera.frameH || 16 / 9;
  const oa = S.settings.video.format === "9:16" ? 9 / 16 : 16 / 9;
  const baseW = oa < fa ? oa / fa : 1;
  return baseW / Math.max(0.01, T.crop.w);
}

function drawMap() {
  const r = cv.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const g = cv.getContext("2d");
  const W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  if (!S) return;
  const rect = (b) => [b.x * W, b.y * H, b.w * W, b.h * H];
  // a área da tela projetada
  const board = boardMode && drag && drag.board ? drag.board : S.settings.board;
  g.setLineDash([8 * dpr, 6 * dpr]); g.lineWidth = 2 * dpr; g.strokeStyle = boardMode ? "#F5A524" : "#A9CCC4";
  g.strokeRect(...rect(board));
  g.setLineDash([]);
  g.font = `${12 * dpr}px "Instrument Sans", sans-serif`; g.fillStyle = g.strokeStyle;
  g.fillText("TELA", board.x * W + 6 * dpr, board.y * H + 16 * dpr);
  if (!T) return;
  // as pessoas
  for (const p of T.people) {
    const target = p.id === T.target;
    g.lineWidth = (target ? 3 : 1.5) * dpr;
    g.strokeStyle = target ? "#CEDC00" : p.visible ? "#E3EFEC" : "#616C68";
    g.strokeRect(...rect(p.box));
    g.fillStyle = g.strokeStyle;
    g.fillText((target ? "● " : "") + "#" + p.id, p.box.x * W + 4 * dpr, p.box.y * H - 5 * dpr);
  }
  // o que está no ar
  g.lineWidth = 2.5 * dpr; g.strokeStyle = "#E5484D";
  g.strokeRect(...rect(T.crop));
  g.fillStyle = "rgba(0,0,0,.35)";
  const c = T.crop;
  g.fillRect(0, 0, W, c.y * H); g.fillRect(0, (c.y + c.h) * H, W, H - (c.y + c.h) * H);
  g.fillRect(0, c.y * H, c.x * W, c.h * H); g.fillRect((c.x + c.w) * W, c.y * H, W - (c.x + c.w) * W, c.h * H);
}
addEventListener("resize", drawMap);

let lastSet = 0;
cv.addEventListener("pointerdown", (e) => {
  if (!S) return;
  cv.setPointerCapture(e.pointerId);
  const p = mapPos(e);
  if (boardMode) { drag = { start: p, board: { x: p.x, y: p.y, w: 0, h: 0 } }; return; }
  const hit = T && T.people.filter((q) => p.x >= q.box.x && p.x <= q.box.x + q.box.w && p.y >= q.box.y && p.y <= q.box.y + q.box.h)
    .sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0];
  if (hit) { cmd("track.target", { id: hit.id }); return; }
  drag = { pan: true };
  cmd("ptz.set", { cx: p.x, cy: p.y, zoom: currentZoom() });
});
cv.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const p = mapPos(e);
  if (drag.board) {
    const s = drag.start;
    drag.board = { x: Math.max(0, Math.min(s.x, p.x)), y: Math.max(0, Math.min(s.y, p.y)), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) };
    drawMap();
  } else if (drag.pan && performance.now() - lastSet > 80) {
    lastSet = performance.now();
    cmd("ptz.set", { cx: p.x, cy: p.y, zoom: currentZoom() });
  }
});
cv.addEventListener("pointerup", () => {
  if (drag && drag.board) {
    const b = drag.board;
    if (b.w > 0.03 && b.h > 0.03) { cmd("board.set", { box: b }); toast("Área da tela marcada", "ok"); }
    boardMode = false; $("#btn-board").classList.remove("on"); $("#map-hint").textContent = "Toque numa pessoa para segui-la · arraste para mover · role para zoom";
  }
  drag = null; drawMap();
});
cv.addEventListener("wheel", (e) => { e.preventDefault(); cmd("ptz.nudge", { dx: 0, dy: 0, dz: -e.deltaY / 600 }); }, { passive: false });
$("#btn-board").onclick = () => {
  boardMode = !boardMode;
  $("#btn-board").classList.toggle("on", boardMode);
  $("#map-hint").textContent = boardMode ? "Arraste um retângulo em volta da tela projetada" : "Toque numa pessoa para segui-la · arraste para mover · role para zoom";
  drawMap();
};

/* ------------------------------------------------------------------ telas */

function renderCovers() {
  const active = S.cover ? S.cover.kind : null;
  $$("#covers button").forEach((b) => b.classList.toggle("on", b.dataset.kind === active));
  $("#chk-logo").checked = S.logoBug;
  $$("#wallpapers button").forEach((b) => b.classList.toggle("on", b.dataset.slug === S.settings.covers.wallpaper));
  if ($("#wallpapers").childElementCount !== S.wallpapers.length) {
    put($("#wallpapers"), ...S.wallpapers.map((w) => h("button", {
      "data-slug": w, title: w, style: `background-image:url('/a/wallpapers/${w}-16x9.jpg')`,
      class: w === S.settings.covers.wallpaper ? "on" : "", onclick: () => set.covers({ wallpaper: w }),
    })));
  }
}

function buildCovers() {
  $("#covers").append(...COVERS.map(([k, t]) => h("button", {
    "data-kind": k,
    onclick: () => (S.cover && S.cover.kind === k ? cmd("cover.hide", { sting: $("#chk-sting").checked }) : cmd("cover.show", { kind: k, sting: $("#chk-sting").checked })),
  }, t)));
  $("#btn-sting").onclick = () => cmd("sting.play");
  $("#chk-logo").onchange = (e) => cmd("logo.bug", { on: e.target.checked });
  const f = $("#cover-form");
  for (const [k, t] of COVERS.filter(([k]) => ["voltamos", "comeca", "intervalo", "encerramento", "texto"].includes(k))) {
    const upd = (p) => { const texts = Object.assign({}, S.settings.covers.texts); texts[k] = Object.assign({ title: "", subtitle: "" }, texts[k], p); set.covers({ texts }); };
    f.append(h("div", { class: "row" },
      bind(h("input", { placeholder: t, onchange: (e) => upd({ title: e.target.value }) }), (s) => (s.settings.covers.texts[k] || {}).title),
      bind(h("input", { placeholder: "subtítulo", onchange: (e) => upd({ subtitle: e.target.value }) }), (s) => (s.settings.covers.texts[k] || {}).subtitle)));
  }
  f.append(
    chips([["wallpaper", "Fundo: papel de parede"], ["cor", "Fundo: Cortex"]], (s) => s.settings.covers.cardBackground, (v) => set.covers({ cardBackground: v })),
    range("Fusão das telas", 0, 2000, 100, (s) => s.settings.covers.fadeMs, (v) => set.covers({ fadeMs: v }), (v) => (v / 1000).toFixed(1) + " s"),
    check("Microfones mudos enquanto há uma tela", (s) => s.settings.audio.muteOnCover, (v) => set.audio({ muteOnCover: v })),
  );
}

let ltsSig = "";
function renderLts() {
  const sig = JSON.stringify([S.settings.lowerThirds, S.lowerThird, S.studio.pub && S.studio.pub.pessoas]);
  if (sig === ltsSig) return;
  ltsSig = sig;
  const list = S.settings.lowerThirds.slice();
  // as pessoas do kit do Studio entram como sugestão
  for (const p of (S.studio.pub && S.studio.pub.pessoas) || []) if (!list.some((l) => l.name === p.nome)) list.push({ name: p.nome, role: p.cargo, kit: true });
  put($("#lts"), h("div", { class: "list" }, list.map((lt) => {
    const on = S.lowerThird && S.lowerThird.name === lt.name;
    return h("div", { class: "item" + (on ? " on" : "") },
      h("strong", {}, lt.name), lt.role ? h("span", { class: "sub" }, lt.role + (lt.kit ? " · do Studio" : "")) : null,
      h("div", { class: "acts" },
        h("button", { class: "small" + (on ? " on" : ""), onclick: () => (on ? cmd("lt.hide") : cmd("lt.show", { name: lt.name, role: lt.role || "" })) }, on ? "Tirar" : "Mostrar"),
        lt.kit ? null : h("button", { class: "small ghost", onclick: () => cmd("lts.set", { list: S.settings.lowerThirds.filter((x) => x !== S.settings.lowerThirds.find((y) => y.name === lt.name)) }) }, "Apagar")));
  })));
}
$("#lt-add").onclick = () => {
  const name = $("#lt-name").value.trim(); if (!name) return;
  cmd("lts.set", { list: S.settings.lowerThirds.concat([{ name, role: $("#lt-role").value.trim() }]) });
  $("#lt-name").value = ""; $("#lt-role").value = "";
};

/* ------------------------------------------------------------------ áudio */

function renderAudioInfo() {
  const s = S;
  $("#audio-dev").textContent = "Entrada: " + (s.audioDevice ? s.audioDevice.name : "—") + (s.audioError ? " · " + s.audioError : "");
  const l = s.lark;
  $("#lark-status").textContent = l.connected
    ? (l.status ? l.status.mics.map((m, i) => `Mic ${i + 1}: ${m.connected ? (m.battery ?? "?") + "%" + (m.muted ? " (mudo no transmissor)" : "") : "desligado"}`).join(" · ") + (l.status.stereo ? " · estéreo" : " · mono/segurança") : "lendo…")
    : l.needsPermission ? "O receptor está no USB do celular: permita o acesso na tela do celular."
    : "O receptor não está no USB do celular. Se ele estiver no PC, o app do desktop cuida dele.";
}

function buildAudio() {
  const a = (s) => s.settings.audio;
  const gain = (i) => range(`Ganho do Mic ${i + 1}`, -12, 12, 1, (s) => a(s).gainDb[i] ?? 0, (v) => { const g = a(S).gainDb.slice(); g[i] = v; set.audio({ gainDb: g }); }, (v) => v + " dB");
  const mute = (i) => check(`Mic ${i + 1} mudo`, (s) => a(s).muted[i], (v) => { const m = a(S).muted.slice(); m[i] = v; set.audio({ muted: m }); });
  $("#audio-form").append(
    field("Fonte", chips([["auto", "Automático"], ["usb", "USB (Lark)"], ["interno", "Celular"]], (s) => a(s).source, (v) => set.audio({ source: v }))),
    field("Mistura", chips([["mix", "Mics juntos"], ["estereo", "Estéreo"], ["mic1", "Só Mic 1"], ["mic2", "Só Mic 2"]], (s) => a(s).routing, (v) => set.audio({ routing: v }))),
    h("div", { class: "row" }, mute(0), mute(1), check("Trocar os canais", (s) => a(s).swap, (v) => set.audio({ swap: v }))),
    gain(0), gain(1),
    range("Ganho geral", -12, 12, 1, (s) => a(s).masterGainDb, (v) => set.audio({ masterGainDb: v }), (v) => v + " dB"),
  );
  const lp = (s) => s.settings.audio.lark;
  $("#lark-form").append(
    field("Ganho", chips([1, 2, 3, 4, 5, 6].map((g) => [g, String(g)]), (s) => lp(s).gain, (v) => set.lark({ gain: +v }))),
    field("Redução de ruído", chips([[-1, "Desligada"], [0, "Baixa"], [1, "Média"], [2, "Alta"]], (s) => lp(s).noise, (v) => set.lark({ noise: +v }))),
    field("Equalização", chips([[1, "Equilibrada"], [2, "Grave"], [3, "Brilhante"]], (s) => lp(s).eq, (v) => set.lark({ eq: +v }))),
    field("Reverberação", chips([[-1, "Desligada"], [0, "Pouca"], [1, "Média"], [2, "Muita"]], (s) => lp(s).reverb, (v) => set.lark({ reverb: +v }))),
  );
  $("#btn-test").onclick = () => { cmd("audio.test"); $("#btn-play-test").disabled = true; setTimeout(() => ($("#btn-play-test").disabled = false), 6000); };
  $("#btn-play-test").onclick = () => { const au = $("#test-audio"); au.hidden = false; au.src = withToken("/api/teste.wav") + "&t=" + Date.now(); au.play().catch(() => {}); };
  $("#wiz-start").onclick = () => cmd("audio.wizard.start");
  $("#wiz-finish").onclick = () => cmd("audio.wizard.finish");
  $("#lark-identify").onclick = () => cmd("lark.identify", { on: true });
  $("#lark-refresh").onclick = () => cmd("lark.refresh");
}

/* ------------------------------------------------------------------ saídas */

function renderOutputs() {
  const s = S;
  put($("#out-status"), 
    h("span", {}, "YouTube"), h("span", {}, s.live.state.replace("_", " ") + (s.live.detail ? " · " + s.live.detail : "") + (s.live.state === "ao_vivo" ? " · " + tempo(s.live.seconds) : "")),
    h("span", {}, "Gravação"), h("span", {}, s.record.active ? `${tempo(s.record.seconds)} · ${tamanho(s.record.bytes)}${s.record.take ? " · " + s.record.take : ""}` : s.record.last ? "última: " + s.record.last : "parada"),
    h("span", {}, "OBS (RTSP)"), h("span", {}, s.rtspClients ? s.rtspClients + " conectado(s)" : "ninguém puxando"),
    h("span", {}, "Pasta"), h("span", {}, s.pasta ? s.pasta.data + " " + s.pasta.nome : "a do dia (criada ao gravar)"),
  );
  $("#rtsp-hint").textContent = `O OBS puxa o programa em rtsp://${s.device.ip || "<ip do celular>"}:8554/ — ou rtsp://127.0.0.1:8554/ pelo cabo, com o app do desktop. Para o Google Meet, use a câmera virtual do OBS.`;
}

function buildOutputs() {
  const st = (s) => s.settings.stream;
  $("#out-form").append(
    text("Chave de transmissão do YouTube", (s) => st(s).youtubeKey, (v) => set.stream({ youtubeKey: v.trim() }), { type: "password", autocomplete: "off" }),
    text("Servidor RTMP", (s) => st(s).rtmpUrl, (v) => set.stream({ rtmpUrl: v.trim() })),
    range("Qualidade da transmissão", 2000, 12000, 500, (s) => st(s).bitrateKbps, (v) => set.stream({ bitrateKbps: v }), (v) => (v / 1000).toFixed(1) + " Mbps"),
    range("Qualidade da gravação", 8000, 40000, 1000, (s) => s.settings.record.bitrateKbps, (v) => set.record({ bitrateKbps: v }), (v) => (v / 1000).toFixed(0) + " Mbps"),
    field("Formato", chips([["16:9", "16:9 (YouTube, Meet)"], ["9:16", "9:16 (Reels, Shorts)"]], (s) => s.settings.video.format, (v) => set.video({ format: v }))),
    field("Quadros por segundo", chips([[30, "30"], [60, "60"]], (s) => s.settings.video.fps, (v) => set.video({ fps: +v }))),
  );
}

/* ------------------------------------------------------------------ pastas */

let pastaAberta = null;
async function loadPastas() {
  try {
    const list = await (await api("/api/pastas")).json();
    put($("#pastas"), h("div", { class: "list" }, list.length ? list.map((p) => {
      const on = S && S.settings.activePasta === p.caminho;
      return h("div", { class: "item" + (on ? " on" : "") },
        h("strong", {}, p.data + " " + p.nome),
        h("span", { class: "sub" }, `${TIPOS[p.tipo] || p.tipo} · ${p.arquivos} arquivo(s), ${tamanho(p.bytes)} · ${p.termos} termo(s) · direitos: ${p.direitos} · no OneDrive: ${p.sincronizados}/${p.arquivos}`),
        h("div", { class: "acts" },
          h("button", { class: "small" + (on ? " on" : ""), onclick: () => { cmd("pasta.select", { caminho: p.caminho }); setTimeout(loadPastas, 300); } }, on ? "Ativa" : "Usar"),
          h("button", { class: "small ghost", onclick: () => openPasta(p.caminho) }, "Arquivos")));
    }) : h("p", { class: "muted" }, "Nenhuma pasta ainda: a primeira gravação cria a do dia.")));
    if (pastaAberta) openPasta(pastaAberta);
  } catch (e) { if (e.message !== "pin") toast("Não deu para ler as pastas", "erro"); }
}

async function openPasta(caminho) {
  pastaAberta = caminho;
  const files = await (await api("/api/arquivos?caminho=" + encodeURIComponent(caminho))).json();
  const marcados = new Set();
  const enc = (p) => p.split("/").map(encodeURIComponent).join("/");
  const send = h("button", { class: "small", disabled: true, onclick: async () => {
    if (!(await confirmar(`Enviar ${marcados.size} arquivo(s) ao banco do Studio?`))) return;
    cmd("studio.send", { caminho, nomes: [...marcados] });
  } }, "Enviar ao Studio");
  put($("#arquivos"), 
    h("h3", {}, caminho.split("/").pop()),
    ...files.map((f) => h("div", { class: "file" },
      f.tipo === "video" || f.tipo === "foto" ? h("input", { type: "checkbox", onchange: (e) => { e.target.checked ? marcados.add(f.nome) : marcados.delete(f.nome); send.disabled = !marcados.size; } }) : h("span"),
      h("span", {}, f.nome, h("span", { class: "muted small" }, ` · ${tamanho(f.bytes)}${f.duracao ? " · " + tempo(f.duracao) : ""}${f.sincronizado ? " · no OneDrive" : ""}${f.studio ? " · no Studio" : ""}`)),
      h("a", { class: "button ghost small", href: withToken("/media/" + enc(f.caminho)), download: f.nome.split("/").pop() }, "Baixar"))),
    h("div", { class: "row" }, send),
  );
}

function buildPastaForm() {
  let tipo = "evento";
  const nome = h("input", { placeholder: "Nome (ex.: Oficina de neurociência na escola)" });
  const local = h("input", { placeholder: "Local" });
  const data = h("input", { type: "date", value: new Date().toISOString().slice(0, 10) });
  const pessoas = h("input", { type: "checkbox", checked: true });
  const quem = h("textarea", { rows: 3, placeholder: "Quem aparece (um por linha)" });
  const tipos = h("div", { class: "chips" }, Object.entries(TIPOS).map(([k, t]) => h("button", { class: "small" + (k === tipo ? " on" : ""), "data-k": k, onclick: (e) => {
    tipo = k; $$("button", tipos).forEach((b) => b.classList.toggle("on", b.dataset.k === k)); e.preventDefault();
  } }, t)));
  $("#pasta-form").append(tipos, nome, h("div", { class: "row" }, data, local), h("label", { class: "toggle" }, pessoas, h("span", {}, "Aparecem pessoas identificáveis")), quem,
    h("button", { class: "primary", onclick: () => {
      if (!nome.value.trim()) return toast("Dê um nome à pasta", "aviso");
      cmd("pasta.create", { tipo, nome: nome.value.trim(), data: data.value, local: local.value.trim(), pessoas: pessoas.checked,
        retratados: quem.value.split("\n").map((x) => x.trim()).filter(Boolean) });
      nome.value = ""; local.value = ""; quem.value = "";
      setTimeout(loadPastas, 500);
    } }, "Criar e usar"));
}

/* ------------------------------------------------------------------ Studio */

let studioSig = "";
function renderStudio() {
  const st = S.studio;
  $("#studio-who").textContent = st.email ? "Conta do SOMA: " + st.email + (st.busy ? " · " + st.busy : "") : "Entre com a conta do SOMA na tela do celular (Ajustes → Studio).";
  $("#btn-pubs").disabled = !st.email;
  const sig = JSON.stringify([st.pub, st.take, S.record.active]);
  if (sig === studioSig) return;
  studioSig = sig;
  if (!st.pub) { put($("#takes"), ); return; }
  const p = st.pub, t = p.takes[st.take];
  put($("#takes"), 
    h("h3", {}, p.codigo + " · " + p.titulo),
    p.orientacao ? h("p", { class: "muted small" }, "Formato: " + p.orientacao.replace("x", ":")) : null,
    h("div", { class: "list" }, p.takes.map((tk, i) => h("div", { class: "item" + (i === st.take ? " on" : ""), onclick: () => cmd("studio.take", { index: i }) },
      h("strong", {}, `${i + 1}. ${tk.titulo}`), tk.fala ? h("span", { class: "sub" }, tk.fala) : null))),
    h("div", { class: "row" },
      h("button", { class: "ghost", disabled: st.take <= 0, onclick: () => cmd("studio.take", { index: st.take - 1 }) }, "‹"),
      S.record.active ? h("button", { class: "rec on", onclick: () => cmd("rec.stop") }, "■ Parar o take")
        : h("button", { class: "rec", disabled: !t, onclick: () => cmd("rec.take") }, "● Gravar take " + (st.take + 1)),
      h("button", { class: "ghost", disabled: st.take >= p.takes.length - 1, onclick: () => cmd("studio.take", { index: st.take + 1 }) }, "›")),
  );
}
$("#btn-pubs").onclick = async () => {
  put($("#pubs"), h("p", { class: "muted small" }, "Buscando…"));
  try {
    const list = await (await api("/api/publicacoes")).json();
    put($("#pubs"), h("div", { class: "list" }, list.length ? list.map((p) => h("div", {
      class: "item" + (S.studio.pub && S.studio.pub.id === p.id ? " on" : ""), onclick: () => cmd("studio.pub", { id: p.id }),
    }, h("strong", {}, p.codigo + " · " + p.titulo), h("span", { class: "sub" }, `${p.status} · ${p.takes.length} take(s) · ${p.pessoas.length} pessoa(s)`)))
      : h("p", { class: "muted" }, "Nenhuma publicação de vídeo com kit.")));
  } catch { put($("#pubs"), h("p", { class: "err" }, "Não deu para buscar as publicações")); }
};

/* ------------------------------------------------------------------ OM7 */

let om7Sig = "";
function renderOm7() {
  const o = S.om7;
  put($("#om7-status"), 
    h("span", {}, "Estado"), h("span", {}, o.state + (o.name ? " · " + o.name : "") + (o.moving ? " · em movimento" : "")),
    h("span", {}, "Bateria"), h("span", {}, o.battery != null ? o.battery + "%" + (o.charging ? " (carregando)" : "") : "—"),
    h("span", {}, "Notificações"), h("span", {}, `${o.received} quadros${o.badCrc ? ` · ${o.badCrc} com CRC errado` : ""}${o.notifying ? "" : " · FFF4 desligado"}`),
    h("span", {}, "Serviços"), h("span", {}, o.services.join(", ") || "—"),
    o.error ? h("span", {}, "Erro") : null, o.error ? h("span", { class: "err" }, o.error) : null,
  );
  const sig = JSON.stringify([o.found, o.name, o.writes, o.groups]);
  if (sig === om7Sig) return;
  om7Sig = sig;
  put($("#om7-found"), ...o.found.map((n) => h("button", { class: "small" + (o.name === n ? " on" : ""), onclick: () => cmd("om7.connect", { name: n }) }, n)));
  $("#om7-writes").textContent = o.writes.slice(-12).map((w) =>
    `[${w.label}] seq ${w.seq} ${w.key} gatt=${w.gattStatus ?? "…"} resposta=${w.response ?? "—"}${w.responseMs != null ? ` (${w.responseMs} ms)` : ""}\n  ${w.hex}`).join("\n") || "nenhuma";
  $("#om7-groups").textContent = o.groups.map((g) => `${g.key} de ${g.sender}: ${g.count} (${g.perSecond.toFixed(1)}/s)  ${g.lastPayload}`).join("\n") || "nada ainda";
}
$("#om7-scan").onclick = () => cmd("om7.scan");
$("#om7-neutral").onclick = () => cmd("om7.neutral", { ack: true });
$("#om7-stop").onclick = () => cmd("om7.stop");
$("#om7-off").onclick = () => cmd("om7.disconnect");
$("#om7-motion").onclick = async () => {
  if (await confirmar("O gimbal vai girar devagar para um lado por 0,3 s, parar, voltar e parar de novo. Deixe espaço livre em volta e o celular bem preso. Parar manda velocidade zero a qualquer momento.")) cmd("om7.motion", { speed: 300, tenths: 3 });
};
joystick($("#om7-pad"), $("#om7-knob"), (v) => cmd("om7.speed", { yaw: Math.round(curve(v.x) * 600), pitch: Math.round(-curve(v.y) * 600), tenths: 4 }), () => cmd("om7.stop"), 250);

/* ------------------------------------------------------------------ ajustes */

function buildSettings() {
  const v = (s) => s.settings.video;
  $("#device-form").append(
    text("Nome do aparelho na rede", (s) => s.settings.deviceName, (x) => cmd("device.name", { name: x })),
    h("p", { class: "muted small" }, "O PIN e a conta do SOMA ficam na tela do celular."),
  );
  $("#video-form").append(
    select("Lente", S.camera.options.map((o) => [o.id, o.label + (o.has4k ? "" : " (sem 4K)")]).concat([["", "Principal (padrão)"]]),
      (s) => s.settings.video.cameraId ?? "", (x) => set.video({ cameraId: x || null })),
    check("Captura em 4K (zoom digital sem perda até 2×)", (s) => v(s).capture4k, (x) => set.video({ capture4k: x })),
    select("Rotação", [["-1", "Automática (pela posição do celular)"], ["0", "0°"], ["90", "90°"], ["180", "180°"], ["270", "270°"]], (s) => v(s).rotation, (x) => set.video({ rotation: +x })),
    check("Rastrear pessoas", (s) => v(s).tracking, (x) => set.video({ tracking: x })),
    check("Foco e exposição seguem o que está no ar", (s) => v(s).focusFollows, (x) => set.video({ focusFollows: x })),
    check("Espaço à frente de quem anda", (s) => v(s).leadRoom, (x) => set.video({ leadRoom: x })),
    check("Travar a exposição", (s) => v(s).aeLock, (x) => set.video({ aeLock: x })),
    check("Travar o balanço de branco", (s) => v(s).awbLock, (x) => set.video({ awbLock: x })),
    range("Exposição", -8, 8, 1, (s) => v(s).exposure, (x) => set.video({ exposure: x }), (x) => (x > 0 ? "+" : "") + x),
    range("Suavidade dos movimentos", 0, 1, 0.05, (s) => v(s).smoothness, (x) => set.video({ smoothness: x }), (x) => (x < 0.3 ? "lenta" : x > 0.7 ? "rápida" : "média")),
    range("Zoom máximo", 1, 6, 0.5, (s) => v(s).maxZoom, (x) => set.video({ maxZoom: x }), (x) => x + "×"),
  );
  $("#logs-link").href = withToken("/api/logs");
  $("#om7-report").href = withToken("/api/om7.txt");
}

function build() {
  buildAuto();
  buildCovers();
  buildAudio();
  buildOutputs();
  buildPastaForm();
  buildSettings();
}

start();
