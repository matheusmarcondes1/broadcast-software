// O celular de mentira: fala o protocolo 2 (HTTP + WebSocket) para desenvolver
// e testar o controle e o estúdio sem o aparelho. `npm run mock` e, em outro
// terminal, `npm run dev`; ou `node mock/server.mjs --dist` para servir o build.
// MOCK_FRAME=/caminho/foto.jpg usa uma foto de verdade como imagem da câmera.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import jpeg from "jpeg-js";

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, "../../android/app/src/main/assets");
const dist = path.resolve(here, "../dist");
const PORT = Number(process.env.PORT ?? 8090);
const SERVE_DIST = process.argv.includes("--dist");
const PIN = "246810";
const TOKEN = "mock-token";
const AUTH = !process.argv.includes("--sem-pin");

/* ---------------- o estado ---------------- */
const now = () => Math.floor(Date.now() / 1000);
const mic = (id, label, extra = {}) => ({ id, label, available: true, muted: false, gainDb: 0, highPass: true, gate: false, battery: null, note: null, ...extra });
const state = {
  device: { name: "Galaxy Note10+", version: "2.0.0-mock", battery: 64, charging: false, temperature: 37.4, thermal: 1, freeBytes: 82e9, ip: "192.168.0.42", usb: false, httpPort: 8080, rtspPort: 8554, protocol: 2 },
  vitals: { etaMin: 96, etaKind: "descarga", ratePerHour: -24, tempTrend: 0.6, tempWarn: 40, tempCritical: 45, level: "ok", reason: null, headroom: 0.62 },
  camera: { options: [{ id: "0", label: "Principal", focal: 4.3, fovDeg: 77, has4k: true }, { id: "2", label: "Grande-angular", focal: 2.2, fovDeg: 123, has4k: true }], id: "0", width: 3840, height: 2160, fps: 30, frameW: 1920, frameH: 1080, rotation: 0, stalled: false, error: null, exposureRange: [-8, 8], saver: false },
  video: { cameraId: null, capture4k: true, fps: 30, orientation: "horizontal", flip: false, exposure: 0, aeLock: false, awbLock: false, maxZoom: 4, thermalSaver: true },
  view: { zoom: 1, cx: 0.5, cy: 0.5, moving: false, maxZoom: 4, losslessZoom: 2 },
  scenes: [
    { id: "geral", name: "Plano geral", yaw: 0, pitch: 0, zoom: 1, cx: 0.5, cy: 0.5, transitionMs: 2000, useGimbal: true },
    { id: "medio", name: "Plano médio", yaw: -8, pitch: 2, zoom: 1.6, cx: 0.5, cy: 0.5, transitionMs: 1800, useGimbal: true },
    { id: "ana", name: "Ana, de perto", yaw: -24, pitch: 4, zoom: 2.4, cx: 0.5, cy: 0.45, transitionMs: 1600, useGimbal: true },
    { id: "bruno", name: "Bruno, de perto", yaw: 22, pitch: 3, zoom: 2.4, cx: 0.5, cy: 0.45, transitionMs: 1600, useGimbal: true },
    { id: "quadro", name: "Quadro branco", yaw: 58, pitch: 10, zoom: 1.8, cx: 0.5, cy: 0.5, transitionMs: 2400, useGimbal: true },
    { id: "seguir", name: "Seguindo quem fala", yaw: 0, pitch: 0, zoom: 1.8, cx: 0.5, cy: 0.5, transitionMs: 1600, useGimbal: true, follow: true },
  ],
  activeScene: "geral",
  moves: [{ id: "varre", name: "Varredura lenta", loop: true, steps: [{ yaw: -30, pitch: 2, zoom: 1.2, ms: 6000, holdMs: 1000 }, { yaw: 30, pitch: 2, zoom: 1.2, ms: 6000, holdMs: 1000 }] }],
  gimbal: { state: "pronto", name: "OM7-3F2A", found: [], battery: 81, yaw: 0, pitch: 0, calibrated: true, moving: false, runningMove: null, error: null },
  gimbalSettings: { device: "OM7-3F2A", autoConnect: true, speed: 0.55, invertPitch: false },
  covers: { background: "canelado-synapse", texts: { texto: { title: "Já voltamos", subtitle: "Estamos ajustando a câmera.", extra: "" }, abertura: { title: "NeuroDynamics ao vivo", subtitle: "Conversa aberta com a equipe", extra: "" } }, lang: "pt", uploaded: [], logoBug: false, fadeMs: 600 },
  backgrounds: [
    ...[["canelado-synapse", "Canelado Synapse"], ["flautas-teal", "Flautas teal"], ["martelado-glacial", "Martelado glacial"], ["tijolos-de-vidro", "Tijolos de vidro"], ["vidro-liquido", "Vidro líquido"], ["canelado-ondulado", "Canelado ondulado"], ["fresnel-prata", "Fresnel prata"], ["ondas-lavanda", "Ondas lavanda"], ["prisma", "Prisma"], ["nevoa-canelada", "Névoa canelada"], ["diagonal-coral", "Diagonal coral"], ["voronoi", "Voronoi"]]
      .map(([id, name]) => ({ id, name, kind: "papel", style: id, family: "cortex", file: null })),
    { id: "ceu", name: "Céu", kind: "gerado", style: "ceu", family: "cortex", file: null },
    { id: "preto", name: "Preto", kind: "gerado", style: "chapado", family: "sulco", file: null },
  ],
  cover: null,
  lowerThirds: [{ name: "Ana Ribeiro", role: "Neurocientista, NeuroDynamics" }, { name: "Bruno Lima", role: "Engenharia de produto" }],
  lowerThird: null,
  lowerThirdStyle: { estilo: "escuro", position: "esq" },
  stingPlaying: false,
  audio: {
    mics: [mic("lark1", "Lark 1", { battery: 78 }), mic("lark2", "Lark 2", { battery: 15 }), mic("phone", "Celular", { available: false, note: "Desligado enquanto o Lark está no USB" })],
    masterMuted: false, masterGainDb: 0, sending: false, device: "Lark A1 (USB)", error: null, larkConnected: true, larkNeedsPermission: false,
    lark: { mics: [{ connected: true, battery: 78, muted: false }, { connected: true, battery: 15, muted: false }], gain: 4, noise: 1, eq: 1, reverb: -1, lights: true, stereo: true, raw: [] },
    phoneWithLark: false, coverMuted: false,
  },
  record: { active: false, seconds: 0, bytes: 0, last: null },
  live: { state: "parado", detail: null, seconds: 0, hasKey: true, bitrateKbps: 8000, rtmpUrl: "rtmp://a.rtmp.youtube.com/live2" },
  rtspClients: 0,
  people: [],
  photos: { last: null, count: 0, atMs: 0 },
  follow: { settings: { enabled: true, smoothness: 0.45, useGimbal: true }, active: false, available: true, target: null, people: [], rate: 0, note: null },
};
const settings = { pin: PIN, audio: { lark1: { muted: false, gainDb: 0, highPass: true, gate: false } } };

