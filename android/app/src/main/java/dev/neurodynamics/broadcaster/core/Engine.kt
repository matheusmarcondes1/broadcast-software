package dev.neurodynamics.broadcaster.core

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.hardware.SensorManager
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import android.os.SystemClock
import android.view.OrientationEventListener
import android.view.Surface
import dev.neurodynamics.broadcaster.BuildConfig
import dev.neurodynamics.broadcaster.audio.AudioEngine
import dev.neurodynamics.broadcaster.audio.LarkUsb
import dev.neurodynamics.broadcaster.audio.Levels
import dev.neurodynamics.broadcaster.audio.MicStats
import dev.neurodynamics.broadcaster.gimbal.Gimbal
import dev.neurodynamics.broadcaster.gimbal.Om7
import dev.neurodynamics.broadcaster.media.Gallery
import dev.neurodynamics.broadcaster.output.Mp4Recorder
import dev.neurodynamics.broadcaster.output.RtmpOutput
import dev.neurodynamics.broadcaster.output.RtspOutput
import dev.neurodynamics.broadcaster.ptz.Framer
import dev.neurodynamics.broadcaster.ptz.Geometry
import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.View
import dev.neurodynamics.broadcaster.soma.Soma
import dev.neurodynamics.broadcaster.video.CameraInfo
import dev.neurodynamics.broadcaster.video.CameraOption
import dev.neurodynamics.broadcaster.video.CameraSource
import dev.neurodynamics.broadcaster.video.CoverSpec
import dev.neurodynamics.broadcaster.video.ESPERA
import dev.neurodynamics.broadcaster.video.Overlays
import dev.neurodynamics.broadcaster.video.Renderer
import dev.neurodynamics.broadcaster.video.VideoEncoder
import dev.neurodynamics.broadcaster.vision.Detection
import dev.neurodynamics.broadcaster.vision.PersonDetector
import dev.neurodynamics.broadcaster.vision.Tracker
import dev.neurodynamics.broadcaster.vision.aimCrop
import dev.neurodynamics.broadcaster.vision.aimGimbal
import dev.neurodynamics.broadcaster.vision.nextTarget
import dev.neurodynamics.broadcaster.vision.pickTarget
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import java.io.File
import java.net.Inet4Address
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import kotlin.math.atan
import kotlin.math.max
import kotlin.math.min
import kotlin.math.tan

/** Quem quer saber das mudanças (o servidor do controle remoto). */
interface EngineListener {
    fun onState(state: EngineState) {}
    fun onLevels(levels: Levels) {}
    fun onStats(stats: List<MicStats>) {}
    fun onVitals(points: List<VitalPoint>) {}
    fun onToast(text: String, kind: String) {}
    fun onProgramJpeg(jpeg: ByteArray) {}
    fun onCameraJpeg(jpeg: ByteArray) {}
    fun onMonitor(pcm: ByteArray) {}
}

/** O que um controle quer receber além do estado: as prévias e a escuta. */
data class Want(val program: Boolean = false, val camera: Boolean = false, val monitor: Boolean = false, val fps: Int = 5, val size: Int = 640)

/**
 * O motor do Broadcaster: liga a câmera, o render, o áudio, o gimbal e as
 * saídas, e executa os comandos (de qualquer lugar: a tela do celular, o
 * controle no navegador ou o estúdio no computador).
 */
@SuppressLint("StaticFieldLeak")
class Engine private constructor(private val context: Context) {
    val store = SettingsStore(context)
    val settings: Settings get() = store.value
    private val thread = HandlerThread("engine").apply { start() }
    val handler = Handler(thread.looper)
    private val io = Executors.newSingleThreadExecutor { Thread(it, "engine-io") }

    val overlays = Overlays(context)
    val renderer = Renderer(context, overlays)
    val camera = CameraSource(context)
    val audio = AudioEngine(context)
    val lark = LarkUsb(context)
    val om7 = Om7(context)
    val gimbal = Gimbal(om7)
    val gallery = Gallery(context)
    val soma = Soma(context)
    val vitals = Vitals()
    val framer = Framer(Geometry(3840, 2160, 1920, 1080))

    private var streamEncoder: VideoEncoder? = null
    private var recordEncoder: VideoEncoder? = null
    private var recorder: Mp4Recorder? = null
    private var recording: Gallery.Recording? = null
    private var recordStartMs = 0L
    private var lastRecording: String? = null
    private val rtsp = RtspOutput { streamEncoder?.requestKeyFrame() }
    private var rtmp: RtmpOutput? = null
    private var live = LiveState()
    private var liveStartMs = 0L

    private var camInfo: CameraInfo? = null
    private var camOptions: List<CameraOption> = emptyList()
    private var camError: String? = null
    private var saver = false
    private var rotation = 0
    /** a orientação do aparelho pelo acelerômetro (0, 90, 180, 270), ou −1 enquanto não sabe */
    private var deviceOrientation = -1
    private var lastLandscape = 270
    private var lastPortrait = 0
    private var orientationListener: OrientationEventListener? = null

    private var cover: CoverSpec? = null
    private var lowerThird: LowerThird? = null
    private var logoBug = false
    private var activeScene: String? = null
    private var photos = Photos()
    @Volatile var people: List<Person> = emptyList()
        set(value) { field = value; dirty = true }

