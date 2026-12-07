package dev.neurodynamics.broadcaster.remote

import dev.neurodynamics.broadcaster.core.AudioSettings
import dev.neurodynamics.broadcaster.core.CoverSettings
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.LowerThird
import dev.neurodynamics.broadcaster.core.RecordSettings
import dev.neurodynamics.broadcaster.core.StreamSettings
import dev.neurodynamics.broadcaster.core.VideoSettings
import dev.neurodynamics.broadcaster.core.json
import dev.neurodynamics.broadcaster.audio.LarkProfile
import dev.neurodynamics.broadcaster.ptz.AutoDirector
import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.Scene
import dev.neurodynamics.broadcaster.ptz.View
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive

/**
 * Os comandos do controle remoto (e do desktop), em JSON: {"c": "scene.go", "id": "tela"}.
 * Os mesmos pelo WebSocket e por POST /api/cmd. Devolve o motivo, se recusar.
 */
object Commands {
    private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull
    private fun JsonObject.f(k: String) = (this[k] as? JsonPrimitive)?.floatOrNull
    private fun JsonObject.i(k: String) = (this[k] as? JsonPrimitive)?.intOrNull
    private fun JsonObject.b(k: String) = (this[k] as? JsonPrimitive)?.booleanOrNull
    private fun <T> JsonObject.obj(k: String, s: KSerializer<T>): T? = this[k]?.let { json.decodeFromJsonElement(s, it) }

    fun run(e: Engine, m: JsonObject): String? {
        val c = m.str("c") ?: return "comando sem nome"
        when (c) {
            // cenas e enquadramento
            "scene.go" -> e.goScene(m.str("id") ?: return "falta id", m.i("ms"))
            "scene.save" -> e.saveScene(m.str("id"), m.str("name"))
            "scenes.set" -> e.setScenes(m.obj("scenes", ListSerializer(Scene.serializer())) ?: return "falta scenes")
            "ptz.nudge" -> e.nudge(m.f("dx") ?: 0f, m.f("dy") ?: 0f, m.f("dz") ?: 0f)
            "ptz.set" -> e.setView(View(m.f("cx") ?: 0.5f, m.f("cy") ?: 0.5f, m.f("zoom") ?: 1f), m.b("immediate") ?: false)
            "ptz.release" -> e.goScene(e.director.activeId)
            "track.target" -> e.setTarget(m.i("id"))
            "track.next" -> e.nextTarget()
            "board.set" -> e.setBoard(m.obj("box", Box.serializer()) ?: return "falta box")
            "auto.set" -> e.setAuto(m.obj("auto", AutoDirector.serializer()) ?: return "falta auto")
            // telas por cima
            "cover.show" -> e.showCover(m.str("kind") ?: return "falta kind", m.b("sting") ?: false)
            "cover.hide" -> e.showCover(null, m.b("sting") ?: false)
            "sting.play" -> e.playSting()
            "lt.show" -> e.showLowerThird(LowerThird(m.str("name") ?: return "falta name", m.str("role") ?: ""))
            "lt.hide" -> e.showLowerThird(null)
            "lts.set" -> e.setLowerThirds(m.obj("list", ListSerializer(LowerThird.serializer())) ?: return "falta list")
            "logo.bug" -> e.setLogoBug(m.b("on") ?: false)
            // gravação e transmissão
            "rec.start" -> e.startRecording(m.str("take"))
            "rec.take" -> e.recordTake()
            "rec.stop" -> e.stopRecording()
            "live.start" -> e.startLive()
            "live.stop" -> e.stopLive()
            // ajustes
            "video.set" -> e.setVideo(m.obj("video", VideoSettings.serializer()) ?: return "falta video")
            "stream.set" -> e.setStream(m.obj("stream", StreamSettings.serializer()) ?: return "falta stream")
            "record.set" -> e.setRecord(m.obj("record", RecordSettings.serializer()) ?: return "falta record")
            "audio.set" -> e.setAudio(m.obj("audio", AudioSettings.serializer()) ?: return "falta audio")
            "covers.set" -> e.setCovers(m.obj("covers", CoverSettings.serializer()) ?: return "falta covers")
            "device.name" -> e.setDeviceName(m.str("name") ?: return "falta name")
            // áudio
            "audio.test" -> e.audioTest()
            "audio.mute" -> { val a = e.settings.audio; e.setAudio(a.copy(masterMuted = m.b("on") ?: !a.masterMuted)) }
            "audio.wizard.start" -> e.wizardStart()
            "audio.wizard.finish" -> e.wizardFinish()
            "lark.profile" -> { val p = m.obj("profile", LarkProfile.serializer()) ?: return "falta profile"; e.setAudio(e.settings.audio.copy(lark = p)) }
            "lark.identify" -> e.lark.identify(m.b("on") ?: true)
            "lark.refresh" -> e.lark.refresh()
            // pastas e Studio
            "pasta.select" -> e.selectPasta(m.str("caminho"))
            "pasta.create" -> e.createPasta(
                m.str("tipo") ?: "evento", m.str("nome") ?: return "falta nome", m.str("data"), m.str("local") ?: "",
                m.b("pessoas") ?: true, m["retratados"]?.let { json.decodeFromJsonElement(ListSerializer(String.serializer()), it) } ?: emptyList(),
            )
            "studio.pub" -> e.selectPub(m.str("id"))
            "studio.take" -> e.selectTake(m.i("index") ?: 0)
            "studio.send" -> e.sendToStudio(m.str("caminho") ?: return "falta caminho",
                m["nomes"]?.let { json.decodeFromJsonElement(ListSerializer(String.serializer()), it) } ?: return "falta nomes")
            // OM7 (laboratório)
            "om7.scan" -> e.om7.scan()
            "om7.connect" -> e.om7.connect(m.str("name") ?: return "falta name")
            "om7.disconnect" -> e.om7.disconnect()
            "om7.neutral" -> e.om7.neutral(m.b("ack") ?: true)
            "om7.motion" -> e.om7.motionTest(m.i("speed") ?: 300, m.i("tenths") ?: 3)
            "om7.speed" -> e.om7.speed(m.i("yaw") ?: 0, m.i("pitch") ?: 0, m.i("tenths") ?: 3)
            "om7.stop" -> e.om7.stopMotion()
            else -> return "comando desconhecido: $c"
        }
        e.markDirty()
        return null
    }

    @Suppress("unused")
    private fun JsonElement.asString() = jsonPrimitive.content
}
