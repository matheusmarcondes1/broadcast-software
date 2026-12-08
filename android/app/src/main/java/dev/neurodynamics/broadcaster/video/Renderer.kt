package dev.neurodynamics.broadcaster.video

import android.content.Context
import android.graphics.Bitmap
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.opengl.EGLSurface
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.os.SystemClock
import android.view.Surface
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.ptz.Box
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * A mesa de corte, na GPU: recebe a câmera em 4K, recorta o enquadramento
 * do diretor, põe as telas, a tarja, a logo e a vinheta por cima e entrega
 * o programa ao codificador da transmissão, ao da gravação e à tela do
 * celular. De tempos em tempos lê um quadro pequeno da câmera inteira (para
 * achar as pessoas) e um JPEG do programa (para o controle remoto).
 */
class Renderer(private val context: Context, private val overlays: Overlays) {
    private val thread = HandlerThread("render", Process.THREAD_PRIORITY_DISPLAY).apply { start() }
    private val handler = Handler(thread.looper)
    private val bg = Executors.newSingleThreadExecutor { Thread(it, "render-bg") }
    private val readers = Executors.newSingleThreadExecutor { Thread(it, "render-read") }
    private val analysts = Executors.newSingleThreadExecutor { Thread(it, "render-vision").apply { priority = Thread.NORM_PRIORITY - 1 } }

    private lateinit var egl: EglCore
    private lateinit var oes: QuadProgram
    private lateinit var tex2d: QuadProgram
    private var camTex = 0
    lateinit var cameraTexture: SurfaceTexture
        private set
    private val stM = FloatArray(16)
    private var haveCamera = false
    private var lastCamNs = 0L
    private var lastRenderNs = 0L
    private var lastTs = 0L

    /**
     * Os graus (sentido horário) aplicados sobre a imagem que a câmera entrega.
     * A matriz do SurfaceTexture já põe a imagem de pé na posição natural do
     * aparelho (retrato); isto gira o resto, conforme o celular está no gimbal.
     */
    @Volatile var rotation = 0
    /** A proporção do quadro de pé (largura/altura). */
    @Volatile var frameAspect = 16f / 9f
    /** A imagem que sai da matriz da câmera é em pé (retrato)? Descoberto no primeiro quadro. */
    @Volatile var naturalPortrait: Boolean? = null
        private set
    /** Avisa quando descobre (ou muda) a orientação natural da imagem. */
    @Volatile var onNaturalOrientation: ((Boolean) -> Unit)? = null
    /** O recorte da câmera no instante (o diretor anda a cada quadro). */
    @Volatile var cropProvider: (Long) -> Box = { Box.FULL }
    /** Mostrar a câmera inteira na tela do celular (em vez do programa). */
    @Volatile var previewFullFrame = false

    var outW = 1920; private set
    var outH = 1080; private set
    private var program: Fbo? = null

    private var streamSurf: EGLSurface? = null
    private var recordSurf: EGLSurface? = null
    private var previewSurf: EGLSurface? = null
    private var previewW = 0
    private var previewH = 0

