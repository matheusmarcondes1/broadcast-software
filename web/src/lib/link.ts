import { useRef, useSyncExternalStore } from "react";
import type { EngineState, Levels, MicStats, VitalPoint } from "./types";
import { clientId, conta, getToken, nome, setToken, somaToken } from "./auth";

/*
 * A ligação com o celular: um WebSocket (/ws) que traz o estado, os níveis
 * de áudio, as prévias (JPEG) e a escuta (PCM 16 kHz) e leva os comandos.
 * Reconecta sozinho; com a aba escondida, para de pedir imagem (o celular
 * esquenta menos e a bateria do controle dura mais).
 */

export type LinkStatus = "conectando" | "online" | "offline" | "pin" | "removido" | "substituido";
export type Kind = "controle" | "estudio";

export interface Want { program: boolean; camera: boolean; monitor: boolean; fps: number; size: number }

export interface Snapshot {
  status: LinkStatus;
  state: EngineState | null;
  vitals: VitalPoint[];
  stats: Record<string, MicStats>;
  you: string;
  trusted: boolean;
  /** quando o último estado chegou (ms) */
  at: number;
}

type Toast = (text: string, kind: string) => void;

const FRAME_PROGRAM = 1;
const FRAME_CAMERA = 2;
const FRAME_MONITOR = 3;

class Link {
  kind: Kind = "controle";
  private ws: WebSocket | null = null;
  private retry = 0;
  private timer: number | undefined;
  private subs = new Set<() => void>();
  private levelSubs = new Set<(l: Levels) => void>();
  private frameSubs = new Map<number, Set<(b: Blob) => void>>([[FRAME_PROGRAM, new Set()], [FRAME_CAMERA, new Set()]]);
  private pcmSubs = new Set<(pcm: Int16Array) => void>();
  private needs = new Map<number, Partial<Want>>();
  private needSeq = 0;
  private lastWant = "";
  started = false;
  toast: Toast = () => {};
  snap: Snapshot = { status: "conectando", state: null, vitals: [], stats: {}, you: "", trusted: false, at: 0 };

