// O receptor do Hollyland Lark A1 pelo WebHID, quando ele está no PC.
// Mesmo protocolo do Aurora e do app do celular (LarkProtocol.kt).
"use strict";
const Lark = (() => {
  const VID = 0x3547, RID = 5, SIZE = 63;
  const CMD = { CHANNEL_MODE: 0x01, GAIN: 0x03, REVERB: 0x05, EQ: 0x07, NOISE: 0x13, STATUS: 0x1f, IDENTIFY: 0x23 };
  let device = null, kind = "output", status = null, listeners = [], timer = null, lastError = null;

  const report = (cmd, payload = []) => { const b = new Uint8Array(SIZE); b.set([0x03, 0xaa, 0xdd, cmd, 0x00, payload.length, ...payload, 0xef]); return b; };

  function parse(view) {
    const at = (i) => (i < view.byteLength ? view.getUint8(i) : -1);
    const s = at(0) === RID && at(1) === 0x03 ? 1 : 0;
    if (at(s) !== 0x03 || at(s + 1) !== 0xbb || at(s + 2) !== 0xdd) return null;
    const cmd = at(s + 3), len = at(s + 5);
    if (len < 0 || s + 6 + len > view.byteLength) return null;
    return { cmd, p: Array.from({ length: len }, (_, i) => at(s + 6 + i)) };
  }

  function parseStatus(p) {
    if (p.length < 17) return null;
    const mic = (c, b, m) => ({ connected: c === 1, battery: c === 1 && b >= 1 && b <= 100 ? b : null, muted: c === 1 && m === 1 });
    return { mics: [mic(p[0], p[2], p[4]), mic(p[1], p[3], p[5])], noise: p[6] === 1 ? p[7] : -1, gain: p[8] + 1, stereo: p[9] === 1, eq: p[12], reverb: p[13] === 1 ? p[14] : -1, lights: p[15] === 1 };
  }

  const emit = () => listeners.forEach((f) => f({ connected: !!device, name: device && device.productName, status, error: lastError }));

  async function send(cmd, payload) {
    if (!device) throw new Error("Receptor não conectado");
    const data = report(cmd, payload);
    if (kind === "feature") await device.sendFeatureReport(RID, data); else await device.sendReport(RID, data);
  }

  function onInput(e) {
    const r = parse(e.data);
    if (r && r.cmd === CMD.STATUS) { status = parseStatus(r.p); emit(); }
  }

  async function connect(prompt) {
    lastError = null;
    try {
      if (!navigator.hid) throw new Error("WebHID indisponível");
      if (prompt) await navigator.hid.requestDevice({ filters: [{ vendorId: VID }] }).catch(() => []);
      const all = (await navigator.hid.getDevices()).filter((d) => d.vendorId === VID);
      // a interface de controle é a que tem o relatório 5
      const pick = all.find((d) => d.collections.some((c) => (c.outputReports || []).some((r) => r.reportId === RID)))
        || all.find((d) => d.collections.some((c) => (c.featureReports || []).some((r) => r.reportId === RID)));
      if (!pick) { device = null; emit(); return false; }
      kind = pick.collections.some((c) => (c.outputReports || []).some((r) => r.reportId === RID)) ? "output" : "feature";
      if (!pick.opened) await pick.open();
      device = pick;
      device.addEventListener("inputreport", onInput);
      await send(CMD.CHANNEL_MODE, [1]);   // estéreo: um mic em cada canal
      await refresh();
      clearInterval(timer); timer = setInterval(() => refresh().catch(() => {}), 15000);
      emit();
      return true;
    } catch (e) { lastError = e.message; device = null; emit(); return false; }
  }

  async function refresh() { await send(CMD.STATUS); }

  /** O perfil do celular: { gain 1..6, noise -1..2, eq 1..3, reverb -1..2 }. */
  async function apply(p) {
    await send(CMD.GAIN, [Math.min(6, Math.max(1, p.gain)) - 1]);
    await send(CMD.NOISE, [p.noise >= 0 ? 1 : 0, Math.max(0, Math.min(2, p.noise >= 0 ? p.noise : 1))]);
    await send(CMD.EQ, [Math.min(3, Math.max(1, p.eq))]);
    await send(CMD.REVERB, [p.reverb >= 0 ? 1 : 0, Math.max(0, Math.min(2, p.reverb >= 0 ? p.reverb : 0))]);
    await refresh();
  }

  async function identify() { await send(CMD.IDENTIFY, [1]); setTimeout(() => send(CMD.IDENTIFY, [0]).catch(() => {}), 4000); }

  if (navigator.hid) {
    navigator.hid.addEventListener("connect", () => connect(false));
    navigator.hid.addEventListener("disconnect", (e) => { if (e.device === device) { device = null; status = null; clearInterval(timer); emit(); } });
  }

  return { connect, apply, identify, refresh, onChange: (f) => listeners.push(f), get connected() { return !!device; } };
})();