    // telas: um bitmap desenhado no celular ou um laço de vídeo da marca
    private inner class Loop(asset: String) {
        val tex = newExternalTexture()
        val st = SurfaceTexture(tex)
        val surface = Surface(st)
        val player = MediaPlayer()
        val m = FloatArray(16)
        @Volatile var fresh = false
        var hasFrame = false
        var onFirst: (() -> Unit)? = null
        init {
            st.setOnFrameAvailableListener({ fresh = true; onFirst?.let { cb -> onFirst = null; cb() } }, handler)
            context.assets.openFd(asset).use { player.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            player.setSurface(surface)
            player.setVolume(0f, 0f)
            player.isLooping = true
            player.setOnPreparedListener { it.start() }
            player.prepareAsync()
        }
        fun update() {
            if (!fresh) return
            fresh = false
            try { st.updateTexImage(); st.getTransformMatrix(m); hasFrame = true } catch (_: Exception) {}
        }
        fun release() {
            try { player.stop() } catch (_: Exception) {}
            player.release(); surface.release(); st.release(); deleteTexture(tex)
        }
    }
    /** [under]: o papel de parede escurecido sob um laço de vídeo (0: o laço vai sozinho, como no kit). */
    private class Layer(val spec: CoverSpec, val tex: Int, val loop: Any? = null, val under: Int = 0)
    private var cover: Layer? = null
    private var prevCover: Layer? = null
    private var coverStartNs = 0L
    private var fadeMs = 600
    @Volatile var coverSpec: CoverSpec? = null
        private set
    private var logoTex = 0
    private var logoW = 1
    private var logoH = 1

    // tarja de nome (camadas: o véu, a régua e as linhas)
    private class TarjaGl(val veil: Int, val veilRect: android.graphics.RectF, val rule: android.graphics.RectF, val lines: List<LineGl>)
    private class LineGl(val tex: Int, val x: Float, val y: Float, val w: Float, val h: Float)
    private var tarja: TarjaGl? = null
    private var ltOn = false
    private var ltChangeNs = 0L
    private var ruleTex = 0
    private var tarjaSeq = 0

    // logo no canto
    private var bugOn = false
    private var bugChangeNs = 0L

    // vinheta
    private var stingTex = 0
    private var stingST: SurfaceTexture? = null
    private var stingSurface: Surface? = null
    private var stingPlayer: MediaPlayer? = null
    private val stingM = FloatArray(16)
    private var stingNewFrame = false
    private var stingHasFrame = false
    private var stingStartNs = 0L
    private var stingDurMs = 7000
    private var stingMid: (() -> Unit)? = null
    @Volatile var stingPlaying = false
        private set

    // leituras: a câmera inteira (para o estúdio), sem o recorte e sem as telas
    private var camJpegFbo: Fbo? = null
    private var camJpegBuf: ByteBuffer? = null
    private val camJpegBusy = AtomicBoolean(false)
    private var lastCamJpegNs = 0L
    /** Recebe a câmera inteira em JPEG pequeno. null: não gera. */
    @Volatile var onCameraJpeg: ((ByteArray) -> Unit)? = null
    @Volatile var cameraJpegIntervalMs = 250
    /** O lado maior das prévias em JPEG. */
    @Volatile var jpegLong = 640

    // a análise (o seguimento de pessoa): a câmera inteira, pequena, numa thread própria
    private var anaFbo: Fbo? = null
    private var anaBuf: ByteBuffer? = null
    private val anaBusy = AtomicBoolean(false)
    private var lastAnaNs = 0L
    /** Recebe a câmera inteira, de pé, com o lado maior em [ANALYSIS_LONG]. Roda fora do render; a próxima só vem quando esta volta. */
    @Volatile var onAnalysis: ((Bitmap) -> Unit)? = null
    @Volatile var analysisIntervalMs = 200

    // a foto pedida (lida no próximo quadro da câmera, no tamanho todo)
    @Volatile private var photoCb: ((Bitmap?) -> Unit)? = null

    private var jpegFbo: Fbo? = null
    private var jpegBuf: ByteBuffer? = null
    private val jpegBusy = AtomicBoolean(false)
    private var lastJpegNs = 0L
    /** Recebe o programa em JPEG pequeno (para o controle). null: não gera. */
    @Volatile var onProgramJpeg: ((ByteArray) -> Unit)? = null
    @Volatile var jpegIntervalMs = 100

    // medidas
    @Volatile var fps = 0f
        private set
    private var fpsCount = 0
    private var fpsSinceNs = 0L

    private val watchdog = object : Runnable {
        override fun run() {
            // Sem quadros da câmera (fechada, com erro, ou atrás de uma tela): o programa segue no ritmo
            if (System.nanoTime() - lastRenderNs > 45_000_000L) render(System.nanoTime())
            handler.postDelayed(this, 33)
        }
    }

    private fun <T> sync(block: () -> T): T {
        if (Thread.currentThread() == thread) return block()
        var result: Result<T>? = null
        val latch = CountDownLatch(1)
        handler.post { result = runCatching(block); latch.countDown() }
        latch.await(3, TimeUnit.SECONDS)
        return result?.getOrThrow() ?: error("O render não respondeu")
    }

    /** Liga a GPU e devolve a textura onde a câmera desenha. */
    fun start(width: Int, height: Int): SurfaceTexture = sync {
        egl = EglCore()
        oes = QuadProgram(true)
        tex2d = QuadProgram(false)
        camTex = newExternalTexture()
        cameraTexture = SurfaceTexture(camTex).apply {
            setOnFrameAvailableListener({ onCameraFrame() }, handler)
        }
        overlays.asset("logos/imagotipo-branco.png")?.let { b -> logoTex = bitmapTexture(b); logoW = b.width; logoH = b.height; b.recycle() }
        Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).let { b -> b.setPixel(0, 0, Brand.SYNAPSE); ruleTex = bitmapTexture(b); b.recycle() }
        configureOutput(width, height)
        handler.postDelayed(watchdog, 100)
        Logs.i("Render pronto: ${width}x$height")
        cameraTexture
    }

