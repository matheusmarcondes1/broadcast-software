"use strict";
// A ponte da janela com o app: a página de conexão (arquivo local) e o
// estúdio servido pelo celular conectado. O processo principal confere a
// origem de cada chamada; qualquer outra página recebe "sem acesso".
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nd", {
  get: () => ipcRenderer.invoke("state"),
  call: (name, args) => ipcRenderer.invoke("call", name, args),
  on: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on("state", f); return () => ipcRenderer.off("state", f); },
  onLog: (cb) => { const f = (_e, l) => cb(l); ipcRenderer.on("log", f); return () => ipcRenderer.off("log", f); },
});
