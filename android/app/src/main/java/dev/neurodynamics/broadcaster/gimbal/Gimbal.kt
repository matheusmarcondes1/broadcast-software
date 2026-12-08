package dev.neurodynamics.broadcaster.gimbal

import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import dev.neurodynamics.broadcaster.core.GimbalState
import dev.neurodynamics.broadcaster.core.Move
import dev.neurodynamics.broadcaster.core.MoveStep
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * O gimbal para quem usa o Broadcaster: joystick, ir até a posição de uma
 * cena com um movimento suave e rodar os movimentos programados.
 *
 * O OM7 aceita giro em velocidade (o que o teste confirmou). A posição é
 * estimada somando o que mandamos girar a partir do centro calibrado; se
 * alguém mexer no gimbal com a mão, é só calibrar de novo.
 *
 * Velocidades em graus por segundo; o OM7 recebe décimos (300 = 30 °/s).
 */
class Gimbal(private val om7: Om7) {
    private val thread = HandlerThread("gimbal").apply { start() }
    private val handler = Handler(thread.looper)

    @Volatile var yaw = 0f
        private set
    @Volatile var pitch = 0f
        private set
    @Volatile var calibrated = false
        private set
    @Volatile var moving = false
        private set
    @Volatile var runningMove: String? = null
        private set
    var onChange: (() -> Unit)? = null
    /** chamado a cada passo de um movimento programado, com o zoom que ele pede */
    var onZoom: ((Float, Int) -> Unit)? = null

    private var joyYaw = 0f
    private var joyPitch = 0f
    private var joyAtMs = 0L
    /** o seguimento de pessoa: a velocidade pedida e a que está saindo (com aceleração limitada) */
    private var trackYaw = 0f
    private var trackPitch = 0f
    private var trackAtMs = 0L
    private var trackVy = 0f
    private var trackVp = 0f
    private var lastTickMs = 0L
    private var plan: Plan? = null
    private var moveToken = 0

    /** Um deslocamento suave: a velocidade sobe e desce como um cosseno (a integral dá o deslocamento exato). */
    private class Plan(val fromYaw: Float, val fromPitch: Float, val dYaw: Float, val dPitch: Float, val startMs: Long, val durMs: Long, val onDone: (() -> Unit)?) {
        /** a fração do caminho já andada no instante t (0..1): a integral do perfil de cosseno */
        fun done(t: Float) = t - sin(2f * PI.toFloat() * t) / (2f * PI.toFloat())
    }

    val ready: Boolean get() = om7.state.state == "pronto"

    fun state(): GimbalState {
        val s = om7.state
        return GimbalState(
            state = s.state, name = s.name, found = s.found, battery = s.battery,
            yaw = (yaw * 10).roundToInt() / 10f, pitch = (pitch * 10).roundToInt() / 10f,
            calibrated = calibrated, moving = moving, runningMove = runningMove, error = s.error,
        )
    }

    /** O centro de agora vira o zero (depois de centralizar o gimbal no próprio aparelho). */
    fun calibrate() = handler.post { stopAll(); yaw = 0f; pitch = 0f; calibrated = true; onChange?.invoke() }

    /** O joystick: x, y de −1 a 1. Para sozinho se os comandos pararem de chegar (o controle caiu). */
    fun joystick(x: Float, y: Float, maxDps: Float) = handler.post {
        cancelPlan()
        val dz = 0.08f
        fun curve(v: Float) = if (abs(v) < dz) 0f else (abs(v) - dz) / (1 - dz) * (abs(v) - dz) / (1 - dz) * (if (v < 0) -1 else 1)
        joyYaw = curve(x.coerceIn(-1f, 1f)) * maxDps
        joyPitch = curve(y.coerceIn(-1f, 1f)) * maxDps
        joyAtMs = SystemClock.elapsedRealtime()
        ensureTicking()
    }

    /**
     * O seguimento de pessoa pede velocidades, em graus por segundo. Cede a
     * vez ao joystick e às transições de cena, acelera e freia aos poucos e
     * para sozinho se os pedidos pararem de chegar.
     */
    fun track(yawDps: Float, pitchDps: Float) = handler.post {
        trackYaw = yawDps.coerceIn(-TRACK_MAX_DPS, TRACK_MAX_DPS)
        trackPitch = pitchDps.coerceIn(-TRACK_MAX_DPS, TRACK_MAX_DPS)
        trackAtMs = SystemClock.elapsedRealtime()
        ensureTicking()
    }

    /** Vai até a posição em [ms], com aceleração e freada suaves. */
    fun goTo(targetYaw: Float, targetPitch: Float, ms: Int, onDone: (() -> Unit)? = null) = handler.post {
        joyYaw = 0f; joyPitch = 0f
        val dy = targetYaw - yaw; val dp = targetPitch - pitch
        if (abs(dy) < 0.3f && abs(dp) < 0.3f) { onDone?.invoke(); return@post }
        // a velocidade de pico é 2× a média; respeita o limite do aparelho
        val minMs = (max(abs(dy), abs(dp)) * 2f / MAX_DPS * 1000f).toLong()
        plan = Plan(yaw, pitch, dy, dp, SystemClock.elapsedRealtime(), max(ms.toLong(), max(minMs, 300L)), onDone)
        ensureTicking()
    }