    /** Muda o tamanho do programa (16:9 ↔ 9:16). As superfícies dos codificadores são trocadas por fora. */
    fun configureOutput(width: Int, height: Int) = sync {
        outW = width; outH = height
        program?.release(); program = Fbo(width, height)
        jpegFbo?.release(); jpegFbo = null
        val c = cover
        if (c != null) { cover = null; coverSpec = null; freeLayer(c); setCover(c.spec, 0) }
    }

    /* ---------------- superfícies ---------------- */

    private fun swapSurface(old: EGLSurface?, surface: Surface?): EGLSurface? {
        old?.let { egl.releaseSurface(it) }
        return surface?.let {
            try { egl.createWindowSurface(it) } catch (e: Exception) { Logs.e("Superfície EGL", e); null }
        }
    }

    fun setStreamSurface(surface: Surface?) = sync { streamSurf = swapSurface(streamSurf, surface) }
    fun setRecordSurface(surface: Surface?) = sync { recordSurf = swapSurface(recordSurf, surface) }
    fun setPreviewSurface(surface: Surface?, w: Int, h: Int) = sync {
        previewSurf = swapSurface(previewSurf, surface); previewW = w; previewH = h
    }

    /* ---------------- camadas ---------------- */

    /** Cobre a câmera com uma tela (ou volta para a câmera com null), com fusão. */
    fun setCover(spec: CoverSpec?, fade: Int) {
        if (spec == coverSpec) return
        coverSpec = spec
        if (spec == null) {
            handler.post { startCover(null, fade) }
            return
        }
        val w = outW; val h = outH
        // as telas de espera da marca são laços de vídeo: a fusão começa quando chega o primeiro quadro
        val video = esperaAsset(spec.kind, spec.lang, h > w)?.takeIf { spec.title.isBlank() && spec.subtitle.isBlank() && assetExists(it) }
        if (video != null) {
            // com um papel de parede (ou imagem enviada) escolhido, ele fica por trás do laço
            bg.execute {
                val ub = if (overlays.hasPicture(spec.background)) try { overlays.underlay(spec.background, w, h) } catch (e: Exception) { Logs.e("Fundo da tela", e); null } else null
                handler.post { startLoop(spec, video, ub, fade) }
            }
            return
        }
        bg.execute {
            val bmp = try { overlays.cover(spec, w, h) } catch (e: Exception) { Logs.e("Tela", e); null }
            handler.post {
                if (coverSpec != spec || bmp == null) { bmp?.recycle(); return@post }
                val tex = bitmapTexture(bmp); bmp.recycle()
                startCover(Layer(spec, tex), fade)
            }
        }
    }

    private fun startLoop(spec: CoverSpec, video: String, ub: Bitmap?, fade: Int) {
        if (coverSpec != spec) { ub?.recycle(); return }
        val loop = try { Loop(video) } catch (e: Exception) { Logs.e("Tela em vídeo $video", e); null }
        if (loop == null) { ub?.recycle(); coverSpec = null; setCover(spec.copy(title = " "), fade); return }
        val under = ub?.let { val t = bitmapTexture(it); it.recycle(); t } ?: 0
        val layer = Layer(spec, 0, loop, under)
        var started = false
        val go = { if (!started) { started = true; if (coverSpec == spec) startCover(layer, fade) else freeLayer(layer) } }
        loop.onFirst = go
        handler.postDelayed({ go() }, 1500)
    }

