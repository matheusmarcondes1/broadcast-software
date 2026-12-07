package dev.neurodynamics.broadcaster.video

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Rect
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.params.MeteringRectangle
import android.hardware.camera2.params.OutputConfiguration
import android.hardware.camera2.params.SessionConfiguration
import android.os.Handler
import android.os.HandlerThread
import android.util.Range
import android.util.Size
import android.view.Surface
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.ptz.Box
import kotlinx.serialization.Serializable
import java.util.concurrent.Executor
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.max
import kotlin.math.min

/** Uma câmera traseira que o aparelho oferece aos apps. */
@Serializable
data class CameraOption(val id: String, val label: String, val focal: Float, val fovDeg: Float, val has4k: Boolean)

/** O que a câmera aberta entrega. */
data class CameraInfo(val id: String, val width: Int, val height: Int, val sensorOrientation: Int, val fps: Int, val activeArray: Rect)

/**
 * A câmera (Camera2): a traseira escolhida em 4K (ou 1080p), 30 qps, OIS
 * ligado, estabilização eletrônica desligada (ela cortaria o quadro), foco
 * contínuo de vídeo. Foco e exposição podem seguir uma região (o que está
 * no ar). Tudo numa thread própria.
 */
class CameraSource(private val context: Context) {
    private val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    private val thread = HandlerThread("camera").apply { start() }
    private val handler = Handler(thread.looper)
    private val executor = Executor { handler.post(it) }

    private var device: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var surface: Surface? = null
    private var builder: CaptureRequest.Builder? = null
    private var chars: CameraCharacteristics? = null
    var info: CameraInfo? = null
        private set

    var onError: ((String) -> Unit)? = null
    var onOpened: ((CameraInfo) -> Unit)? = null

    private var exposure = 0
    private var aeLock = false
    private var awbLock = false
    private var metering: Rect? = null
    private var wantFps = 30