    val listeners = CopyOnWriteArrayList<EngineListener>()
    private val _state = MutableStateFlow<EngineState?>(null)
    val state: StateFlow<EngineState?> = _state
    private val _toasts = MutableSharedFlow<Pair<String, String>>(extraBufferCapacity = 16)
    val toasts: SharedFlow<Pair<String, String>> = _toasts
    @Volatile private var dirty = true
    @Volatile var started = false
        private set

    private val wants = ConcurrentHashMap<String, Want>()
    private var device: DeviceState? = null
    private var thermal = 0

    /* ======================= ciclo de vida ======================= */

    fun start() = handler.post {
        if (started) return@post
        started = true
        val s = settings
        Logs.i("Broadcaster ${BuildConfig.VERSION_NAME} começando")
        overlays.uploaded = s.covers.uploaded
        val (w, h) = outSize()
        renderer.start(w, h)
        renderer.cropProvider = { now -> framer.geometry.crop(framer.frame(now)) }
        renderer.onNaturalOrientation = { handler.post { updateRotation(force = true) } }
        startOrientation()
        startThermal()
        camOptions = camera.backCameras()
        camera.onError = { msg -> camError = msg; Logs.w(msg); toast(msg, "erro"); dirty = true; renderer.cameraClosed() }
        openCamera()
        startStreamEncoder(w, h)
        rtsp.onClientsChanged = { dirty = true }
        audio.settings = s.audio
        audio.sinks += rtsp
        audio.onDevicesChanged = { dirty = true; handler.postDelayed({ lark.scan() }, 800) }
        audio.start()
        lark.profile = s.audio.lark
        lark.onChange = { dirty = true }
        lark.onWarning = { toast(it, "aviso") }
        lark.start()
        om7.onChange = { dirty = true }
        om7.preferred = s.gimbal.device
        om7.onReady = { name ->
            if (settings.gimbal.device != name) store.update { it.copy(gimbal = it.gimbal.copy(device = name)) }
            toast("Gimbal $name conectado", "ok")
        }
        gimbal.onChange = { dirty = true }
        gimbal.onZoom = { z, ms -> framer.goTo(View(0.5f, 0.5f, z), ms, System.nanoTime()) }
        if (s.gimbal.autoConnect && s.gimbal.device != null && om7.hasPermission()) handler.postDelayed({ om7.scan() }, 1500)
        renderer.setLogoBug(s.covers.logoBug); logoBug = s.covers.logoBug
        sampleVitals()
        handler.post(ticker)
    }

    fun stop() {
        handler.post {
            if (!started) return@post
            stopRecording()
            stopLive()
            handler.removeCallbacks(ticker)
            orientationListener?.disable()
            stopThermal()
            renderer.onAnalysis = null
            handler.removeCallbacks(closeDetector)
            synchronized(visionLock) { detector?.close(); detector = null }
            audio.stop()
            lark.stop()
            gimbal.release()
            om7.release()
            camera.close()
            renderer.setStreamSurface(null)
            streamEncoder?.stop(); streamEncoder = null
            rtsp.stop()
            renderer.release()
            camera.release()
            started = false
            instance = null
            thread.quitSafely()
            Logs.i("Broadcaster parado")
        }
    }

    private fun outSize() = if (settings.video.orientation == "vertical") 1080 to 1920 else 1920 to 1080

    /* ======================= câmera e orientação ======================= */

    private fun startOrientation() {
        orientationListener = object : OrientationEventListener(context, SensorManager.SENSOR_DELAY_NORMAL) {
            private var candidate = -1
            private var since = 0L
            override fun onOrientationChanged(o: Int) {
                if (o == ORIENTATION_UNKNOWN) return
                // com folga para não ficar trocando no limite
                val q = when {
                    o in 330..360 || o in 0..30 -> 0
                    o in 60..120 -> 90
                    o in 150..210 -> 180
                    o in 240..300 -> 270
                    else -> return
                }
                val now = System.currentTimeMillis()
                if (q != candidate) { candidate = q; since = now; return }
                if (q != deviceOrientation && now - since > 2000) handler.post { deviceOrientation = q; updateRotation() }
            }
        }.also { if (it.canDetectOrientation()) it.enable() }
    }

    /**
     * Os graus que põem o mundo de pé. A matriz da câmera já entrega a imagem
     * de pé com o celular em retrato; com o celular deitado, gira o que o
     * acelerômetro diz, sempre de acordo com a orientação escolhida
     * (horizontal dá quadro deitado; vertical, em pé). [VideoSettings.flip] gira 180°.
     */
    private fun updateRotation(force: Boolean = false) {
        val v = settings.video
        val natPortrait = renderer.naturalPortrait ?: true
        val wantLandscape = v.orientation != "vertical"
        if (deviceOrientation == 90 || deviceOrientation == 270) lastLandscape = deviceOrientation
        if (deviceOrientation == 0 || deviceOrientation == 180) lastPortrait = deviceOrientation
        val r = Orientation.rotation(natPortrait, wantLandscape, lastLandscape, lastPortrait, v.flip)
        // durante a gravação ou a live, não troca o formato do quadro (só meia-volta)
        if (!force && r != rotation && (recorder != null || rtmp != null) && !Orientation.allowedWhileBusy(rotation, r)) return
        if (r == rotation && !force && framer.geometry.frameW > 0) return
        rotation = r
        renderer.rotation = r
        updateGeometry()
        Logs.i("Rotação da imagem: $r° (aparelho em $deviceOrientation°, imagem natural ${if (natPortrait) "em pé" else "deitada"})")
    }

