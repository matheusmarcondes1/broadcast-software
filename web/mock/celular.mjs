/*
 * O celular de mentira, sem rede: o estado, os comandos e os relógios do
 * protocolo 2. Quem o usa dá a ele o transporte: mock/server.mjs (HTTP e
 * WebSocket, para desenvolver e testar) e vitrine/ (dentro do navegador).
 *
 * cel.entrar({ kind, name, device, id, trusted, enviar, fechar }) devolve um
 * cliente com .receber(mensagem) e .sair(). enviar recebe texto ou binário.
 */
import { CORES, linha, manchas } from "./linha.mjs";

export const PIN = "246810";
const agora = () => Math.floor(Date.now() / 1000);
const mic = (id, label, extra = {}) => ({ id, label, available: true, muted: false, gainDb: 0, highPass: true, gate: false, battery: null, note: null, ...extra });
const cena = (id, name, yaw, pitch, zoom, transitionMs) => ({ id, name, yaw, pitch, zoom, cx: 0.5, cy: 0.5, transitionMs, useGimbal: true });

export function estadoInicial() {
  return {
    device: { name: "Galaxy Note10+", version: "2.0.0-mock", battery: 64, charging: false, temperature: 37.4, thermal: 1, freeBytes: 82e9, ip: "192.168.0.42", usb: false, httpPort: 8080, rtspPort: 8554, protocol: 2 },
    vitals: { etaMin: 96, etaKind: "descarga", ratePerHour: -24, tempTrend: 0.6, tempWarn: 40, tempCritical: 45, level: "ok", reason: null, headroom: 0.62 },
    camera: { options: [{ id: "0", label: "Principal", focal: 4.3, fovDeg: 77, has4k: true }, { id: "2", label: "Grande-angular", focal: 2.2, fovDeg: 123, has4k: true }], id: "0", width: 3840, height: 2160, fps: 30, frameW: 1920, frameH: 1080, rotation: 0, stalled: false, error: null, exposureRange: [-8, 8], saver: false },
    video: { cameraId: null, capture4k: true, fps: 30, orientation: "horizontal", flip: false, exposure: 0, aeLock: false, awbLock: false, maxZoom: 4, thermalSaver: true },
    view: { zoom: 1, cx: 0.5, cy: 0.5, moving: false, maxZoom: 4, losslessZoom: 2 },
    scenes: [
      cena("geral", "Plano geral", 0, 0, 1, 2000),
      cena("medio", "Plano médio", -8, 2, 1.6, 1800),
      cena("ana", "Ana, de perto", -24, 4, 2.4, 1600),
      cena("bruno", "Bruno, de perto", 22, 3, 2.4, 1600),
      cena("quadro", "Quadro branco", 58, 10, 1.8, 2400),
    ],
    activeScene: "geral",
    moves: [{ id: "varre", name: "Varredura lenta", loop: true, steps: [{ yaw: -30, pitch: 2, zoom: 1.2, ms: 6000, holdMs: 1000 }, { yaw: 30, pitch: 2, zoom: 1.2, ms: 6000, holdMs: 1000 }] }],
    gimbal: { state: "pronto", name: "OM7-3F2A", found: [], battery: 81, yaw: 0, pitch: 0, calibrated: true, moving: false, runningMove: null, error: null },
    gimbalSettings: { device: "OM7-3F2A", autoConnect: true, speed: 0.55, invertPitch: false },
    covers: { background: "ceu", texts: { texto: { title: "Já voltamos", subtitle: "Estamos ajustando a câmera.", extra: "" }, abertura: { title: "NeuroDynamics ao vivo", subtitle: "Conversa aberta com a equipe", extra: "" } }, lang: "pt", uploaded: [], custom: [{ id: "mix-logo", name: "Logo", background: "linha-verde", content: "logo", title: "", subtitle: "", mute: true }], logoBug: false, fadeMs: 600 },
    backgrounds: [
      { id: "ceu", name: "Céu", kind: "gerado", style: "ceu", family: "cortex", file: null },
      { id: "preto", name: "Preto", kind: "gerado", style: "chapado", family: "sulco", file: null },
      ...[["linha-verde", "Linha verde"], ["linha-preta", "Linha preta"], ["linha-branca", "Linha branca"]].map(([id, name]) => ({ id, name, kind: "gerado", style: "linha", family: "cortex", file: null })),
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
    live: { state: "parado", detail: null, seconds: 0, hasKey: true, bitrateKbps: 8000, rtmpUrl: "rtmp://a.rtmp.youtube.com/live2", bytes: 0, dropped: 0 },
    rtspClients: 0,
    people: [],
    photos: { last: null, count: 0, atMs: 0 },
  };
}

export const GALERIA = () => [
  { id: 102, name: "Broadcaster 2026-12-08 15.10.40.jpg", kind: "foto", bytes: 3.1e6, dateMs: Date.now() - 1200e3 },
  { id: 101, name: "Broadcaster 2026-12-08 14.02.11.mp4", kind: "video", bytes: 1.8e9, dateMs: Date.now() - 3600e3, durationMs: 41 * 60e3 },
  { id: 100, name: "Broadcaster 2026-12-01 19.31.02.mp4", kind: "video", bytes: 3.6e9, dateMs: Date.now() - 7 * 86400e3, durationMs: 74 * 60e3 },
  { id: 99, name: "Broadcaster 2026-12-01 19.12.45.jpg", kind: "foto", bytes: 2.7e6, dateMs: Date.now() - 7 * 86400e3 - 1100e3 },
];

const MUDAS = ["voltamos", "breve", "pausa", "fim", "tecnico", "preto", "fundo"];

export function criarCelular() {
  const state = estadoInicial();
  const clientes = new Set();
  const settings = { pin: PIN };

  /* a curva de 2 h, um ponto a cada 30 s */
  const vitals = [];
  for (let i = 240; i >= 0; i--) {
    const k = (240 - i) / 240;
    vitals.push({ t: agora() - i * 30, battery: Math.round(100 - k * 36), temperature: +(31 + k * 6.4 + Math.sin(i / 9) * 0.4).toFixed(1), charging: false, thermal: k > 0.7 ? 1 : 0 });
  }
  /* as medidas de cada microfone; a vitrine troca para mostrar as dicas */
  const medidas = {
    lark1: { floorDb: -58, speechDb: -22, peakDb: -2.5, lowRatio: 0.12, clipsPerMin: 2.4 },
    lark2: { floorDb: -56, speechDb: -23, peakDb: -9, lowRatio: 0.42, clipsPerMin: 0 },
    phone: { floorDb: -52, speechDb: -26, peakDb: -12, lowRatio: 0.1, clipsPerMin: 0 },
  };

  const mandar = (c, o) => c.enviar(JSON.stringify(o));
  const todos = (o) => { const t = JSON.stringify(o); for (const c of clientes) c.enviar(t); };
  const recado = (text, kind = "ok") => todos({ t: "toast", text, kind });
  const publicar = () => todos({ t: "state", state });
  const publicarGente = () => { state.people = [...clientes].map((c) => c.person); publicar(); };

  /* ---------------- comandos ---------------- */
  let joy = { x: 0, y: 0 }, giro = 0, anim = null, passo = null;

  /** Põe uma tela no ar, como está nas configurações. */
  function noAr(kind) {
    const { espera, ...k } = telaDe(state, { kind });
    state.cover = { ...k, title: espera ? "" : k.title, subtitle: espera ? "" : k.subtitle, lang: state.covers.lang };
    state.audio.coverMuted = MUDAS.includes(kind) || state.covers.custom.some((m) => m.id === kind && m.mute);
  }

  function comando(m, c) {
    const S = state;
    switch (m.c) {
      case "hello": if (c) { if (m.name) c.person.name = String(m.name).slice(0, 40); if (m.kind) c.person.kind = m.kind; publicarGente(); } return null;
      case "want": if (c) c.quer = m; return null;
      case "person.kick": { const t = [...clientes].find((x) => x.person.id === m.id); if (!t) return "Essa pessoa já saiu"; t.fechar(4003, "removido"); recado(`${t.person.name} saiu do controle`); return null; }
      case "person.unban": return null;
      case "pin.new": settings.pin = String(100000 + Math.floor(Math.random() * 899999)); recado("PIN trocado"); break;
      case "scene.go": { const s = S.scenes.find((x) => x.id === m.id); if (!s) return "cena não existe"; S.activeScene = s.id; S.gimbal.runningMove = null; clearTimeout(passo); irAte(s.useGimbal ? s.yaw : S.gimbal.yaw, s.useGimbal ? s.pitch : S.gimbal.pitch, s.zoom, s.transitionMs); break; }
      case "scene.save": { const id = m.id ?? `cena${Date.now()}`; const p = { yaw: S.gimbal.yaw, pitch: S.gimbal.pitch, zoom: S.view.zoom }; const i = S.scenes.findIndex((x) => x.id === id); if (i >= 0) S.scenes[i] = { ...S.scenes[i], ...p, name: m.name ?? S.scenes[i].name }; else S.scenes.push({ ...cena(id, m.name ?? "Cena nova", 0, 0, 1, 2000), ...p }); S.activeScene = id; break; }
      case "scenes.set": S.scenes = m.scenes; break;
      case "moves.set": S.moves = m.moves; break;
      case "move.run": S.gimbal.runningMove = m.id; S.activeScene = null; rodar(m.id); break;
      case "move.stop": S.gimbal.runningMove = null; clearTimeout(passo); clearInterval(anim); S.view.moving = S.gimbal.moving = false; break;
      case "gimbal.joy": joy = { x: m.x ?? 0, y: m.y ?? 0 }; if (joy.x || joy.y) { S.activeScene = null; S.gimbal.runningMove = null; clearTimeout(passo); clearInterval(anim); } return null;
      case "gimbal.calibrate": S.gimbal.yaw = 0; S.gimbal.pitch = 0; S.gimbal.calibrated = true; recado("Centro do gimbal calibrado"); break;
      case "gimbal.scan": S.gimbal.state = "buscando"; publicar(); setTimeout(() => { S.gimbal.found = ["OM7-3F2A"]; S.gimbal.state = "desligado"; publicar(); }, 1500); return null;
      case "gimbal.connect": S.gimbal = { ...S.gimbal, state: "pronto", name: m.name, battery: 81, found: [], error: null }; break;
      case "gimbal.disconnect": S.gimbal.state = "desligado"; break;
      case "gimbal.settings": S.gimbalSettings = m.gimbal; break;
      case "zoom.rate": giro = m.r ?? 0; if (giro) S.activeScene = null; return null;
      case "zoom.set": S.activeScene = null; irAte(S.gimbal.yaw, S.gimbal.pitch, m.zoom, m.ms ?? 400, false); break;
      case "cover.show": noAr(m.kind); break;
      case "cover.hide": S.cover = null; S.audio.coverMuted = false; break;
      case "covers.set": S.covers = { ...m.covers, uploaded: S.covers.uploaded, custom: S.covers.custom }; if (S.cover) noAr(S.cover.kind); break;
      case "cover.save": { const i = S.covers.custom.findIndex((x) => x.id === m.cover.id); if (i < 0) S.covers.custom.push(m.cover); else S.covers.custom[i] = m.cover; if (S.cover?.kind === m.cover.id) noAr(m.cover.id); break; }
      case "cover.remove": if (S.cover?.kind === m.id) return "Tire a combinação do ar antes de excluir"; S.covers.custom = S.covers.custom.filter((x) => x.id !== m.id); break;
      case "background.remove": S.covers.uploaded = S.covers.uploaded.filter((b) => b.id !== m.id); S.backgrounds = S.backgrounds.filter((b) => b.id !== m.id); break;
      case "sting.play": S.stingPlaying = true; publicar(); setTimeout(() => { S.stingPlaying = false; publicar(); }, 1600); return null;
      case "lt.show": S.lowerThird = { name: m.name, role: m.role ?? "" }; break;
      case "lt.hide": S.lowerThird = null; break;
      case "lts.set": S.lowerThirds = m.list; break;
      case "lt.style": S.lowerThirdStyle = m.style; break;
      case "logo.bug": S.covers.logoBug = !!m.on; break;
      case "rec.start": S.record = { active: true, seconds: 0, bytes: 0, last: null }; S.audio.sending = true; recado("Gravando"); break;
      case "rec.stop": S.record = { active: false, seconds: 0, bytes: 0, last: "Broadcaster 2026-12-08.mp4" }; S.audio.sending = S.live.state !== "parado"; recado("Gravação salva na galeria"); break;
      case "photo": S.photos = { last: "foto.jpg", count: S.photos.count + 1, atMs: Date.now() }; recado("Foto salva na galeria", "foto"); break;
      case "live.start": S.live.state = "conectando"; publicar(); setTimeout(() => { if (S.live.state !== "conectando") return; S.live.state = "ao_vivo"; S.live.seconds = 0; S.live.bytes = 0; S.audio.sending = true; publicar(); }, 1500); return null;
      case "live.stop": S.live.state = "parado"; S.live.detail = null; S.audio.sending = S.record.active; break;
      case "mic.set": { const k = S.audio.mics.find((x) => x.id === m.id); if (!k) return "microfone não existe"; Object.assign(k, m.mic); break; }
      case "audio.set": S.audio.masterMuted = m.audio.masterMuted; break;
      case "audio.mute": S.audio.masterMuted = m.on ?? !S.audio.masterMuted; break;
      case "lark.profile": Object.assign(S.audio.lark, m.profile); break;
      case "lark.identify": case "lark.refresh": break;
      case "video.set": if ((S.record.active || S.live.state !== "parado") && m.video.orientation !== S.video.orientation) { recado("Pare a gravação e a transmissão para trocar a orientação", "aviso"); return null; } S.video = m.video; break;
      case "stream.set": if (m.stream.youtubeKey) S.live.hasKey = true; S.live.bitrateKbps = m.stream.bitrateKbps; break;
      case "stream.clearKey": S.live.hasKey = false; break;
      case "record.set": break;
      case "device.name": S.device.name = m.name; break;
      default: return `comando desconhecido: ${m.c}`;
    }
    publicar();
    return null;
  }

  function irAte(yaw, pitch, zoom, ms, gimbal = true) {
    clearInterval(anim);
    const a = { yaw: state.gimbal.yaw, pitch: state.gimbal.pitch, zoom: state.view.zoom };
    const t0 = Date.now();
    state.view.moving = true; state.gimbal.moving = gimbal;
    anim = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms), e = k * k * (3 - 2 * k);
      if (gimbal) { state.gimbal.yaw = a.yaw + (yaw - a.yaw) * e; state.gimbal.pitch = a.pitch + (pitch - a.pitch) * e; }
      state.view.zoom = a.zoom + (zoom - a.zoom) * e;
      if (k >= 1) { clearInterval(anim); state.view.moving = false; state.gimbal.moving = false; }
      publicar();
    }, 100);
  }
  function rodar(id, i = 0) {
    const mv = state.moves.find((x) => x.id === id);
    if (!mv || state.gimbal.runningMove !== id) return;
    if (i >= mv.steps.length) { if (mv.loop) return rodar(id, 0); state.gimbal.runningMove = null; return publicar(); }
    const s = mv.steps[i];
    irAte(s.yaw, s.pitch, s.zoom, s.ms);
    passo = setTimeout(() => rodar(id, i + 1), s.ms + s.holdMs);
  }

  /* ---------------- relógios ---------------- */
  const relogios = [
    setInterval(() => {
      let mudou = false;
      if (joy.x || joy.y) { state.gimbal.yaw = Math.max(-170, Math.min(170, state.gimbal.yaw + joy.x * 6)); state.gimbal.pitch = Math.max(-60, Math.min(60, state.gimbal.pitch + joy.y * 4)); mudou = true; }
      if (giro) { state.view.zoom = Math.max(1, Math.min(state.view.maxZoom, state.view.zoom * (1 + giro * 0.05))); mudou = true; }
      if (mudou) publicar();
    }, 66),
    setInterval(() => {
      const oscila = 1 + Math.sin(Date.now() / 9000) * 0.12 + (Math.random() - 0.5) * 0.16;
      if (state.record.active) { state.record.seconds++; state.record.bytes += Math.round(3e6 * oscila); }
      if (state.live.state === "ao_vivo") { state.live.seconds++; state.live.bytes += Math.round((state.live.bitrateKbps * 125) * (1 - Math.abs(oscila - 1) * 0.7)); }
      publicar();
    }, 1000),
    setInterval(() => {
      const p = { t: agora(), battery: Math.max(1, vitals.at(-1).battery - (Math.random() < 0.2 ? 1 : 0)), temperature: +(state.device.temperature + (Math.random() - 0.5) * 0.2).toFixed(1), charging: false, thermal: 1 };
      vitals.push(p); state.device.battery = p.battery; state.device.temperature = p.temperature;
      todos({ t: "vitals", points: vitals });
    }, 30000),
  ];
  /* a "fala" alterna entre os dois Lark, umas 15 medidas por segundo */
  let fala = 0;
  relogios.push(setInterval(() => {
    if (Math.random() < 0.01) fala = 1 - fala;
    const nivel = (on, forte) => { const b = on ? 0.05 + Math.random() * (forte ? 0.62 : 0.18) * (0.5 + Math.sin(Date.now() / 180) / 2) : 0.002 + Math.random() * 0.004; return { rms: b, peak: Math.min(1, b * (1.6 + Math.random())), open: on }; };
    const mics = state.audio.mics.map((m, i) => { const g = 10 ** (m.gainDb / 20), n = m.available && !m.muted ? nivel(i === fala, i === 0) : { rms: 0, peak: 0, open: false }; return { id: m.id, rms: n.rms * g, peak: Math.min(1, n.peak * g), open: n.open }; });
    const pico = state.audio.masterMuted || state.audio.coverMuted ? 0 : Math.max(...mics.map((m) => m.rms));
    todos({ t: "levels", levels: { mics, out: [pico, pico * 0.94], clip: false } });
  }, 66));
  relogios.push(setInterval(() => {
    const stats = state.audio.mics.filter((m) => m.available).map((m) => ({ id: m.id, active: true, ...medidas[m.id], peakDb: Math.min(0, medidas[m.id].peakDb + m.gainDb), speechDb: medidas[m.id].speechDb + m.gainDb, clipsPerMin: m.gainDb <= -4 ? 0 : medidas[m.id].clipsPerMin, lowRatio: medidas[m.id].lowRatio }));
    todos({ t: "stats", stats });
  }, 1000));

  /* ---------------- quem entra ---------------- */
  function entrar({ id, kind, name, device, ip = "", trusted = false, enviar, fechar }) {
    for (const c of clientes) if (c.person.id === id) { clientes.delete(c); c.fechar(4000, "substituída"); }
    const k = kind === "estudio" ? "estudio" : "controle";
    const c = { enviar, fechar, quer: {}, person: { id, name: name || (k === "estudio" ? "Estúdio" : "Controle"), verified: false, device, kind: k, since: agora(), ip } };
    clientes.add(c);
    mandar(c, { t: "hello", you: id, trusted, version: state.device.version });
    publicarGente();
    mandar(c, { t: "vitals", points: vitals });
    return {
      quer: () => c.quer,
      receber(texto) {
        let m; try { m = JSON.parse(texto); } catch { return; }
        const e = comando(m, c);
        if (e) mandar(c, { t: "toast", text: e, kind: "erro" });
      },
      sair() { if (clientes.delete(c)) publicarGente(); },
    };
  }

  return { state, settings, vitals, medidas, comando, publicar, entrar, parar: () => { relogios.forEach(clearInterval); clearInterval(anim); clearTimeout(passo); } };
}

