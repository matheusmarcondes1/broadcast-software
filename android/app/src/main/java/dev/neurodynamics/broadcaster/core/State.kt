package dev.neurodynamics.broadcaster.core

import dev.neurodynamics.broadcaster.audio.LarkStatus
import dev.neurodynamics.broadcaster.video.CameraOption
import dev.neurodynamics.broadcaster.video.CoverSpec
import kotlinx.serialization.Serializable

/*
 * O estado que o celular publica para o controle remoto e o estúdio do
 * computador (protocolo 2). Tudo o que aparece numa tela sai daqui; nada
 * de segredo (a chave do YouTube e o PIN nunca entram).
 */

@Serializable
data class DeviceState(
    val name: String,
    val version: String,
    val battery: Int,
    val charging: Boolean,
    /** °C da bateria */
    val temperature: Float,
    /** 0 normal … 6 desligando (PowerManager.THERMAL_STATUS_*) */
    val thermal: Int,
    val freeBytes: Long,
    val ip: String?,
    val usb: Boolean,
    val httpPort: Int = 8080,
    val rtspPort: Int = 8554,
    val protocol: Int = 2,
)

/** Um ponto do histórico de bateria e temperatura (a cada 30 s). */
@Serializable
data class VitalPoint(
    /** segundos desde 1970 */
    val t: Long,
    val battery: Int,
    val temperature: Float,
    val charging: Boolean,
    val thermal: Int,
)

/** O resumo para a barra de status: previsão e alerta. */
@Serializable
data class VitalsSummary(
    /** minutos até acabar a bateria (descarregando) ou até encher (carregando) */
    val etaMin: Int? = null,
    /** "descarga", "carga" ou null (sem dado suficiente) */
    val etaKind: String? = null,
    /** pontos percentuais por hora (negativo: descarregando) */
    val ratePerHour: Float? = null,
    /** °C por 10 minutos */
    val tempTrend: Float? = null,
    val tempWarn: Float = Vitals.TEMP_WARN,
    val tempCritical: Float = Vitals.TEMP_CRITICAL,
    /** ok, aviso ou critico */
    val level: String = "ok",
    /** o motivo do alerta, em uma frase */
    val reason: String? = null,
    /** folga térmica do Android (1,0 = começa a limitar), se o aparelho informar */
    val headroom: Float? = null,
)

@Serializable
data class CameraState(
    val options: List<CameraOption>,
    val id: String?,
    val width: Int,
    val height: Int,
    val fps: Float,
    val frameW: Int,
    val frameH: Int,
    /** os graus a mais aplicados sobre a imagem de pé do aparelho */
    val rotation: Int,
    val stalled: Boolean,
    val error: String?,
    val exposureRange: List<Int>,
    /** está em 1080p por causa do calor */
    val saver: Boolean = false,
)

/** O enquadramento digital agora. */
@Serializable
data class ViewState(val zoom: Float, val cx: Float, val cy: Float, val moving: Boolean, val maxZoom: Float, val losslessZoom: Float)

@Serializable
data class GimbalState(
    /** desligado, buscando, conectando, conectado, pronto, erro, sem_permissao */
    val state: String = "desligado",
    val name: String? = null,
    val found: List<String> = emptyList(),
    val battery: Int? = null,
    /** a posição estimada, em graus a partir do centro calibrado */
    val yaw: Float = 0f,
    val pitch: Float = 0f,
    val calibrated: Boolean = false,
    val moving: Boolean = false,
    val runningMove: String? = null,
    val error: String? = null,
)

/** Um microfone como aparece no controle. id: lark1, lark2, phone. */
@Serializable
data class MicState(
    val id: String,
    val label: String,
    /** está chegando (o receptor está no USB, o transmissor ligado…) */
    val available: Boolean,
    val muted: Boolean,
    val gainDb: Float,
    val highPass: Boolean,
    val gate: Boolean,
    /** bateria do transmissor, se o receptor informar */
    val battery: Int? = null,
    val note: String? = null,
)

@Serializable
data class AudioState(
    val mics: List<MicState>,
    val masterMuted: Boolean,
    val masterGainDb: Float,
    /** o áudio está saindo (gravação, live ou OBS) ou só sendo captado */
    val sending: Boolean,
    val device: String?,
    val error: String?,
    val larkConnected: Boolean,
    val larkNeedsPermission: Boolean,
    val lark: LarkStatus?,
    val phoneWithLark: Boolean,
    val coverMuted: Boolean,
)

@Serializable
data class RecordState(
    val active: Boolean,
    val seconds: Long = 0,
    val bytes: Long = 0,
    val last: String? = null,
)

@Serializable
data class LiveState(
    /** parado, conectando, ao_vivo, reconectando, erro */
    val state: String = "parado",
    val detail: String? = null,
    val seconds: Long = 0,
    val hasKey: Boolean = false,
    val bitrateKbps: Int = 8000,
    val rtmpUrl: String = "",
)

/** Quem está conectado: controles (celulares) e o estúdio (computador). */
@Serializable
data class Person(
    val id: String,
    val name: String,
    /** o nome veio da conta do SOMA */
    val verified: Boolean,
    /** iPhone, Android, Windows… */
    val device: String,
    /** controle, estudio ou usb */
    val kind: String,
    /** segundos desde 1970 */
    val since: Long,
    val ip: String,
)

@Serializable
data class Photos(val last: String? = null, val count: Int = 0, val atMs: Long = 0)

@Serializable
data class EngineState(
    val device: DeviceState,
    val vitals: VitalsSummary,
    val camera: CameraState,
    val video: VideoSettings,
    val view: ViewState,
    val scenes: List<Scene>,
    val activeScene: String?,
    val moves: List<Move>,
    val gimbal: GimbalState,
    val gimbalSettings: GimbalSettings,
    val covers: CoverSettings,
    val backgrounds: List<Background>,
    val cover: CoverSpec?,
    val lowerThirds: List<LowerThird>,
    val lowerThird: LowerThird?,
    val lowerThirdStyle: LowerThirdStyle,
    val stingPlaying: Boolean,
    val audio: AudioState,
    val record: RecordState,
    val live: LiveState,
    val rtspClients: Int,
    val people: List<Person>,
    val photos: Photos,
    val follow: FollowState,
)

/** Uma pessoa vista pelo seguimento, no espaço do quadro inteiro (0..1). */
@Serializable
data class SeenPerson(val id: Int, val x: Float, val y: Float, val w: Float, val h: Float)

@Serializable
data class FollowState(
    val settings: FollowSettings,
    /** uma cena de seguir está no ar e o detector está rodando */
    val active: Boolean = false,
    /** o detector carregou (false: o aparelho não conseguiu abrir o modelo) */
    val available: Boolean = true,
    val target: Int? = null,
    val people: List<SeenPerson> = emptyList(),
    /** análises por segundo */
    val rate: Float = 0f,
    /** por que não está seguindo agora (calor, tela de espera...) */
    val note: String? = null,
)
