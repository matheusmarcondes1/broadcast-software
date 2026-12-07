package dev.neurodynamics.broadcaster.core

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.SensorManager
import android.hardware.usb.UsbManager
import android.media.MediaMetadataRetriever
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.os.BatteryManager
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import android.os.StatFs
import android.view.OrientationEventListener
import android.view.Surface
import dev.neurodynamics.broadcaster.BuildConfig
import dev.neurodynamics.broadcaster.audio.AudioEngine
import dev.neurodynamics.broadcaster.audio.ChannelVerdict
import dev.neurodynamics.broadcaster.audio.LarkUsb
import dev.neurodynamics.broadcaster.audio.Levels
import dev.neurodynamics.broadcaster.media.MediaLibrary
import dev.neurodynamics.broadcaster.media.PastaResumo
import dev.neurodynamics.broadcaster.output.Mp4Recorder
import dev.neurodynamics.broadcaster.output.RtmpOutput
import dev.neurodynamics.broadcaster.output.RtspOutput
import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.Director
import dev.neurodynamics.broadcaster.ptz.Geometry
import dev.neurodynamics.broadcaster.ptz.Scene
import dev.neurodynamics.broadcaster.ptz.SceneKind
import dev.neurodynamics.broadcaster.ptz.View
import dev.neurodynamics.broadcaster.studio.Publicacao
import dev.neurodynamics.broadcaster.studio.Studio
import dev.neurodynamics.broadcaster.video.CameraInfo
import dev.neurodynamics.broadcaster.video.CameraOption
import dev.neurodynamics.broadcaster.video.CameraSource
import dev.neurodynamics.broadcaster.video.CoverSpec
import dev.neurodynamics.broadcaster.video.Overlays
import dev.neurodynamics.broadcaster.video.Renderer
import dev.neurodynamics.broadcaster.video.VideoEncoder
import dev.neurodynamics.broadcaster.vision.Analyzer
import dev.neurodynamics.broadcaster.vision.PersonDetector
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.io.File
import java.net.Inet4Address
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors

/** Quem quer saber das mudanças (o servidor do controle remoto). */
interface EngineListener {
    fun onState(state: EngineState) {}
    fun onLevels(levels: Levels) {}
    fun onTracking(t: Tracking) {}
    fun onToast(text: String, kind: String) {}
    fun onProgramJpeg(jpeg: ByteArray) {}
    fun onFullJpeg(jpeg: ByteArray) {}
    fun onMonitor(pcm: ByteArray) {}
}

