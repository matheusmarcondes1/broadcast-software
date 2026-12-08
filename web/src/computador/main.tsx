import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "@/styles.css";
import { Conexao } from "./Conexao";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Conexao />
  </StrictMode>,
);
