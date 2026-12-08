package dev.neurodynamics.broadcaster.ptz

import dev.neurodynamics.broadcaster.vision.Person
import kotlinx.serialization.Serializable
import kotlin.math.hypot

/** Os tipos de cena. */
@Serializable
enum class SceneKind(val label: String) {
    /** Um enquadramento salvo. */
    fixa("Fixa"),
    /** Segue a pessoa escolhida, no plano da cena. */
    pessoa("Rastrear pessoa"),
    /** A pessoa e a área da tela no mesmo quadro. */
    pessoa_tela("Pessoa e tela"),
    /** Só a área da tela. */
    tela("Tela"),
    /** Todos que aparecem. */
    grupo("Grupo"),
}

@Serializable
data class Scene(
    val id: String,
    val name: String,
    val kind: SceneKind,
    val view: View = View(),
    val framing: Framing = Framing.busto,
    val transitionMs: Int = 1200,
)

/** As cenas do caso palestrante + tela, prontas no primeiro uso. */
fun defaultScenes(): List<Scene> = listOf(
    Scene("palestrante", "Palestrante", SceneKind.pessoa, framing = Framing.busto, transitionMs = 1200),
    Scene("ambos", "Palestrante e tela", SceneKind.pessoa_tela, framing = Framing.cintura, transitionMs = 1500),
    Scene("tela", "Tela", SceneKind.tela, transitionMs = 1200),
    Scene("geral", "Plano geral", SceneKind.fixa, view = View(0.5f, 0.5f, 1f), transitionMs = 1500),
)

/** A área da tela projetada, de partida: a metade direita do quadro. */
val DEFAULT_BOARD = Box(0.52f, 0.12f, 0.44f, 0.62f)

/** As regras do diretor automático. */
@Serializable
data class AutoDirector(
    val enabled: Boolean = false,
    val mainScene: String = "palestrante",
    val nearScene: String = "ambos",
    val emptyScene: String = "tela",
    val slideScene: String = "tela",
    val nearBoard: Boolean = true,
    val whenEmpty: Boolean = true,
    val onSlideChange: Boolean = false,
    val slideHoldSec: Float = 5f,
)

/** O que o diretor mostra ao controle. */
@Serializable
data class DirectorStatus(
    val activeScene: String,
    val manual: Boolean,
    val transitioning: Boolean,
    val targetId: Int?,
    val targetPinned: Boolean,
    val targetLost: Boolean,
    val auto: Boolean,
    val autoReason: String?,
)

/**
 * O diretor: decide o enquadramento de cada quadro. Recebe as pessoas da
 * visão (≈10 vezes por segundo) e devolve a vista a cada quadro de vídeo
 * (30 vezes por segundo), com as transições entre cenas e a mola do rastreio.
 * Também aplica as regras do diretor automático. Tudo sob um único lock.
 */
class Director(geometry: Geometry) {
    var geometry: Geometry = geometry
        @Synchronized set(value) { field = value; follower.snap(value.clamp(follower.pos)) }

    @Volatile var scenes: List<Scene> = defaultScenes()
    @Volatile var board: Box = DEFAULT_BOARD
    @Volatile var auto: AutoDirector = AutoDirector()
    @Volatile var leadRoom: Boolean = true
    /** Quanto tempo segurar o quadro quando a pessoa some, antes de procurar outra. */
    @Volatile var holdMs: Long = 2000

    /** Avisos para quem está de fora (o motor repassa ao controle). */
    var onSceneChanged: ((scene: Scene, auto: Boolean, reason: String?) -> Unit)? = null

    private val follower = Follower()
    private var transition: Transition? = null
    private var lastFrameNs = 0L
    private var manual: View? = null

    var activeId: String = scenes.first().id
        private set
    private var people: List<Person> = emptyList()
    private var targetId: Int? = null
    private var targetPinned = false
    private var targetBox: Box? = null
    private var targetLostAtMs: Long? = null
    private var desired: View = View()

    // relógios do diretor automático
    private var nearSinceMs: Long? = null
    private var farSinceMs: Long? = null
    private var emptySinceMs: Long? = null
    private var presentSinceMs: Long? = null
    private var slideUntilMs = 0L
    private var lastSlideMs = 0L
    private var autoReason: String? = null

