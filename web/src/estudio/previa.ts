import { createContext, useContext } from "react";

/** Quantas imagens por segundo este computador pede ao celular. */
export interface Previa { fps: number; tam: number }
export const PreviaCtx = createContext<{ previa: Previa; muda: (p: Previa) => void }>({ previa: { fps: 10, tam: 960 }, muda: () => {} });
export const usePrevia = () => useContext(PreviaCtx);
