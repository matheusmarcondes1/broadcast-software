import { useState } from "react";
import { KeyRound, Link2, LogOut, Search, Unplug, UserRound } from "lucide-react";
import { conta, nome, sairSoma, setNome, setToken } from "@/lib/auth";
import { cmd, link, useLink } from "@/lib/link";
import { Button } from "@/ui/button";
import { Input, Row, Section } from "@/ui/field";
import { Segmented } from "@/ui/segmented";
import { Sheet, SheetContent } from "@/ui/sheet";
import { Switch } from "@/ui/switch";
import { SomaForm } from "@/shared/Entrada";

/** O que não cabe nos widgets: quem é você, qualidade, live, gimbal, Lark e a saída. */
export function Ajustes({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { state: s } = useLink();
  const [soma, setSoma] = useState(false);
  const [quem, setQuem] = useState(nome());
  const [key, setKey] = useState("");
  const c = conta();
  if (!s) return null;
  const v = s.video;
  const g = s.gimbal;
  const okGimbal = g.state === "pronto" || g.state === "conectado";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="Ajustes" description={`${s.device.name}, versão ${s.device.version}`}>
        <Section title="Você">
          {c ? (
            <Row title={c.nome} text="Entrou com a conta do SOMA">
              <Button variant="fantasma" size="sm" onClick={() => { sairSoma(); void link.hello(); onOpenChange(false); }}><LogOut />Sair</Button>
            </Row>
          ) : soma ? (
            <div className="py-3"><SomaForm inline onDone={() => setSoma(false)} /></div>
          ) : (
            <>
              <div className="flex gap-2 py-3">
                <Input value={quem} onChange={(e) => setQuem(e.target.value)} aria-label="Seu nome no estúdio" maxLength={40} />
                <Button variant="contorno" onClick={() => { setNome(quem); void link.hello(); }}>Salvar</Button>
              </div>
              <Row title="Conta do SOMA" text="Mostra seu nome certo no estúdio">
                <Button variant="contorno" size="sm" onClick={() => setSoma(true)}><UserRound />Entrar</Button>
              </Row>
            </>
          )}
        </Section>

        <Section title="Qualidade">
          <div className="py-3">
            <Segmented label="Resolução da câmera" value={v.capture4k ? "4k" : "1080"} onChange={(x) => cmd("video.set", { video: { ...v, capture4k: x === "4k" } })} options={[{ value: "4k", label: "4K, zoom 2× sem perda" }, { value: "1080", label: "1080p, esquenta menos" }]} />
          </div>
          <Row title="Economia no calor" text="Cai para 1080p sozinho quando esquenta (fora da gravação e da live)">
            <Switch checked={v.thermalSaver} onCheckedChange={(x) => cmd("video.set", { video: { ...v, thermalSaver: x } })} />
          </Row>
        </Section>

        <Section title="Live no YouTube">
          <Row title={s.live.hasKey ? "Chave guardada no celular" : "Sem chave"} text="A chave fica só no celular; ninguém consegue ler de volta.">
            {s.live.hasKey ? <Button variant="fantasma" size="sm" onClick={() => cmd("stream.clearKey")}>Apagar</Button> : null}
          </Row>
          <div className="flex gap-2 py-3">
            <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Colar a chave da transmissão" aria-label="Chave da transmissão do YouTube" />
            <Button variant="contorno" disabled={key.trim().length < 8} onClick={() => { cmd("stream.set", { stream: { bitrateKbps: s.live.bitrateKbps, rtmpUrl: s.live.rtmpUrl, youtubeKey: key.trim() } }); setKey(""); }}><KeyRound />Guardar</Button>
          </div>
          <div className="pb-3">
            <Segmented label="Qualidade da live" value={String(s.live.bitrateKbps)} onChange={(x) => cmd("stream.set", { stream: { bitrateKbps: Number(x), rtmpUrl: s.live.rtmpUrl, youtubeKey: "" } })} options={[{ value: "4500", label: "Leve" }, { value: "6000", label: "Média" }, { value: "8000", label: "Alta" }]} />
          </div>
        </Section>

        <Section title="Gimbal">
          <Row title={okGimbal ? (g.name ?? "OM7") : "Desconectado"} text={okGimbal ? (g.battery != null ? `Bateria ${g.battery}%` : "Conectado") : (g.error ?? "Ligue o gimbal perto do celular")}>
            {okGimbal ? <Button variant="fantasma" size="sm" onClick={() => cmd("gimbal.disconnect")}><Unplug />Soltar</Button> : <Button variant="contorno" size="sm" onClick={() => cmd("gimbal.scan")}><Search />Procurar</Button>}
          </Row>
          {!okGimbal && g.found.map((n) => (
            <Row key={n} title={n} text="Encontrado"><Button variant="contorno" size="sm" onClick={() => cmd("gimbal.connect", { name: n })}><Link2 />Conectar</Button></Row>
          ))}
        </Section>

        {s.audio.larkConnected ? (
          <Section title="Lark">
            <Row title="Achar os transmissores" text="Pisca a luz dos dois por alguns segundos">
              <Button variant="contorno" size="sm" onClick={() => cmd("lark.identify", { on: true })}>Piscar</Button>
            </Row>
          </Section>
        ) : null}

        <Section title="Este controle">
          <Row title="Sair" text="Pede o PIN de novo na próxima vez">
            <Button variant="perigo" size="sm" onClick={() => { setToken(null); location.reload(); }}><LogOut />Sair</Button>
          </Row>
        </Section>
      </SheetContent>
    </Sheet>
  );
}