    private fun frameSize(): Pair<Int, Int> {
        val info = camInfo ?: return 3840 to 2160
        return Orientation.frameSize(info.width, info.height, renderer.naturalPortrait ?: true, rotation)
    }

    private fun updateGeometry() {
        val (fw, fh) = frameSize()
        val (ow, oh) = outSize()
        framer.geometry = Geometry(fw, fh, ow, oh, settings.video.maxZoom)
        renderer.frameAspect = fw.toFloat() / fh
        dirty = true
    }

    private fun openCamera() {
        val s = settings.video
        camera.close()
        camError = null
        val st = renderer.cameraTexture
        val probe = camera.backCameras()
        val id = s.cameraId?.takeIf { want -> probe.any { it.id == want } }
        camera.onOpened = { dirty = true }
        val want4k = s.capture4k && !saver
        val size = if (want4k) 3840 to 2160 else 1920 to 1080
        st.setDefaultBufferSize(size.first, size.second)
        val info = camera.open(id, want4k, s.fps, st)
        if (info == null) { camError = camError ?: "A câmera não abriu"; dirty = true; return }
        if (info.width != size.first) st.setDefaultBufferSize(info.width, info.height)
        camInfo = info
        renderer.cameraW = info.width; renderer.cameraH = info.height
        camera.setControls(s.exposure, s.aeLock, s.awbLock)
        updateRotation(force = true)
    }

    /* ======================= calor ======================= */

    private var thermalListener: PowerManager.OnThermalStatusChangedListener? = null

    private fun startThermal() {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        thermal = pm.currentThermalStatus
        val l = PowerManager.OnThermalStatusChangedListener { st -> handler.post { onThermal(st) } }
        pm.addThermalStatusListener(context.mainExecutor, l)
        thermalListener = l
    }

    private fun stopThermal() {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        thermalListener?.let { pm.removeThermalStatusListener(it) }
    }

    private fun onThermal(st: Int) {
        val old = thermal
        thermal = st
        applyWants()
        if (st >= PowerManager.THERMAL_STATUS_SEVERE && old < PowerManager.THERMAL_STATUS_SEVERE) {
            if (settings.video.thermalSaver && settings.video.capture4k && !saver) {
                if (recorder == null && rtmp == null) { saver = true; openCamera(); toast("Celular quente: a câmera passou para 1080p até esfriar", "aviso") }
                else toast("Celular muito quente: pare um pouco ou tire a capa", "erro")
            }
        } else if (st <= PowerManager.THERMAL_STATUS_LIGHT && saver && recorder == null && rtmp == null) {
            saver = false; openCamera(); toast("Esfriou: a câmera voltou para 4K", "ok")
        }
        val wasFollowing = followOn
        updateFollow()
        if (wasFollowing && !followOn && st >= PowerManager.THERMAL_STATUS_SEVERE) toast("Celular muito quente: o seguimento pausou até esfriar", "aviso")
        dirty = true
    }

    private fun headroom(): Float? = if (Build.VERSION.SDK_INT >= 30) try {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        pm.getThermalHeadroom(10).takeIf { !it.isNaN() }
    } catch (_: Exception) { null } else null

    /* ======================= codificadores e saídas ======================= */

    private fun startStreamEncoder(w: Int, h: Int) {
        val s = settings
        try {
            val e = VideoEncoder("transmissão", w, h, s.video.fps, s.stream.bitrateKbps, iFrameSec = 1, cbr = true)
            e.sinks += rtsp
            rtmp?.let { e.sinks += it }
            streamEncoder = e
            renderer.setStreamSurface(e.inputSurface)
        } catch (ex: Exception) {
            Logs.e("Codificador da transmissão", ex)
            toast("O codificador de vídeo não abriu", "erro")
        }
    }

    private fun restartStreamEncoder() {
        val (w, h) = outSize()
        renderer.setStreamSurface(null)
        streamEncoder?.stop(); streamEncoder = null
        rtsp.reset()
        audio.format?.let { rtsp.onAudioFormat(it) }
        renderer.configureOutput(w, h)
        startStreamEncoder(w, h)
        lowerThird?.let { renderer.setLowerThird(it.name, it.role, settings.lowerThirdStyle) }
        updateRotation(force = true)
    }

    fun startRecording() = handler.post {
        if (recorder != null) return@post
        val s = settings
        val (w, h) = outSize()
        if (gallery.freeBytes() in 0..1_000_000_000L) toast("Pouco espaço no celular (${gallery.freeBytes() / 1_000_000} MB)", "aviso")
        val target = gallery.newRecording() ?: run { toast("A gravação não começou: sem acesso à galeria", "erro"); return@post }
        try {
            val enc = VideoEncoder("gravação", w, h, s.video.fps, s.record.bitrateKbps, iFrameSec = 2, cbr = false)
            val rec = Mp4Recorder(File(target.name), target.fd, null, audio.format)
            enc.sinks += rec
            audio.sinks += rec
            recordEncoder = enc; recorder = rec; recording = target
            renderer.setRecordSurface(enc.inputSurface)
            recordStartMs = System.currentTimeMillis()
            toast("Gravando", "rec")
        } catch (e: Exception) {
            Logs.e("Gravação", e)
            target.finish(false)
            toast("A gravação não começou: ${e.message}", "erro")
        }
        dirty = true
    }

