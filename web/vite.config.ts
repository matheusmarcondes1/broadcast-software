import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { resolve } from "node:path";

/*
 * O controle (/) e o estúdio (/estudio) do Broadcaster. O build vai para
 * web/dist, que o Gradle empacota nos assets do APK: o celular serve as
 * páginas em http://<ip>:8080. Em desenvolvimento, /api e /ws vão para o
 * celular (PHONE=http://192.168.0.10:8080) ou para o simulador (npm run mock).
 */
const root = import.meta.dirname;
const phone = process.env.PHONE ?? "http://127.0.0.1:8090";

/** As mesmas rotas do celular: / é o controle, /estudio o estúdio. */
const rotas: Plugin = {
  name: "rotas-do-celular",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const path = (req.url ?? "/").split("?")[0];
      if (path === "/") req.url = "/controle.html";
      else if (path === "/estudio") req.url = "/estudio.html";
      next();
    });
  },
};

export default defineConfig({
  base: "/",
  plugins: [react(), tailwind(), rotas],
  resolve: { alias: { "@": resolve(root, "src") } },
  build: {
    outDir: "dist",
    assetsDir: "app",
    emptyOutDir: true,
    target: ["es2022", "safari15"],
    cssTarget: ["safari15"],
    reportCompressedSize: false,
    rollupOptions: {
      input: { controle: resolve(root, "controle.html"), estudio: resolve(root, "estudio.html") },
    },
  },
  server: {
    host: true,
    proxy: {
      "/api": phone,
      "/marca": phone,
      "/ws": { target: phone.replace(/^http/, "ws"), ws: true },
    },
  },
});
