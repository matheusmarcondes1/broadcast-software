import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles.css";
import "@/nro-ui/nro-ui.js";
import { link } from "@/lib/link";
import { aviso } from "@/ui/recado";
import { Porta } from "@/shared/Entrada";
import { Estudio } from "./Estudio";

link.toast = aviso;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Porta kind="estudio">
      <Estudio />
    </Porta>
  </StrictMode>,
);