// histórico de bateria e temperatura: 2 h, um ponto a cada 30 s
const vitals = [];
for (let i = 240; i >= 0; i--) {
  const t = now() - i * 30;
  const k = (240 - i) / 240;
  vitals.push({ t, battery: Math.round(100 - k * 36), temperature: +(31 + k * 6.4 + Math.sin(i / 9) * 0.4).toFixed(1), charging: false, thermal: k > 0.7 ? 1 : 0 });
}

/* ---------------- quadros de imagem ---------------- */
const realFrame = process.env.MOCK_FRAME && fs.existsSync(process.env.MOCK_FRAME) ? fs.readFileSync(process.env.MOCK_FRAME) : null;
function synthFrame(w, h, t, crop) {
  const data = Buffer.alloc(w * h * 4);
  const zoom = crop ? state.view.zoom : 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = ((x / w - 0.5) / zoom + 0.5 + state.gimbal.yaw / 180);
      const v = ((y / h - 0.5) / zoom + 0.5 - state.gimbal.pitch / 120);
      const i = (y * w + x) * 4;
      // uma sala escura: parede em Cortex, mesa, duas pessoas (círculos) e um quadro
      let r = 8 + v * 18, g = 22 + v * 40, b = 20 + v * 34;
      if (v > 0.72) { r = 40; g = 34; b = 30; }
      const p1 = Math.hypot(u - 0.36, (v - 0.5) * 1.4), p2 = Math.hypot(u - 0.66, (v - 0.52) * 1.4);
      if (p1 < 0.09 || p2 < 0.09) { r = 190; g = 150; b = 125; }
      if ((v > 0.62 && v < 0.75) && (Math.abs(u - 0.36) < 0.12 || Math.abs(u - 0.66) < 0.12)) { r = 20; g = 70; b = 64; }
      if (u > 0.82 && u < 0.98 && v > 0.22 && v < 0.5) { r = 220; g = 226; b = 222; }
      const s = Math.sin((u * 6 + t) * 2) * 4;
      data[i] = Math.max(0, Math.min(255, r + s)); data[i + 1] = Math.max(0, Math.min(255, g + s)); data[i + 2] = Math.max(0, Math.min(255, b + s)); data[i + 3] = 255;
    }
  }
  return jpeg.encode({ data, width: w, height: h }, 70).data;
}
let frameCache = { t: 0, program: null, camera: null };
function frames() {
  const t = Date.now();
  if (t - frameCache.t > 120) {
    const vert = state.video.orientation === "vertical";
    const [w, h] = vert ? [270, 480] : [480, 270];
    frameCache = { t, program: realFrame ?? synthFrame(w, h, t / 1000, true), camera: realFrame ?? synthFrame(w, h, t / 1000, false) };
  }
  return frameCache;
}

