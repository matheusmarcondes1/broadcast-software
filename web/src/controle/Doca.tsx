import { useState } from "react";
import { Circle, Radio, Settings2, Square } from "lucide-react";
import { cmd, useEngine } from "@/lib/link";
import { tempo } from "@/lib/format";
import { Button } from "@/ui/button";
import { Confirm } from "@/ui/sheet";
import { aviso } from "@/ui/toaster";
import { toque } from "@/lib/utils";

/** A doca do polegar: gravar, a live e os ajustes. Parar e começar a live pedem confirmação. */
export function Doca({ onAjustes }: { onAjustes: () => void }) {
  const rec = useEngine((s) => s.record, { active: false, seconds: 0, bytes: 0 });
  const live = useEngine((s) => s.live, { state: "parado", seconds: 0, hasKey: false, bitrateKbps: 8000, rtmpUrl: "" });
  const [ask, setAsk] = useState<null | "rec.stop" | "live.start" | "live.stop">(null);
  const onAir = live.state !== "parado" && live.state !== "erro";

  return (
    <nav className="vidro relative z-20 flex shrink-0 items-center gap-2 px-[max(12px,var(--safe-l))] pt-2.5 pb-[max(10px,var(--safe-b))]" aria-label="Gravação e transmissão">
      {rec.active ? (
        <Button variant="gravar" size="lg" className="flex-[1.4]" onClick={() => setAsk("rec.stop")}>
          <Square className="fill-current" />Parar <span className="valor">{tempo(rec.seconds)}</span>
        </Button>
      ) : (
        <Button variant="contorno" size="lg" className="flex-[1.4]" onClick={() => { toque(20); cmd("rec.start"); }}>
          <Circle className="fill-rec text-rec" />Gravar
        </Button>
      )}
      {onAir ? (
        <Button variant="perigo" size="lg" className="flex-1" onClick={() => setAsk("live.stop")}><Radio />Encerrar</Button>
      ) : (
        <Button variant="contorno" size="lg" className="flex-1" onClick={() => (live.hasKey ? setAsk("live.start") : aviso("Coloque a chave do YouTube nos ajustes para fazer live", "aviso"))}>
          <Radio />Live
        </Button>
      )}
      <Button variant="contorno" size="icone-lg" onClick={onAjustes} aria-label="Ajustes"><Settings2 /></Button>

      <Confirm open={ask === "rec.stop"} onOpenChange={(o) => !o && setAsk(null)} title="Parar a gravação?" text="O arquivo fecha e vai para a galeria do celular." action="Parar" tone="gravar" onConfirm={() => cmd("rec.stop")} />
      <Confirm open={ask === "live.start"} onOpenChange={(o) => !o && setAsk(null)} title="Começar a live?" text="A imagem que está saindo vai ao ar no YouTube agora." action="Ir ao vivo" tone="gravar" onConfirm={() => cmd("live.start")} />
      <Confirm open={ask === "live.stop"} onOpenChange={(o) => !o && setAsk(null)} title="Encerrar a live?" text="A transmissão termina para quem está assistindo." action="Encerrar" tone="perigo" onConfirm={() => cmd("live.stop")} />
    </nav>
  );
}
