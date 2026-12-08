import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "@/styles.css";
import { link } from "@/lib/link";
import { aviso } from "@/ui/toaster";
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