/* ---------------- telas (miniaturas em SVG) ---------------- */
const ESPERA = { breve: ["Iniciaremos em breve", "Já já a transmissão começa."], voltamos: ["Voltamos já", "Fique por aqui."], pausa: ["Intervalo", "Voltamos em instantes."], fim: ["Obrigado por assistir", "Até a próxima."], tecnico: ["Estamos ajustando o sinal", "Já voltamos."] };
function coverSvg(q) {
  const kind = q.get("kind") ?? "voltamos";
  const vert = state.video.orientation === "vertical";
  const [W, H] = vert ? [270, 480] : [480, 270];
  const bg = q.get("bg") ?? state.covers.background;
  const t = state.covers.texts[kind];
  const [title, sub] = ESPERA[kind] ?? (kind === "fundo" || kind === "preto" ? ["", ""] : [q.get("title") ?? t?.title ?? "", q.get("subtitle") ?? t?.subtitle ?? ""]);
  const papel = state.backgrounds.find((b) => b.id === bg && b.kind === "papel");
  const sky = kind !== "preto" && bg !== "preto" && !papel;
  // o papel de parede da marca por trás, escurecido como no celular (só o fundo: sem véu)
  const foto = papel && kind !== "preto" ? `<image href="data:image/jpeg;base64,${fs.readFileSync(path.join(assets, "papeis", `${papel.id}-${vert ? "9x16" : "16x9"}.jpg`)).toString("base64")}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>${kind === "fundo" ? "" : `<rect width="${W}" height="${H}" fill="#050807" opacity="0.6"/>`}` : "";
  const stars = sky ? Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 97) % W}" cy="${(i * 53) % H}" r="${(i % 3) * 0.5 + 0.5}" fill="#A9CCC4" opacity="${0.2 + (i % 5) / 10}"/>`).join("") : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><radialGradient id="g" cx="0.3" cy="0.2" r="0.9"><stop offset="0" stop-color="#00594F"/><stop offset="0.6" stop-color="#00352F"/><stop offset="1" stop-color="#050807"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="${sky ? "url(#g)" : "#050807"}"/>${foto}${stars}
