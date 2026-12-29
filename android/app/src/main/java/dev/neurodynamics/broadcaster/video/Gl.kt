package dev.neurodynamics.broadcaster.video

import android.graphics.Bitmap
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.GLUtils
import dev.neurodynamics.broadcaster.ptz.Box
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

/** O contexto EGL do vídeo, com superfícies que o codificador aceita (RECORDABLE). */
class EglCore {
    val display: EGLDisplay = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    val config: EGLConfig
    val context: EGLContext
    private val pbuffer: EGLSurface

    init {
        val v = IntArray(2)
        check(EGL14.eglInitialize(display, v, 0, v, 1)) { "eglInitialize falhou" }
        val attribs = intArrayOf(
            EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
            EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
            EGL_RECORDABLE_ANDROID, 1,
            EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT or EGL14.EGL_PBUFFER_BIT,
            EGL14.EGL_NONE,
        )
        val configs = arrayOfNulls<EGLConfig>(1)
        val n = IntArray(1)
        check(EGL14.eglChooseConfig(display, attribs, 0, configs, 0, 1, n, 0) && n[0] > 0) { "Sem configuração EGL gravável" }
        config = configs[0]!!
        context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
        check(context != EGL14.EGL_NO_CONTEXT) { "eglCreateContext falhou" }
        pbuffer = EGL14.eglCreatePbufferSurface(display, config, intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE), 0)
        makeCurrentOffscreen()
    }

    fun makeCurrentOffscreen() { EGL14.eglMakeCurrent(display, pbuffer, pbuffer, context) }

    fun createWindowSurface(surface: Any): EGLSurface {
        val s = EGL14.eglCreateWindowSurface(display, config, surface, intArrayOf(EGL14.EGL_NONE), 0)
        check(s != null && s != EGL14.EGL_NO_SURFACE) { "eglCreateWindowSurface falhou: 0x${Integer.toHexString(EGL14.eglGetError())}" }
        return s
    }

    fun makeCurrent(s: EGLSurface): Boolean = EGL14.eglMakeCurrent(display, s, s, context)
    fun swap(s: EGLSurface): Boolean = EGL14.eglSwapBuffers(display, s)
    fun setPresentationTime(s: EGLSurface, ns: Long) { EGLExt.eglPresentationTimeANDROID(display, s, ns) }
    fun releaseSurface(s: EGLSurface) {
        makeCurrentOffscreen()
        EGL14.eglDestroySurface(display, s)
    }

    fun release() {
        EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
        EGL14.eglDestroySurface(display, pbuffer)
        EGL14.eglDestroyContext(display, context)
        EGL14.eglReleaseThread()
        EGL14.eglTerminate(display)
    }

    companion object {
        const val EGL_RECORDABLE_ANDROID = 0x3142
    }
}

private const val VERTEX = """
attribute vec4 aPos;
attribute vec4 aTex;
uniform mat4 uPosM;
uniform mat4 uTexM;
varying vec2 vTex;
void main() {
  gl_Position = uPosM * aPos;
  vTex = (uTexM * aTex).xy;
}
"""

private const val FRAG_OES = """
#extension GL_OES_EGL_image_external : require
precision mediump float;
uniform samplerExternalOES sTex;
uniform float uAlpha;
varying vec2 vTex;
void main() {
  vec4 c = texture2D(sTex, vTex);
  gl_FragColor = vec4(c.rgb, 1.0) * uAlpha;
}
"""

private const val FRAG_2D = """
precision mediump float;
uniform sampler2D sTex;
uniform float uAlpha;
varying vec2 vTex;
void main() {
  gl_FragColor = texture2D(sTex, vTex) * uAlpha;
}
"""

/** Um programa de desenho de um quadrilátero texturizado (alfa pré-multiplicado). */
class QuadProgram(external: Boolean) {
    val id: Int = link(VERTEX, if (external) FRAG_OES else FRAG_2D)
    private val target = if (external) GLES11Ext.GL_TEXTURE_EXTERNAL_OES else GLES20.GL_TEXTURE_2D
    private val aPos = GLES20.glGetAttribLocation(id, "aPos")
    private val aTex = GLES20.glGetAttribLocation(id, "aTex")
    private val uPosM = GLES20.glGetUniformLocation(id, "uPosM")
    private val uTexM = GLES20.glGetUniformLocation(id, "uTexM")
    private val uAlpha = GLES20.glGetUniformLocation(id, "uAlpha")
    private val sTex = GLES20.glGetUniformLocation(id, "sTex")