    val scene: Scene get() = scenes.firstOrNull { it.id == activeId } ?: scenes.first()

    @Synchronized fun setSmoothness(s: Float) = follower.setSmoothness(s)

    @Synchronized
    fun status(): DirectorStatus = DirectorStatus(
        activeScene = activeId,
        manual = manual != null,
        transitioning = transition != null,
        targetId = targetId,
        targetPinned = targetPinned,
        targetLost = targetLostAtMs != null,
        auto = auto.enabled,
        autoReason = if (auto.enabled) autoReason else null,
    )

    @Synchronized fun currentView(): View = follower.pos
    @Synchronized fun people(): List<Person> = people

    /* ---------------- comandos ---------------- */

    /** Vai para uma cena. [byUser]: escolha manual, que desliga o diretor automático. */
    @Synchronized
    fun go(id: String, nowNs: Long, transitionMs: Int? = null, byUser: Boolean = true): Boolean {
        val s = scenes.firstOrNull { it.id == id } ?: return false
        if (byUser && auto.enabled) auto = auto.copy(enabled = false)
        manual = null
        val from = follower.pos
        activeId = s.id
        desired = desiredFor(s)
        val ms = transitionMs ?: s.transitionMs
        transition = if (ms > 0) Transition(from, nowNs, ms) else null
        if (ms <= 0) follower.snap(desired)
        onSceneChanged?.invoke(s, !byUser, if (!byUser) autoReason else null)
        return true
    }

    /** Enquadramento manual vindo do controle (arrastar, pinçar, joystick). */
    @Synchronized
    fun setManual(v: View, immediate: Boolean = false) {
        val c = geometry.clamp(v)
        manual = c
        transition = null
        if (immediate) follower.snap(c) else follower.propose(c, geometry, force = true)
    }

    /** Empurra o enquadramento: [dx], [dy] em frações do recorte, [dz] em dobros de zoom. */
    @Synchronized
    fun nudge(dx: Float, dy: Float, dz: Float) {
        val base = manual ?: follower.pos
        val crop = geometry.crop(base)
        val z = base.zoom * Math.pow(2.0, dz.toDouble()).toFloat()
        setManual(View(base.cx + dx * crop.w, base.cy + dy * crop.h, z))
    }

    @Synchronized
    fun setTarget(id: Int?) {
        targetId = id
        targetPinned = id != null
        targetLostAtMs = null
        targetBox = people.firstOrNull { it.id == id }?.box ?: targetBox
        if (manual != null && id != null) manual = null
    }

    /** Passa a seguir a próxima pessoa visível (da esquerda para a direita). */
    @Synchronized
    fun nextTarget() {
        val vis = people.filter { it.visible }.sortedBy { it.box.cx }
        if (vis.isEmpty()) return
        val i = vis.indexOfFirst { it.id == targetId }
        setTarget(vis[(i + 1) % vis.size].id)
    }

    /** O slide mudou na área da tela (vem da visão). */
    @Synchronized
    fun onSlideChange(nowMs: Long) {
        if (!auto.enabled || !auto.onSlideChange) return
        if (nowMs - lastSlideMs < 8000) return
        lastSlideMs = nowMs
        slideUntilMs = nowMs + (auto.slideHoldSec * 1000).toLong()
    }

    /* ---------------- visão ---------------- */

    @Synchronized
    fun onPeople(list: List<Person>, nowMs: Long, nowNs: Long) {
        people = list
        updateTarget(nowMs)
        if (auto.enabled) runAuto(nowMs, nowNs)
        if (manual == null) {
            desired = desiredFor(scene)
            if (transition == null) follower.propose(desired, geometry, force = !isTracking(scene))
        }
    }

    private fun isTracking(s: Scene) = s.kind == SceneKind.pessoa || s.kind == SceneKind.pessoa_tela || s.kind == SceneKind.grupo