${title ? `<rect x="${W * 0.08}" y="${H * 0.52}" width="${W * 0.06}" height="2" fill="#CEDC00"/><text x="${W * 0.08}" y="${H * 0.66}" fill="#E8EDEB" font-family="Archivo, sans-serif" font-weight="700" font-size="${vert ? 22 : 26}">${title}</text><text x="${W * 0.08}" y="${H * 0.76}" fill="#9AA5A1" font-family="Archivo, sans-serif" font-size="${vert ? 11 : 12}">${sub}</text>` : ""}
</svg>`;
}

/* ---------------- HTTP ---------------- */
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ttf": "font/ttf", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const authed = (req, url) => !AUTH || url.searchParams.get("token") === TOKEN || req.headers.authorization === `Bearer ${TOKEN}`;
const json = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
function file(res, p) {
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": types[path.extname(p)] ?? "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  if (p === "/api/info") return json(res, 200, { app: "neurodynamics-broadcaster", name: state.device.name, version: state.device.version, protocol: 2, rtsp: 8554, auth: AUTH });
  if (p === "/api/login" && req.method === "POST") {
    let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
      const pin = (() => { try { return JSON.parse(body).pin; } catch { return null; } })();
      pin === settings.pin ? json(res, 200, { token: TOKEN }) : setTimeout(() => json(res, 401, { erro: "pin" }), 400);
    });
    return;
  }
  if (p.startsWith("/marca/")) return file(res, path.join(assets, p.slice(7)));
  if (p.startsWith("/api/")) {
    if (!authed(req, url)) return json(res, 401, { erro: "pin" });
    if (p === "/api/pin") return json(res, 200, { pin: settings.pin, ip: state.device.ip, port: 8080, token: TOKEN });
    if (p === "/api/state") return json(res, 200, state);
    if (p === "/api/vitals") return json(res, 200, vitals);
    if (p === "/api/program.jpg" || p === "/api/camera.jpg") { res.writeHead(200, { "Content-Type": "image/jpeg" }); return res.end(frames()[p.includes("program") ? "program" : "camera"]); }
    if (p === "/api/cover.jpg") { res.writeHead(200, { "Content-Type": "image/svg+xml", "Cache-Control": "no-cache" }); return res.end(coverSvg(url.searchParams)); }
    if (p === "/api/gallery") return json(res, 200, [
      { id: 101, name: "Broadcaster 2026-12-08 14.02.11.mp4", kind: "video", bytes: 1.8e9, dateMs: Date.now() - 3600e3, durationMs: 41 * 60e3 },
      { id: 102, name: "Broadcaster 2026-12-08 15.10.40.jpg", kind: "foto", bytes: 3.1e6, dateMs: Date.now() - 1200e3 },
    ]);
    if (p.startsWith("/api/gallery/") && p.endsWith("thumb.jpg")) { res.writeHead(200, { "Content-Type": "image/jpeg" }); return res.end(frames().camera); }
    if (p === "/api/cmd" && req.method === "POST") {
      let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => { const err = run(JSON.parse(body), null); json(res, err ? 400 : 200, err ? { ok: false, erro: err } : { ok: true }); });
      return;
    }
    if (p === "/api/background" && req.method === "POST") { const id = `img${Date.now()}`; state.covers.uploaded.push({ id, name: url.searchParams.get("name") ?? "Imagem", kind: "imagem", style: "", family: "cortex", file: id }); state.backgrounds.push(state.covers.uploaded.at(-1)); req.resume(); req.on("end", () => { publish(); json(res, 200, { id }); }); return; }
    if (p === "/api/logs") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("registro de mentira\n"); }
    return json(res, 404, { erro: "não existe no simulador" });
  }
  if (SERVE_DIST) {
    if (p === "/") return file(res, path.join(dist, "controle.html"));
    if (p === "/estudio") return file(res, path.join(dist, "estudio.html"));
    return file(res, path.join(dist, p));
  }
  res.writeHead(404); res.end("use npm run dev (o Vite serve as páginas) ou --dist");
});

/* ---------------- WebSocket ---------------- */
const wss = new WebSocketServer({ noServer: true });
const clients = new Set();
server.on("upgrade", (req, sock, head) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname !== "/ws") return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => {
    if (!authed(req, url)) { ws.close(4001, "pin"); return; }
    const id = url.searchParams.get("id") ?? String(Math.random());
    for (const c of clients) if (c.person.id === id) { clients.delete(c); c.ws.close(4000, "substituída"); }
    const kind = url.searchParams.get("kind") === "estudio" ? "estudio" : "controle";
    const ua = req.headers["user-agent"] ?? "";
    const device = /Electron/.test(ua) ? "Estúdio" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : "Linux";
    const c = { ws, want: {}, person: { id, name: url.searchParams.get("name") || (kind === "estudio" ? "Estúdio" : "Controle"), verified: false, device, kind, since: now(), ip: req.socket.remoteAddress?.replace("::ffff:", "") ?? "" }, trusted: !AUTH };
    clients.add(c);
    ws.send(JSON.stringify({ t: "hello", you: id, trusted: c.trusted, version: state.device.version }));
    publishPeople();
    ws.send(JSON.stringify({ t: "vitals", points: vitals }));
    ws.on("message", (raw) => {
      let m; try { m = JSON.parse(String(raw)); } catch { return; }
      const err = run(m, c);
      if (err) ws.send(JSON.stringify({ t: "toast", text: err, kind: "erro" }));
    });
    ws.on("close", () => { clients.delete(c); publishPeople(); });
  });
});

function send(c, obj) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(obj)); }
function toast(text, kind = "ok") { for (const c of clients) send(c, { t: "toast", text, kind }); }
function publish() { for (const c of clients) send(c, { t: "state", state }); }
function publishPeople() { state.people = [...clients].map((c) => c.person); publish(); }

/* ---------------- comandos ---------------- */
let joy = { x: 0, y: 0 }, zoomRate = 0, zoomAnim = null, moveTimer = null;
function run(m, c) {
  const S = state;
  switch (m.c) {
    case "hello": if (c) { if (m.name && !c.person.verified) c.person.name = String(m.name).slice(0, 40); if (m.kind) c.person.kind = m.kind; if (m.soma) { c.person.verified = true; } publishPeople(); } return null;
    case "want": if (c) c.want = m; return null;
    case "person.kick": { const t = [...clients].find((x) => x.person.id === m.id); if (!t) return "Essa pessoa já saiu"; t.ws.close(4003, "removido"); toast(`${t.person.name} foi removido do controle`); return null; }
    case "person.unban": return null;
    case "pin.new": settings.pin = String(100000 + Math.floor(Math.random() * 899999)); toast(`PIN novo: ${settings.pin}`); break;
    case "scene.go": { const s = S.scenes.find((x) => x.id === m.id); if (!s) return "cena não existe"; S.activeScene = s.id; animateTo(s.yaw, s.pitch, s.zoom, s.transitionMs); updateFollow(); break; }
    case "scene.save": { const id = m.id ?? `cena${Date.now()}`; const s = { id, name: m.name ?? "Cena nova", yaw: S.gimbal.yaw, pitch: S.gimbal.pitch, zoom: S.view.zoom, cx: 0.5, cy: 0.5, transitionMs: 2000, useGimbal: true }; const i = S.scenes.findIndex((x) => x.id === id); if (i >= 0) S.scenes[i] = { ...S.scenes[i], yaw: s.yaw, pitch: s.pitch, zoom: s.zoom, name: m.name ?? S.scenes[i].name }; else S.scenes.push(s); S.activeScene = id; break; }
    case "scenes.set": S.scenes = m.scenes; break;
    case "moves.set": S.moves = m.moves; break;
    case "move.run": S.gimbal.runningMove = m.id; runMove(m.id); break;
    case "move.stop": S.gimbal.runningMove = null; clearTimeout(moveTimer); break;
    case "gimbal.joy": joy = { x: m.x ?? 0, y: m.y ?? 0 }; if (joy.x || joy.y) { S.activeScene = null; updateFollow(); } return null;
    case "gimbal.calibrate": S.gimbal.yaw = 0; S.gimbal.pitch = 0; S.gimbal.calibrated = true; toast("Centro do gimbal calibrado"); break;
    case "gimbal.scan": S.gimbal.state = "buscando"; publish(); setTimeout(() => { S.gimbal.found = ["OM7-3F2A"]; S.gimbal.state = "desligado"; publish(); }, 1500); return null;
    case "gimbal.connect": S.gimbal = { ...S.gimbal, state: "pronto", name: m.name, found: [] }; break;
    case "gimbal.disconnect": S.gimbal.state = "desligado"; break;
    case "gimbal.settings": S.gimbalSettings = m.gimbal; break;
    case "zoom.rate": zoomRate = m.r ?? 0; if (zoomRate) { S.activeScene = null; updateFollow(); } return null;
    case "zoom.set": animateTo(S.gimbal.yaw, S.gimbal.pitch, m.zoom, m.ms ?? 400, false); break;
    case "cover.show": S.cover = { kind: m.kind, title: S.covers.texts[m.kind]?.title ?? "", subtitle: S.covers.texts[m.kind]?.subtitle ?? "", background: S.covers.background, extra: "", lang: S.covers.lang }; S.audio.coverMuted = ["voltamos", "breve", "pausa", "fim", "tecnico", "preto", "fundo"].includes(m.kind); break;
    case "cover.hide": S.cover = null; S.audio.coverMuted = false; updateFollow(); break;
    case "covers.set": S.covers = { ...m.covers, uploaded: S.covers.uploaded }; break;
    case "background.remove": S.covers.uploaded = S.covers.uploaded.filter((b) => b.id !== m.id); S.backgrounds = S.backgrounds.filter((b) => b.id !== m.id); break;
    case "sting.play": break;
    case "lt.show": S.lowerThird = { name: m.name, role: m.role ?? "" }; break;
    case "lt.hide": S.lowerThird = null; break;
    case "lts.set": S.lowerThirds = m.list; break;
    case "lt.style": S.lowerThirdStyle = m.style; break;
    case "logo.bug": S.covers.logoBug = !!m.on; break;
    case "rec.start": S.record = { active: true, seconds: 0, bytes: 0, last: null }; S.audio.sending = true; toast("Gravando"); break;
    case "rec.stop": S.record = { active: false, seconds: 0, bytes: 0, last: "Broadcaster 2026-12-08.mp4" }; S.audio.sending = S.live.state !== "parado"; toast("Gravação salva na galeria"); break;
    case "photo": S.photos = { last: "foto.jpg", count: S.photos.count + 1, atMs: Date.now() }; toast("Foto salva na galeria", "foto"); break;
    case "live.start": S.live.state = "conectando"; publish(); setTimeout(() => { S.live.state = "ao_vivo"; S.live.seconds = 0; S.audio.sending = true; publish(); }, 1500); return null;
    case "live.stop": S.live.state = "parado"; S.audio.sending = S.record.active; break;
    case "mic.set": { const k = S.audio.mics.find((x) => x.id === m.id); if (!k) return "microfone não existe"; Object.assign(k, m.mic); break; }
    case "audio.set": S.audio.masterMuted = m.audio.masterMuted; break;
    case "audio.mute": S.audio.masterMuted = m.on ?? !S.audio.masterMuted; break;
    case "lark.profile": case "lark.identify": case "lark.refresh": break;
    case "video.set": if ((S.record.active || S.live.state !== "parado") && m.video.orientation !== S.video.orientation) { toast("Pare a gravação e a live para trocar a orientação", "aviso"); return null; } S.video = m.video; break;
    case "stream.set": if (m.stream.youtubeKey) S.live.hasKey = true; S.live.bitrateKbps = m.stream.bitrateKbps; break;
    case "stream.clearKey": S.live.hasKey = false; break;
    case "record.set": break;
    case "device.name": S.device.name = m.name; break;
    case "follow.set": S.follow.settings = m.follow; updateFollow(); break;
    case "follow.next": { const v = [...S.follow.people].sort((a, b) => a.x - b.x); if (v.length) { const i = v.findIndex((p) => p.id === S.follow.target); S.follow.target = v[(i + 1) % v.length].id; } break; }
    case "follow.target": if (S.follow.people.some((p) => p.id === m.id)) S.follow.target = m.id; break;
    default: return `comando desconhecido: ${m.c}`;
  }
  publish();
  return null;
}

/* o seguimento: duas pessoas andando devagar na frente da câmera */
function updateFollow() {
  const f = state.follow;
  const sc = state.scenes.find((x) => x.id === state.activeScene && x.follow);
  f.note = !sc ? null : !f.settings.enabled ? "O seguimento está desligado" : state.cover ? "Parado enquanto há uma tela no ar" : null;
  f.active = !!sc && !f.note;
  if (!f.active) { f.people = []; f.target = null; f.rate = 0; }
}
setInterval(() => {
  const f = state.follow;
  if (!f.active) return;
  const t = Date.now() / 1000;
  f.people = [
    { id: 3, x: +(0.18 + Math.sin(t / 5) * 0.06).toFixed(3), y: 0.22, w: 0.16, h: 0.66 },
    { id: 7, x: +(0.6 + Math.sin(t / 7 + 1) * 0.08).toFixed(3), y: 0.26, w: 0.14, h: 0.6 },
  ];
  if (!f.people.some((p) => p.id === f.target)) f.target = 7;
  const p = f.people.find((x) => x.id === f.target);
  state.view.cx = +(p.x + p.w / 2).toFixed(3); state.view.cy = 0.45;
  f.rate = 4.9;
  publish();
}, 250);

function animateTo(yaw, pitch, zoom, ms, gimbal = true) {
  clearInterval(zoomAnim);
  const a = { yaw: state.gimbal.yaw, pitch: state.gimbal.pitch, zoom: state.view.zoom };
  const t0 = Date.now();
  state.view.moving = true; state.gimbal.moving = gimbal;
  zoomAnim = setInterval(() => {
    const k = Math.min(1, (Date.now() - t0) / ms);
    const e = 1 - (1 - k) ** 3;
    if (gimbal) { state.gimbal.yaw = a.yaw + (yaw - a.yaw) * e; state.gimbal.pitch = a.pitch + (pitch - a.pitch) * e; }
    state.view.zoom = a.zoom + (zoom - a.zoom) * e;
    if (k >= 1) { clearInterval(zoomAnim); state.view.moving = false; state.gimbal.moving = false; }
    publish();
  }, 100);
}
function runMove(id, i = 0) {
  const mv = state.moves.find((x) => x.id === id);
  if (!mv || state.gimbal.runningMove !== id) return;
  if (i >= mv.steps.length) { if (mv.loop) return runMove(id, 0); state.gimbal.runningMove = null; return publish(); }
  const s = mv.steps[i];
  animateTo(s.yaw, s.pitch, s.zoom, s.ms);
  moveTimer = setTimeout(() => runMove(id, i + 1), s.ms + s.holdMs);
}

/* ---------------- relógios ---------------- */
setInterval(() => {
  // joystick e zoom contínuo
  let changed = false;
  if (joy.x || joy.y) { state.gimbal.yaw = Math.max(-170, Math.min(170, state.gimbal.yaw + joy.x * 6)); state.gimbal.pitch = Math.max(-60, Math.min(60, state.gimbal.pitch + joy.y * 4)); changed = true; }
  if (zoomRate) { state.view.zoom = Math.max(1, Math.min(state.view.maxZoom, state.view.zoom * (1 + zoomRate * 0.05))); changed = true; }
  if (changed) publish();
}, 66);
setInterval(() => {
  if (state.record.active) { state.record.seconds++; state.record.bytes += 2e6; }
  if (state.live.state === "ao_vivo") state.live.seconds++;
  publish();
}, 1000);
setInterval(() => {
  const p = { t: now(), battery: Math.max(1, vitals.at(-1).battery - (Math.random() < 0.2 ? 1 : 0)), temperature: +(state.device.temperature + (Math.random() - 0.4) * 0.3).toFixed(1), charging: false, thermal: 1 };
  vitals.push(p); state.device.battery = p.battery; state.device.temperature = p.temperature;
  for (const c of clients) send(c, { t: "vitals", points: vitals });
}, 30000);
// níveis de áudio (~15/s) com "fala" alternando entre os dois Lark
let speaker = 0;
setInterval(() => {
  if (Math.random() < 0.01) speaker = 1 - speaker;
  const lvl = (on) => { const base = on ? 0.05 + Math.random() * 0.18 * (0.5 + Math.sin(Date.now() / 180) / 2) : 0.002 + Math.random() * 0.004; return { rms: base, peak: Math.min(1, base * (1.6 + Math.random())), open: on }; };
  const mics = state.audio.mics.map((m, i) => ({ id: m.id, ...(m.available && !m.muted ? lvl(i === speaker) : { rms: 0, peak: 0, open: false }) }));
  const out = state.audio.masterMuted || state.audio.coverMuted ? [0, 0] : [Math.max(...mics.map((m) => m.rms)), Math.max(...mics.map((m) => m.rms))];
  const msg = JSON.stringify({ t: "levels", levels: { mics, out, clip: false } });
  for (const c of clients) if (c.ws.readyState === 1) c.ws.send(msg);
}, 66);
setInterval(() => {
  const stats = state.audio.mics.filter((m) => m.available).map((m, i) => ({ id: m.id, floorDb: i === 1 ? -44 : -58, speechDb: i === 1 ? -30 : -22, peakDb: i === 0 ? -2.5 : -9, lowRatio: i === 1 ? 0.42 : 0.12, clipsPerMin: i === 0 ? 2.4 : 0, active: true }));
  for (const c of clients) send(c, { t: "stats", stats });
}, 1000);
// imagens para quem pediu
setInterval(() => {
  const f = frames();
  for (const c of clients) {
    if (c.ws.readyState !== 1 || c.ws.bufferedAmount > 1e6) continue;
    if (c.want.program) c.ws.send(Buffer.concat([Buffer.from([1]), f.program]));
    if (c.want.camera) c.ws.send(Buffer.concat([Buffer.from([2]), f.camera]));
  }
}, 125);

server.listen(PORT, () => console.log(`celular de mentira em http://localhost:${PORT}  PIN ${PIN}${AUTH ? "" : " (sem PIN)"}`));
