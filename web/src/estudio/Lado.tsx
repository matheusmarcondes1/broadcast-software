import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { BadgeCheck, Download, FileText, Film, Image as ImageIcon, KeyRound, Radio, RefreshCw, Settings2, Smartphone, UserX, Users } from "lucide-react";
import { api, apiFetch, cmd, useEngine, useLink } from "@/lib/link";
import { desde, tamanho, tempo } from "@/lib/format";
import type { CameraState, LiveState, MediaItem, Person, VideoSettings } from "@/lib/types";
import { Button } from "@/ui/button";
import { Input, Row } from "@/ui/field";
import { Segmented } from "@/ui/segmented";
import { Confirm } from "@/ui/sheet";
import { Slider } from "@/ui/slider";
import { Switch } from "@/ui/switch";
import { cn } from "@/lib/utils";
import { Thumb } from "@/shared/Thumb";
import { Painel, TILE } from "./Painel";

/* ============================== live ============================== */
const LIVE_TXT: Record<string, string> = { parado: "Fora do ar", conectando: "Conectando ao YouTube", ao_vivo: "Ao vivo", reconectando: "Reconectando", erro: "A live caiu" };

export function Live() {
  const live = useEngine((s) => s.live, null as LiveState | null);
  const rtsp = useEngine((s) => s.rtspClients, 0);
  const ip = useEngine((s) => s.device.ip, null as string | null);
  const usb = useLink().trusted;
  const [key, setKey] = useState("");
  const [ask, setAsk] = useState<null | "start" | "stop">(null);
  if (!live) return null;
  const onAir = live.state !== "parado" && live.state !== "erro";
  return (
    <Painel title="Live e OBS" icon={<Radio />} tile={TILE.live} actions={onAir ? <Button variant="perigo" size="sm" onClick={() => setAsk("stop")}>Encerrar</Button> : <Button variant="gravar" size="sm" disabled={!live.hasKey} onClick={() => setAsk("start")}><Radio />Ir ao vivo</Button>}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn("font-display text-lg font-semibold", live.state === "ao_vivo" ? "text-rec-medium" : live.state === "erro" ? "text-bad-tx" : "text-ink")}>{LIVE_TXT[live.state] ?? live.state}</span>
        {live.state === "ao_vivo" ? <span className="valor text-lg">{tempo(live.seconds)}</span> : null}
      </div>
      {live.detail ? <p className="text-sm text-nevoa">{live.detail}</p> : null}
      <Segmented label="Qualidade da live" value={String(live.bitrateKbps)} onChange={(v) => cmd("stream.set", { stream: { bitrateKbps: Number(v), rtmpUrl: live.rtmpUrl, youtubeKey: "" } })} options={[{ value: "4500", label: "4,5 Mb/s" }, { value: "6000", label: "6 Mb/s" }, { value: "8000", label: "8 Mb/s" }, { value: "12000", label: "12 Mb/s" }]} />
      <div className="flex gap-2">
        <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={live.hasKey ? "Chave guardada; cole outra para trocar" : "Chave da transmissão do YouTube"} aria-label="Chave da transmissão do YouTube" />
        <Button variant="contorno" disabled={key.trim().length < 8} onClick={() => { cmd("stream.set", { stream: { bitrateKbps: live.bitrateKbps, rtmpUrl: live.rtmpUrl, youtubeKey: key.trim() } }); setKey(""); }}><KeyRound />Guardar</Button>
        {live.hasKey ? <Button variant="fantasma" onClick={() => cmd("stream.clearKey")}>Apagar</Button> : null}
      </div>
      <div className="rounded-md bg-veil p-3 text-sm shadow-[inset_0_0_0_1px_var(--nd-line)]">
        <div className="flex items-center justify-between gap-2"><span className="text-nevoa">Para o OBS (fonte de mídia)</span><span>{rtsp ? `${rtsp} puxando` : "ninguém puxando"}</span></div>
        <code className="mt-1 block truncate font-body text-ink select-all">{usb ? "rtsp://127.0.0.1:8554/" : ip ? `rtsp://${ip}:8554/` : "sem rede"}</code>
      </div>
      <Confirm open={ask === "start"} onOpenChange={(o) => !o && setAsk(null)} title="Começar a live?" text="O programa vai ao ar no YouTube agora." action="Ir ao vivo" tone="gravar" onConfirm={() => cmd("live.start")} />
      <Confirm open={ask === "stop"} onOpenChange={(o) => !o && setAsk(null)} title="Encerrar a live?" text="A transmissão termina para quem está assistindo." action="Encerrar" tone="perigo" onConfirm={() => cmd("live.stop")} />
    </Painel>
  );
}