    private fun updateTarget(nowMs: Long) {
        val visible = people.filter { it.visible }
        val cur = people.firstOrNull { it.id == targetId }
        if (cur != null) {
            targetBox = cur.box
            targetLostAtMs = if (cur.visible) null else (targetLostAtMs ?: nowMs)
            if (cur.visible) return
        } else if (targetId != null && targetLostAtMs == null) {
            targetLostAtMs = nowMs
        }
        val lostFor = targetLostAtMs?.let { nowMs - it }
        val canSwitch = targetId == null || (lostFor != null && lostFor > holdMs)
        if (canSwitch && visible.isNotEmpty()) {
            val last = targetBox
            val pick = if (last != null) {
                visible.minBy { hypot(it.box.cx - last.cx, it.box.cy - last.cy) - it.box.area }
            } else {
                visible.maxBy { it.box.area * it.score }
            }
            targetId = pick.id
            targetBox = pick.box
            targetLostAtMs = null
            targetPinned = false
        }
    }

    private fun desiredFor(s: Scene): View {
        val g = geometry
        val target = targetBox
        val lead = if (leadRoom) (people.firstOrNull { it.id == targetId }?.vx ?: 0f).times(0.25f).coerceIn(-0.12f, 0.12f) else 0f
        return when (s.kind) {
            SceneKind.fixa -> g.clamp(s.view)
            SceneKind.tela -> g.fit(board, 0.02f)
            SceneKind.pessoa -> target?.let { Frame.person(it, s.framing, g, lead) } ?: desired
            SceneKind.pessoa_tela -> target?.let { Frame.personAndRegion(it, board, s.framing, g) } ?: g.fit(board, 0.02f)
            SceneKind.grupo -> Frame.group(people.filter { it.visible }.map { it.box }, g) ?: desired
        }
    }

    private fun runAuto(nowMs: Long, nowNs: Long) {
        val a = auto
        val vis = people.filter { it.visible }
        val t = vis.firstOrNull { it.id == targetId } ?: vis.maxByOrNull { it.box.area }
        val near = t != null && t.box.expand(0.12f).intersection(board) > 0.15f * t.box.area
        val empty = vis.isEmpty()
        if (empty) { emptySinceMs = emptySinceMs ?: nowMs; presentSinceMs = null } else { presentSinceMs = presentSinceMs ?: nowMs; emptySinceMs = null }
        if (near) { nearSinceMs = nearSinceMs ?: nowMs; farSinceMs = null } else { farSinceMs = farSinceMs ?: nowMs; nearSinceMs = null }

        val since = { s: Long? -> if (s == null) 0L else nowMs - s }
        val (want, why) = when {
            a.onSlideChange && nowMs < slideUntilMs -> a.slideScene to "o slide mudou"
            a.whenEmpty && since(emptySinceMs) >= 4000 -> a.emptyScene to "ninguém à vista"
            a.nearBoard && !empty && since(nearSinceMs) >= 800 -> a.nearScene to "palestrante perto da tela"
            !empty && since(presentSinceMs) >= 1000 && (!a.nearBoard || since(farSinceMs) >= 2500) -> a.mainScene to "palestrante"
            else -> null to null
        }
        if (want != null && want != activeId && scenes.any { it.id == want }) {
            autoReason = why
            go(want, nowNs, byUser = false)
        }
    }

    /* ---------------- quadro a quadro ---------------- */

    /** O enquadramento deste quadro de vídeo. */
    @Synchronized
    fun frame(nowNs: Long): View {
        val dt = if (lastFrameNs == 0L) 0f else (nowNs - lastFrameNs) / 1e9f
        lastFrameNs = nowNs
        val tr = transition
        if (tr != null) {
            val target = if (manual != null) manual!! else desiredFor(scene).also { desired = it }
            val v = geometry.clamp(tr.at(nowNs, target))
            if (tr.done(nowNs)) { transition = null; follower.snap(target) } else follower.snap(v)
            return v
        }
        return follower.step(dt, geometry)
    }

    /** Troca as cenas (edição pelo controle) mantendo a ativa, se ela ainda existir. */
    @Synchronized
    fun replaceScenes(list: List<Scene>) {
        if (list.isEmpty()) return
        scenes = list
        if (list.none { it.id == activeId }) activeId = list.first().id
        if (manual == null) { desired = desiredFor(scene); follower.propose(desired, geometry, force = true) }
    }

    /** Recalcula o alvo depois de mudar a área da tela ou o plano. */
    @Synchronized
    fun refresh() {
        if (manual == null && transition == null) { desired = desiredFor(scene); follower.propose(desired, geometry, force = true) }
    }
}
