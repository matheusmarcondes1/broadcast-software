import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { apiFetch } from "@/lib/api";
import { desde } from "@/lib/format";
import { cmd, useEngine, useLink } from "@/lib/link";
import type { Person } from "@/lib/types";
import { Botao, Folha, Item, Nota } from "@/nro/blocos";
import { Ic } from "@/nro/icones";
import { perguntar } from "@/ui/recado";

const cor = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

/** Quem está conectado e como chamar mais alguém: o QR e o PIN. */
export function Pessoas({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  return <Folha aberto={aberta} onFechar={onFechar} titulo="Pessoas conectadas"><Corpo /></Folha>;
}
function Corpo() {
  const gente = useEngine((s) => s.people, [] as Person[]), ip = useEngine((s) => s.device.ip, null as string | null);
  const { you, trusted } = useLink();
  const [pin, setPin] = useState<{ pin: string; ip: string | null } | null>(null);
  const [qr, setQr] = useState<string | null>(null), [vez, setVez] = useState(0);
  useEffect(() => { if (trusted) apiFetch("/api/pin").then((r) => (r.ok ? r.json() : null)).then((j) => j && setPin(j)).catch(() => {}); }, [trusted, vez]);
  const onde = pin?.ip ?? ip, url = onde ? `http://${onde}:8080/${pin ? `#pin=${pin.pin}` : ""}` : null;
  useEffect(() => {
    if (!url) { setQr(null); return; }
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: cor("--void"), light: cor("--pia-1") }, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(null));
  }, [url]);
  async function trocar() {
    if (!(await perguntar("Trocar o PIN?", "Quem entrou pela rede sai e precisa do PIN novo.", { sim: "Trocar PIN" }))) return;
    cmd("pin.new"); window.setTimeout(() => setVez((x) => x + 1), 600);
  }
  async function tirar(p: Person) {
    if (await perguntar(`Tirar ${p.name}?`, "O aparelho fica 30 minutos sem entrar.", { sim: "Tirar", perigo: true })) cmd("person.kick", { id: p.id, min: 30 });
  }
  return (
    <>
      <div className="bc-convite">
        <span className="bc-qr">{qr ? <img src={qr} alt={`QR do controle: http://${onde}:8080`} /> : <Ic n="qr" tam="g" />}</span>
        <div>
          {pin ? <><small>PIN</small><b className="bc-pin-grande">{pin.pin}</b></> : <Nota tom="neutro">O PIN está na tela do celular.</Nota>}
          {onde ? <code>http://{onde}:8080</code> : null}
          {trusted ? <Botao tipo="ghost" mini onClick={trocar}><Ic n="atualizar" />Trocar PIN</Botao> : null}
        </div>
      </div>
      <ul className="n-lista">
        {gente.map((p) => (
          <Item key={p.id} antes={<Ic n={p.kind === "controle" ? "celular" : "computador"} />} titulo={p.id === you ? `${p.name}, você` : p.name} sub={`${p.kind === "estudio" ? "Estúdio" : p.kind === "usb" ? "Pelo cabo" : "Controle"}, ${p.device}, ${desde(p.since)}`}
            fim={p.id !== you && p.kind !== "usb" ? <Botao mini tipo="ghost" onClick={() => tirar(p)}>Tirar</Botao> : null} />
        ))}
      </ul>
    </>
  );
}
