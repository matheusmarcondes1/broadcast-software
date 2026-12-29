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
import { criarCelular, GALERIA, PIN, telaSvg } from "./celular.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, "../../android/app/src/main/assets");
const dist = path.resolve(here, "../dist");
/* a logo das telas novas, dentro do SVG */
const LOGO = `data:image/png;base64,${fs.readFileSync(path.join(assets, "logos/imagotipo-branco.png")).toString("base64")}`;
const PORT = Number(process.env.PORT ?? 8090);
const SERVE_DIST = process.argv.includes("--dist");
const TOKEN = "mock-token";
const AUTH = !process.argv.includes("--sem-pin");

const cel = criarCelular();
const { state, settings, vitals } = cel;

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
    if (p === "/api/cover.jpg") { res.writeHead(200, { "Content-Type": "image/svg+xml", "Cache-Control": "no-cache" }); return res.end(telaSvg(state, Object.fromEntries(url.searchParams), LOGO)); }
    if (p === "/api/gallery") return json(res, 200, GALERIA());
    if (p.startsWith("/api/gallery/") && p.endsWith("thumb.jpg")) { res.writeHead(200, { "Content-Type": "image/jpeg" }); return res.end(frames().camera); }
    if (p === "/api/cmd" && req.method === "POST") {
      let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => { const err = cel.comando(JSON.parse(body), null); json(res, err ? 400 : 200, err ? { ok: false, erro: err } : { ok: true }); });
      return;
    }
    if (p === "/api/background" && req.method === "POST") { const id = `img${Date.now()}`; state.covers.uploaded.push({ id, name: url.searchParams.get("name") ?? "Imagem", kind: "imagem", style: "", family: "cortex", file: id }); state.backgrounds.push(state.covers.uploaded.at(-1)); req.resume(); req.on("end", () => { cel.publicar(); json(res, 200, { id }); }); return; }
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
const abertos = new Set();
server.on("upgrade", (req, sock, head) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname !== "/ws") return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => {
    if (!authed(req, url)) { ws.close(4001, "pin"); return; }
    const ua = req.headers["user-agent"] ?? "";
    const c = cel.entrar({
      id: url.searchParams.get("id") ?? String(Math.random()),
      kind: url.searchParams.get("kind"),
      name: url.searchParams.get("name"),
      device: /Electron/.test(ua) ? "Estúdio" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : "Linux",
      ip: req.socket.remoteAddress?.replace("::ffff:", "") ?? "",
      trusted: !AUTH,
      enviar: (x) => { if (ws.readyState === 1) ws.send(x); },
      fechar: (cod, motivo) => ws.close(cod, motivo),
    });
    const a = { ws, c };
    abertos.add(a);
    ws.on("message", (raw) => c.receber(String(raw)));
    ws.on("close", () => { abertos.delete(a); c.sair(); });
  });
});
// imagens para quem pediu
setInterval(() => {
  const f = frames();
  for (const { ws, c } of abertos) {
    if (ws.readyState !== 1 || ws.bufferedAmount > 1e6) continue;
    if (c.quer().program) ws.send(Buffer.concat([Buffer.from([1]), f.program]));
    if (c.quer().camera) ws.send(Buffer.concat([Buffer.from([2]), f.camera]));
  }
}, 125);

server.listen(PORT, () => console.log(`celular de mentira em http://localhost:${PORT}  PIN ${PIN}${AUTH ? "" : " (sem PIN)"}`));
