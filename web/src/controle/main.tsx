import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "@/styles.css";
import { link } from "@/lib/link";
import { aviso } from "@/ui/toaster";
import { Porta } from "@/shared/Entrada";
import { Controle } from "./Controle";

// o iPhone ignora user-scalable=no: o gesto de pinça é cancelado aqui
for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
// toque duplo não amplia
let lastTouch = 0;
document.addEventListener("touchend", (e) => {
  const now = Date.now();
  if (now - lastTouch < 300 && !(e.target as Element).closest("input, textarea")) e.preventDefault();
  lastTouch = now;
}, { passive: false });

link.toast = aviso;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Porta kind="controle">
      <Controle />
    </Porta>
  </StrictMode>,
);
