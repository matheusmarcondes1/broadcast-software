package dev.neurodynamics.broadcaster.remote

import dev.neurodynamics.broadcaster.core.AudioSettings
import dev.neurodynamics.broadcaster.core.CoverSettings
import dev.neurodynamics.broadcaster.core.CustomCover
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.GimbalSettings
import dev.neurodynamics.broadcaster.core.LowerThird
import dev.neurodynamics.broadcaster.core.LowerThirdStyle
import dev.neurodynamics.broadcaster.core.MicSettings
import dev.neurodynamics.broadcaster.core.Move
import dev.neurodynamics.broadcaster.core.RecordSettings
import dev.neurodynamics.broadcaster.core.Scene
import dev.neurodynamics.broadcaster.core.StreamSettings
import dev.neurodynamics.broadcaster.core.VideoSettings
import dev.neurodynamics.broadcaster.core.json
import dev.neurodynamics.broadcaster.audio.LarkProfile
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Os comandos do controle e do estúdio (protocolo 2), em JSON:
 * {"c": "scene.go", "id": "geral"}. Os mesmos pelo WebSocket e por
 * POST /api/cmd. Devolve o motivo, se recusar. Os de pessoas (expulsar)
 * ficam no servidor, que sabe quem está conectado.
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
            // cenas, gimbal e zoom
            "scene.go" -> e.goScene(m.str("id") ?: return "falta id")
            "scene.save" -> e.saveScene(m.str("id"), m.str("name"))
            "scenes.set" -> e.setScenes(m.obj("scenes", ListSerializer(Scene.serializer())) ?: return "falta scenes")
            "moves.set" -> e.setMoves(m.obj("moves", ListSerializer(Move.serializer())) ?: return "falta moves")
            "move.run" -> e.runMove(m.str("id") ?: return "falta id")
            "move.stop" -> e.stopMove()
            "gimbal.joy" -> e.joystick(m.f("x") ?: 0f, m.f("y") ?: 0f)
            "gimbal.calibrate" -> e.calibrateGimbal()
            "gimbal.scan" -> e.gimbalScan()
            "gimbal.connect" -> e.om7.connect(m.str("name") ?: return "falta name")
            "gimbal.disconnect" -> e.om7.disconnect()
            "gimbal.settings" -> e.setGimbalSettings(m.obj("gimbal", GimbalSettings.serializer()) ?: return "falta gimbal")
            "zoom.rate" -> e.zoomRate(m.f("r") ?: 0f)
            "zoom.set" -> e.setZoom(m.f("zoom") ?: return "falta zoom", m.i("ms") ?: 400)
            // telas por cima
            "cover.show" -> e.showCover(m.str("kind") ?: return "falta kind", m.b("sting") ?: false)
            "cover.hide" -> e.showCover(null, m.b("sting") ?: false)
            "covers.set" -> e.setCovers(m.obj("covers", CoverSettings.serializer()) ?: return "falta covers")
            "cover.save" -> {
                val x = m.obj("cover", CustomCover.serializer()) ?: return "falta cover"
                if (!x.id.startsWith("mix-")) return "o id de uma combinação começa com mix-"
                e.saveCustomCover(x)
            }
            "cover.remove" -> e.removeCustomCover(m.str("id") ?: return "falta id")
            "background.remove" -> e.removeBackground(m.str("id") ?: return "falta id")
            "sting.play" -> e.playSting()
            "lt.show" -> e.showLowerThird(LowerThird(m.str("name") ?: return "falta name", m.str("role") ?: ""))
            "lt.hide" -> e.showLowerThird(null)
            "lts.set" -> e.setLowerThirds(m.obj("list", ListSerializer(LowerThird.serializer())) ?: return "falta list")
            "lt.style" -> e.setLowerThirdStyle(m.obj("style", LowerThirdStyle.serializer()) ?: return "falta style")
            "logo.bug" -> e.setLogoBug(m.b("on") ?: false)
            // gravação, foto e transmissão
            "rec.start" -> e.startRecording()
            "rec.stop" -> e.stopRecording()
            "photo" -> e.takePhoto()
            "live.start" -> e.startLive()
            "live.stop" -> e.stopLive()
            // áudio
            "mic.set" -> e.setMic(m.str("id") ?: return "falta id", m.obj("mic", MicSettings.serializer()) ?: return "falta mic")
            "audio.set" -> e.setAudio(m.obj("audio", AudioSettings.serializer()) ?: return "falta audio")
            "audio.mute" -> { val a = e.settings.audio; e.setAudio(a.copy(masterMuted = m.b("on") ?: !a.masterMuted)) }
            "lark.profile" -> { val p = m.obj("profile", LarkProfile.serializer()) ?: return "falta profile"; e.setAudio(e.settings.audio.copy(lark = p)) }
            "lark.identify" -> e.lark.identify(m.b("on") ?: true)
            "lark.refresh" -> e.lark.refresh()
            // ajustes
            "video.set" -> e.setVideo(m.obj("video", VideoSettings.serializer()) ?: return "falta video")
            "stream.set" -> e.setStream(m.obj("stream", StreamSettings.serializer()) ?: return "falta stream")
            "stream.clearKey" -> e.clearStreamKey()
            "record.set" -> e.setRecord(m.obj("record", RecordSettings.serializer()) ?: return "falta record")
            "device.name" -> e.setDeviceName(m.str("name") ?: return "falta name")
            else -> return "comando desconhecido: $c"
        }
        e.markDirty()
        return null
    }
}
