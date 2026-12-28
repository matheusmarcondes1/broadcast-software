import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles.css";
import "@/nro-ui/nro-ui.js";
import { Conexao } from "./Conexao";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Conexao />
  </StrictMode>,
);