    fun stopRecording() = handler.post {
        val rec = recorder ?: return@post
        renderer.setRecordSurface(null)
        recordEncoder?.stop()
        audio.sinks.remove(rec)
        val f = rec.stop()
        recording?.finish(keep = f != null)
        if (f != null) { lastRecording = recording?.name; toast("Gravação salva na galeria: ${recording?.name}", "ok") }
        recorder = null; recordEncoder = null; recording = null
        dirty = true
    }

    fun startLive() = handler.post {
        if (rtmp != null) return@post
        val s = settings.stream
        if (s.youtubeKey.isBlank()) { toast("Falta a chave de transmissão do YouTube (estúdio, Transmissão)", "erro"); return@post }
        val (w, h) = outSize()
        val url = s.rtmpUrl.trimEnd('/') + "/" + s.youtubeKey.trim()
        val r = RtmpOutput(url, w, h, settings.video.fps, { streamEncoder?.requestKeyFrame() }) { st, detail ->
            live = live.copy(state = st, detail = detail)
            if (st == "ao_vivo" && liveStartMs == 0L) liveStartMs = System.currentTimeMillis()
            if (st == "erro") toast("YouTube: ${detail ?: "erro"}", "erro")
            dirty = true
        }
        r.setFormats(streamEncoder?.format, audio.format)
        streamEncoder?.sinks?.add(r)
        audio.sinks += r
        rtmp = r
        liveStartMs = 0L
        r.start()
        dirty = true
    }

    fun stopLive() = handler.post {
        val r = rtmp ?: return@post
        streamEncoder?.sinks?.remove(r)
        audio.sinks.remove(r)
        r.stop()
        rtmp = null
        live = LiveState()
        liveStartMs = 0L
        dirty = true
    }

    /* ======================= foto ======================= */

    fun takePhoto() {
        renderer.takePhoto { bmp ->
            if (bmp == null) { toast("A foto não saiu: a câmera não está mandando imagem", "erro"); return@takePhoto }
            io.execute {
                val name = gallery.savePhoto(bmp)
                bmp.recycle()
                if (name != null) {
                    photos = Photos(name, photos.count + 1, System.currentTimeMillis())
                    toast("Foto salva na galeria", "foto")
                } else toast("A foto não foi salva", "erro")
                dirty = true
            }
        }
    }

    /* ======================= telas, tarjas, vinheta ======================= */

    fun showCover(kind: String?, sting: Boolean = false) = handler.post {
        val c = settings.covers
        // os nomes da versão anterior
        val k = when (kind) { "comeca" -> "breve"; "intervalo" -> "pausa"; "encerramento" -> "fim"; else -> kind }
        val spec = k?.let {
            val t = if (it in ESPERA) null else c.texts[it]
            CoverSpec(it, t?.title ?: "", t?.subtitle ?: "", c.background, t?.extra ?: "", c.lang)
        }
        val apply = {
            cover = spec
            renderer.setCover(spec, if (sting) 0 else c.fadeMs)
            // nas telas de espera, os microfones ficam mudos (se a configuração pedir)
            audio.coverMuted = spec != null && settings.audio.muteOnCover && (spec.kind in ESPERA || spec.kind == "preto" || spec.kind == "fundo")
            handler.post { updateFollow() }
            dirty = true
        }
        if (sting) playSting(apply) else apply()
    }