    private fun assetExists(path: String): Boolean = try { context.assets.openFd(path).close(); true } catch (_: Exception) { false }

    private fun freeLayer(l: Layer) {
        (l.loop as? Loop)?.release()
        if (l.tex != 0) deleteTexture(l.tex)
        if (l.under != 0) deleteTexture(l.under)
    }

    private fun startCover(next: Layer?, fade: Int) {
        val now = System.nanoTime()
        // a anterior que ainda estava sumindo sai de vez
        prevCover?.let { freeLayer(it) }
        prevCover = cover
        cover = next
        coverStartNs = now
        fadeMs = max(1, fade)
    }

    /**
     * A tarja aprovada no kit da marca. Ao trocar uma tarja que está no ar,
     * a atual sai (some em 0,4 s) e a nova entra, como o trocar() do kit.
     */
    fun setLowerThird(name: String?, role: String, style: dev.neurodynamics.broadcaster.core.LowerThirdStyle) {
        val seq = ++tarjaSeq
        if (name.isNullOrBlank()) { handler.post { if (ltOn) { ltOn = false; ltChangeNs = System.nanoTime() } }; return }
        val w = outW; val h = outH
        bg.execute {
            val art = try { overlays.tarja(name, role, style, w, h) } catch (e: Exception) { Logs.e("Tarja", e); return@execute }
            handler.post {
                if (seq != tarjaSeq) { art.veil.recycle(); art.lines.forEach { it.bmp.recycle() }; return@post }
                val gl = TarjaGl(bitmapTexture(art.veil), art.veilRect, art.rule,
                    art.lines.map { LineGl(bitmapTexture(it.bmp), it.x, it.y, it.bmp.width.toFloat(), it.bmp.height.toFloat()) })
                art.veil.recycle(); art.lines.forEach { it.bmp.recycle() }
                val enter = {
                    tarja?.let { freeTarja(it) }
                    tarja = gl; ltOn = true; ltChangeNs = System.nanoTime()
                }
                if (ltOn && tarja != null) {
                    ltOn = false; ltChangeNs = System.nanoTime()
                    handler.postDelayed({ if (seq == tarjaSeq) enter() else freeTarja(gl) }, 450)
                } else enter()
            }
        }
    }

    private fun freeTarja(t: TarjaGl) {
        deleteTexture(t.veil)
        t.lines.forEach { deleteTexture(it.tex) }
    }

    fun setLogoBug(on: Boolean) = handler.post { if (bugOn != on) { bugOn = on; bugChangeNs = System.nanoTime() } }

