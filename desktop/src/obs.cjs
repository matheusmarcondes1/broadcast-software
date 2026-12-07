// O OBS Studio pelo obs-websocket 5 (já vem no OBS 28 ou mais novo):
// o Desktop monta a cena com o celular, liga a câmera virtual (para o Meet),
// o YouTube e a gravação, sem ninguém abrir as telas do OBS.
"use strict";
const crypto = require("node:crypto");
const WebSocket = require("ws");

const SCENE = "Broadcaster";
const PHONE = "Celular (Broadcaster)";
const LARK = "Lark no PC";

/** A resposta ao desafio de senha do obs-websocket 5. */
function authString(password, salt, challenge) {
  const sha = (s) => crypto.createHash("sha256").update(s).digest("base64");
  return sha(sha(password + salt) + challenge);
}

/** As configurações da fonte de mídia que puxa o RTSP do celular. */
function phoneSourceSettings(rtspUrl) {
  return {
    is_local_file: false,
    input: rtspUrl,
    input_format: "",
    ffmpeg_options: "rtsp_transport=tcp",
    reconnect_delay_sec: 2,
    buffering_mb: 1,
    hw_decode: true,
    clear_on_media_end: false,
    restart_on_activate: false,
    close_when_inactive: false,
  };
}

class Obs {
  constructor() { this.ws = null; this.pending = new Map(); this.seq = 0; this.connected = false; }

