/*
 * O estado que o celular publica (protocolo 2). Espelha core/State.kt e
 * core/Settings.kt do app Android: mudou lá, muda aqui.
 */

export interface DeviceState {
  name: string;
  version: string;
  battery: number;
  charging: boolean;
  temperature: number;
  thermal: number;
  freeBytes: number;
  ip: string | null;
  usb: boolean;
  httpPort: number;
  rtspPort: number;
  protocol: number;
}

export interface VitalPoint { t: number; battery: number; temperature: number; charging: boolean; thermal: number }

export interface VitalsSummary {
  etaMin?: number | null;
  etaKind?: "descarga" | "carga" | null;
  ratePerHour?: number | null;
  tempTrend?: number | null;
  tempWarn: number;
  tempCritical: number;
  level: "ok" | "aviso" | "critico";
  reason?: string | null;
  headroom?: number | null;
}

export interface CameraOption { id: string; label: string; focal: number; fovDeg: number; has4k: boolean }

export interface CameraState {
  options: CameraOption[];
  id: string | null;
  width: number;
  height: number;
  fps: number;
  frameW: number;
  frameH: number;
  rotation: number;
  stalled: boolean;
  error: string | null;
  exposureRange: number[];
  saver: boolean;
}

export interface VideoSettings {
  cameraId: string | null;
  capture4k: boolean;
  fps: number;
  orientation: "horizontal" | "vertical";
  flip: boolean;
  exposure: number;
  aeLock: boolean;
  awbLock: boolean;
  maxZoom: number;
  thermalSaver: boolean;
}

export interface ViewState { zoom: number; cx: number; cy: number; moving: boolean; maxZoom: number; losslessZoom: number }

export interface Scene {
  id: string;
  name: string;
  yaw: number;
  pitch: number;
  zoom: number;
  cx: number;
  cy: number;
  transitionMs: number;
  useGimbal: boolean;
  /** no ar, segue a pessoa (gimbal e recorte) com o zoom desta cena */
  follow?: boolean;
}

export interface FollowSettings { enabled: boolean; smoothness: number; useGimbal: boolean }
/** Uma pessoa vista pelo seguimento, no espaço do quadro inteiro (0..1). */
export interface SeenPerson { id: number; x: number; y: number; w: number; h: number }
export interface FollowState {
  settings: FollowSettings;
  active: boolean;
  available: boolean;
  target?: number | null;
  people: SeenPerson[];
  rate: number;
  note?: string | null;
}

export interface MoveStep { yaw: number; pitch: number; zoom: number; ms: number; holdMs: number }
export interface Move { id: string; name: string; steps: MoveStep[]; loop: boolean }

export interface GimbalState {
  state: "desligado" | "buscando" | "conectando" | "conectado" | "pronto" | "erro" | "sem_permissao" | string;
  name?: string | null;
  found: string[];
  battery?: number | null;
  yaw: number;
  pitch: number;
  calibrated: boolean;
  moving: boolean;
  runningMove?: string | null;
  error?: string | null;
}

export interface GimbalSettings { device?: string | null; autoConnect: boolean; speed: number; invertPitch: boolean }

export interface CoverText { title: string; subtitle: string; extra: string }

export interface Background { id: string; name: string; kind: "gerado" | "papel" | "imagem"; style: string; family: string; file?: string | null }

export interface CoverSettings {
  background: string;
  texts: Record<string, CoverText>;
  lang: "pt" | "en" | string;
  uploaded: Background[];
  logoBug: boolean;
  fadeMs: number;
}

export interface CoverSpec { kind: string; title: string; subtitle: string; background: string; extra: string; lang: string }

export interface LowerThird { name: string; role: string }
export interface LowerThirdStyle { estilo: "escuro" | "claro"; position: "esq" | "dir" }

export interface MicState {
  id: "lark1" | "lark2" | "phone" | string;
  label: string;
  available: boolean;
  muted: boolean;
  gainDb: number;
  highPass: boolean;
  gate: boolean;
  battery?: number | null;
  note?: string | null;
}

export interface LarkMic { connected: boolean; battery?: number | null; muted: boolean }
export interface LarkStatus { mics: LarkMic[]; gain: number; noise: number; eq: number; reverb: number; lights: boolean; stereo: boolean; raw: number[] }
export interface LarkProfile { gain: number; noise: number; eq: number; reverb: number }

export interface AudioState {
  mics: MicState[];
  masterMuted: boolean;
  masterGainDb: number;
  sending: boolean;
  device: string | null;
  error: string | null;
  larkConnected: boolean;
  larkNeedsPermission: boolean;
  lark: LarkStatus | null;
  phoneWithLark: boolean;
  coverMuted: boolean;
}

export interface RecordState { active: boolean; seconds: number; bytes: number; last?: string | null }

export interface LiveState {
  state: "parado" | "conectando" | "ao_vivo" | "reconectando" | "erro" | string;
  detail?: string | null;
  seconds: number;
  hasKey: boolean;
  bitrateKbps: number;
  rtmpUrl: string;
}

export interface Person {
  id: string;
  name: string;
  verified: boolean;
  device: string;
  kind: "controle" | "estudio" | "usb" | string;
  since: number;
  ip: string;
}

export interface Photos { last?: string | null; count: number; atMs: number }

export interface EngineState {
  device: DeviceState;
  vitals: VitalsSummary;
  camera: CameraState;
  video: VideoSettings;
  view: ViewState;
  scenes: Scene[];
  activeScene: string | null;
  moves: Move[];
  gimbal: GimbalState;
  gimbalSettings: GimbalSettings;
  covers: CoverSettings;
  backgrounds: Background[];
  cover: CoverSpec | null;
  lowerThirds: LowerThird[];
  lowerThird: LowerThird | null;
  lowerThirdStyle: LowerThirdStyle;
  stingPlaying: boolean;
  audio: AudioState;
  record: RecordState;
  live: LiveState;
  rtspClients: number;
  people: Person[];
  photos: Photos;
  /** ausente nas versões do app sem o seguimento */
  follow?: FollowState;
}

export interface MicLevel { id: string; rms: number; peak: number; open: boolean }
export interface Levels { mics: MicLevel[]; out: number[]; clip: boolean }

export interface MicStats {
  id: string;
  floorDb: number;
  speechDb: number;
  peakDb: number;
  lowRatio: number;
  clipsPerMin: number;
  active: boolean;
}

export interface MediaItem { id: number; name: string; kind: "video" | "foto" | string; bytes: number; dateMs: number; durationMs?: number | null }

export interface MicSettings { muted: boolean; gainDb: number; highPass: boolean; gate: boolean }
export interface StreamSettings { bitrateKbps: number; youtubeKey: string; rtmpUrl: string }
