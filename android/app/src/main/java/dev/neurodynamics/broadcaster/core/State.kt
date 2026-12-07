package dev.neurodynamics.broadcaster.core

import dev.neurodynamics.broadcaster.audio.AudioDevice
import dev.neurodynamics.broadcaster.audio.LarkStatus
import dev.neurodynamics.broadcaster.media.PastaResumo
import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.DirectorStatus
import dev.neurodynamics.broadcaster.studio.Publicacao
import dev.neurodynamics.broadcaster.video.CameraOption
import dev.neurodynamics.broadcaster.video.CoverSpec
import kotlinx.serialization.Serializable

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
)

@Serializable
data class CameraState(
    val options: List<CameraOption>,
    val id: String?,
    val width: Int,
    val height: Int,
    val fps: Float,
    val rotation: Int,
    val frameW: Int,
    val frameH: Int,
    val stalled: Boolean,
    val error: String?,
    val exposureRange: List<Int>,
    val detector: Boolean,
    val detectMs: Long,
)

@Serializable
data class RecordState(
    val active: Boolean,
    val seconds: Long = 0,
    val bytes: Long = 0,
    val file: String? = null,
    val take: String? = null,
    val last: String? = null,
)

@Serializable
data class LiveState(
    /** parado, conectando, ao_vivo, reconectando, erro */
    val state: String = "parado",
    val detail: String? = null,
    val seconds: Long = 0,
    val hasKey: Boolean = false,
)

@Serializable
data class LarkState(val connected: Boolean, val needsPermission: Boolean, val status: LarkStatus?)

@Serializable
data class StudioState(
    val email: String?,
    val pub: Publicacao? = null,
    val take: Int = 0,
    val busy: String? = null,
)

/** Tudo o que o controle remoto e a tela do celular mostram (sem os níveis e as pessoas, que vão à parte). */
@Serializable
data class EngineState(
    val device: DeviceState,
    val settings: Settings,
    val director: DirectorStatus,
    val camera: CameraState,
    val cover: CoverSpec?,
    val lowerThird: LowerThird?,
    val logoBug: Boolean,
    val stingPlaying: Boolean,
    val record: RecordState,
    val live: LiveState,
    val rtspClients: Int,
    val audioDevice: AudioDevice?,
    val audioDevices: List<AudioDevice>,
    val audioError: String?,
    val lark: LarkState,
    val pasta: PastaResumo?,
    val studio: StudioState,
    val wallpapers: List<String>,
    val remotes: Int,
    val om7: dev.neurodynamics.broadcaster.gimbal.Om7State,
)

/** As pessoas e o recorte, ~5 vezes por segundo. */
@Serializable
data class Tracking(val people: List<dev.neurodynamics.broadcaster.vision.Person>, val crop: Box, val target: Int?)