/* ---------------- telas (miniaturas em SVG) ---------------- */
const ESPERA = {
  pt: { breve: ["Iniciaremos em breve", "Já já a transmissão começa."], voltamos: ["Voltamos já", "Fique por aqui."], pausa: ["Intervalo", "Voltamos em instantes."], fim: ["Obrigado por assistir", "Até a próxima."], tecnico: ["Estamos ajustando o sinal", "Já voltamos."] },
  en: { breve: ["Starting soon", "We'll be live in a moment."], voltamos: ["We'll be right back", "Stay with us."], pausa: ["Intermission", "Back in a few minutes."], fim: ["Thanks for watching", "See you next time."], tecnico: ["Adjusting the signal", "Back in a moment."] },
};
export const acaso = (i, k) => Math.abs((Math.sin((i + 1) * k) * 43758.5453) % 1);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** A tela [kind] como está nas configurações, com o que a prévia pedir por cima: uma das que vêm com o app ou uma combinação. */
export function telaDe(state, { kind = "voltamos", bg, title, subtitle, extra, lang, content } = {}) {
  const c = state.covers, mix = c.custom.find((m) => m.id === kind), t = mix ?? c.texts[kind], espera = (ESPERA[lang ?? c.lang] ?? ESPERA.pt)[kind];
  return { kind, espera: !!espera, title: espera?.[0] ?? title ?? t?.title ?? "", subtitle: espera?.[1] ?? subtitle ?? t?.subtitle ?? "", extra: extra ?? t?.extra ?? "", background: bg ?? mix?.background ?? c.background, content: content ?? mix?.content ?? "" };
}

