package dev.neurodynamics.broadcaster.core

import android.content.Context
import android.os.Build
import dev.neurodynamics.broadcaster.audio.LarkProfile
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
    /** captura em 4K (zoom sem perda até 2×) ou em 1080p (esquenta menos) */
    val capture4k: Boolean = true,
    val fps: Int = 30,
    /** como o celular está preso no gimbal: "horizontal" (sai 16:9) ou "vertical" (sai 9:16) */
    val orientation: String = "horizontal",
    /** a imagem saiu de cabeça para baixo: gira 180° */
    val flip: Boolean = false,
    val exposure: Int = 0,
    val aeLock: Boolean = false,
    val awbLock: Boolean = false,
    val maxZoom: Float = 4f,
    /** cai para 1080p sozinho quando o celular esquenta (fora da gravação e da live) */
    val thermalSaver: Boolean = true,
) {
    val format: String get() = if (orientation == "vertical") "9:16" else "16:9"
}

@Serializable
data class StreamSettings(
    val bitrateKbps: Int = 8000,
    /** nunca vai no estado: só o celular conhece a chave */
    val youtubeKey: String = "",
    val rtmpUrl: String = "rtmp://a.rtmp.youtube.com/live2",
)

@Serializable
data class RecordSettings(val bitrateKbps: Int = 16000)

/** Um microfone: o do celular ou um transmissor do Lark. */
@Serializable
data class MicSettings(
    val muted: Boolean = false,
    val gainDb: Float = 0f,
    /** corta os graves abaixo de 80 Hz (vento, ar-condicionado, pancadas na mesa) */
    val highPass: Boolean = true,
    /** porta de ruído: fecha o microfone quando ninguém fala nele */
    val gate: Boolean = false,
)

@Serializable
data class AudioSettings(
    val phone: MicSettings = MicSettings(),
    val lark1: MicSettings = MicSettings(),
    val lark2: MicSettings = MicSettings(),
    /** o TX1 chega no canal direito do receptor (o assistente descobre) */
    val swap: Boolean = false,
    /** com o Lark no USB, também capta o microfone do celular (nem todo aparelho deixa) */
    val phoneWithLark: Boolean = false,
    val masterMuted: Boolean = false,
    val masterGainDb: Float = 0f,
    val muteOnCover: Boolean = true,
    val lark: LarkProfile = LarkProfile(),
    val bitrateKbps: Int = 160,
)

/** Uma cena: para onde o gimbal aponta e quanto de zoom. Definidas no estúdio do computador. */
@Serializable
data class Scene(
    val id: String,
    val name: String,
    /** graus, a partir do centro calibrado (direita positiva) */
    val yaw: Float = 0f,
    /** graus, a partir do centro calibrado (para cima positivo) */
    val pitch: Float = 0f,
    val zoom: Float = 1f,
    /** o centro do recorte no quadro (0..1), para ajustes finos sem mexer o gimbal */
    val cx: Float = 0.5f,
    val cy: Float = 0.5f,
    val transitionMs: Int = 2000,
    /** false: só o zoom muda (o gimbal fica onde está) */
    val useGimbal: Boolean = true,
)

/** Um passo de um movimento programado. */
@Serializable
data class MoveStep(val yaw: Float, val pitch: Float, val zoom: Float = 1f, val ms: Int = 3000, val holdMs: Int = 0)

/** Um movimento programado no estúdio: uma sequência de posições. */
@Serializable
data class Move(val id: String, val name: String, val steps: List<MoveStep>, val loop: Boolean = false)

@Serializable
data class CoverText(val title: String, val subtitle: String = "", val extra: String = "")

/**
 * Um fundo das telas: gerado no celular (com a paleta da marca) ou uma
 * imagem enviada pelo estúdio (feita no DaVinci, por exemplo).
 */
@Serializable
data class Background(
    val id: String,
    val name: String,
    /** "gerado" ou "imagem" */
    val kind: String = "gerado",
    /** gerado: ceu, chapado ou linha */
    val style: String = "campo",
    /** a família de cor da marca (cortex, retina, nexo, ion, ritmo, iris, sulco) */
    val family: String = "cortex",
    /** imagem: o arquivo guardado no celular */
    val file: String? = null,
)