/* ============================== pessoas ============================== */
const cssVar = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export function Pessoas() {
  const people = useEngine((s) => s.people, [] as Person[]);
  const { you, trusted } = useLink();
  const ip = useEngine((s) => s.device.ip, null as string | null);
  const [pin, setPin] = useState<{ pin: string; ip: string | null; port: number } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [kick, setKick] = useState<Person | null>(null);
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!trusted) return;
    apiFetch("/api/pin").then((r) => (r.ok ? r.json() : null)).then((j) => j && setPin(j)).catch(() => {});
  }, [trusted, n]);
  const addr = pin?.ip ?? ip;
  const url = addr ? `http://${addr}:8080/${pin ? `#pin=${pin.pin}` : ""}` : null;
  useEffect(() => {
    if (!url) { setQr(null); return; }
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: cssVar("--nd-void"), light: cssVar("--nd-ink") }, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(null));
  }, [url]);

  return (
    <Painel title="Quem está conectado" icon={<Users />} tile={TILE.gente} className="min-h-0 flex-1" actions={trusted ? <Button variant="fantasma" size="sm" onClick={() => { cmd("pin.new"); setTimeout(() => setN((x) => x + 1), 600); }}><RefreshCw />Trocar o PIN</Button> : null}>
      <div className="grid grid-cols-[132px_minmax(0,1fr)] items-center gap-4">
        <div className="grid aspect-square place-items-center overflow-hidden rounded-md bg-ink p-1.5">
          {qr ? <img src={qr} alt={`QR do controle: ${url}`} className="size-full" /> : <Smartphone className="size-8 text-grafite" aria-hidden />}
        </div>
        <div className="min-w-0 text-sm">
          <p className="text-nevoa">Para entrar no controle, leia o QR com a câmera do celular (mesma rede).</p>
          {pin ? <p className="mt-2">PIN <span className="valor text-xl tracking-wide">{pin.pin}</span></p> : <p className="mt-2 text-nevoa">O PIN aparece aqui com o computador no cabo; pela rede, ele está na tela do celular.</p>}
          {addr ? <p className="mt-1 truncate text-nevoa select-all">http://{addr}:8080</p> : null}
        </div>
      </div>
      <ul className="-mx-1 flex min-h-12 flex-col gap-1.5 overflow-y-auto px-1">
        {people.map((p) => {
          const me = p.id === you;
          return (
            <li key={p.id} className="flex min-h-12 items-center gap-3 rounded-sm bg-veil px-3 shadow-[inset_0_0_0_1px_var(--nd-line)]">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-cortex font-display text-sm font-semibold text-cortex-medium" aria-hidden>{p.name.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate text-sm font-medium">{p.name}{p.verified ? <BadgeCheck className="size-4 text-cortex-medium" aria-label="Conta do SOMA conferida" /> : null}{me ? <span className="text-nevoa">, você</span> : null}</div>
                <div className="truncate text-xs text-nevoa">{p.kind === "estudio" ? "Estúdio" : p.kind === "usb" ? "Pelo cabo" : "Controle"}, {p.device}, {desde(p.since)}</div>
              </div>
              {!me && p.kind !== "usb" ? <Button variant="fantasma" size="sm" onClick={() => setKick(p)}><UserX />Tirar</Button> : null}
            </li>
          );
        })}
        {!people.length ? <li className="text-sm text-nevoa">Ninguém além de você.</li> : null}
      </ul>
      <Confirm open={!!kick} onOpenChange={(o) => !o && setKick(null)} title={`Tirar ${kick?.name ?? ""} do controle?`} text="Este aparelho fica 30 minutos sem conseguir entrar. Para tirar todo mundo de vez, troque o PIN." action="Tirar" tone="perigo" onConfirm={() => kick && cmd("person.kick", { id: kick.id, min: 30 })} />
    </Painel>
  );
}

