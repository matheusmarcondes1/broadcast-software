"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
};
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
const tempo = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ":" : ""}${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
const tamanho = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : (b / 1e6).toFixed(0) + " MB");

let S = null;
function toast(text, kind = "info") { const el = h("div", { class: "toast " + kind }, text); $("#toasts").append(el); setTimeout(() => el.remove(), 5000); }
async function call(name, args) {
  try { return await window.nd.call(name, args); }
  catch (e) { toast(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ""), "erro"); return undefined; }
}

$$("#nav button").forEach((b) => b.addEventListener("click", () => {
  $$("#nav button").forEach((x) => x.classList.toggle("on", x === b));
  $$("main > section").forEach((s) => (s.hidden = s.dataset.panel !== b.dataset.tab));
  if (b.dataset.tab === "controle") openController();
}));

let ctlUrl = null;
async function openController() {
  const url = await window.nd.call("controller.url");
  $("#ctl-empty").hidden = !!url; $("#ctl").hidden = !url;
  if (url && url !== ctlUrl) { ctlUrl = url; $("#ctl").src = url; }
}

function render(s) {
  S = s;
  const ps = s.phoneState;
  // celular
  const link = s.link;
  put($("#link-card"),
    link && ps ? [h("h2", {}, ps.name), h("p", {}, `${link.mode === "usb" ? "Pelo cabo" : "Pela rede (" + link.base.replace("http://", "").replace(":8080", "") + ")"} · Broadcaster ${ps.version} · bateria ${ps.battery}%${ps.charging ? " carregando" : ""} · ${ps.temperature.toFixed(0)} °C · ${tamanho(ps.freeBytes)} livres`),
      h("p", { class: "muted" }, `Câmera ${ps.camera.width}×${ps.camera.height} a ${ps.camera.fps.toFixed(0)} fps · formato ${ps.format} · cena ${ps.scene}${ps.record.active ? " · GRAVANDO" : ""}${ps.live.state === "ao_vivo" ? " · AO VIVO" : ""}${ps.camera.error ? " · câmera: " + ps.camera.error : ""}`)]
    : link ? [h("h2", {}, link.name), h("p", { class: "warn" }, s.phoneError === "pin" ? "Digite o PIN que aparece no celular" : s.phoneError || "Esperando o Broadcaster responder…")]
    : [h("h2", {}, "Nenhum celular"), h("p", { class: "muted" }, "Ligue o celular no cabo ou conecte pela rede.")]);
  const a = s.adb;
  put($("#adb-info"),
    !a.available ? h("p", { class: "warn" }, "adb: " + (a.error || "iniciando…"))
    : a.active ? h("p", {}, `No cabo: ${a.active.model || a.active.serial}${s.appVersion ? " · app " + s.appVersion : " · app não instalado"}`)
    : h("p", { class: a.error ? "warn" : "muted" }, a.error || "Nenhum celular no cabo."),
    s.apk ? h("p", { class: "muted small" }, "APK que veio com este instalador: " + s.apk.name) : null);
  $("#apk-install").disabled = !a.active || !s.apk;
  $("#apk-launch").disabled = !a.active;
  put($("#net-list"), s.discovered.length ? s.discovered.map((d) => h("div", { class: "item" },
    h("b", {}, d.name), h("span", { class: "muted" }, ` ${d.ip} · ${d.version}`),
    h("button", { class: "small", onclick: () => { $("#net-ip").value = d.ip; $("#net-pin").focus(); } }, "Usar"))) : h("p", { class: "muted small" }, "Nenhum por enquanto."));
  // pílulas
  $("#pill-celular").textContent = link ? (link.mode === "usb" ? "cabo" : "rede") : "";
  $("#pill-celular").className = "pill " + (ps ? "ok" : link ? "warn" : "");
  $("#pill-obs").textContent = s.obs.connected ? (s.obs.status && s.obs.status.virtualCam ? "câmera" : "ok") : "";
  $("#pill-obs").className = "pill " + (s.obs.connected ? "ok" : "");
  $("#pill-onedrive").textContent = s.sync.running ? "copiando" : "";
  $("#pill-onedrive").className = "pill " + (s.sync.running ? "warn" : "");
  put($("#nav-foot"), ps && ps.record.active ? h("span", { class: "rec" }, "● REC") : null, ps && ps.live.state === "ao_vivo" ? h("span", { class: "rec" }, "AO VIVO") : null);
  if (!$("#ctl").hidden || !$("[data-panel=controle]").hidden) openController();

  // OBS
  const o = s.obs, st = o.status;
  put($("#obs-status"),
    o.connected ? h("p", {}, "OBS conectado" + (st ? ` · câmera virtual ${st.virtualCam ? "ligada" : "desligada"} · YouTube ${st.streaming ? "no ar " + tempo(st.streamMs) : "parado"} · gravação ${st.recording ? tempo(st.recordMs) : "parada"}` : ""))
      : h("p", { class: "warn" }, o.error || "Procurando o OBS…"),
    o.setup ? h("p", { class: "muted small" }, o.setup.join(" · ")) : null);
  const tog = (id, on) => { $(id).classList.toggle("on", !!on); $(id).disabled = !o.connected; };
  tog("#obs-vcam", st && st.virtualCam); tog("#obs-stream", st && st.streaming); tog("#obs-rec", st && st.recording);
  $("#obs-setup").disabled = !o.connected || !ps;
  const c = s.cfg;
  if (document.activeElement !== $("#obs-host")) $("#obs-host").value = c.obs.host;
  if (document.activeElement !== $("#obs-port")) $("#obs-port").value = c.obs.port;
  if (document.activeElement !== $("#obs-pass")) $("#obs-pass").value = c.obs.password;
  $("#obs-auto").checked = c.autoObs;

  // Lark
  $("#lark-onpc").checked = c.larkOnPc;
  if (document.activeElement !== $("#lark-delay")) $("#lark-delay").value = c.larkDelayMs;
  $("#lark-delay-v").textContent = $("#lark-delay").value + " ms";

  // OneDrive
  $("#media-root").textContent = c.mediaRoot || "não escolhida";
  $("#sync-auto").checked = c.autoSync;
  const y = s.sync, p = y.progress;
  put($("#sync-status"),
    y.running && p ? h("p", {}, `Copiando ${p.arquivo || "…"} · ${p.feitos}/${p.total} · ${tamanho(p.bytes)} de ${tamanho(p.totalBytes)}`)
    : y.error ? h("p", { class: "warn" }, y.error)
    : y.last ? h("p", {}, `Última cópia ${new Date(y.last.at).toLocaleTimeString("pt-BR")}: ${y.last.copiados} copiado(s), ${y.last.marcados} conferido(s)`)
    : h("p", { class: "muted" }, "Nada copiado ainda nesta sessão."),
    ps && ps.pasta ? h("p", { class: "muted small" }, `Pasta ativa no celular: ${ps.pasta.data} ${ps.pasta.nome} · ${ps.pasta.sincronizados}/${ps.pasta.arquivos} no OneDrive`) : null);
  $("#sync-bar").style.width = p && p.totalBytes ? (100 * p.bytes / p.totalBytes).toFixed(1) + "%" : "0";
  $("#sync-now").disabled = y.running || !ps || !c.mediaRoot;
  $("#sync-stop").disabled = !y.running;

  // registro
  $("#log").textContent = s.logs.map((l) => new Date(l.t).toLocaleTimeString("pt-BR") + "  " + l.msg).join("\n");
}