  start(kind: Kind) {
    if (this.started) return;
    this.started = true;
    this.kind = kind;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        if (!this.ws || this.ws.readyState > 1) this.connect();
        else this.sendWant(true);
      } else this.sendWant(true);
    });
    window.addEventListener("online", () => { if (this.snap.status === "offline") this.connect(); });
    this.connect();
  }

  private set(p: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...p };
    this.subs.forEach((f) => f());
  }

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  get = () => this.snap;

  connect() {
    window.clearTimeout(this.timer);
    if (this.ws && this.ws.readyState <= 1) return;
    const q = new URLSearchParams({ id: clientId(), kind: this.kind, name: conta()?.nome ?? nome() });
    const t = getToken();
    if (t) q.set("token", t);
    const proto = location.protocol === "https:" ? "wss" : "ws";
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${proto}://${location.host}/ws?${q}`);
    } catch {
      this.later();
      return;
    }
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    if (this.snap.status !== "online") this.set({ status: "conectando" });
    ws.onopen = () => {
      this.retry = 0;
      this.lastWant = "";
      this.hello();
      this.sendWant(true);
    };
    ws.onmessage = (e) => (typeof e.data === "string" ? this.onText(e.data) : this.onBinary(e.data as ArrayBuffer));
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (e.code === 4001) { setToken(null); this.set({ status: "pin" }); return; }
      if (e.code === 4003) { this.set({ status: "removido" }); return; }
      if (e.code === 4000) { this.set({ status: "substituido" }); return; }
      this.set({ status: "offline" });
      this.later();
    };
  }

  /** Manda o nome e a conta do SOMA (o celular confere o token e mostra o nome no estúdio). */
  async hello() {
    const soma = await somaToken().catch(() => null);
    this.send({ c: "hello", kind: this.kind, name: conta()?.nome ?? nome(), ...(soma ? { soma } : {}) });
  }

  private later() {
    if (document.visibilityState !== "visible") return;
    const wait = Math.min(5000, 400 * 2 ** this.retry++);
    this.timer = window.setTimeout(() => this.connect(), wait);
  }

  private onText(text: string) {
    let m: { t: string; [k: string]: unknown };
    try { m = JSON.parse(text); } catch { return; }
    switch (m.t) {
      case "hello": this.set({ you: m.you as string, trusted: !!m.trusted, status: "online" }); break;
      case "state": this.set({ state: m.state as EngineState, status: "online", at: Date.now() }); break;
      case "levels": { const l = m.levels as Levels; this.levelSubs.forEach((f) => f(l)); break; }
      case "stats": {
        const stats: Record<string, MicStats> = {};
        for (const s of m.stats as MicStats[]) stats[s.id] = s;
        this.set({ stats });
        break;
      }
      case "vitals": this.set({ vitals: m.points as VitalPoint[] }); break;
      case "toast": this.toast(m.text as string, m.kind as string); break;
    }
  }

  private onBinary(buf: ArrayBuffer) {
    if (buf.byteLength < 2) return;
    const kind = new Uint8Array(buf, 0, 1)[0];
    if (kind === FRAME_MONITOR) {
      const n = (buf.byteLength - 1) >> 1;
      const pcm = new Int16Array(n);
      const view = new DataView(buf, 1);
      for (let i = 0; i < n; i++) pcm[i] = view.getInt16(i * 2, true);
      this.pcmSubs.forEach((f) => f(pcm));
      return;
    }
    const subs = this.frameSubs.get(kind);
    if (!subs || subs.size === 0) return;
    const blob = new Blob([new Uint8Array(buf, 1)], { type: "image/jpeg" });
    subs.forEach((f) => f(blob));
  }

  send(m: object): boolean {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify(m));
    return true;
  }

  /** Um comando para o celular. Sem conexão, avisa e devolve false. */
  cmd(c: string, args: object = {}): boolean {
    const ok = this.send({ c, ...args });
    if (!ok) this.toast("Sem conexão com o celular", "erro");
    return ok;
  }

  /* ---------- o que esta tela quer receber ---------- */

  need(w: Partial<Want>): () => void {
    const id = ++this.needSeq;
    this.needs.set(id, w);
    this.sendWant();
    return () => { this.needs.delete(id); this.sendWant(); };
  }

  private sendWant(force = false) {
    const visible = document.visibilityState === "visible";
    const all = [...this.needs.values()];
    const w: Want = {
      program: visible && all.some((n) => n.program),
      camera: visible && all.some((n) => n.camera),
      monitor: all.some((n) => n.monitor),
      fps: Math.max(1, ...all.map((n) => n.fps ?? 1)),
      size: Math.max(320, ...all.map((n) => n.size ?? 320)),
    };
    const key = JSON.stringify(w);
    if (!force && key === this.lastWant) return;
    if (this.send({ c: "want", ...w })) this.lastWant = key;
  }

  onLevels(f: (l: Levels) => void) { this.levelSubs.add(f); return () => { this.levelSubs.delete(f); }; }
  onFrame(kind: "program" | "camera", f: (b: Blob) => void) {
    const set = this.frameSubs.get(kind === "program" ? FRAME_PROGRAM : FRAME_CAMERA)!;
    set.add(f);
    return () => { set.delete(f); };
  }
  onPcm(f: (pcm: Int16Array) => void) { this.pcmSubs.add(f); return () => { this.pcmSubs.delete(f); }; }

  /** Entra de novo depois de outra aba ter tomado a ligação. */
  retake() { this.set({ status: "conectando" }); this.connect(); }

  /** Depois do PIN: liga de novo com o token. */
  relogin() { this.ws?.close(); this.ws = null; this.retry = 0; this.connect(); }
}

export const link = new Link();

/** O estado inteiro (re-renderiza a cada atualização do celular, ~2 por segundo). */
export function useLink(): Snapshot {
  return useSyncExternalStore(link.subscribe, link.get, link.get);
}

/** Uma parte do estado: re-renderiza só quando ela muda de verdade. */
export function useEngine<T>(pick: (s: EngineState) => T, fallback: T): T {
  const cache = useRef<{ v: T; k: string } | null>(null);
  const get = () => {
    const s = link.snap.state;
    const v = s ? pick(s) : fallback;
    if (typeof v !== "object" || v === null) return v;
    const k = JSON.stringify(v);
    if (cache.current && cache.current.k === k) return cache.current.v;
    cache.current = { v, k };
    return v;
  };
  return useSyncExternalStore(link.subscribe, get, get);
}

export const cmd = (c: string, args: object = {}) => link.cmd(c, args);

/** Um endereço da API com o token (para <img> e downloads). */
export function api(path: string, params: Record<string, string | number | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const t = getToken();
  if (t) q.set("token", t);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const t = getToken();
  const headers = new Headers(init.headers);
  if (t) headers.set("Authorization", `Bearer ${t}`);
  return fetch(path, { ...init, headers });
}