/* ============================== galeria ============================== */
export function Galeria() {
  const [list, setList] = useState<MediaItem[] | null>(null);
  const [erro, setErro] = useState(false);
  const photos = useEngine((s) => s.photos.count, 0);
  const last = useEngine((s) => s.record.last ?? null, null);
  useEffect(() => {
    let vivo = true;
    apiFetch("/api/gallery").then((r) => r.json()).then((j: MediaItem[]) => vivo && (setList(j.sort((a, b) => b.dateMs - a.dateMs)), setErro(false))).catch(() => vivo && setErro(true));
    return () => { vivo = false; };
  }, [photos, last]);
  return (
    <Painel title="Gravações e fotos" icon={<Film />} tile={TILE.neutro} className="min-h-0 flex-1" actions={<span className="text-xs text-nevoa">na galeria do celular</span>}>
      {erro ? <p className="text-sm text-bad-tx">Não deu para ler a galeria do celular.</p>
        : !list ? <div className="esqueleto h-24 rounded-md" />
        : !list.length ? <p className="text-sm text-nevoa">Nada gravado ainda. As gravações e as fotos vão para a galeria do celular, na pasta NeuroDynamics Broadcaster.</p>
        : (
          <ul className="-mx-1 flex min-h-12 flex-col gap-1.5 overflow-y-auto px-1">
            {list.slice(0, 12).map((m) => (
              <li key={`${m.kind}${m.id}`} className="flex items-center gap-3 rounded-sm bg-veil p-1.5 pr-2 shadow-[inset_0_0_0_1px_var(--nd-line)]">
                <Thumb src={api(`/api/gallery/${m.kind}/${m.id}/thumb.jpg`)} alt="" className="w-20 shrink-0 rounded-[6px]" />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex items-center gap-1.5 truncate">{m.kind === "foto" ? <ImageIcon className="size-4 shrink-0 text-nevoa" aria-hidden /> : <Film className="size-4 shrink-0 text-nevoa" aria-hidden />}<span className="truncate">{m.name}</span></div>
                  <div className="text-xs text-nevoa">{tamanho(m.bytes)}{m.durationMs ? `, ${tempo(m.durationMs / 1000)}` : ""}, {new Date(m.dateMs).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
                </div>
                <Button asChild variant="contorno" size="icone-sm"><a href={api(`/api/gallery/${m.kind}/${m.id}`)} download={m.name} aria-label={`Baixar ${m.name}`}><Download /></a></Button>
              </li>
            ))}
          </ul>
        )}
    </Painel>
  );
}

/* ============================== o celular ============================== */
export function Celular() {
  const video = useEngine((s) => s.video, null as VideoSettings | null);
  const camera = useEngine((s) => s.camera, null as CameraState | null);
  const name = useEngine((s) => s.device.name, "");
  const free = useEngine((s) => s.device.freeBytes, 0);
  const version = useEngine((s) => s.device.version, "");
  const busy = useEngine((s) => s.record.active || s.live.state !== "parado", false);
  const [nome, setNome] = useState(name);
  useEffect(() => setNome(name), [name]);
  if (!video || !camera) return null;
  const set = (p: Partial<VideoSettings>) => cmd("video.set", { video: { ...video, ...p } });
  const [emin, emax] = camera.exposureRange.length === 2 ? camera.exposureRange : [-8, 8];
  return (
    <Painel title="O celular que grava" icon={<Settings2 />} tile={TILE.neutro} actions={<span className="text-xs text-nevoa">{tamanho(free)} livres, versão {version}</span>}>
      <div className="flex gap-2">
        <Input value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome do celular" maxLength={40} />
        <Button variant="contorno" disabled={!nome.trim() || nome === name} onClick={() => cmd("device.name", { name: nome.trim() })}>Renomear</Button>
      </div>
      {busy ? <p className="text-xs text-nevoa">Câmera, resolução e orientação só mudam com a gravação e a live paradas.</p> : null}
      <div className="divide-y divide-line">
        <Row title="Câmera">
          <Segmented label="Câmera" value={video.cameraId ?? camera.id ?? ""} onChange={(id) => set({ cameraId: id })} options={camera.options.map((o) => ({ value: o.id, label: o.label }))} className="w-64" />
        </Row>
        <Row title="Resolução">
          <Segmented label="Resolução" value={video.capture4k ? "4k" : "1080"} onChange={(v) => set({ capture4k: v === "4k" })} options={[{ value: "4k", label: "4K" }, { value: "1080", label: "1080p" }]} className="w-40" />
        </Row>
        <Row title="Orientação">
          <Segmented label="Orientação" value={video.orientation} onChange={(v) => set({ orientation: v })} options={[{ value: "horizontal", label: "Deitado" }, { value: "vertical", label: "Em pé" }]} className="w-48" />
        </Row>
        <Row title="Girar 180°" text="Para quando o celular está de cabeça para baixo no gimbal"><Switch checked={video.flip} onCheckedChange={(v) => set({ flip: v })} /></Row>
        <Row title="Economia no calor" text="Cai para 1080p sozinho quando esquenta"><Switch checked={video.thermalSaver} onCheckedChange={(v) => set({ thermalSaver: v })} /></Row>
        <Row title="Exposição" text={video.exposure ? `${video.exposure > 0 ? "+" : ""}${video.exposure}` : "Automática"}>
          <Slider min={emin} max={emax} step={1} value={[video.exposure]} onValueCommit={([v]) => set({ exposure: v })} tone="nevoa" className="w-44" aria-label="Compensação de exposição" />
        </Row>
        <Row title="Travar exposição e branco" text="Evita a imagem mudar quando alguém passa"><Switch checked={video.aeLock && video.awbLock} onCheckedChange={(v) => set({ aeLock: v, awbLock: v })} /></Row>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="fantasma" size="sm"><a href={api("/api/logs")} target="_blank" rel="noreferrer"><FileText />Registro do celular</a></Button>
        <Button asChild variant="fantasma" size="sm"><a href={api("/api/om7.txt")} target="_blank" rel="noreferrer"><FileText />Relatório do gimbal</a></Button>
      </div>
    </Painel>
  );
}