/* botões */
$("#apk-install").onclick = async () => { $("#apk-install").disabled = true; await call("apk.install"); };
$("#apk-launch").onclick = () => call("apk.launch");
$("#net-connect").onclick = async () => { const ip = $("#net-ip").value.trim(), pin = $("#net-pin").value.trim(); if (ip && pin && (await call("net.connect", { ip, pin })) !== undefined) toast("Conectado", "ok"); };
$("#diag").onclick = () => call("diag.save");
$("#obs-connect").onclick = () => call("obs.config", { host: $("#obs-host").value.trim(), port: $("#obs-port").value.trim(), password: $("#obs-pass").value });
$("#obs-setup").onclick = () => call("obs.setup");
$("#obs-get").onclick = () => call("obs.open");
$("#obs-auto").onchange = (e) => call("cfg.set", { autoObs: e.target.checked });
$("#obs-vcam").onclick = () => call("obs.virtualcam", { on: !(S.obs.status && S.obs.status.virtualCam) });
$("#obs-rec").onclick = () => call("obs.record", { on: !(S.obs.status && S.obs.status.recording) });
$("#obs-stream").onclick = () => {
  const on = !(S.obs.status && S.obs.status.streaming);
  if (on && !(S.phoneState && S.phoneState.youtubeKey)) return toast("Ponha a chave do YouTube no controle (Saídas)", "aviso");
  if (confirm(on ? "Começar a transmitir no YouTube pelo OBS?" : "Encerrar a transmissão no YouTube?")) call("obs.stream", { on });
};
$("#lark-onpc").onchange = (e) => call("cfg.set", { larkOnPc: e.target.checked });
$("#lark-delay").oninput = (e) => ($("#lark-delay-v").textContent = e.target.value + " ms");
$("#lark-delay").onchange = (e) => call("cfg.set", { larkDelayMs: +e.target.value });
$("#media-pick").onclick = () => call("media.pick");
$("#media-open").onclick = () => call("media.open");
$("#sync-auto").onchange = (e) => call("cfg.set", { autoSync: e.target.checked });
$("#sync-now").onclick = () => call("sync.now");
$("#sync-stop").onclick = () => call("sync.stop");

/* Lark */
Lark.onChange((l) => {
  const st = l.status;
  put($("#lark-hid"),
    l.connected ? h("p", {}, "Receptor conectado" + (st ? " · " + st.mics.map((m, i) => `Mic ${i + 1}: ${m.connected ? (m.battery ?? "?") + "%" + (m.muted ? " (mudo)" : "") : "desligado"}`).join(" · ") + ` · ganho ${st.gain} · ${st.stereo ? "estéreo" : "mono"}` : ""))
      : h("p", { class: l.error ? "warn" : "muted" }, l.error || "Ligue o receptor no USB do PC e toque em Conectar."));
});
$("#lark-connect").onclick = () => Lark.connect(true);
$("#lark-apply").onclick = async () => {
  const p = S && S.phoneState && S.phoneState.larkProfile;
  if (!p) return toast("Conecte o celular para ler os ajustes", "aviso");
  try { await Lark.apply(p); toast("Ajustes do celular aplicados no receptor", "ok"); } catch (e) { toast(e.message, "erro"); }
};
$("#lark-identify").onclick = () => Lark.identify().catch((e) => toast(e.message, "erro"));
Lark.connect(false);

window.nd.on(render);
window.nd.onLog((l) => { if (l.kind === "erro" || l.kind === "ok") toast(l.msg, l.kind); });
window.nd.get().then(render);
