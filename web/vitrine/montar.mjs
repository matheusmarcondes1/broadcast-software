// Monta a vitrine em vitrine/dist: scripts clássicos, com as fontes e as
// marcas dentro do CSS, para rodar num quadro isolado (sandbox) sem servidor.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";
import react from "@vitejs/plugin-react";

const aqui = import.meta.dirname, src = resolve(aqui, "../src"), dist = resolve(aqui, "dist");
rmSync(dist, { recursive: true, force: true }); mkdirSync(dist, { recursive: true });
/** As imagens da API são desenhadas no navegador. */
const semCelular = { name: "sem-celular", enforce: "pre", async resolveId(id, de) {
  if (!/(^|\/)api$/.test(id) || !de || de.includes("/vitrine/")) return null;
  const r = await this.resolve(id, de, { skipSelf: true }); return r?.id === resolve(src, "lib/api.ts") ? resolve(aqui, "api.ts") : null;
} };
await Promise.all([["moldura", "moldura.ts"], ["tela", "tela.tsx"]].map(([nome, arq]) => build({
  configFile: false, root: aqui, logLevel: "warn", publicDir: false,
  plugins: [semCelular, react()], resolve: { alias: { "@": src } }, define: { "process.env.NODE_ENV": '"production"' },
  build: { outDir: dist, emptyOutDir: false, target: ["es2022", "safari17"], assetsInlineLimit: 1e7, cssCodeSplit: false,
    lib: { entry: resolve(aqui, arq), formats: ["iife"], name: nome, fileName: () => `${nome}.js`, cssFileName: nome },
    rollupOptions: { output: { inlineDynamicImports: true } } },
})));
for (const f of ["index.html", "tela.html"]) cpSync(resolve(aqui, f), resolve(dist, f));
console.log("vitrine em", dist);