    /**
     * Toca a vinheta por cima de tudo. [onMid] roda quando ela cobre a tela
     * inteira (para trocar a cena ou a tela por baixo sem ninguém ver).
     */
    fun playSting(asset: String, onMid: (() -> Unit)?) = handler.post {
        stopSting()
        try {
            if (stingTex == 0) stingTex = newExternalTexture()
            val st = SurfaceTexture(stingTex).apply { setOnFrameAvailableListener({ stingNewFrame = true }, handler) }
            val surface = Surface(st)
            val mp = MediaPlayer()
            context.assets.openFd(asset).use { mp.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            mp.setSurface(surface)
            mp.setVolume(0f, 0f) // o som da vinheta entra pela mesa de áudio
            mp.setOnCompletionListener { handler.post { stopSting() } }
            mp.prepare()
            stingDurMs = mp.duration.takeIf { it > 0 } ?: 7000
            mp.start()
            stingST = st; stingSurface = surface; stingPlayer = mp
            stingStartNs = System.nanoTime(); stingMid = onMid; stingHasFrame = false
            stingPlaying = true
        } catch (e: Exception) {
            Logs.e("Vinheta", e)
            onMid?.invoke()
        }
    }

    private fun stopSting() {
        stingMid?.let { stingMid = null; it() }
        stingPlayer?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
        stingPlayer = null
        stingSurface?.release(); stingSurface = null
        stingST?.release(); stingST = null
        stingPlaying = false
    }

    /* ---------------- desenho ---------------- */

    private fun onCameraFrame() {
        try {
            egl.makeCurrentOffscreen()
            cameraTexture.updateTexImage()
        } catch (e: Exception) {
            return
        }
        cameraTexture.getTransformMatrix(stM)
        // a matriz troca os eixos? Então a imagem que ela entrega é em pé (o buffer é deitado)
        val portrait = abs(stM[1]) > abs(stM[0])
        if (naturalPortrait != portrait) { naturalPortrait = portrait; onNaturalOrientation?.invoke(portrait) }
        haveCamera = true
        val now = System.nanoTime()
        lastCamNs = now
        render(cameraTime(cameraTexture.timestamp, now))
    }

    /** O tempo do quadro no relógio do áudio (System.nanoTime), corrigindo câmeras que usam o relógio de boot. */
    private fun cameraTime(ts: Long, now: Long): Long {
        val window = 400_000_000L
        if (abs(now - ts) < window) return ts
        val boot = ts - (SystemClock.elapsedRealtimeNanos() - now)
        if (abs(now - boot) < window) return boot
        return now
    }

    /** A câmera parou de mandar quadros (para o aviso no controle). */
    val cameraStalled: Boolean get() = !haveCamera || System.nanoTime() - lastCamNs > 1_000_000_000L

    fun cameraClosed() = handler.post { haveCamera = false }

    private fun progress(startNs: Long, ms: Int, now: Long): Float =
        ((now - startNs) / 1e6f / ms).coerceIn(0f, 1f)

    private fun ease(t: Float) = if (t < 0.5f) 4 * t * t * t else 1 - Math.pow((-2.0 * t + 2), 3.0).toFloat() / 2

    private fun render(tsNs: Long) {
        val fb = program ?: return
        val now = System.nanoTime()
        val ts = max(tsNs, lastTs + 1000)
        lastTs = ts; lastRenderNs = now
        try {
            egl.makeCurrentOffscreen()
            fb.bind()
            GLES20.glDisable(GLES20.GL_BLEND)
            GLES20.glClearColor(0f, 0f, 0f, 1f)
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)

            val p = ease(progress(coverStartNs, fadeMs, now))
            val c = cover; val pc = prevCover
            val crop = cropProvider(now)
            val hidden = (c != null && p >= 1f) || (c != null && pc != null)
            if (haveCamera && !hidden) oes.draw(camTex, TexMath.mul(stM, TexMath.cameraCrop(crop, rotation)))

            GLES20.glEnable(GLES20.GL_BLEND)
            GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA)
            if (pc != null) drawLayer(pc, if (c == null) 1f - p else 1f, now)
            if (c != null) drawLayer(c, p, now)
            if (p >= 1f && pc != null) { freeLayer(pc); prevCover = null }

            drawLowerThird(now)
            drawBug(now)
            drawSting(now)
            GLES20.glDisable(GLES20.GL_BLEND)

            streamSurf?.let { present(it, ts) { streamSurf = null } }
            recordSurf?.let { present(it, ts) { recordSurf = null } }
            previewSurf?.let { drawPreview(it, fb) }
            readCameraJpeg(now)
            readAnalysis(now)
            readPhoto()
            readJpeg(fb, now)
            countFps(now)
        } catch (e: Exception) {
            Logs.e("Render", e)
        }
    }

    private fun drawLayer(l: Layer, alpha: Float, now: Long) {
        val loop = l.loop as? Loop
        loop?.update()
        if (alpha <= 0f) return
        if (loop != null) {
            if (!loop.hasFrame) return
            if (l.under != 0) {
                // o papel de parede e, por cima, o laço do kit em "tela": o preto do laço deixa o fundo
                // aparecer, o texto e a marca clareiam por cima
                tex2d.draw(l.under, TexMath.plain(true), alpha = alpha)
                GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_COLOR)
                oes.draw(loop.tex, loop.m, alpha = alpha)
                GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA)
            } else oes.draw(loop.tex, loop.m, alpha = alpha)
            return
        }
        tex2d.draw(l.tex, TexMath.plain(true), alpha = alpha)
        if (l.spec.kind == "logo" && logoTex != 0) {
            // a logo passeia devagar pela tela, quicando nas bordas
            val portrait = outH > outW
            val lw = outW * (if (portrait) 0.62f else 0.34f)
            val lh = lw * logoH / logoW
            val t = now / 1e9
            fun tri(x: Double): Float { val m = ((x % 2.0) + 2.0) % 2.0; return abs(m - 1.0).toFloat() }
            val x = tri(t / 23.0) * (outW - lw)
            val y = tri(t / 13.0) * (outH - lh)
            tex2d.draw(logoTex, TexMath.plain(true), TexMath.placeRect(x, y, lw, lh, outW.toFloat(), outH.toFloat()), alpha)
        }
    }

    /**
     * A animação do kit: o véu aparece (0,9 s), a régua desce (0,9 s, depois
     * de 0,1 s) e as linhas sobem de dentro da própria caixa (0,8 s, depois
     * de 0,3 s e 0,42 s). Na saída, tudo some junto em 0,4 s.
     */
    private fun drawLowerThird(now: Long) {
        val t = tarja ?: return
        val s = (now - ltChangeNs) / 1e9f
        val fw = outW.toFloat(); val fh = outH.toFloat()
        if (ltOn) {
            val veilA = Bezier.EASE.at(s / 0.9f)
            val ruleK = Bezier.OUT.at((s - 0.1f) / 0.9f)
            if (veilA > 0f) tex2d.draw(t.veil, TexMath.plain(true), TexMath.placeRect(t.veilRect.left, t.veilRect.top, t.veilRect.width(), t.veilRect.height(), fw, fh), veilA)
            if (ruleK > 0f) tex2d.draw(ruleTex, TexMath.plain(true), TexMath.placeRect(t.rule.left, t.rule.top, t.rule.width(), t.rule.height() * ruleK, fw, fh))
            t.lines.forEachIndexed { i, l ->
                val k = Bezier.OUT.at((s - 0.3f - 0.12f * i) / 0.8f)
                if (k <= 0f) return@forEachIndexed
                GLES20.glEnable(GLES20.GL_SCISSOR_TEST)
                GLES20.glScissor(l.x.toInt(), (fh - l.y - l.h).toInt(), l.w.toInt() + 1, l.h.toInt() + 1)
                tex2d.draw(l.tex, TexMath.plain(true), TexMath.placeRect(l.x, l.y + (1f - k) * 1.1f * l.h, l.w, l.h, fw, fh), k)
                GLES20.glDisable(GLES20.GL_SCISSOR_TEST)
            }
        } else {
            val a = 1f - Bezier.IN.at(s / 0.4f)
            if (a <= 0f) return
            tex2d.draw(t.veil, TexMath.plain(true), TexMath.placeRect(t.veilRect.left, t.veilRect.top, t.veilRect.width(), t.veilRect.height(), fw, fh), a)
            tex2d.draw(ruleTex, TexMath.plain(true), TexMath.placeRect(t.rule.left, t.rule.top, t.rule.width(), t.rule.height(), fw, fh), a)
            t.lines.forEach { l -> tex2d.draw(l.tex, TexMath.plain(true), TexMath.placeRect(l.x, l.y, l.w, l.h, fw, fh), a) }
        }
    }

    private fun drawBug(now: Long) {
        if (logoTex == 0) return
        val p = progress(bugChangeNs, 500, now)
        val a = (if (bugOn) p else 1f - p) * 0.9f
        if (a <= 0f) return
        val unit = min(outW, outH) / 1080f
        val w = 250f * unit
        val h = w * logoH / logoW
        val m = 56f * unit
        tex2d.draw(logoTex, TexMath.plain(true), TexMath.placeRect(outW - m - w, m, w, h, outW.toFloat(), outH.toFloat()), a)
    }

    private fun drawSting(now: Long) {
        val st = stingST ?: return
        if (stingNewFrame) {
            stingNewFrame = false
            try { st.updateTexImage(); st.getTransformMatrix(stingM); stingHasFrame = true } catch (_: Exception) {}
        }
        if (!stingHasFrame) return
        val ms = (now - stingStartNs) / 1e6f
        val a = min(min(1f, ms / 250f), ((stingDurMs - ms) / 400f).coerceIn(0f, 1f))
        if (ms > min(1200f, stingDurMs / 3f)) stingMid?.let { stingMid = null; it() }
        if (a > 0f) oes.draw(stingTex, stingM, alpha = a)
    }

    private fun present(s: EGLSurface, ts: Long, onLost: () -> Unit) {
        if (!egl.makeCurrent(s)) { Logs.w("Superfície perdida"); onLost(); return }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        GLES20.glViewport(0, 0, outW, outH)
        tex2d.draw(program!!.tex, QuadProgram.IDENTITY)
        egl.setPresentationTime(s, ts)
        egl.swap(s)
    }

    private fun drawPreview(s: EGLSurface, fb: Fbo) {
        if (previewW <= 0 || previewH <= 0) return
        if (!egl.makeCurrent(s)) { egl.releaseSurface(s); previewSurf = null; return }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        GLES20.glViewport(0, 0, previewW, previewH)
        GLES20.glClearColor(0.02f, 0.03f, 0.03f, 1f)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
        val dst = previewW.toFloat() / previewH
        if (previewFullFrame && haveCamera) {
            oes.draw(camTex, TexMath.mul(stM, TexMath.cameraCrop(Box.FULL, rotation)), TexMath.letterbox(frameAspect, dst))
        } else {
            tex2d.draw(fb.tex, QuadProgram.IDENTITY, TexMath.letterbox(outW.toFloat() / outH, dst))
        }
        egl.swap(s)
        egl.makeCurrentOffscreen()
    }

    private fun longSide(aspect: Float, long: Int): Pair<Int, Int> =
        if (aspect >= 1f) long to even(long / aspect) else even(long * aspect) to long

    private fun readCameraJpeg(now: Long) {
        val cb = onCameraJpeg ?: return
        if (!haveCamera || now - lastCamJpegNs < cameraJpegIntervalMs * 1_000_000L) return
        if (!camJpegBusy.compareAndSet(false, true)) return
        lastCamJpegNs = now
        val (w, h) = longSide(frameAspect, jpegLong)
        var f = camJpegFbo
        if (f == null || f.width != w || f.height != h) { f?.release(); f = Fbo(w, h); camJpegFbo = f }
        egl.makeCurrentOffscreen()
        f.bind()
        GLES20.glDisable(GLES20.GL_BLEND)
        oes.draw(camTex, TexMath.mul(stM, TexMath.cameraCrop(Box.FULL, rotation, readOrder = true)))
        var buf = camJpegBuf
        if (buf == null || buf.capacity() != w * h * 4) { buf = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder()); camJpegBuf = buf }
        buf!!.rewind()
        GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
        val b = buf
        readers.execute {
            try { cb(compress(b, w, h, 66)) } catch (e: Exception) { Logs.e("Prévia da câmera", e) } finally { camJpegBusy.set(false) }
        }
    }

    private fun readAnalysis(now: Long) {
        val cb = onAnalysis ?: return
        if (!haveCamera || now - lastAnaNs < analysisIntervalMs * 1_000_000L) return
        if (!anaBusy.compareAndSet(false, true)) return
        lastAnaNs = now
        val (w, h) = longSide(frameAspect, ANALYSIS_LONG)
        try {
            var f = anaFbo
            if (f == null || f.width != w || f.height != h) { f?.release(); f = Fbo(w, h); anaFbo = f }
            egl.makeCurrentOffscreen()
            f.bind()
            GLES20.glDisable(GLES20.GL_BLEND)
            oes.draw(camTex, TexMath.mul(stM, TexMath.cameraCrop(Box.FULL, rotation, readOrder = true)))
            var buf = anaBuf
            if (buf == null || buf.capacity() != w * h * 4) { buf = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder()); anaBuf = buf }
            buf!!.rewind()
            GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
            val b = buf
            analysts.execute {
                try {
                    b.rewind()
                    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                    bmp.copyPixelsFromBuffer(b)
                    cb(bmp)
                } catch (e: Exception) { Logs.e("Seguimento", e) } finally { anaBusy.set(false) }
            }
        } catch (e: Exception) {
            anaBusy.set(false); Logs.e("Seguimento", e)
        }
    }

    /** A foto: a câmera inteira, de pé, no tamanho do quadro (até 4K). */
    fun takePhoto(cb: (Bitmap?) -> Unit) { photoCb = cb }

    private fun readPhoto() {
        val cb = photoCb ?: return
        photoCb = null
        if (!haveCamera) { bg.execute { cb(null) }; return }
        val (w, h) = longSide(frameAspect, min(4096, max(cameraW, cameraH)))
        try {
            val f = Fbo(w, h)
            egl.makeCurrentOffscreen()
            f.bind()
            GLES20.glDisable(GLES20.GL_BLEND)
            oes.draw(camTex, TexMath.mul(stM, TexMath.cameraCrop(Box.FULL, rotation, readOrder = true)))
            val buf = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder())
            GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
            f.release()
            bg.execute {
                try {
                    buf.rewind()
                    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                    bmp.copyPixelsFromBuffer(buf)
                    cb(bmp)
                } catch (e: Exception) { Logs.e("Foto", e); cb(null) }
            }
        } catch (e: Exception) {
            Logs.e("Foto", e); bg.execute { cb(null) }
        }
    }

    /** O tamanho do buffer da câmera (para a foto no tamanho todo). */
    @Volatile var cameraW = 3840
    @Volatile var cameraH = 2160

    private fun compress(b: ByteBuffer, w: Int, h: Int, q: Int): ByteArray {
        b.rewind()
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        bmp.copyPixelsFromBuffer(b)
        val out = ByteArrayOutputStream(64 * 1024)
        bmp.compress(Bitmap.CompressFormat.JPEG, q, out)
        bmp.recycle()
        return out.toByteArray()
    }

    private fun readJpeg(fb: Fbo, now: Long) {
        val cb = onProgramJpeg ?: return
        if (now - lastJpegNs < jpegIntervalMs * 1_000_000L) return
        if (!jpegBusy.compareAndSet(false, true)) return
        lastJpegNs = now
        val (w, h) = longSide(outW.toFloat() / outH, jpegLong)
        var f = jpegFbo
        if (f == null || f.width != w || f.height != h) { f?.release(); f = Fbo(w, h); jpegFbo = f }
        egl.makeCurrentOffscreen()
        f.bind()
        tex2d.draw(fb.tex, TexMath.plain(true))
        var buf = jpegBuf
        if (buf == null || buf.capacity() != w * h * 4) { buf = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder()); jpegBuf = buf }
        buf!!.rewind()
        GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
        val b = buf
        bg.execute {
            try {
                cb(compress(b, w, h, 68))
            } catch (e: Exception) {
                Logs.e("Prévia", e)
            } finally {
                jpegBusy.set(false)
            }
        }
    }

    private fun even(v: Float): Int = (v / 2f).roundToInt() * 2

    private fun countFps(now: Long) {
        if (fpsSinceNs == 0L) fpsSinceNs = now
        fpsCount++
        val dt = now - fpsSinceNs
        if (dt >= 1_000_000_000L) { fps = fpsCount * 1e9f / dt; fpsCount = 0; fpsSinceNs = now }
    }

    fun release() {
        try {
            sync {
                handler.removeCallbacks(watchdog)
                stopSting()
                listOfNotNull(streamSurf, recordSurf, previewSurf).forEach { egl.releaseSurface(it) }
                streamSurf = null; recordSurf = null; previewSurf = null
                program?.release(); camJpegFbo?.release(); jpegFbo?.release(); anaFbo?.release()
                listOfNotNull(cover, prevCover).forEach { freeLayer(it) }
                tarja?.let { freeTarja(it) }; deleteTexture(ruleTex); deleteTexture(logoTex); deleteTexture(stingTex)
                cameraTexture.release()
                oes.release(); tex2d.release()
                egl.release()
            }
        } catch (e: Exception) {
            Logs.e("Fechando o render", e)
        }
        bg.shutdown(); readers.shutdown(); analysts.shutdown()
        thread.quitSafely()
    }

    companion object {
        /** o lado maior da imagem do seguimento de pessoa */
        const val ANALYSIS_LONG = 320
    }
}