    fun draw(tex: Int, texM: FloatArray, posM: FloatArray = IDENTITY, alpha: Float = 1f) {
        GLES20.glUseProgram(id)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(target, tex)
        GLES20.glUniform1i(sTex, 0)
        GLES20.glUniformMatrix4fv(uPosM, 1, false, posM, 0)
        GLES20.glUniformMatrix4fv(uTexM, 1, false, texM, 0)
        GLES20.glUniform1f(uAlpha, alpha)
        QUAD_POS.position(0)
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 0, QUAD_POS)
        QUAD_TEX.position(0)
        GLES20.glEnableVertexAttribArray(aTex)
        GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 0, QUAD_TEX)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisableVertexAttribArray(aPos)
        GLES20.glDisableVertexAttribArray(aTex)
        GLES20.glBindTexture(target, 0)
    }

    fun release() { GLES20.glDeleteProgram(id) }

    companion object {
        val IDENTITY = floatArrayOf(1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 1f)
        private fun floats(vararg f: Float): FloatBuffer =
            ByteBuffer.allocateDirect(f.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().put(f).also { it.position(0) }
        val QUAD_POS = floats(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)
        private val QUAD_TEX = floats(0f, 0f, 1f, 0f, 0f, 1f, 1f, 1f)

        private fun compile(type: Int, src: String): Int {
            val s = GLES20.glCreateShader(type)
            GLES20.glShaderSource(s, src)
            GLES20.glCompileShader(s)
            val ok = IntArray(1)
            GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
            if (ok[0] == 0) {
                val log = GLES20.glGetShaderInfoLog(s)
                GLES20.glDeleteShader(s)
                error("Shader não compilou: $log")
            }
            return s
        }

        fun link(vs: String, fs: String): Int {
            val p = GLES20.glCreateProgram()
            GLES20.glAttachShader(p, compile(GLES20.GL_VERTEX_SHADER, vs))
            GLES20.glAttachShader(p, compile(GLES20.GL_FRAGMENT_SHADER, fs))
            GLES20.glLinkProgram(p)
            val ok = IntArray(1)
            GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0)
            if (ok[0] == 0) error("Programa não ligou: ${GLES20.glGetProgramInfoLog(p)}")
            return p
        }
    }
}

private const val VERT_CAMPO = """
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
}
"""

/** A cor do fundo com até duas manchas. O ruído de meio nível desfaz os degraus do degradê escuro. */
private const val FRAG_CAMPO = """
precision highp float;
uniform vec3 uBase;
uniform vec4 uM1;
uniform vec4 uC1;
uniform vec4 uM2;
uniform vec4 uC2;
uniform float uAlpha;
varying vec2 vUv;
float perto(vec4 m) { return max(0.0, 1.0 - length((vUv - m.xy) / m.zw)); }
void main() {
  vec3 c = mix(uBase, uC1.rgb, uC1.a * perto(uM1));
  c = mix(c, uC2.rgb, uC2.a * perto(uM2));
  float r = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(c + (r - 0.5) / 255.0, 1.0) * uAlpha;
}
"""

private const val VERT_PONTOS = """
attribute vec4 aPonto;
uniform vec2 uTela;
varying float vRaio;
varying float vLado;
varying float vOpaco;
void main() {
  gl_Position = vec4(aPonto.x / uTela.x * 2.0 - 1.0, 1.0 - aPonto.y / uTela.y * 2.0, 0.0, 1.0);
  vRaio = aPonto.z;
  vLado = aPonto.z * 2.0 + 2.0;
  vOpaco = aPonto.w;
  gl_PointSize = vLado;
}
"""