  connect({ host = "127.0.0.1", port = 4455, password = "" } = {}) {
    this.close();
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://${host}:${port}`, "obswebsocket.json");
      this.ws = ws;
      const fail = (e) => { this.connected = false; reject(e); };
      const timer = setTimeout(() => { fail(new Error("O OBS não respondeu: ele está aberto, com o WebSocket ligado (Ferramentas → Configurações do WebSocket)?")); ws.terminate(); }, 6000);
      ws.on("error", (e) => { clearTimeout(timer); fail(new Error(e.code === "ECONNREFUSED" ? "O OBS não está aberto, ou o servidor WebSocket dele está desligado" : e.message)); });
      ws.on("close", (code) => {
        this.connected = false;
        for (const [, p] of this.pending) p.reject(new Error("Conexão com o OBS fechada"));
        this.pending.clear();
        if (code === 4009) { clearTimeout(timer); fail(new Error("Senha do WebSocket do OBS errada")); }
        this.onClose && this.onClose(code);
      });
      ws.on("message", (raw) => {
        const m = JSON.parse(raw.toString());
        if (m.op === 0) {
          const d = { rpcVersion: 1, eventSubscriptions: 0 };
          const a = m.d.authentication;
          if (a) d.authentication = authString(password, a.salt, a.challenge);
          ws.send(JSON.stringify({ op: 1, d }));
        } else if (m.op === 2) {
          clearTimeout(timer); this.connected = true; resolve(m.d);
        } else if (m.op === 7) {
          const p = this.pending.get(m.d.requestId);
          if (!p) return;
          this.pending.delete(m.d.requestId);
          if (m.d.requestStatus.result) p.resolve(m.d.responseData || {});
          else p.reject(Object.assign(new Error(`${m.d.requestType}: ${m.d.requestStatus.comment || m.d.requestStatus.code}`), { code: m.d.requestStatus.code }));
        }
      });
    });
  }

  call(requestType, requestData = {}) {
    if (!this.ws || !this.connected) return Promise.reject(new Error("OBS desconectado"));
    const requestId = String(++this.seq);
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    });
  }

  close() { try { this.ws && this.ws.close(); } catch { /* já fechado */ } this.ws = null; this.connected = false; }

  /**
   * Monta tudo: a cena "Broadcaster" com o celular ocupando a tela, e (se pedir)
   * o Lark ligado no PC com atraso para casar com o vídeo. Pode rodar de novo
   * quantas vezes quiser: só ajusta o que já existe.
   */
  async setup({ rtspUrl, larkOnPc = false, larkDelayMs = 400 }) {
    const done = [];
    const { scenes } = await this.call("GetSceneList");
    if (!scenes.some((s) => s.sceneName === SCENE)) { await this.call("CreateScene", { sceneName: SCENE }); done.push("cena criada"); }
    const { inputs } = await this.call("GetInputList");
    const has = (n) => inputs.some((i) => i.inputName === n);
    if (has(PHONE)) await this.call("SetInputSettings", { inputName: PHONE, inputSettings: phoneSourceSettings(rtspUrl), overlay: true });
    else { await this.call("CreateInput", { sceneName: SCENE, inputName: PHONE, inputKind: "ffmpeg_source", inputSettings: phoneSourceSettings(rtspUrl), sceneItemEnabled: true }); done.push("fonte do celular criada"); }
    await this.ensureInScene(PHONE);
    await this.fit(PHONE);
    done.push("celular em " + rtspUrl);

    if (larkOnPc) {
      if (!has(LARK)) { await this.call("CreateInput", { sceneName: SCENE, inputName: LARK, inputKind: "wasapi_input_capture", inputSettings: {}, sceneItemEnabled: true }); }
      await this.ensureInScene(LARK);
      const { propertyItems } = await this.call("GetInputPropertiesListPropertyItems", { inputName: LARK, propertyName: "device_id" });
      const dev = propertyItems.find((p) => /lark|hollyland|wireless\s*mic/i.test(p.itemName));
      if (dev) { await this.call("SetInputSettings", { inputName: LARK, inputSettings: { device_id: dev.itemValue }, overlay: true }); done.push("Lark no PC: " + dev.itemName); }
      else done.push("Lark não achado entre as entradas de áudio do Windows; escolha na fonte \"" + LARK + "\"");
      await this.call("SetInputAudioSyncOffset", { inputName: LARK, inputAudioSyncOffset: Math.round(larkDelayMs) });
      // o som do celular sai, para não dobrar
      await this.call("SetInputMute", { inputName: PHONE, inputMuted: true });
    } else {
      await this.call("SetInputMute", { inputName: PHONE, inputMuted: false });
      if (has(LARK)) await this.call("SetInputMute", { inputName: LARK, inputMuted: true });
    }
    await this.call("SetCurrentProgramScene", { sceneName: SCENE });
    return done;
  }

  async ensureInScene(name) {
    try { await this.call("GetSceneItemId", { sceneName: SCENE, sourceName: name }); }
    catch { await this.call("CreateSceneItem", { sceneName: SCENE, sourceName: name, sceneItemEnabled: true }); }
  }

  /** Estica a fonte para caber no quadro do OBS, sem deformar. */
  async fit(name) {
    const { sceneItemId } = await this.call("GetSceneItemId", { sceneName: SCENE, sourceName: name });
    const v = await this.call("GetVideoSettings");
    await this.call("SetSceneItemTransform", {
      sceneName: SCENE, sceneItemId,
      sceneItemTransform: { positionX: 0, positionY: 0, alignment: 5, boundsType: "OBS_BOUNDS_SCALE_INNER", boundsAlignment: 0, boundsWidth: v.baseWidth, boundsHeight: v.baseHeight },
    });
  }

  async setYoutubeKey(key) {
    await this.call("SetStreamServiceSettings", { streamServiceType: "rtmp_common", streamServiceSettings: { service: "YouTube - RTMPS", server: "rtmps://a.rtmps.youtube.com:443/live2", key } });
  }

  async status() {
    const [vc, rec, st] = await Promise.all([
      this.call("GetVirtualCamStatus").catch(() => ({ outputActive: false })),
      this.call("GetRecordStatus").catch(() => ({ outputActive: false })),
      this.call("GetStreamStatus").catch(() => ({ outputActive: false })),
    ]);
    return { virtualCam: vc.outputActive, recording: rec.outputActive, recordMs: rec.outputDuration || 0, streaming: st.outputActive, streamMs: st.outputDuration || 0, reconnecting: !!st.outputReconnecting };
  }
}

module.exports = { Obs, authString, phoneSourceSettings, SCENE, PHONE, LARK };