/** As telas sobre a linha e as combinações: o que vai no alto, à esquerda, e na abertura embaixo. Medidas de video/Overlays.kt. */
export function disposicao(k, W, H, larg) {
  const u = Math.min(W, H) / 100, m = 7 * u, alto = H > W * 1.1, conteudo = k.content || (k.kind === "fundo" ? "nada" : "logo+texto"), zonas = [], textos = [];
  let logo = null;
  const poeLogo = (l) => { logo = { x: m, y: m, l, a: l * 205 / 1200 }; zonas.push([m, m, l, logo.a]); };
  const quebra = (t, max, tam, peso) => { const o = []; for (const p of t.split(/\s+/).filter(Boolean)) { const n = o.length ? `${o.at(-1)} ${p}` : p; if (!o.length || larg(n, tam, peso) > max) o.push(p); else o[o.length - 1] = n; } return o; };
  const bloco = (t, y, tam, peso, passo, max) => { const ls = quebra(t, max, tam, peso); ls.forEach((l, i) => textos.push({ t: l, x: m, y: y + tam * .88 + i * tam * passo, tam, peso })); if (ls.length) zonas.push([m, y, Math.max(...ls.map((l) => larg(l, tam, peso))), ls.length * tam * passo]); return y + ls.length * tam * passo; };
  if (conteudo === "nada") return { zonas, textos, logo, op: {} };
  if (k.kind === "abertura") {
    poeLogo(26 * u); const max = Math.min(W - 2 * m, 130 * u), partes = [[k.title, 10 * u, 500, 1], [k.subtitle, 3 * u, 400, 1.4], [k.extra, 2.2 * u, 400, 1.4]].filter(([t]) => t);
    let y = H - m - partes.reduce((s, [t, tam, peso, p]) => s + quebra(t, max, tam, peso).length * tam * p, 0) - 1.8 * u * (partes.length - 1);
    for (const [t, tam, peso, p] of partes) y = bloco(t, y, tam, peso, p, max) + 1.8 * u;
    return { zonas, textos, logo, op: { centro: H > W ? .42 : .40, semente: 4 } };
  }
  let y = m; if (conteudo.includes("logo")) { poeLogo(40.5 * u); y += logo.a + (alto ? 8 : 6) * u; }
  if (conteudo.includes("texto")) { const T = Math.min(W, H * 1.3) * (alto ? .098 : .062); if (k.title) y = bloco(k.title, y, T, 500, 1.04, W - 2 * m) + T * .45; if (k.subtitle) bloco(k.subtitle, y, T * .42, 400, 1.4, W - 2 * m); }
  return { zonas, textos, logo, op: {} };
}