private const val FRAG_PONTOS = """
precision highp float;
uniform vec3 uCor;
uniform float uAlpha;
varying float vRaio;
varying float vLado;
varying float vOpaco;
void main() {
  float d = length(gl_PointCoord - 0.5) * vLado;
  float a = clamp(vRaio + 0.5 - d, 0.0, 1.0) * vOpaco * uAlpha;
  gl_FragColor = vec4(uCor * a, a);
}
"""

/**
 * O fundo da linha animada: o campo de cor e, por cima, um ponto por círculo.
 * A conta de cada círculo é da CPU (video/Linha.kt, uns 1.700 por quadro); a
 * GPU só pinta.
 */
class LinhaProgram {
    private val campo = QuadProgram.link(VERT_CAMPO, FRAG_CAMPO)
    private val pontos = QuadProgram.link(VERT_PONTOS, FRAG_PONTOS)
    private val aPos = GLES20.glGetAttribLocation(campo, "aPos")
    private val uBase = GLES20.glGetUniformLocation(campo, "uBase")
    private val uManchas = intArrayOf(GLES20.glGetUniformLocation(campo, "uM1"), GLES20.glGetUniformLocation(campo, "uM2"))
    private val uCores = intArrayOf(GLES20.glGetUniformLocation(campo, "uC1"), GLES20.glGetUniformLocation(campo, "uC2"))
    private val uCampoAlpha = GLES20.glGetUniformLocation(campo, "uAlpha")
    private val aPonto = GLES20.glGetAttribLocation(pontos, "aPonto")
    private val uTela = GLES20.glGetUniformLocation(pontos, "uTela")
    private val uCor = GLES20.glGetUniformLocation(pontos, "uCor")
    private val uPontosAlpha = GLES20.glGetUniformLocation(pontos, "uAlpha")

    private fun rgb(uniform: Int, cor: Int) = GLES20.glUniform3f(uniform, (cor shr 16 and 255) / 255f, (cor shr 8 and 255) / 255f, (cor and 255) / 255f)

    /** Desenha a linha de [tela] no instante [t] (s), num alvo de [w]×[h]. */
    fun draw(tela: LinhaNoAr, t: Double, w: Int, h: Int, alpha: Float) {
        val cor = tela.cor
        GLES20.glUseProgram(campo)
        rgb(uBase, cor.base)
        val manchas = Linha.manchas(cor, t)
        for (i in 0..1) {
            val m = manchas.getOrNull(i)
            GLES20.glUniform4f(uManchas[i], m?.x ?: 0f, m?.y ?: 0f, m?.rx ?: 1f, m?.ry ?: 1f)
            val c = m?.cor ?: 0
            GLES20.glUniform4f(uCores[i], (c shr 16 and 255) / 255f, (c shr 8 and 255) / 255f, (c and 255) / 255f, m?.forca ?: 0f)
        }
        GLES20.glUniform1f(uCampoAlpha, alpha)
        QuadProgram.QUAD_POS.position(0)
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 0, QuadProgram.QUAD_POS)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisableVertexAttribArray(aPos)

        GLES20.glUseProgram(pontos)
        GLES20.glUniform2f(uTela, w.toFloat(), h.toFloat())
        rgb(uCor, cor.ponto)
        GLES20.glUniform1f(uPontosAlpha, alpha)
        GLES20.glEnableVertexAttribArray(aPonto)
        GLES20.glVertexAttribPointer(aPonto, 4, GLES20.GL_FLOAT, false, 0, tela.em(t))
        GLES20.glDrawArrays(GLES20.GL_POINTS, 0, tela.linha.quantos)
        GLES20.glDisableVertexAttribArray(aPonto)
    }

    fun release() { GLES20.glDeleteProgram(campo); GLES20.glDeleteProgram(pontos) }
}

/** A linha de uma tela no ar, com o espaço dos círculos já reservado. */
class LinhaNoAr(val cor: CorLinha, val linha: Linha) {
    private val valores = FloatArray(linha.quantos * 4)
    private val buffer: FloatBuffer = ByteBuffer.allocateDirect(valores.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()

    fun em(t: Double): FloatBuffer {
        linha.pontos(t, valores)
        buffer.position(0); buffer.put(valores); buffer.position(0)
        return buffer
    }
}

/** Um alvo de desenho fora da tela (textura + framebuffer). */
class Fbo(val width: Int, val height: Int) {
    val tex: Int
    private val fb: Int