    fun backCameras(): List<CameraOption> = try {
        manager.cameraIdList.mapNotNull { id ->
            val c = manager.getCameraCharacteristics(id)
            if (c.get(CameraCharacteristics.LENS_FACING) != CameraMetadata.LENS_FACING_BACK) return@mapNotNull null
            val caps = c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES) ?: IntArray(0)
            if (CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_BACKWARD_COMPATIBLE !in caps) return@mapNotNull null
            val focal = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull() ?: 0f
            val sensor = c.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
            val fov = if (sensor != null && focal > 0) Math.toDegrees(2 * atan(sensor.width / (2.0 * focal))).toFloat() else 0f
            val sizes = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)?.getOutputSizes(SurfaceTexture::class.java) ?: emptyArray()
            val label = when {
                fov > 100 -> "Ultra-angular"
                fov in 1f..50f -> "Teleobjetiva"
                else -> "Principal"
            }
            CameraOption(id, "$label (${"%.0f".format(fov)}°)", focal, fov, sizes.any { it.width == 3840 && it.height == 2160 })
        }
    } catch (e: Exception) {
        Logs.e("Não listou as câmeras", e); emptyList()
    }

    /** Abre a câmera e entrega os quadros em [texture]. Devolve o tamanho escolhido (antes de abrir). */
    @SuppressLint("MissingPermission")
    fun open(id: String?, want4k: Boolean, fps: Int, texture: SurfaceTexture): CameraInfo? {
        close()
        val camId = id?.takeIf { it in manager.cameraIdList } ?: backCameras().firstOrNull { it.label.startsWith("Principal") }?.id
            ?: backCameras().firstOrNull()?.id ?: run { onError?.invoke("Nenhuma câmera traseira"); return null }
        val c = manager.getCameraCharacteristics(camId)
        chars = c
        val map = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP) ?: run { onError?.invoke("Câmera sem configuração"); return null }
        val sizes = map.getOutputSizes(SurfaceTexture::class.java).toList()
        val frameNs = 1_000_000_000L / fps
        fun ok(s: Size) = map.getOutputMinFrameDuration(SurfaceTexture::class.java, s) <= frameNs + 1_000_000
        val wide = sizes.filter { abs(it.width.toFloat() / it.height - 16f / 9f) < 0.01f && ok(it) }
        val size = (if (want4k) wide.firstOrNull { it.width == 3840 } else null)
            ?: wide.firstOrNull { it.width == 1920 }
            ?: wide.filter { it.width <= 1920 }.maxByOrNull { it.width }
            ?: sizes.maxBy { it.width * it.height }
        texture.setDefaultBufferSize(size.width, size.height)
        val sensorOrientation = c.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
        val active = c.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE) ?: Rect(0, 0, size.width, size.height)
        val i = CameraInfo(camId, size.width, size.height, sensorOrientation, fps, active)
        info = i
        wantFps = fps
        val s = Surface(texture)
        surface = s
        Logs.i("Câmera $camId: ${size.width}×${size.height} a $fps qps, sensor a $sensorOrientation°")
        handler.post {
            try {
                manager.openCamera(camId, executor, object : CameraDevice.StateCallback() {
                    override fun onOpened(d: CameraDevice) { device = d; startSession(d, s, i) }
                    override fun onDisconnected(d: CameraDevice) { d.close(); device = null; onError?.invoke("A câmera foi desconectada (outro app a usou?)") }
                    override fun onError(d: CameraDevice, error: Int) { d.close(); device = null; onError?.invoke("Erro da câmera ($error)") }
                })
            } catch (e: Exception) {
                Logs.e("Não abriu a câmera", e); onError?.invoke("Não abriu a câmera: ${e.message}")
            }
        }
        return i
    }

    private fun startSession(d: CameraDevice, s: Surface, i: CameraInfo) {
        try {
            val cfg = SessionConfiguration(SessionConfiguration.SESSION_REGULAR, listOf(OutputConfiguration(s)), executor,
                object : CameraCaptureSession.StateCallback() {
                    override fun onConfigured(cs: CameraCaptureSession) {
                        session = cs
                        val b = d.createCaptureRequest(CameraDevice.TEMPLATE_RECORD)
                        b.addTarget(s)
                        builder = b
                        applyControls()
                        onOpened?.invoke(i)
                    }
                    override fun onConfigureFailed(cs: CameraCaptureSession) { onError?.invoke("A sessão da câmera não configurou") }
                })
            d.createCaptureSession(cfg)
        } catch (e: Exception) {
            Logs.e("Sessão da câmera", e); onError?.invoke("Sessão da câmera: ${e.message}")
        }
    }

    private fun applyControls() {
        val b = builder ?: return
        val c = chars ?: return
        val cs = session ?: return
        try {
            b.set(CaptureRequest.CONTROL_MODE, CameraMetadata.CONTROL_MODE_AUTO)
            val afModes = c.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES) ?: IntArray(0)
            if (CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_VIDEO in afModes) b.set(CaptureRequest.CONTROL_AF_MODE, CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_VIDEO)
            val ranges = c.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES) ?: emptyArray()
            val range = ranges.firstOrNull { it.lower == wantFps && it.upper == wantFps } ?: ranges.filter { it.upper == wantFps }.maxByOrNull { it.lower }
            if (range != null) b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, Range(range.lower, range.upper))
            val ois = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION) ?: IntArray(0)
            if (CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON in ois) b.set(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON)
            b.set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_OFF)
            val evRange = c.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE)
            if (evRange != null) b.set(CaptureRequest.CONTROL_AE_EXPOSURE_COMPENSATION, exposure.coerceIn(evRange.lower, evRange.upper))
            b.set(CaptureRequest.CONTROL_AE_LOCK, aeLock)
            b.set(CaptureRequest.CONTROL_AWB_LOCK, awbLock)
            val m = metering
            val maxAf = c.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AF) ?: 0
            val maxAe = c.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AE) ?: 0
            val rects = if (m != null) arrayOf(MeteringRectangle(m, 900)) else null
            if (maxAf > 0) b.set(CaptureRequest.CONTROL_AF_REGIONS, rects)
            if (maxAe > 0) b.set(CaptureRequest.CONTROL_AE_REGIONS, rects)
            cs.setRepeatingRequest(b.build(), null, handler)
        } catch (e: Exception) {
            Logs.e("Ajustes da câmera", e)
        }
    }

    /** As faixas de compensação de exposição (em passos) que a câmera aceita. */
    fun exposureRange(): IntArray = chars?.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE)?.let { intArrayOf(it.lower, it.upper) } ?: intArrayOf(0, 0)

    fun setControls(exposure: Int, aeLock: Boolean, awbLock: Boolean) = handler.post {
        this.exposure = exposure; this.aeLock = aeLock; this.awbLock = awbLock
        applyControls()
    }

    /**
     * Foco e exposição numa região do quadro de pé (ou de volta ao automático
     * com null). [rotation]: os graus para pôr o buffer de pé.
     */
    fun setMeteringRegion(box: Box?, rotation: Int) = handler.post {
        val i = info ?: return@post
        val r = box?.let { toSensor(it, rotation, i) }
        if (r == metering) return@post
        metering = r
        applyControls()
    }

    /** Do quadro de pé para o retângulo do sensor (a saída 16:9 é um recorte central do sensor 4:3). */
    private fun toSensor(b: Box, rotation: Int, i: CameraInfo): Rect {
        val aw = i.activeArray.width().toFloat(); val ah = i.activeArray.height().toFloat()
        val sa = i.width.toFloat() / i.height
        val (w, h) = if (sa >= aw / ah) aw to aw / sa else ah * sa to ah
        val x0 = (aw - w) / 2f; val y0 = (ah - h) / 2f
        fun toBuffer(x: Float, y: Float): Pair<Float, Float> = when (((rotation % 360) + 360) % 360) {
            90 -> y to 1f - x
            180 -> 1f - x to 1f - y
            270 -> 1f - y to x
            else -> x to y
        }
        val pts = listOf(toBuffer(b.x, b.y), toBuffer(b.right, b.bottom))
        val bx0 = min(pts[0].first, pts[1].first).coerceIn(0f, 1f); val bx1 = max(pts[0].first, pts[1].first).coerceIn(0f, 1f)
        val by0 = min(pts[0].second, pts[1].second).coerceIn(0f, 1f); val by1 = max(pts[0].second, pts[1].second).coerceIn(0f, 1f)
        return Rect(
            (x0 + bx0 * w).toInt(), (y0 + by0 * h).toInt(),
            max((x0 + bx1 * w).toInt(), (x0 + bx0 * w).toInt() + 16), max((y0 + by1 * h).toInt(), (y0 + by0 * h).toInt() + 16),
        )
    }

    fun close() {
        try { session?.close() } catch (_: Exception) {}
        try { device?.close() } catch (_: Exception) {}
        session = null; device = null; builder = null
        surface?.release(); surface = null
        metering = null
    }

    fun release() {
        close()
        thread.quitSafely()
    }
}