/**
 * Uma combinação: a tela que o estúdio monta com um fundo e o que vai por
 * cima dele. O [id] começa com "mix-" e vale como o kind em cover.show.
 */
@Serializable
data class CustomCover(
    val id: String,
    val name: String,
    val background: String = "linha-verde",
    /** o que vai por cima: logo, texto, logo+texto ou nada */
    val content: String = "logo",
    val title: String = "",
    val subtitle: String = "",
    /** cala os microfones enquanto está no ar, como as telas de espera */
    val mute: Boolean = true,
)

/**
 * As telas. As de espera (breve, voltamos, pausa, fim, tecnico) são os
 * laços de vídeo do kit da marca, com os textos do kit, ou os mesmos textos
 * sobre a linha, quando ela é o fundo; "texto" é a tela de espera com texto
 * livre, "abertura" o cartão de título e [custom] as combinações.
 */
@Serializable
data class CoverSettings(
    /** ceu, preto ou uma imagem enviada (texto livre, abertura e "só o fundo"); linha-verde, linha-preta ou linha-branca (todas as telas) */
    val background: String = "ceu",
    val texts: Map<String, CoverText> = mapOf(
        "texto" to CoverText("Já voltamos", "Estamos ajustando a câmera."),
        "abertura" to CoverText("NeuroDynamics ao vivo", "Conversa aberta com a equipe"),
    ),
    /** o idioma das telas de espera: pt ou en */
    val lang: String = "pt",
    val uploaded: List<Background> = emptyList(),
    val custom: List<CustomCover> = listOf(CustomCover("mix-logo", "Logo")),
    val logoBug: Boolean = false,
    val fadeMs: Int = 600,
)

/** Uma tarja: o nome e o título (duas linhas, como no kit da marca). */
@Serializable
data class LowerThird(val name: String, val role: String = "")

/** Como a tarja aparece: a aprovada no kit (a régua Synapse e duas linhas). */
@Serializable
data class LowerThirdStyle(
    /** escuro (texto claro sobre sombra escura) ou claro */
    val estilo: String = "escuro",
    /** esq ou dir */
    val position: String = "esq",
)

@Serializable
data class GimbalSettings(
    /** o nome anunciado do gimbal (OM7-…), para reconectar sozinho; o endereço BLE nunca é guardado */
    val device: String? = null,
    val autoConnect: Boolean = true,
    /** a velocidade máxima do joystick (0..1 de 90°/s) */
    val speed: Float = 0.55f,
    val invertPitch: Boolean = false,
)

@Serializable
data class Settings(
    val deviceName: String = Build.MODEL ?: "Broadcaster",
    /** o PIN do controle (vai no QR) */
    val pin: String = Random.nextInt(100000, 999999).toString(),
    val video: VideoSettings = VideoSettings(),
    val stream: StreamSettings = StreamSettings(),
    val record: RecordSettings = RecordSettings(),
    val audio: AudioSettings = AudioSettings(),
    val covers: CoverSettings = CoverSettings(),
    val lowerThirds: List<LowerThird> = emptyList(),
    val lowerThirdStyle: LowerThirdStyle = LowerThirdStyle(),
    val scenes: List<Scene> = defaultScenes(),
    val moves: List<Move> = emptyList(),
    val gimbal: GimbalSettings = GimbalSettings(),
    /** já passou pela tela de entrada */
    val onboarded: Boolean = false,
)

/** As cenas de partida: o plano aberto, o médio e o fechado, com o gimbal no centro. */
fun defaultScenes(): List<Scene> = listOf(
    Scene("geral", "Plano geral", zoom = 1f, transitionMs = 2000),
    Scene("medio", "Plano médio", zoom = 1.6f, transitionMs = 1800),
    Scene("fechado", "Plano fechado", zoom = 2.4f, transitionMs = 1600),
)

val json = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    explicitNulls = false
    coerceInputValues = true
}

/** As configurações, salvas em JSON no armazenamento do app. */
class SettingsStore(context: Context) {
    private val file = File(context.filesDir, "settings-v2.json")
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
                val tmp = File(file.parentFile, "settings-v2.json.tmp")
                tmp.writeText(json.encodeToString(Settings.serializer(), next))
                tmp.renameTo(file)
            } catch (e: Exception) {
                Logs.e("Não salvou as configurações", e)
            }
        }
        return next
    }
}