/**
 * O motor do Broadcaster: liga a câmera, o render, o áudio, as saídas e o
 * controle remoto, e executa os comandos (de qualquer lugar: a tela do
 * celular, o navegador do controle ou o app do desktop).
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
    val library = MediaLibrary(context)
    val studio = Studio(context)
    val om7 = dev.neurodynamics.broadcaster.gimbal.Om7(context)
    private val detector by lazy { PersonDetector(context) }
    private var analyzer: Analyzer? = null
    val director = Director(Geometry(3840, 2160, 1920, 1080))

    private var streamEncoder: VideoEncoder? = null
    private var recordEncoder: VideoEncoder? = null
    private var recorder: Mp4Recorder? = null
    private var recordDir: File? = null
    private var recordStartMs = 0L
    private var recordTake: String? = null
    private var lastRecording: String? = null
    private val rtsp = RtspOutput { streamEncoder?.requestKeyFrame() }
    private var rtmp: RtmpOutput? = null
    private var live = LiveState()
    private var liveStartMs = 0L

    private var camInfo: CameraInfo? = null
    private var camOptions: List<CameraOption> = emptyList()
    private var camError: String? = null
    private var rotation = 0
    private var deviceRotation = 0
    private var orientationListener: OrientationEventListener? = null

    private var lowerThird: LowerThird? = null
    private var logoBug = false
    private var pub: Publicacao? = null
    private var take = 0
    private var studioBusy: String? = null
    private var activePasta: PastaResumo? = null
    @Volatile var remotes = 0

    val listeners = CopyOnWriteArrayList<EngineListener>()
    private val _state = MutableStateFlow<EngineState?>(null)
    val state: StateFlow<EngineState?> = _state
    private val _levels = MutableStateFlow(audio.levels)
    val levels: StateFlow<Levels> = _levels
    @Volatile private var dirty = true
    @Volatile var started = false
        private set

    // quem pediu as prévias
    @Volatile private var wantProgram = 0
    @Volatile private var wantFull = 0
    @Volatile private var wantMonitor = 0

    /* ======================= ciclo de vida ======================= */

    fun start() = handler.post {
        if (started) return@post
        started = true
        val s = settings
        Logs.i("Broadcaster ${BuildConfig.VERSION_NAME} começando")
        library.apagarTemporarios()
        val (w, h) = outSize(s.video.format)
        renderer.start(w, h)
        renderer.cropProvider = { now -> director.geometry.crop(director.frame(now)) }
        director.scenes = s.scenes; director.board = s.board; director.auto = s.auto
        director.leadRoom = s.video.leadRoom; director.setSmoothness(s.video.smoothness)
        director.onSceneChanged = { scene, auto, reason ->
            dirty = true
            if (auto) { toast("Automático: ${scene.name}${reason?.let { " ($it)" } ?: ""}", "info"); syncAutoOff() } else syncAutoOff()
        }
        startOrientation()
        camOptions = camera.backCameras()
        camera.onError = { msg -> camError = msg; Logs.w(msg); toast(msg, "erro"); dirty = true; renderer.cameraClosed() }
        openCamera()
        startStreamEncoder(w, h)
        rtsp.onClientsChanged = { dirty = true }
        audio.settings = s.audio
        audio.sinks += rtsp
        audio.onDevicesChanged = { dirty = true; handler.postDelayed({ lark.scan() }, 800) }
        audio.onTestReady = { toast("Teste de áudio pronto: ouça no controle", "ok"); dirty = true; testReady = true }
        audio.start()
        lark.profile = s.audio.lark
        lark.onChange = { dirty = true }
        lark.onWarning = { toast(it, "aviso") }
        lark.start()
        om7.onChange = { dirty = true }
        setupAnalysis()
        applyCovers(s)
        refreshPasta()
        handler.post(ticker)
    }

    fun stop() {
        handler.post {
            if (!started) return@post
            stopRecording()
            stopLive()
            handler.removeCallbacks(ticker)
            orientationListener?.disable()
            audio.stop()
            lark.stop()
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

    private fun outSize(format: String) = if (format == "9:16") 1080 to 1920 else 1920 to 1080

    /* ======================= câmera e geometria ======================= */

    private fun startOrientation() {
        orientationListener = object : OrientationEventListener(context, SensorManager.SENSOR_DELAY_NORMAL) {
            private var candidate = -1
            private var since = 0L
            override fun onOrientationChanged(o: Int) {
                if (o == ORIENTATION_UNKNOWN) return
                // com folga de 15° para não ficar trocando no limite
                val q = when {
                    o in 325..360 || o in 0..35 -> 0
                    o in 55..125 -> 90
                    o in 145..215 -> 180
                    o in 235..305 -> 270
                    else -> return
                }
                val now = System.currentTimeMillis()
                if (q != candidate) { candidate = q; since = now; return }
                if (q != deviceRotation && now - since > 1200) handler.post { deviceRotation = q; updateRotation() }
            }
        }.also { if (it.canDetectOrientation()) it.enable() }
    }

    /** Os graus para pôr a imagem de pé: o sensor gira com o aparelho. */
    private fun updateRotation() {
        val info = camInfo ?: return
        val manual = settings.video.rotation
        val r = if (manual >= 0) manual else (info.sensorOrientation - deviceRotation + 360) % 360
        if (r == rotation && director.geometry.frameW > 0) return
        rotation = r
        renderer.rotation = r
        updateGeometry()
        Logs.i("Rotação da imagem: $r° (aparelho em $deviceRotation°)")
    }

    private fun updateGeometry() {
        val info = camInfo ?: return
        val (fw, fh) = if (rotation % 180 == 90) info.height to info.width else info.width to info.height
        val (ow, oh) = outSize(settings.video.format)
        director.geometry = Geometry(fw, fh, ow, oh, settings.video.maxZoom)
        renderer.frameAspect = fw.toFloat() / fh
        director.refresh()
        dirty = true
    }

    private fun openCamera() {
        val s = settings.video
        camera.close()
        camError = null
        val st = renderer.cameraTexture
        // o tamanho do buffer tem de valer antes de a câmera abrir
        val probe = camera.backCameras()
        val id = s.cameraId?.takeIf { want -> probe.any { it.id == want } }
        camera.onOpened = { dirty = true }
        val size = if (s.capture4k) 3840 to 2160 else 1920 to 1080
        st.setDefaultBufferSize(size.first, size.second)
        val info = camera.open(id, s.capture4k, s.fps, st)
        if (info == null) { camError = camError ?: "A câmera não abriu"; dirty = true; return }
        if (info.width != size.first) st.setDefaultBufferSize(info.width, info.height)
        camInfo = info
        camera.setControls(s.exposure, s.aeLock, s.awbLock)
        updateRotation()
        updateGeometry()
    }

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
        val (w, h) = outSize(settings.video.format)
        renderer.setStreamSurface(null)
        streamEncoder?.stop(); streamEncoder = null
        rtsp.reset()
        audio.format?.let { rtsp.onAudioFormat(it) }
        renderer.configureOutput(w, h)
        startStreamEncoder(w, h)
        rtmp?.let { r -> r.stop(); stopLive(); toast("O formato mudou: comece a transmissão de novo", "aviso") }
        lowerThird?.let { renderer.setLowerThird(it.name, it.role) }
        updateGeometry()
    }

    fun startRecording(takeName: String? = null) = handler.post {
        if (recorder != null) return@post
        val s = settings
        val (w, h) = outSize(s.video.format)
        val por = usuario()
        val dir = (s.activePasta?.let { library.dir(it) }) ?: library.pastaDoDia(por).also { d -> store.update { it.copy(activePasta = library.caminho(d)) } }
        if (library.espacoLivre() < 1_000_000_000L) toast("Pouco espaço no celular (${library.espacoLivre() / 1_000_000_000} GB)", "aviso")
        try {
            val enc = VideoEncoder("gravação", w, h, s.video.fps, s.record.bitrateKbps, iFrameSec = 2, cbr = false)
            val rec = Mp4Recorder(library.novoTemporario(dir), null, audio.format)
            enc.sinks += rec
            audio.sinks += rec
            recordEncoder = enc; recorder = rec; recordDir = dir
            recordTake = takeName
            renderer.setRecordSurface(enc.inputSurface)
            recordStartMs = System.currentTimeMillis()
            toast("Gravando${takeName?.let { ": $it" } ?: ""}", "rec")
        } catch (e: Exception) {
            Logs.e("Gravação", e)
            toast("A gravação não começou: ${e.message}", "erro")
        }
        dirty = true
    }

    fun stopRecording() = handler.post {
        val rec = recorder ?: return@post
        val enc = recordEncoder
        renderer.setRecordSurface(null)
        enc?.stop()
        audio.sinks.remove(rec)
        val f = rec.stop()
        recorder = null; recordEncoder = null
        val dir = recordDir
        val takeName = recordTake
        if (f != null && dir != null) {
            val original = buildString {
                pub?.let { append(it.codigo).append(' ') }
                append(takeName ?: "Gravação")
                append(".mp4")
            }
            val tags = listOfNotNull(pub?.codigo, takeName?.let { "take" })
            val a = library.registrar(dir, f, original, usuario(), tags)
            lastRecording = a?.nome
            toast("Gravação salva: ${a?.nome ?: f.name}", "ok")
            refreshPasta()
            if (takeName != null && pub != null) take = (take + 1).coerceAtMost(pub!!.takes.size - 1)
        }
        dirty = true
    }

    fun startLive() = handler.post {
        if (rtmp != null) return@post
        val s = settings.stream
        if (s.youtubeKey.isBlank()) { toast("Falta a chave de transmissão do YouTube (Ajustes)", "erro"); return@post }
        val (w, h) = outSize(settings.video.format)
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
        live = LiveState(hasKey = settings.stream.youtubeKey.isNotBlank())
        liveStartMs = 0L
        dirty = true
    }

    /* ======================= análise ======================= */

    private fun setupAnalysis() {
        io.execute {
            val a = Analyzer(detector)
            a.onPeople = { list, nowMs -> director.onPeople(list, nowMs, System.nanoTime()) }
            a.onSlideChange = { nowMs -> director.onSlideChange(nowMs); toast("O slide mudou", "info") }
            a.onFullJpeg = { jpg -> listeners.forEach { it.onFullJpeg(jpg) } }
            analyzer = a
            applyAnalysis()
            renderer.onAnalysis = { buf, w, h, ms -> a.process(buf, w, h, ms) }
            if (!detector.available) toast("O detector de pessoas não carregou: só cenas fixas", "aviso")
        }
    }

    private fun applyAnalysis() {
        val a = analyzer ?: return
        val s = settings
        a.tracking = s.video.tracking
        a.board = s.board
        a.watchSlides = s.auto.enabled && s.auto.onSlideChange
        a.fullJpegIntervalMs = if (wantFull > 0) 300 else 0
    }

    /* ======================= telas, tarjas, vinheta ======================= */

    private fun applyCovers(s: Settings) { renderer.setLogoBug(s.covers.logoBug); logoBug = s.covers.logoBug }

    fun showCover(kind: String?, sting: Boolean = false) = handler.post {
        val c = settings.covers
        val spec = kind?.let {
            val t = c.texts[it]
            CoverSpec(it, t?.title ?: "", t?.subtitle ?: "", c.wallpaper, c.cardBackground)
        }
        val apply = {
            renderer.setCover(spec, if (sting) 0 else c.fadeMs)
            audio.coverMuted = spec != null && settings.audio.muteOnCover && spec.kind != "texto"
            dirty = true
        }
        if (sting) playSting(apply) else apply()
    }

    fun playSting(onMid: (() -> Unit)? = null) {
        val tom = "escuro"
        val asp = if (settings.video.format == "9:16") "9x16" else "16x9"
        renderer.playSting("sting/$tom-$asp.mp4", onMid)
        io.execute {
            try {
                val bytes = context.assets.open("sting/$tom.pcm").use { it.readBytes() }
                val pcm = ShortArray(bytes.size / 2)
                java.nio.ByteBuffer.wrap(bytes).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm)
                audio.playClip(pcm)
            } catch (e: Exception) { Logs.w("Som da vinheta: ${e.message}") }
        }
        dirty = true
    }

    fun showLowerThird(lt: LowerThird?) = handler.post {
        lowerThird = lt
        renderer.setLowerThird(lt?.name, lt?.role ?: "")
        dirty = true
    }

    fun setLogoBug(on: Boolean) = handler.post {
        logoBug = on
        store.update { it.copy(covers = it.covers.copy(logoBug = on)) }
        renderer.setLogoBug(on)
        dirty = true
    }

    /* ======================= cenas e PTZ ======================= */

    fun goScene(id: String, ms: Int? = null) = handler.post {
        if (director.go(id, System.nanoTime(), ms, byUser = true)) dirty = true
    }

    private fun syncAutoOff() {
        val a = director.auto
        if (a != settings.auto) store.update { it.copy(auto = a) }
        dirty = true
    }

    fun nudge(dx: Float, dy: Float, dz: Float) = handler.post { director.nudge(dx, dy, dz); dirty = true }
    fun setView(v: View, immediate: Boolean = false) = handler.post { director.setManual(v, immediate); dirty = true }
    fun setTarget(id: Int?) = handler.post { director.setTarget(id); dirty = true }
    fun nextTarget() = handler.post { director.nextTarget(); dirty = true }

    /** Guarda o enquadramento atual: numa cena existente (só a posição) ou numa cena nova, fixa. */
    fun saveScene(id: String?, name: String?) = handler.post {
        val v = director.currentView()
        val list = settings.scenes.toMutableList()
        val i = list.indexOfFirst { it.id == id }
        if (i >= 0) {
            val sc = list[i]
            list[i] = if (sc.kind == SceneKind.fixa) sc.copy(view = v) else sc
        } else {
            val n = name?.takeIf { it.isNotBlank() } ?: "Posição ${list.count { it.kind == SceneKind.fixa } + 1}"
            list += Scene(UUID.randomUUID().toString().take(8), n, SceneKind.fixa, v, transitionMs = 1500)
        }
        setScenes(list)
        toast("Posição gravada", "ok")
    }

    fun setScenes(list: List<Scene>) = handler.post {
        if (list.isEmpty()) return@post
        store.update { it.copy(scenes = list) }
        director.replaceScenes(list)
        dirty = true
    }

    fun setBoard(b: Box) = handler.post {
        val box = b.clampToUnit()
        if (box.w < 0.05f || box.h < 0.05f) return@post
        store.update { it.copy(board = box) }
        director.board = box
        director.refresh()
        applyAnalysis()
        dirty = true
    }

    fun setAuto(a: dev.neurodynamics.broadcaster.ptz.AutoDirector) = handler.post {
        store.update { it.copy(auto = a) }
        director.auto = a
        applyAnalysis()
        dirty = true
    }

    /* ======================= ajustes ======================= */

    fun setVideo(v: VideoSettings) = handler.post {
        val old = settings.video
        store.update { it.copy(video = v) }
        director.leadRoom = v.leadRoom
        director.setSmoothness(v.smoothness)
        applyAnalysis()
        if (v.cameraId != old.cameraId || v.capture4k != old.capture4k || v.fps != old.fps) {
            if (recorder != null) { toast("Pare a gravação para trocar a câmera", "aviso"); store.update { it.copy(video = it.video.copy(cameraId = old.cameraId, capture4k = old.capture4k, fps = old.fps)) } }
            else openCamera()
        }
        if (v.exposure != old.exposure || v.aeLock != old.aeLock || v.awbLock != old.awbLock) camera.setControls(v.exposure, v.aeLock, v.awbLock)
        if (v.rotation != old.rotation) updateRotation()
        if (v.maxZoom != old.maxZoom) updateGeometry()
        if (v.format != old.format) {
            if (recorder != null) { toast("Pare a gravação para trocar o formato", "aviso"); store.update { it.copy(video = it.video.copy(format = old.format)) } }
            else restartStreamEncoder()
        }
        if (!v.focusFollows && old.focusFollows) camera.setMeteringRegion(null, rotation)
        dirty = true
    }

    fun setStream(s: StreamSettings) = handler.post {
        store.update { it.copy(stream = s) }
        streamEncoder?.setBitrate(s.bitrateKbps)
        live = live.copy(hasKey = s.youtubeKey.isNotBlank())
        dirty = true
    }

    fun setRecord(r: RecordSettings) = handler.post { store.update { it.copy(record = r) }; dirty = true }

    fun setAudio(a: AudioSettings) = handler.post {
        val old = settings.audio
        store.update { it.copy(audio = a) }
        audio.settings = a
        if (a.source != old.source) audio.reopen()
        if (a.lark != old.lark) lark.setProfile(a.lark)
        dirty = true
    }

    fun setCovers(c: CoverSettings) = handler.post {
        store.update { it.copy(covers = c) }
        if (c.logoBug != logoBug) setLogoBug(c.logoBug)
        // a tela no ar com o texto novo
        renderer.coverSpec?.let { cur -> showCover(cur.kind) }
        dirty = true
    }

    fun setLowerThirds(list: List<LowerThird>) = handler.post { store.update { it.copy(lowerThirds = list) }; dirty = true }

    fun setDeviceName(name: String) = handler.post { store.update { it.copy(deviceName = name.take(40)) }; dirty = true }

    fun newPin() = handler.post { store.update { it.copy(pin = (100000..999999).random().toString()) }; dirty = true }

    /* ======================= áudio ======================= */

    @Volatile var testReady = false
    fun audioTest() { testReady = false; audio.startTest(5); toast("Gravando 5 s de teste: fale no microfone", "info") }
    fun testFile(): File = File(context.cacheDir, "teste-audio.wav")
    fun wizardStart() { audio.startWizard(); toast("Fale só no Mic 1 por 5 segundos", "info") }
    fun wizardFinish(): ChannelVerdict {
        val v = audio.finishWizard()
        when (v.kind) {
            "separated" -> {
                // a medida é do canal cru: se o Mic 1 chegou no direito, troca
                val swap = v.dominant == 1
                setAudio(settings.audio.copy(swap = swap))
                toast(if (swap) "O Mic 1 chegava no canal direito: trocado" else "Canais certos: o Mic 1 está no esquerdo", "ok")
            }
            "mono" -> toast("Os dois canais chegam iguais: ponha o receptor em Estéreo", "aviso")
            "safety-track" -> toast("O receptor está em faixa de segurança: ponha em Estéreo para separar os mics", "aviso")
            "single-channel" -> toast("Este microfone tem um canal só", "aviso")
            else -> toast("Não deu para saber: fale mais perto do Mic 1 e tente de novo", "aviso")
        }
        return v
    }

    /* ======================= pastas, termos e Studio ======================= */

    fun usuario(): String = studio.sessao?.let { it.nome.ifBlank { it.email } } ?: settings.deviceName

    fun refreshPasta() {
        val cam = settings.activePasta
        activePasta = cam?.let { c -> library.pastas().firstOrNull { it.caminho == c } }
        dirty = true
    }

    fun selectPasta(caminho: String?) = handler.post {
        store.update { it.copy(activePasta = caminho) }
        refreshPasta()
    }

    fun createPasta(tipo: String, nome: String, data: String?, local: String, pessoas: Boolean, retratados: List<String>) = handler.post {
        val d = library.criar(tipo, nome, data ?: java.time.LocalDate.now().toString(), local, pessoas, retratados, usuario(), pub?.codigo)
        selectPasta(library.caminho(d))
        toast("Pasta pronta: ${d.name}", "ok")
    }

    fun selectPub(id: String?) = io.execute {
        if (id == null) { pub = null; take = 0; dirty = true; return@execute }
        studioBusy = "Abrindo a publicação…"; dirty = true
        val p = studio.publicacoes().firstOrNull { it.id == id }
        studioBusy = null
        pub = p; take = 0
        if (p != null) {
            store.update { it.copy(studioPub = p.id) }
            val fmt = if (p.orientacao == "9x16") "9:16" else if (p.orientacao == "16x9") "16:9" else null
            if (fmt != null && fmt != settings.video.format) setVideo(settings.video.copy(format = fmt))
            if (p.pessoas.isNotEmpty()) setLowerThirds((p.pessoas.map { LowerThird(it.nome, it.cargo) } + settings.lowerThirds).distinctBy { it.name })
            toast("${p.codigo}: ${p.takes.size} takes, ${p.pessoas.size} pessoas", "ok")
        }
        dirty = true
    }

    fun selectTake(i: Int) = handler.post { take = i.coerceIn(0, maxOf(0, (pub?.takes?.size ?: 1) - 1)); dirty = true }

    fun recordTake() {
        val p = pub
        val t = p?.takes?.getOrNull(take)
        startRecording(t?.let { "Take ${(take + 1).toString().padStart(2, '0')} ${it.titulo}" })
    }

    /** Manda os vídeos escolhidos da pasta ao banco de imagens do Studio. */
    fun sendToStudio(caminho: String, nomes: List<String>) = io.execute {
        val d = library.dir(caminho) ?: return@execute
        val p = library.read(d) ?: return@execute
        val files = nomes.map { File(d, it) }.filter { it.isFile }
        if (files.isEmpty()) return@execute
        val cons = when (p.situacaoDireitos()) { "autorizado" -> "autorizado"; "sem-pessoas" -> "sem_pessoas"; else -> "nao_sei" }
        val err = studio.enviarAoBanco(files, p.nome, listOfNotNull(p.studio, "broadcaster"), cons, ::medir) { msg -> studioBusy = msg; dirty = true }
        studioBusy = null
        if (err == null) { library.marcar(caminho, nomes, "studio"); toast("${files.size} vídeo(s) foram para a avaliação no Studio", "ok") }
        else toast(err, "erro")
        dirty = true
    }

    private fun medir(f: File): Triple<Int?, Int?, Double?> = try {
        MediaMetadataRetriever().use { r ->
            r.setDataSource(f.path)
            Triple(
                r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull(),
                r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull(),
                r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.let { it / 1000.0 },
            )
        }
    } catch (_: Exception) { Triple(null, null, null) }

    /* ======================= prévias ======================= */

    /** Um controle quer (ou não quer mais) a prévia do programa, a da câmera inteira e a escuta. */
    fun wants(program: Int, full: Int, monitor: Int) {
        wantProgram = (wantProgram + program).coerceAtLeast(0)
        wantFull = (wantFull + full).coerceAtLeast(0)
        wantMonitor = (wantMonitor + monitor).coerceAtLeast(0)
        renderer.onProgramJpeg = if (wantProgram > 0) { jpg -> listeners.forEach { it.onProgramJpeg(jpg) } } else null
        audio.monitor = if (wantMonitor > 0) { pcm -> listeners.forEach { it.onMonitor(pcm) } } else null
        applyAnalysis()
    }

    /* ======================= estado ======================= */

    fun toast(text: String, kind: String) {
        Logs.i("[$kind] $text")
        listeners.forEach { it.onToast(text, kind) }
        _toasts.tryEmit(text to kind)
    }
    private val _toasts = kotlinx.coroutines.flow.MutableSharedFlow<Pair<String, String>>(extraBufferCapacity = 16)
    val toasts: kotlinx.coroutines.flow.SharedFlow<Pair<String, String>> = _toasts

    private var tick = 0
    private var lastMeteringBox: Box? = null
    private val ticker = object : Runnable {
        override fun run() {
            tick++
            val lv = audio.levels
            _levels.value = lv
            listeners.forEach { it.onLevels(lv) }
            if (tick % 3 == 0) {
                val t = Tracking(director.people(), director.geometry.crop(director.currentView()), director.status().targetId)
                listeners.forEach { it.onTracking(t) }
            }
            if (tick % 8 == 0) { focusFollow(); dirty = true }
            if (dirty) { dirty = false; publish() }
            handler.postDelayed(this, 66)
        }
    }

    private fun focusFollow() {
        val s = settings.video
        if (!s.focusFollows || renderer.coverSpec != null) return
        val st = director.status()
        val target = director.people().firstOrNull { it.id == st.targetId && it.visible }
        val crop = director.geometry.crop(director.currentView())
        val box = if (target != null && director.scene.kind != SceneKind.tela && director.scene.kind != SceneKind.fixa) {
            val b = target.box; Box(b.x, b.y, b.w, b.h * 0.45f)
        } else Box(crop.x + crop.w * 0.25f, crop.y + crop.h * 0.25f, crop.w * 0.5f, crop.h * 0.5f)
        val last = lastMeteringBox
        if (last == null || last.iou(box) < 0.7f) { lastMeteringBox = box; camera.setMeteringRegion(box, rotation) }
    }

    private fun publish() {
        val s = settings
        val info = camInfo
        val rec = recorder
        val st = EngineState(
            device = deviceState(),
            settings = s,
            director = director.status(),
            camera = CameraState(
                options = camOptions, id = info?.id, width = info?.width ?: 0, height = info?.height ?: 0,
                fps = renderer.fps, rotation = rotation, frameW = director.geometry.frameW, frameH = director.geometry.frameH,
                stalled = renderer.cameraStalled, error = camError,
                exposureRange = camera.exposureRange().toList(), detector = detector.available, detectMs = detector.lastMs,
            ),
            cover = renderer.coverSpec,
            lowerThird = lowerThird,
            logoBug = logoBug,
            stingPlaying = renderer.stingPlaying,
            record = if (rec != null) RecordState(true, (System.currentTimeMillis() - recordStartMs) / 1000, rec.bytes, recordDir?.name, recordTake, lastRecording)
                     else RecordState(false, last = lastRecording),
            live = live.copy(seconds = if (liveStartMs > 0) (System.currentTimeMillis() - liveStartMs) / 1000 else 0, hasKey = s.stream.youtubeKey.isNotBlank()),
            rtspClients = rtsp.clients,
            audioDevice = audio.device,
            audioDevices = audio.devices(),
            audioError = audio.error,
            lark = LarkState(lark.connected, lark.needsPermission, lark.status),
            pasta = activePasta,
            studio = StudioState(studio.sessao?.email, pub, take, studioBusy),
            wallpapers = wallpapers,
            remotes = remotes,
            om7 = om7.state,
        )
        _state.value = st
        listeners.forEach { it.onState(st) }
    }

    private val wallpapers by lazy { overlays.wallpapers() }

    private fun deviceState(): DeviceState {
        val bi = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = bi?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = bi?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val plugged = bi?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val temp = (bi?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10f
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val usb = context.registerReceiver(null, IntentFilter("android.hardware.usb.action.USB_STATE"))?.getBooleanExtra("connected", false) ?: false
        return DeviceState(
            name = settings.deviceName, version = BuildConfig.VERSION_NAME,
            battery = if (level >= 0) level * 100 / scale else -1, charging = plugged != 0, temperature = temp,
            thermal = pm.currentThermalStatus, freeBytes = StatFs(library.root.path).availableBytes,
            ip = ipAddress(), usb = usb,
        )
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
