package dev.neurodynamics.broadcaster.core

import android.content.Context
import android.os.Build
import dev.neurodynamics.broadcaster.audio.LarkProfile
import dev.neurodynamics.broadcaster.ptz.AutoDirector
import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.DEFAULT_BOARD
import dev.neurodynamics.broadcaster.ptz.Scene
import dev.neurodynamics.broadcaster.ptz.defaultScenes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File
import kotlin.random.Random

@Serializable
data class VideoSettings(
    /** null: a câmera traseira principal */
    val cameraId: String? = null,
    /** captura em 4K (zoom digital sem perda até 2×) ou em 1080p (esquenta menos) */
    val capture4k: Boolean = true,
    val fps: Int = 30,
    /** "16:9" ou "9:16" */
    val format: String = "16:9",
    /** -1: automático pela posição do aparelho; ou 0, 90, 180, 270 */
    val rotation: Int = -1,
    val exposure: Int = 0,
    val aeLock: Boolean = false,
    val awbLock: Boolean = false,
    /** foco e exposição seguem o que está no ar */
    val focusFollows: Boolean = true,
    /** 0 lento … 1 rápido */
    val smoothness: Float = 0.45f,
    val leadRoom: Boolean = true,
    val maxZoom: Float = 4f,
    val tracking: Boolean = true,
)

@Serializable
data class StreamSettings(
    val bitrateKbps: Int = 8000,
    val youtubeKey: String = "",
    val rtmpUrl: String = "rtmp://a.rtmp.youtube.com/live2",
)

@Serializable
data class RecordSettings(val bitrateKbps: Int = 16000)

@Serializable
data class AudioSettings(
    /** auto (USB quando houver), interno ou usb */
    val source: String = "auto",
    /** mix (os dois mics juntos), estereo, mic1, mic2 */
    val routing: String = "mix",
    /** o Mic 1 chega no canal direito (o assistente descobre) */
    val swap: Boolean = false,
    val gainDb: List<Float> = listOf(0f, 0f),
    val muted: List<Boolean> = listOf(false, false),
    val masterMuted: Boolean = false,
    val masterGainDb: Float = 0f,
    val muteOnCover: Boolean = true,
    val lark: LarkProfile = LarkProfile(),
    val bitrateKbps: Int = 160,
)

@Serializable
data class CoverText(val title: String, val subtitle: String = "")

@Serializable
data class CoverSettings(
    /** o papel de parede de vidro da marca (slug) */
    val wallpaper: String = "canelado-synapse",
    /** fundo dos cartões: "wallpaper" (com véu chapado) ou "cor" (Cortex) */
    val cardBackground: String = "wallpaper",
    val texts: Map<String, CoverText> = mapOf(
        "voltamos" to CoverText("Voltamos já"),
        "comeca" to CoverText("Começa em instantes"),
        "intervalo" to CoverText("Intervalo", "Voltamos em alguns minutos"),
        "encerramento" to CoverText("Obrigado", "NeuroDynamics"),
        "texto" to CoverText("", ""),
    ),
    val logoBug: Boolean = false,
    val fadeMs: Int = 600,
)

@Serializable
data class LowerThird(val name: String, val role: String = "")

@Serializable
data class Settings(
    val deviceName: String = Build.MODEL ?: "Broadcaster",
    /** o PIN do controle (vai no QR) */
    val pin: String = Random.nextInt(100000, 999999).toString(),
    val scenes: List<Scene> = defaultScenes(),
    val board: Box = DEFAULT_BOARD,
    val auto: AutoDirector = AutoDirector(),
    val video: VideoSettings = VideoSettings(),
    val stream: StreamSettings = StreamSettings(),
    val record: RecordSettings = RecordSettings(),
    val audio: AudioSettings = AudioSettings(),
    val covers: CoverSettings = CoverSettings(),
    val lowerThirds: List<LowerThird> = emptyList(),
    /** a pasta de mídia ativa (caminho relativo, "2026/2026-09-24 Nome") */
    val activePasta: String? = null,
    /** a publicação do Studio escolhida (id) */
    val studioPub: String? = null,
    /** entrou com a conta do SOMA ou escolheu seguir sem conta */
    val onboarded: Boolean = false,
)

val json = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    explicitNulls = false
    coerceInputValues = true
}

/** As configurações, salvas em JSON no armazenamento do app. */
class SettingsStore(context: Context) {
    private val file = File(context.filesDir, "settings.json")
    private val scope = CoroutineScope(Dispatchers.IO)
    private var saveJob: Job? = null
    private val _flow = MutableStateFlow(load())
    val flow: StateFlow<Settings> = _flow
    val value: Settings get() = _flow.value

    private fun load(): Settings = try {
        if (file.exists()) json.decodeFromString(Settings.serializer(), file.readText()) else Settings()
    } catch (e: Exception) {
        Logs.w("Configurações ilegíveis, voltando ao padrão: ${e.message}")
        Settings()
    }

    @Synchronized
    fun update(f: (Settings) -> Settings): Settings {
        val next = f(_flow.value)
        _flow.value = next
        saveJob?.cancel()
        saveJob = scope.launch {
            delay(400)
            try {
                val tmp = File(file.parentFile, "settings.json.tmp")
                tmp.writeText(json.encodeToString(Settings.serializer(), next))
                tmp.renameTo(file)
            } catch (e: Exception) {
                Logs.e("Não salvou as configurações", e)
            }
        }
        return next
    }
}
