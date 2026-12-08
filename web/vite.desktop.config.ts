import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { resolve } from "node:path";

/*
 * A página de conexão do app do computador (Electron): abre como arquivo
 * local antes de o celular responder; depois o app troca pelo estúdio que o
 * celular serve. O build vai para desktop/renderer, com caminhos relativos.
 */
const root = import.meta.dirname;

export default defineConfig({
  base: "./",
  publicDir: "desktop-public",
  plugins: [react(), tailwind()],
  resolve: { alias: { "@": resolve(root, "src") } },
  build: {
    outDir: resolve(root, "../desktop/renderer"),
    assetsDir: "app",
    emptyOutDir: true,
    target: ["chrome120"],
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
    rollupOptions: { input: { computador: resolve(root, "computador.html") } },
  },
});
