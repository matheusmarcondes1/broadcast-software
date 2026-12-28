import type { ComponentProps, ReactNode } from "react";
import * as Radix from "@radix-ui/react-slider";
import { Info, Recorte } from "@/nro/blocos";
import { junta } from "@/nro/junta";

/* O que só o Broadcast tem, sobre a NRO UI: o ajuste contínuo, a chave e a
   linha de ajuste. Botão, campo, folha e janela vêm direto de @/nro/blocos. */

/** Zoom, ganho, velocidade. Deitado ou, com orientation="vertical", um fader. */
export function Ajuste({ className, ...props }: ComponentProps<typeof Radix.Root>) {
  const nome = props["aria-label"];
  return (
    <Radix.Root {...props} aria-label={undefined} className={junta("bc-ajuste", className)}>
      <Radix.Track className="bc-ajuste-trilho"><Radix.Range className="bc-ajuste-faixa" /></Radix.Track>
      {(props.value ?? props.defaultValue ?? [0]).map((_, i) => <Radix.Thumb key={i} className="bc-ajuste-polegar" aria-label={nome} />)}
    </Radix.Root>
  );
}

/** Liga e desliga: um checkbox de verdade. */
export function Chave({ ligada, onMudar, ...p }: Omit<ComponentProps<"input">, "onChange" | "checked"> & { ligada: boolean; onMudar: (v: boolean) => void }) {
  return <input type="checkbox" role="switch" {...p} className="n-chave" checked={ligada} onChange={(e) => onMudar(e.target.checked)} />;
}

/** Uma linha de ajuste: o nome à esquerda, o controle à direita. */
export function Linha({ titulo, info, sub, children, alta }: { titulo: string; info?: string; sub?: ReactNode; children?: ReactNode; /** o controle desce para a linha de baixo */ alta?: boolean }) {
  return (
    <div className={junta("bc-linha", alta && "alta")}>
      <div className="bc-linha-tx">
        <span className="n-tit"><b>{titulo}</b>{info ? <Info sobre={titulo}>{info}</Info> : null}</span>
        {sub ? <small>{sub}</small> : null}
      </div>
      {children}
    </div>
  );
}

/** Uma chave com o nome ao lado, tudo clicável. */
export function LinhaChave({ titulo, info, sub, ligada, onMudar, disabled }: { titulo: string; info?: string; sub?: ReactNode; ligada: boolean; onMudar: (v: boolean) => void; disabled?: boolean }) {
  return <Linha titulo={titulo} info={info} sub={sub}><Chave ligada={ligada} onMudar={onMudar} disabled={disabled} aria-label={titulo} /></Linha>;
}

/** Um ajuste contínuo com o valor escrito ao lado. */
export function LinhaAjuste({ titulo, valor, ...p }: { titulo: string; valor: string } & ComponentProps<typeof Radix.Root>) {
  return <div className="bc-linha-ajuste"><span>{titulo}</span><Ajuste aria-label={titulo} {...p} /><output>{valor}</output></div>;
}

/** O recorte da biblioteca, de ponta a ponta. */
export function Opcoes<K extends string>({ className, ...p }: ComponentProps<typeof Recorte<K>>) {
  return <Recorte {...p} className={junta("bc-recorte", className)} />;
}