    init {
        val t = IntArray(1)
        GLES20.glGenTextures(1, t, 0)
        tex = t[0]
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, width, height, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
        texParams(GLES20.GL_TEXTURE_2D)
        val f = IntArray(1)
        GLES20.glGenFramebuffers(1, f, 0)
        fb = f[0]
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fb)
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, tex, 0)
        val status = GLES20.glCheckFramebufferStatus(GLES20.GL_FRAMEBUFFER)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, 0)
        check(status == GLES20.GL_FRAMEBUFFER_COMPLETE) { "FBO incompleto: 0x${Integer.toHexString(status)}" }
    }

    fun bind() {
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fb)
        GLES20.glViewport(0, 0, width, height)
    }

    fun release() {
        GLES20.glDeleteFramebuffers(1, intArrayOf(fb), 0)
        GLES20.glDeleteTextures(1, intArrayOf(tex), 0)
    }
}

fun texParams(target: Int) {
    GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
    GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
    GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
    GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
}

fun newExternalTexture(): Int {
    val t = IntArray(1)
    GLES20.glGenTextures(1, t, 0)
    GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, t[0])
    texParams(GLES11Ext.GL_TEXTURE_EXTERNAL_OES)
    GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, 0)
    return t[0]
}

/** Sobe um bitmap (alfa pré-multiplicado, como o Android guarda) para uma textura. */
fun bitmapTexture(b: Bitmap, reuse: Int = 0): Int {
    val tex = if (reuse != 0) reuse else IntArray(1).also { GLES20.glGenTextures(1, it, 0) }[0]
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
    texParams(GLES20.GL_TEXTURE_2D)
    GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0)
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, 0)
    return tex
}

fun deleteTexture(tex: Int) { if (tex != 0) GLES20.glDeleteTextures(1, intArrayOf(tex), 0) }

/**
 * As matrizes de textura. A saída é um quadrilátero com (u, v) de 0 a 1 e
 * v = 0 embaixo. O recorte mora no espaço do quadro (de pé, y para baixo);
 * o buffer da câmera está na orientação do sensor, que precisa girar
 * [rotation] graus no sentido horário para ficar de pé.
 */
object TexMath {
    /** Afim 2D (u, v) → (a·u + b·v + c, d·u + e·v + f), como matriz 4×4 em colunas. */
    fun affine(a: Float, b: Float, c: Float, d: Float, e: Float, f: Float): FloatArray = floatArrayOf(
        a, d, 0f, 0f,
        b, e, 0f, 0f,
        0f, 0f, 1f, 0f,
        c, f, 0f, 1f,
    )

    /** l × r, matrizes 4×4 em colunas (como o android.opengl.Matrix, mas testável fora do aparelho). */
    fun mul(l: FloatArray, r: FloatArray): FloatArray {
        val o = FloatArray(16)
        for (c in 0 until 4) for (row in 0 until 4) {
            var s = 0f
            for (k in 0 until 4) s += l[k * 4 + row] * r[c * 4 + k]
            o[c * 4 + row] = s
        }
        return o
    }

    /** Aplica a matriz a um ponto (s, t) e devolve o resultado. */
    fun apply(m: FloatArray, s: Float, t: Float): Pair<Float, Float> = (m[0] * s + m[4] * t + m[12]) to (m[1] * s + m[5] * t + m[13])

