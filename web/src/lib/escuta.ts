import { link } from "./link";

/*
 * A escuta: o som que o celular está captando (16 kHz, mono), para ouvir
 * no fone do controle. Precisa de um toque para começar (regra do iPhone).
 */
class Escuta {
  private ctx: AudioContext | null = null;
  private at = 0;
  private off: (() => void) | null = null;
  private release: (() => void) | null = null;
  on = false;

  start() {
    if (this.on) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    void this.ctx.resume();
    this.at = 0;
    this.on = true;
    this.release = link.need({ monitor: true });
    this.off = link.onPcm((pcm) => this.play(pcm));
  }

  stop() {
    this.on = false;
    this.off?.(); this.off = null;
    this.release?.(); this.release = null;
    void this.ctx?.close();
    this.ctx = null;
  }

  private play(pcm: Int16Array) {
    const ctx = this.ctx;
    if (!ctx || pcm.length === 0) return;
    const buf = ctx.createBuffer(1, pcm.length, 16000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const now = ctx.currentTime;
    // 250 ms de folga contra a rede; se atrasar demais, recomeça perto do agora
    if (this.at < now + 0.05 || this.at > now + 1) this.at = now + 0.25;
    src.start(this.at);
    this.at += buf.duration;
  }
}

export const escuta = new Escuta();