/** Os 1.674 círculos em traços de ponta redonda, juntos por tamanho e opacidade: um quinto do peso de um <circle> para cada. */
function pontosSvg(pontos, cor) {
  const g = new Map(); for (const [x, y, r, o] of pontos) { const k = `${(r * 2).toFixed(1)}|${(Math.round(o * 25) / 25).toFixed(2)}`; g.set(k, `${g.get(k) ?? ""}M${x.toFixed(1)} ${y.toFixed(1)}h0`); }
  return `<g stroke="${cor}" stroke-linecap="round" fill="none">${[...g].map(([k, d]) => { const [l, o] = k.split("|"); return `<path d="${d}" stroke-width="${l}" opacity="${o}"/>`; }).join("")}</g>`;
}

function telaNova(k, W, H, tempo, png) {
  const cor = CORES[k.background], d = disposicao(k, W, H, (t, tam) => t.length * tam * .5), n = (v) => v.toFixed(2);
  const fundo = cor ? manchas(k.background, tempo).map(([x, y, rx, ry, c, f], i) => `<radialGradient id="m${i}"><stop stop-color="${c}" stop-opacity="${f}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><ellipse cx="${n(x * W)}" cy="${n(y * H)}" rx="${n(rx * W)}" ry="${n(ry * H)}" fill="url(#m${i})"/>`).join("") + pontosSvg(linha(W, H, { zonas: d.zonas, ...d.op })(tempo), cor.ponto)
    : k.background === "ceu" ? Array.from({ length: 26 }, (_, i) => `<circle cx="${n(acaso(i, 12.9898) * W)}" cy="${n(acaso(i, 78.233) * H)}" r=".6" fill="${i % 7 ? "#E8EDEB" : "#CEDC00"}" opacity=".35"/>`).join("") : "";
  const logo = d.logo && png ? `<filter id="t"><feFlood flood-color="${cor?.ponto ?? "#fff"}"/><feComposite in2="SourceAlpha" operator="in"/></filter><image href="${png}" x="${n(d.logo.x)}" y="${n(d.logo.y)}" width="${n(d.logo.l)}" height="${n(d.logo.a)}" filter="url(#t)"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${cor?.base ?? "#050807"}"/>${fundo}${logo}${d.textos.map((t) => `<text x="${n(t.x)}" y="${n(t.y)}" fill="${cor?.tinta ?? "#fff"}" font-family="Archivo, sans-serif" font-weight="${t.peso}" letter-spacing="${t.peso > 400 ? "-.03em" : 0}" font-size="${n(t.tam)}">${esc(t.t)}</text>`).join("")}</svg>`;
}