    /** Roda um movimento programado (e o zoom de cada passo, pelo [onZoom]). */
    fun run(move: Move) = handler.post {
        stopAll()
        val token = ++moveToken
        runningMove = move.id
        onChange?.invoke()
        fun step(i: Int) {
            if (token != moveToken) return
            val steps = move.steps
            if (i >= steps.size) {
                if (move.loop && steps.isNotEmpty()) step(0) else { runningMove = null; onChange?.invoke() }
                return
            }
            val s: MoveStep = steps[i]
            onZoom?.invoke(s.zoom, s.ms)
            goTo(s.yaw, s.pitch, s.ms) { handler.postDelayed({ step(i + 1) }, s.holdMs.toLong().coerceAtLeast(0)) }
        }
        step(0)
    }

    fun stopAll() = handler.post {
        moveToken++
        runningMove = null
        cancelPlan()
        joyYaw = 0f; joyPitch = 0f
        trackYaw = 0f; trackPitch = 0f; trackVy = 0f; trackVp = 0f; trackAtMs = 0L
        if (ready) om7.speed(0, 0, 1)
        moving = false
        onChange?.invoke()
    }

    private fun cancelPlan() { plan = null }

    private var ticking = false
    private fun ensureTicking() {
        if (ticking) return
        ticking = true
        lastTickMs = SystemClock.elapsedRealtime()
        handler.post(tick)
    }

    private val tick = object : Runnable {
        override fun run() {
            val now = SystemClock.elapsedRealtime()
            val dt = (now - lastTickMs).coerceIn(0L, 400L) / 1000f
            lastTickMs = now
            var vy = 0f; var vp = 0f
            val p = plan
            if (p != null) {
                val t = (now - p.startMs).toFloat() / p.durMs
                if (t >= 1f) {
                    // fecha a conta: a estimativa fica exatamente no alvo
                    plan = null
                    yaw = p.fromYaw + p.dYaw; pitch = p.fromPitch + p.dPitch
                    p.onDone?.let { handler.post(it) }
                } else {
                    val shape = (1f - cos(2f * PI.toFloat() * t)) // média 1
                    vy = p.dYaw / (p.durMs / 1000f) * shape
                    vp = p.dPitch / (p.durMs / 1000f) * shape
                    yaw = p.fromYaw + p.dYaw * p.done(t); pitch = p.fromPitch + p.dPitch * p.done(t)
                }
            } else if (now - joyAtMs < JOY_TIMEOUT_MS) {
                vy = joyYaw; vp = joyPitch
            }
            // o seguimento só anda quando nada mais está mexendo o gimbal
            val tracking = p == null && now - joyAtMs >= JOY_TIMEOUT_MS && now - trackAtMs < TRACK_TIMEOUT_MS
            val wantVy = if (tracking) trackYaw else 0f
            val wantVp = if (tracking) trackPitch else 0f
            val dv = TRACK_ACCEL * dt
            trackVy += (wantVy - trackVy).coerceIn(-dv, dv)
            trackVp += (wantVp - trackVp).coerceIn(-dv, dv)
            if (!tracking && (p != null || now - joyAtMs < JOY_TIMEOUT_MS)) { trackVy = 0f; trackVp = 0f }
            if (p == null && now - joyAtMs >= JOY_TIMEOUT_MS) { vy = trackVy; vp = trackVp }
            val wasMoving = moving
            moving = abs(vy) > 0.05f || abs(vp) > 0.05f
            if (ready && (moving || wasMoving)) {
                om7.speed((vy * 10).roundToInt(), (vp * 10).roundToInt(), if (moving) 3 else 1)
            }
            // no joystick, a estimativa soma o que foi pedido (o comando dura mais que o passo; o seguinte o substitui)
            if (p == null) {
                yaw = (yaw + vy * dt).coerceIn(-YAW_RANGE, YAW_RANGE)
                pitch = (pitch + vp * dt).coerceIn(-PITCH_RANGE, PITCH_RANGE)
            }
            if (moving || wasMoving) onChange?.invoke()
            if (moving || plan != null || now - joyAtMs < JOY_TIMEOUT_MS || now - trackAtMs < TRACK_TIMEOUT_MS) handler.postDelayed(this, TICK_MS)
            else { ticking = false; moving = false; onChange?.invoke() }
        }
    }

    fun release() { stopAll(); thread.quitSafely() }

    companion object {
        const val MAX_DPS = 90f
        const val TICK_MS = 100L
        const val JOY_TIMEOUT_MS = 450L
        const val TRACK_TIMEOUT_MS = 700L
        const val TRACK_MAX_DPS = 30f
        /** graus por segundo, por segundo */
        const val TRACK_ACCEL = 60f
        const val YAW_RANGE = 170f
        const val PITCH_RANGE = 90f
    }
}
