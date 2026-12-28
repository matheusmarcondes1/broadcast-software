/* Sobe o servidor de mentira do sistema (mock/server.mjs) numa porta livre e responde por ele: os auditores chamam isto
   antes de abrir cada tela, sem rede e sem produção. Falta a sessão: em LOCAL, o que o sistema guarda depois do login. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const LOCAL = { 'nd.token': 'mock-token' };
const DELE = /^\/(api|marca|ws)(\/|$)/;

const subir = () => (globalThis.__deMentira ??= (async () => {
  const porta = await new Promise(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
  const filho = spawn(process.execPath, ['mock/server.mjs'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PORT: String(porta) }, stdio: 'ignore' });
  filho.unref(); process.on('exit', () => filho.kill());
  for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${porta}/`); return porta; } catch { await new Promise(ok => setTimeout(ok, 100)); } }
  throw new Error('mock/server.mjs não respondeu. Ele lê a porta de PORT?');
})());

export async function preparar(page) {
  const porta = await subir();
  await page.addInitScript(({ local, porta }) => {
    for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
    const De = WebSocket; window.WebSocket = class extends De { constructor(u, p) { const e = new URL(u, location.href); super(`ws://127.0.0.1:${porta}${e.pathname}${e.search}`, p); } };
  }, { local: LOCAL, porta });
  await page.route(u => /^(127\.0\.0\.1|localhost)$/.test(u.hostname) && DELE.test(u.pathname), async r => {
    const u = new URL(r.request().url());
    try { await r.fulfill({ response: await r.fetch({ url: `http://127.0.0.1:${porta}${u.pathname}${u.search}` }) }); } catch { await r.abort().catch(() => {}); /* a página fechou antes */ }
  });
}