/** A tela como no kit da marca: quase tudo preto, a malha, o filete e o texto no meio; abertura e texto à esquerda. */
export function telaSvg(state, { kind = "voltamos", bg, title, subtitle, extra, lang, content, tempo = 0 } = {}, /** a logo em branco, como data: */ png = "") {
  const vert = state.video.orientation === "vertical";
  const [W, H] = vert ? [270, 480] : [480, 270], q = Math.min(W, H) / 100;
  const k = telaDe(state, { kind, bg, title, subtitle, extra, lang, content });
  if (kind !== "preto" && (k.content || CORES[k.background])) return telaNova(k, W, H, tempo || 2.2, png);
  const t = state.covers.texts[kind];
  const espera = (ESPERA[lang ?? state.covers.lang] ?? ESPERA.pt)[kind];
  const [a, b] = espera ?? (kind === "fundo" || kind === "preto" ? ["", ""] : [title ?? t?.title ?? "", subtitle ?? t?.subtitle ?? ""]);
  const liso = kind === "preto" || (!espera && (bg ?? state.covers.background) === "preto");
  const pontos = liso ? "" : Array.from({ length: 34 }, (_, i) => `<circle cx="${(acaso(i, 12.9898) * W).toFixed(0)}" cy="${(acaso(i, 78.233) * H).toFixed(0)}" r="${(q * 0.22).toFixed(2)}" fill="${i % 9 ? "#E8EDEB" : "#CEDC00"}" opacity="${(0.12 + 0.5 * Math.abs(Math.sin(tempo / 2 + i * 1.7))).toFixed(2)}"/>`).join("");
  const luz = liso || espera ? "" : `<defs><radialGradient id="g" cx=".78" cy=".1" r="1"><stop offset="0" stop-color="#00594F"/><stop offset=".55" stop-color="#00352F"/><stop offset="1" stop-color="#050807"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`;
  const letra = `font-family="Archivo, sans-serif"`;
  const malha = Array.from({ length: 9 }, (_, i) => { const l = i % 3, c = (i / 3) | 0; return `<rect x="${(W / 2 - q * 3.4 + l * q * 2.4).toFixed(1)}" y="${(H * 0.27 + c * q * 2.4).toFixed(1)}" width="${(q * 2).toFixed(1)}" height="${(q * 2).toFixed(1)}" rx="${(q * 0.6).toFixed(1)}" fill="${i === 4 ? "#CEDC00" : "#E8EDEB"}" opacity="${(0.2 + 0.8 * Math.max(0, Math.sin(tempo * 2 - (l + c) * 0.7))).toFixed(2)}"/>`; }).join("");
  const miolo = !a ? "" : espera
    ? `${malha}<rect x="${W / 2 - q * 3}" y="${H * 0.5}" width="${q * 6}" height="${q * 0.5}" fill="#CEDC00"/><text x="${W / 2}" y="${H * 0.63}" text-anchor="middle" fill="#E8EDEB" ${letra} font-weight="700" letter-spacing="-.02em" font-size="${q * (vert ? 6.4 : 7.4)}">${esc(a)}</text><text x="${W / 2}" y="${H * 0.63 + q * 7}" text-anchor="middle" fill="#9AA5A1" ${letra} font-size="${q * 3.6}">${esc(b)}</text>`
    : `<text x="${q * 8}" y="${H - q * 26}" fill="#E8EDEB" ${letra} font-weight="700" letter-spacing="-.04em" font-size="${q * (vert ? 8 : 11)}">${esc(a)}</text><rect x="${q * 8}" y="${H - q * 21}" width="${q * 9}" height="${q * 0.5}" fill="#CEDC00"/><text x="${q * 8}" y="${H - q * 13}" fill="#C4CCC9" ${letra} font-size="${q * 4}">${esc(b)}</text>${(extra ?? t?.extra) ? `<text x="${q * 8}" y="${H - q * 7}" fill="#9AA5A1" ${letra} font-size="${q * 3}">${esc(extra ?? t.extra)}</text>` : ""}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${kind === "preto" ? "#000" : "#050807"}"/>${luz}${pontos}${miolo}</svg>`;
}