    fun playSting(onMid: (() -> Unit)? = null) {
        val asp = if (settings.video.orientation == "vertical") "9x16" else "16x9"
        renderer.playSting("sting/escuro-$asp.mp4", onMid)
        io.execute {
            try {
                val bytes = context.assets.open("sting/escuro.pcm").use { it.readBytes() }
                val pcm = ShortArray(bytes.size / 2)
                java.nio.ByteBuffer.wrap(bytes).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm)
                audio.playClip(pcm)
            } catch (e: Exception) { Logs.w("Som da vinheta: ${e.message}") }
        }
        dirty = true
    }

    fun showLowerThird(lt: LowerThird?) = handler.post {
        lowerThird = lt
        renderer.setLowerThird(lt?.name, lt?.role ?: "", settings.lowerThirdStyle)
        dirty = true
    }

    fun setLowerThirds(list: List<LowerThird>) = handler.post { store.update { it.copy(lowerThirds = list.take(40)) }; dirty = true }

    fun setLowerThirdStyle(st: LowerThirdStyle) = handler.post {
        store.update { it.copy(lowerThirdStyle = st) }
        lowerThird?.let { renderer.setLowerThird(it.name, it.role, st) }
        dirty = true
    }

    fun setLogoBug(on: Boolean) = handler.post {
        logoBug = on
        store.update { it.copy(covers = it.covers.copy(logoBug = on)) }
        renderer.setLogoBug(on)
        dirty = true
    }

    fun setCovers(c: CoverSettings) = handler.post {
        val old = settings.covers
        store.update { it.copy(covers = c.copy(uploaded = old.uploaded)) }
        if (c.logoBug != logoBug) setLogoBug(c.logoBug)
        // a tela no ar com o texto ou o fundo novo
        cover?.let { cur -> if (c.texts != old.texts || c.background != old.background || c.lang != old.lang) showCover(cur.kind) }
        dirty = true
    }

    /** Um fundo novo, enviado pelo estúdio (JPEG ou PNG). Devolve o id, ou null se a imagem não abriu. */
    fun addBackground(bytes: ByteArray, name: String): String? {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        if (opts.outWidth <= 0 || opts.outHeight <= 0) return null
        val id = "img-" + UUID.randomUUID().toString().take(8)
        File(overlays.uploadDir, "$id.img").writeBytes(bytes)
        val bg = Background(id, name.take(40).ifBlank { "Imagem" }, kind = "imagem", family = "sulco", file = "$id.img")
        handler.post {
            store.update { it.copy(covers = it.covers.copy(uploaded = it.covers.uploaded + bg)) }
            overlays.uploaded = settings.covers.uploaded
            dirty = true
        }
        return id
    }

    fun removeBackground(id: String) = handler.post {
        val bg = settings.covers.uploaded.firstOrNull { it.id == id } ?: return@post
        bg.file?.let { File(overlays.uploadDir, it).delete() }
        store.update { s -> s.copy(covers = s.covers.copy(uploaded = s.covers.uploaded - bg, background = if (s.covers.background == id) dev.neurodynamics.broadcaster.video.FUNDO_PADRAO else s.covers.background)) }
        overlays.uploaded = settings.covers.uploaded
        dirty = true
    }

    /* ======================= cenas, gimbal e zoom ======================= */

    fun goScene(id: String) = handler.post {
        val sc = settings.scenes.firstOrNull { it.id == id } ?: return@post
        activeScene = id
        gimbal.stopAll()
        framer.goTo(View(sc.cx, sc.cy, sc.zoom), sc.transitionMs, System.nanoTime())
        if (sc.useGimbal && gimbal.ready) gimbal.goTo(sc.yaw, sc.pitch, sc.transitionMs)
        updateFollow()
        dirty = true
    }

    fun setScenes(list: List<Scene>) = handler.post {
        store.update { it.copy(scenes = list.take(24)) }
        if (activeScene != null && list.none { it.id == activeScene }) activeScene = null
        updateFollow()
        dirty = true
    }

    /** Guarda a posição de agora (gimbal e zoom) numa cena existente ou numa nova. */
    fun saveScene(id: String?, name: String?) = handler.post {
        val v = framer.current()
        val list = settings.scenes.toMutableList()
        val i = list.indexOfFirst { it.id == id }
        if (i >= 0) list[i] = list[i].copy(yaw = gimbal.yaw, pitch = gimbal.pitch, zoom = v.zoom, cx = v.cx, cy = v.cy)
        else list += Scene(UUID.randomUUID().toString().take(8), name?.takeIf { it.isNotBlank() } ?: "Cena ${list.size + 1}",
            gimbal.yaw, gimbal.pitch, v.zoom, v.cx, v.cy, 2000, useGimbal = gimbal.ready)
        store.update { it.copy(scenes = list) }
        activeScene = if (i >= 0) list[i].id else list.last().id
        updateFollow()
        toast("Posição gravada na cena", "ok")
        dirty = true
    }

    fun setMoves(list: List<Move>) = handler.post { store.update { it.copy(moves = list.take(24)) }; dirty = true }

    fun runMove(id: String) = handler.post {
        val m = settings.moves.firstOrNull { it.id == id } ?: return@post
        if (!gimbal.ready) { toast("Conecte o gimbal para rodar o movimento", "aviso"); return@post }
        activeScene = null
        updateFollow()
        gimbal.run(m)
        dirty = true
    }

    fun stopMove() = gimbal.stopAll()

    fun joystick(x: Float, y: Float) {
        val g = settings.gimbal
        if ((x != 0f || y != 0f) && activeScene != null) { activeScene = null; handler.post { updateFollow() } }
        gimbal.joystick(x, if (g.invertPitch) -y else y, g.speed.coerceIn(0.1f, 1f) * Gimbal.MAX_DPS)
    }

    fun zoomRate(r: Float) {
        if (r != 0f && activeScene != null) { activeScene = null; handler.post { updateFollow() } }
        framer.zoomRate(r, System.nanoTime()); dirty = true
    }

    fun setZoom(z: Float, ms: Int = 400) {
        val v = framer.current()
        if (activeScene != null) { activeScene = null; handler.post { updateFollow() } }
        framer.goTo(v.copy(zoom = z), ms, System.nanoTime()); dirty = true
    }

    /* ======================= seguimento de pessoa ======================= */

    /*
     * Numa cena marcada para seguir, o render manda a câmera inteira, pequena,
     * 5 vezes por segundo (2 com o celular morno); o detector acha as pessoas,
     * o rastreador dá um número a cada uma e a escolhida é seguida pelo
     * recorte (sempre) e pelo gimbal (se a cena usa o gimbal). Fora dessas
     * cenas nada disso roda, e o detector é fechado depois de meio minuto.
     */
    private val visionLock = Any()
    private var detector: PersonDetector? = null
    private val tracker = Tracker()
    private var followOn = false
    private var followAvailable = true
    private var followNote: String? = null
    private var followTarget: Int? = null
    private var followLastBox: Box? = null
    private var followPeople: List<SeenPerson> = emptyList()
    private var followRate = 0f
    private var anaCount = 0
    private var anaSinceMs = 0L
    private var pickNext = false
    private var pickId: Int? = null
    private val closeDetector = Runnable { io.execute { synchronized(visionLock) { detector?.close(); detector = null } } }

    private fun followScene(): Scene? = activeScene?.let { id -> settings.scenes.firstOrNull { it.id == id && it.follow } }

    /** Liga ou desliga a análise conforme a cena no ar, a tela de espera, o calor e o interruptor. */
    private fun updateFollow() {
        val f = settings.follow
        val sc = followScene()
        followNote = when {
            sc == null -> null
            !f.enabled -> "O seguimento está desligado"
            cover != null -> "Parado enquanto há uma tela no ar"
            thermal >= PowerManager.THERMAL_STATUS_SEVERE -> "Pausado: o celular está muito quente"
            !followAvailable -> "O detector de pessoas não abriu neste aparelho"
            else -> null
        }
        val want = sc != null && followNote == null
        renderer.analysisIntervalMs = if (thermal >= PowerManager.THERMAL_STATUS_MODERATE) 500 else 200
        if (want == followOn) { dirty = true; return }
        followOn = want
        if (want) {
            handler.removeCallbacks(closeDetector)
            tracker.reset(); followLastBox = null; anaCount = 0; anaSinceMs = 0L
            renderer.onAnalysis = { bmp -> analyze(bmp) }
            Logs.i("Seguimento de pessoa ligado")
        } else {
            renderer.onAnalysis = null
            framer.stopFollow()
            followPeople = emptyList(); followTarget = null; followRate = 0f
            handler.removeCallbacks(closeDetector)
            handler.postDelayed(closeDetector, 30_000)
            Logs.i("Seguimento de pessoa desligado")
        }
        dirty = true
    }

    /** Na thread da análise: acha as pessoas e entrega ao motor. */
    private fun analyze(bmp: Bitmap) {
        val dets: List<Detection>
        try {
            synchronized(visionLock) {
                val d = detector ?: PersonDetector(context).also { detector = it }
                if (!d.available) {
                    d.close(); detector = null
                    handler.post { followAvailable = false; updateFollow() }
                    return
                }
                dets = d.detect(bmp)
            }
        } finally {
            bmp.recycle()
        }
        val now = SystemClock.elapsedRealtime()
        handler.post { onPeople(dets, now) }
    }

    private fun onPeople(dets: List<Detection>, nowMs: Long) {
        if (!followOn) return
        val sc = followScene() ?: return
        anaCount++
        if (anaSinceMs == 0L) anaSinceMs = nowMs
        if (nowMs - anaSinceMs >= 2000) { followRate = anaCount * 1000f / (nowMs - anaSinceMs); anaCount = 0; anaSinceMs = nowMs }
        val people = tracker.update(dets, nowMs)
        val asked = pickId; pickId = null
        val next = pickNext; pickNext = false
        val chosen = when {
            asked != null -> people.firstOrNull { it.id == asked && it.visible } ?: pickTarget(people, followTarget, followLastBox)
            next -> nextTarget(people, followTarget) ?: pickTarget(people, followTarget, followLastBox)
            else -> pickTarget(people, followTarget, followLastBox)
        }
        followTarget = chosen?.id
        followPeople = people.filter { it.visible }.map {
            SeenPerson(it.id, round3(it.box.x), round3(it.box.y), round3(it.box.w), round3(it.box.h))
        }
        if (chosen != null && chosen.visible) {
            followLastBox = chosen.box
            val f = settings.follow
            val crop = framer.geometry.crop(View(0.5f, 0.5f, sc.zoom))
            val (cx, cy) = aimCrop(chosen.box, crop.h)
            framer.follow(View(cx, cy, sc.zoom), f.smoothness)
            if (f.useGimbal && sc.useGimbal && gimbal.ready) {
                val (hf, vf) = fieldOfView()
                val (yaw, pitch) = aimGimbal(chosen.box, hf, vf)
                gimbal.track(yaw, settings.gimbal.let { if (it.invertPitch) -pitch else pitch })
            }
        }
        dirty = true
    }

    private fun round3(v: Float) = Math.round(v * 1000f) / 1000f

    /** O campo de visão do quadro (horizontal, vertical), em graus. */
    private fun fieldOfView(): Pair<Float, Float> {
        val long = camOptions.firstOrNull { it.id == camInfo?.id }?.fovDeg?.takeIf { it in 20f..140f } ?: 70f
        val g = framer.geometry
        val ratio = min(g.frameW, g.frameH).toFloat() / max(g.frameW, g.frameH).coerceAtLeast(1)
        val short = Math.toDegrees(2.0 * atan(tan(Math.toRadians(long / 2.0)) * ratio)).toFloat()
        return if (g.frameW >= g.frameH) long to short else short to long
    }

    fun setFollow(f: FollowSettings) = handler.post {
        store.update { it.copy(follow = f.copy(smoothness = f.smoothness.coerceIn(0f, 1f))) }
        followAvailable = true
        updateFollow()
        dirty = true
    }

    /** Passa para a próxima pessoa (da esquerda para a direita). */
    fun followNext() = handler.post { pickNext = true }

    /** Segue a pessoa com este número (tocada na imagem da câmera). */
    fun followPerson(id: Int) = handler.post { pickId = id }

    fun calibrateGimbal() { gimbal.calibrate(); toast("Centro do gimbal definido", "ok") }

    fun setGimbalSettings(g: GimbalSettings) = handler.post { store.update { it.copy(gimbal = g) }; om7.preferred = g.device; dirty = true }

    fun gimbalScan() { if (!om7.hasPermission()) toast("Permita o Bluetooth na tela do celular para achar o gimbal", "aviso"); om7.scan() }

    /* ======================= ajustes ======================= */

    fun setVideo(v: VideoSettings) = handler.post {
        val old = settings.video
        val busy = recorder != null || rtmp != null
        if (busy && (v.cameraId != old.cameraId || v.capture4k != old.capture4k || v.fps != old.fps || v.orientation != old.orientation)) {
            toast("Pare a gravação e a live para trocar a câmera ou a orientação", "aviso")
            store.update { it.copy(video = v.copy(cameraId = old.cameraId, capture4k = old.capture4k, fps = old.fps, orientation = old.orientation)) }
        } else store.update { it.copy(video = v) }
        val now = settings.video
        if (now.cameraId != old.cameraId || now.capture4k != old.capture4k || now.fps != old.fps) openCamera()
        if (now.exposure != old.exposure || now.aeLock != old.aeLock || now.awbLock != old.awbLock) camera.setControls(now.exposure, now.aeLock, now.awbLock)
        if (now.orientation != old.orientation) restartStreamEncoder()
        else if (now.flip != old.flip) updateRotation(force = true)
        if (now.maxZoom != old.maxZoom) updateGeometry()
        dirty = true
    }

    fun setStream(s: StreamSettings) = handler.post {
        // a chave vazia vinda do controle quer dizer "não mudou" (ela nunca sai do celular)
        val key = if (s.youtubeKey.isBlank()) settings.stream.youtubeKey else s.youtubeKey.trim()
        store.update { it.copy(stream = s.copy(youtubeKey = key)) }
        streamEncoder?.setBitrate(s.bitrateKbps)
        dirty = true
    }

    fun clearStreamKey() = handler.post { store.update { it.copy(stream = it.stream.copy(youtubeKey = "")) }; dirty = true }

    fun setRecord(r: RecordSettings) = handler.post { store.update { it.copy(record = r) }; dirty = true }

    fun setAudio(a: AudioSettings) = handler.post {
        val old = settings.audio
        store.update { it.copy(audio = a) }
        audio.settings = a
        if (a.lark != old.lark) lark.setProfile(a.lark)
        dirty = true
    }

    fun setMic(id: String, m: MicSettings) {
        val a = settings.audio
        setAudio(when (id) { "lark1" -> a.copy(lark1 = m); "lark2" -> a.copy(lark2 = m); "phone" -> a.copy(phone = m); else -> return })
    }

    fun setDeviceName(name: String) = handler.post { store.update { it.copy(deviceName = name.take(40)) }; dirty = true }

    fun newPin() = handler.post { store.update { it.copy(pin = (100000..999999).random().toString()) }; dirty = true }

    /* ======================= prévias ======================= */

    /** O que cada controle quer receber (null: saiu). */
    fun setWant(client: String, w: Want?) {
        if (w == null) wants.remove(client) else wants[client] = w
        applyWants()
    }

    private fun applyWants() {
        val all = wants.values.toList()
        val prog = all.filter { it.program }; val cam = all.filter { it.camera }
        // no calor, as prévias desaceleram (são o que mais pesa depois da câmera)
        val cap = when { thermal >= PowerManager.THERMAL_STATUS_SEVERE -> 2; thermal >= PowerManager.THERMAL_STATUS_MODERATE -> 4; else -> 15 }
        val pf = min(cap, max(1, prog.maxOfOrNull { it.fps } ?: 1))
        val cf = min(cap, max(1, cam.maxOfOrNull { it.fps } ?: 1))
        renderer.jpegIntervalMs = 1000 / pf
        renderer.cameraJpegIntervalMs = 1000 / cf
        renderer.jpegLong = ((prog + cam).maxOfOrNull { it.size } ?: 640).coerceIn(320, 1280)
        renderer.onProgramJpeg = if (prog.isNotEmpty()) { jpg -> listeners.forEach { it.onProgramJpeg(jpg) } } else null
        renderer.onCameraJpeg = if (cam.isNotEmpty()) { jpg -> listeners.forEach { it.onCameraJpeg(jpg) } } else null
        audio.monitor = if (all.any { it.monitor }) { pcm -> listeners.forEach { it.onMonitor(pcm) } } else null
    }

    /* ======================= estado ======================= */

    fun toast(text: String, kind: String) {
        Logs.i("[$kind] $text")
        listeners.forEach { it.onToast(text, kind) }
        _toasts.tryEmit(text to kind)
    }

    private var tick = 0
    private var lastPublishMs = 0L
    private val ticker = object : Runnable {
        override fun run() {
            tick++
            val lv = audio.levels
            listeners.forEach { it.onLevels(lv) }
            if (tick % 10 == 0) { val st = audio.stats; listeners.forEach { it.onStats(st) } }
            if (tick % 100 == 0) sampleDevice()
            if (tick % 300 == 0) sampleVitals()
            if (framer.moving || gimbal.moving) dirty = true
            val now = System.currentTimeMillis()
            // o estado no máximo 4 vezes por segundo
            if (dirty && now - lastPublishMs >= 250) { dirty = false; lastPublishMs = now; publish() }
            if (tick % 10 == 0 && (recorder != null || rtmp != null)) dirty = true // os relógios andam
            handler.postDelayed(this, 100)
        }
    }

    private fun sampleDevice() {
        val bi = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = bi?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = bi?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val plugged = bi?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val temp = (bi?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10f
        val usb = context.registerReceiver(null, IntentFilter("android.hardware.usb.action.USB_STATE"))?.getBooleanExtra("connected", false) ?: false
        device = DeviceState(
            name = settings.deviceName, version = BuildConfig.VERSION_NAME,
            battery = if (level >= 0) level * 100 / scale else -1, charging = plugged != 0, temperature = temp,
            thermal = thermal, freeBytes = gallery.freeBytes(), ip = ipAddress(), usb = usb,
        )
        dirty = true
    }

    private fun sampleVitals() {
        sampleDevice()
        val d = device ?: return
        vitals.add(VitalPoint(System.currentTimeMillis() / 1000, d.battery, d.temperature, d.charging, d.thermal))
        val h = vitals.history()
        listeners.forEach { it.onVitals(h) }
    }

    private fun micStates(): List<MicState> {
        val a = settings.audio
        val usb = audio.primary == "usb"
        val ls = lark.status
        fun st(id: String, label: String, m: MicSettings, available: Boolean, battery: Int? = null, note: String? = null) =
            MicState(id, label, available, m.muted, m.gainDb, m.highPass, m.gate, battery, note)
        val tx1 = ls?.mics?.getOrNull(if (a.swap) 1 else 0)
        val tx2 = ls?.mics?.getOrNull(if (a.swap) 0 else 1)
        val phoneNote = when {
            !usb -> null
            !a.phoneWithLark -> "Desligado enquanto o Lark está no USB"
            audio.phoneSecondaryError != null -> audio.phoneSecondaryError
            else -> null
        }
        return listOf(
            st("lark1", "Lark TX1", a.lark1, usb && (tx1?.connected ?: true), tx1?.battery, if (!usb) "Ligue o receptor do Lark no USB" else if (tx1 != null && !tx1.connected) "Transmissor desligado" else null),
            st("lark2", "Lark TX2", a.lark2, usb && (tx2?.connected ?: true), tx2?.battery, if (!usb) "Ligue o receptor do Lark no USB" else if (tx2 != null && !tx2.connected) "Transmissor desligado" else null),
            st("phone", "Celular", a.phone, !usb || audio.phoneSecondary, note = phoneNote),
        )
    }

    private fun publish() {
        val s = settings
        val info = camInfo
        val rec = recorder
        val d = device ?: run { sampleDevice(); device!! }
        val v = framer.current()
        val g = framer.geometry
        val st = EngineState(
            device = d.copy(name = s.deviceName),
            vitals = vitals.summary(System.currentTimeMillis() / 1000, headroom()),
            camera = CameraState(
                options = camOptions, id = info?.id, width = info?.width ?: 0, height = info?.height ?: 0,
                fps = renderer.fps, frameW = g.frameW, frameH = g.frameH, rotation = rotation,
                stalled = renderer.cameraStalled, error = camError, exposureRange = camera.exposureRange().toList(), saver = saver,
            ),
            video = s.video,
            view = ViewState(v.zoom, v.cx, v.cy, framer.moving, g.maxZoom, g.losslessZoom),
            scenes = s.scenes,
            activeScene = activeScene,
            moves = s.moves,
            gimbal = gimbal.state(),
            gimbalSettings = s.gimbal,
            covers = s.covers,
            backgrounds = overlays.backgrounds(),
            cover = cover,
            lowerThirds = s.lowerThirds,
            lowerThird = lowerThird,
            lowerThirdStyle = s.lowerThirdStyle,
            stingPlaying = renderer.stingPlaying,
            audio = AudioState(
                mics = micStates(), masterMuted = s.audio.masterMuted, masterGainDb = s.audio.masterGainDb,
                sending = rec != null || rtmp != null || rtsp.clients > 0, device = audio.deviceName, error = audio.error,
                larkConnected = lark.connected, larkNeedsPermission = lark.needsPermission, lark = lark.status,
                phoneWithLark = s.audio.phoneWithLark, coverMuted = audio.coverMuted,
            ),
            record = if (rec != null) RecordState(true, (System.currentTimeMillis() - recordStartMs) / 1000, rec.bytes, lastRecording)
                     else RecordState(false, last = lastRecording),
            live = live.copy(seconds = if (liveStartMs > 0) (System.currentTimeMillis() - liveStartMs) / 1000 else 0,
                hasKey = s.stream.youtubeKey.isNotBlank(), bitrateKbps = s.stream.bitrateKbps, rtmpUrl = s.stream.rtmpUrl),
            rtspClients = rtsp.clients,
            people = people,
            photos = photos,
            follow = FollowState(
                settings = s.follow, active = followOn, available = followAvailable, target = followTarget,
                people = followPeople, rate = (followRate * 10).toInt() / 10f, note = followNote,
            ),
        )
        _state.value = st
        listeners.forEach { it.onState(st) }
    }

    fun ipAddress(): String? {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val lp: LinkProperties = cm.getLinkProperties(cm.activeNetwork) ?: return null
        return lp.linkAddresses.map { it.address }.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }?.hostAddress
    }

    fun markDirty() { dirty = true }

    /* ======================= tela do celular ======================= */

    fun setPreviewSurface(surface: Surface?, w: Int, h: Int) = renderer.setPreviewSurface(surface, w, h)

    companion object {
        @Volatile private var instance: Engine? = null
        fun get(context: Context): Engine = instance ?: synchronized(this) {
            instance ?: Engine(context.applicationContext).also { instance = it }
        }
        fun peek(): Engine? = instance
    }
}