    /**
     * Saída (u, v) → coordenada de textura da câmera, antes da matriz do
     * SurfaceTexture. [readOrder]: a primeira linha lida por glReadPixels é
     * o topo da imagem (para mandar como JPEG).
     */
    fun cameraCrop(crop: Box, rotation: Int, readOrder: Boolean = false): FloatArray {
        // (u, v) → (X, Y) no quadro de pé, y para baixo
        val toFrame = if (readOrder) affine(crop.w, 0f, crop.x, 0f, crop.h, crop.y)
        else affine(crop.w, 0f, crop.x, 0f, -crop.h, crop.y + crop.h)
        // (X, Y) de pé → (bx, by) no buffer, y para baixo
        val toBuffer = when (((rotation % 360) + 360) % 360) {
            90 -> affine(0f, 1f, 0f, -1f, 0f, 1f)      // bx = Y, by = 1 − X
            180 -> affine(-1f, 0f, 1f, 0f, -1f, 1f)    // bx = 1 − X, by = 1 − Y
            270 -> affine(0f, -1f, 1f, 1f, 0f, 0f)     // bx = 1 − Y, by = X
            else -> QuadProgram.IDENTITY
        }
        // (bx, by) → (s, t) do GL, t para cima
        val toGl = affine(1f, 0f, 0f, 0f, -1f, 1f)
        return mul(toGl, mul(toBuffer, toFrame))
    }

    /** O mapeamento de uma textura 2D comum; [flip] inverte na vertical (para leitura). */
    fun plain(flip: Boolean): FloatArray = if (flip) affine(1f, 0f, 0f, 0f, -1f, 1f) else QuadProgram.IDENTITY

    /** Preenche a saída com uma imagem de proporção [srcAspect] sem distorcer (corta as sobras). */
    fun coverFit(srcAspect: Float, dstAspect: Float, flip: Boolean = false): FloatArray {
        val m = if (srcAspect > dstAspect) {
            val w = dstAspect / srcAspect
            affine(w, 0f, (1f - w) / 2f, 0f, 1f, 0f)
        } else {
            val h = srcAspect / dstAspect
            affine(1f, 0f, 0f, 0f, h, (1f - h) / 2f)
        }
        return if (flip) mul(m, plain(true)) else m
    }

    /** Posiciona o quadrilátero num retângulo em pixels (y para baixo) de um alvo [w]×[h]. */
    fun placeRect(x: Float, y: Float, rw: Float, rh: Float, w: Float, h: Float): FloatArray {
        val sx = rw / w; val sy = rh / h
        val cx = (x + rw / 2f) / w * 2f - 1f
        val cy = 1f - (y + rh / 2f) / h * 2f
        return affine(sx, 0f, cx, 0f, sy, cy)
    }

    /** Mostra a imagem inteira dentro do alvo, com tarjas (para a prévia na tela do celular). */
    fun letterbox(srcAspect: Float, dstAspect: Float): FloatArray =
        if (srcAspect > dstAspect) affine(1f, 0f, 0f, 0f, dstAspect / srcAspect, 0f)
        else affine(srcAspect / dstAspect, 0f, 0f, 0f, 1f, 0f)
}

/**
 * Uma curva de easing do CSS (cubic-bezier), para o render animar com as
 * mesmas curvas do kit de transmissão da marca.
 */
class Bezier(private val x1: Float, private val y1: Float, private val x2: Float, private val y2: Float) {
    private fun coord(t: Float, a: Float, b: Float): Float { val u = 1 - t; return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t }
    private fun slope(t: Float, a: Float, b: Float): Float { val u = 1 - t; return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b) }

    fun at(x: Float): Float {
        if (x <= 0f) return 0f
        if (x >= 1f) return 1f
        var t = x
        repeat(6) {
            val d = slope(t, x1, x2)
            if (kotlin.math.abs(d) < 1e-5f) return@repeat
            t -= (coord(t, x1, x2) - x) / d
        }
        // se o Newton escapou, cai para a bissecção
        if (t !in 0f..1f || kotlin.math.abs(coord(t, x1, x2) - x) > 1e-3f) {
            var lo = 0f; var hi = 1f
            repeat(30) { t = (lo + hi) / 2; if (coord(t, x1, x2) < x) lo = t else hi = t }
        }
        return coord(t, y1, y2)
    }

    companion object {
        /** --ease do kit: cubic-bezier(.16, 1, .3, 1) */
        val OUT = Bezier(0.16f, 1f, 0.3f, 1f)
        /** o "ease" padrão do CSS */
        val EASE = Bezier(0.25f, 0.1f, 0.25f, 1f)
        /** o "ease-in" do CSS */
        val IN = Bezier(0.42f, 0f, 1f, 1f)
    }
}
