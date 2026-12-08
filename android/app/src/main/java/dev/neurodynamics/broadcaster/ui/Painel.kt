package dev.neurodynamics.broadcaster.ui

import android.view.SurfaceHolder
import android.view.SurfaceView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.NightsStay
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Snackbar
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.EngineState
import dev.neurodynamics.broadcaster.remote.RemoteServer
import kotlinx.coroutines.delay

/** A prévia do programa na tela do celular. */
@Composable
fun Preview(engine: Engine, modifier: Modifier = Modifier) {
    AndroidView(factory = { ctx ->
        SurfaceView(ctx).apply {
            holder.addCallback(object : SurfaceHolder.Callback {
                override fun surfaceCreated(h: SurfaceHolder) {}
                override fun surfaceChanged(h: SurfaceHolder, f: Int, w: Int, hh: Int) { if (engine.started) engine.setPreviewSurface(h.surface, w, hh) }
                override fun surfaceDestroyed(h: SurfaceHolder) { if (engine.started) engine.setPreviewSurface(null, 0, 0) }
            })
        }
    }, modifier = modifier)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Painel(engine: Engine, go: (Tela) -> Unit) {
    val st by engine.state.collectAsStateCompat()
    val levels by engine.levels.collectAsStateCompat()
    var toast by remember { mutableStateOf<Pair<String, String>?>(null) }
    LaunchedEffect(Unit) { engine.toasts.collect { toast = it } }
    LaunchedEffect(toast) { if (toast != null) { delay(3500); toast = null } }
    val s = st
    Row(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        // prévia + barra de estado
        Column(Modifier.weight(1f).fillMaxHeight().padding(12.dp)) {
            Box(Modifier.weight(1f).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color.Black)) {
                Preview(engine, Modifier.fillMaxSize())
                if (s != null) Badges(s, Modifier.align(Alignment.TopStart).padding(10.dp))
                toast?.let { (t, k) ->
                    Snackbar(Modifier.align(Alignment.BottomCenter).padding(10.dp), containerColor = if (k == "erro") Nd.Rec else Nd.CortexDark) { Text(t) }
                }
            }
            Spacer(Modifier.height(8.dp))
            if (s != null) StatusBar(s, levels.outRms)
        }
        // controles
        Column(Modifier.width(360.dp).fillMaxHeight().background(MaterialTheme.colorScheme.surface).padding(14.dp).verticalScroll(rememberScrollState())) {
            if (s == null) { Text("Ligando…"); return@Column }
            Conexao(engine, s)
            SectionLabel("Cenas")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                s.settings.scenes.forEach { sc -> Chip(sc.name, on = s.director.activeScene == sc.id && !s.director.manual) { engine.goScene(sc.id) } }
                Chip("+ Posição") { engine.saveScene(null, null) }
            }
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip(if (s.settings.auto.enabled) "Automático ligado" else "Automático", on = s.settings.auto.enabled) {
                    engine.setAuto(s.settings.auto.copy(enabled = !s.settings.auto.enabled))
                }
                Chip("Próxima pessoa") { engine.nextTarget() }
            }
            s.director.autoReason?.let { Text("Automático: $it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp)) }

            SectionLabel("Telas")
            val covers = listOf("wallpaper" to "Papel de parede", "voltamos" to "Voltamos já", "comeca" to "Começa já", "intervalo" to "Intervalo", "encerramento" to "Encerramento", "logo" to "Logo passando", "preto" to "Preto")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip("Câmera", on = s.cover == null) { engine.showCover(null) }
                covers.forEach { (k, n) -> Chip(n, on = s.cover?.kind == k) { engine.showCover(k) } }
                Chip("Vinheta", on = s.stingPlaying) { engine.playSting() }
                Chip("Logo no canto", on = s.logoBug) { engine.setLogoBug(!s.logoBug) }
            }
            if (s.settings.lowerThirds.isNotEmpty()) {
                SectionLabel("Tarjas de nome")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    s.settings.lowerThirds.forEach { lt -> Chip(lt.name, on = s.lowerThird?.name == lt.name) { engine.showLowerThird(if (s.lowerThird?.name == lt.name) null else lt) } }
                }
            }

            SectionLabel("Gravar e transmitir")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Chip(if (s.record.active) "Parar ${tempo(s.record.seconds)}" else "Gravar", on = s.record.active, color = Nd.Rec) {
                    if (s.record.active) engine.stopRecording() else engine.startRecording()
                }
                Chip(when (s.live.state) { "ao_vivo" -> "YouTube ${tempo(s.live.seconds)}"; "parado" -> "YouTube"; else -> "YouTube: ${s.live.state}" },
                    on = s.live.state != "parado", color = Nd.Live, enabled = s.live.hasKey || s.live.state != "parado") {
                    if (s.live.state == "parado") engine.startLive() else engine.stopLive()
                }
                IconButton(onClick = { engine.setAudio(s.settings.audio.copy(masterMuted = !s.settings.audio.masterMuted)) }) {
                    Icon(if (s.settings.audio.masterMuted) Icons.Filled.MicOff else Icons.Filled.Mic, "Mudo", tint = if (s.settings.audio.masterMuted) Nd.Rec else MaterialTheme.colorScheme.onSurface)
                }
            }
            s.studio.pub?.let { p ->
                SectionLabel("Studio: ${p.codigo}")
                Text(p.titulo, style = MaterialTheme.typography.titleSmall)
                p.takes.getOrNull(s.studio.take)?.let { t ->
                    Text("Take ${s.studio.take + 1} de ${p.takes.size}: ${t.titulo}", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp))
                    if (t.fala.isNotBlank()) Text(t.fala, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Chip("‹") { engine.selectTake(s.studio.take - 1) }
                        Chip(if (s.record.active) "Parar take" else "Gravar take", on = s.record.active, color = Nd.Rec) { if (s.record.active) engine.stopRecording() else engine.recordTake() }
                        Chip("›") { engine.selectTake(s.studio.take + 1) }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                IconButton(onClick = { go(Tela.termo) }) { Icon(Icons.Filled.Draw, "Termo de imagem") }
                IconButton(onClick = { go(Tela.pastas) }) { Icon(Icons.Filled.Folder, "Pastas") }
                IconButton(onClick = { go(Tela.ajustes) }) { Icon(Icons.Filled.Settings, "Ajustes") }
                IconButton(onClick = { go(Tela.preta) }) { Icon(Icons.Filled.NightsStay, "Tela preta") }
            }
        }
    }
}

@Composable
private fun Badges(s: EngineState, modifier: Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (s.record.active) Pill("● REC ${tempo(s.record.seconds)}", Nd.Rec)
        if (s.live.state == "ao_vivo") Pill("AO VIVO ${tempo(s.live.seconds)}", Nd.Live)
        if (s.cover != null) Pill("TELA: ${s.cover.kind}", Nd.Cortex)
        if (s.settings.audio.masterMuted || s.settings.audio.muted.any { it }) Pill("MUDO", Nd.Warn)
        s.camera.error?.let { Pill(it, Nd.Rec) }
    }
}

@Composable
private fun Pill(text: String, color: Color) {
    Text(text, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold, color = Color.White,
        modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(color).padding(horizontal = 8.dp, vertical = 4.dp))
}

@Composable
private fun StatusBar(s: EngineState, out: List<Float>) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Meter(out.getOrElse(0) { 0f }); Meter(out.getOrElse(1) { 0f })
        Status("${s.device.battery}%${if (s.device.charging) " ⚡" else ""}", if (s.device.battery in 0..20 && !s.device.charging) Nd.Warn else Nd.CortexMedium)
        Status("%.0f °C".format(s.device.temperature), if (s.device.thermal >= 3 || s.device.temperature >= 43) Nd.Rec else if (s.device.thermal >= 2) Nd.Warn else Nd.CortexMedium)
        Status("%.0f fps".format(s.camera.fps), if (s.camera.fps < 24) Nd.Warn else Nd.CortexMedium)
        Status("OBS ${s.rtspClients}", if (s.rtspClients > 0) Nd.Accent else Nd.SulcoLight)
        Status("Controles ${s.remotes}", if (s.remotes > 0) Nd.Accent else Nd.SulcoLight)
        Status(if (s.lark.connected) "Lark ${s.lark.status?.mics?.mapNotNull { it.battery }?.joinToString("/") { "$it%" } ?: ""}" else "Lark —", if (s.lark.connected) Nd.Accent else Nd.SulcoLight)
        if (s.om7.state != "desligado") Status("OM7 ${s.om7.state}", if (s.om7.state == "pronto") Nd.Accent else Nd.Warn)
        Text("livre ${tamanho(s.device.freeBytes)}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun Meter(v: Float) {
    val db = if (v <= 1e-5f) -60f else (20 * kotlin.math.log10(v)).coerceIn(-60f, 0f)
    val f = (db + 60f) / 60f
    Box(Modifier.width(90.dp).height(8.dp).clip(RoundedCornerShape(4.dp)).background(MaterialTheme.colorScheme.surfaceContainerHighest)) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(f).background(if (db > -3f) Nd.Rec else if (db > -12f) Nd.Warn else Nd.Accent))
    }
}

@Composable
private fun Conexao(engine: Engine, s: EngineState) {
    var big by remember { mutableStateOf(false) }
    val ip = s.device.ip
    val url = ip?.let { "http://$it:${RemoteServer.PORT}/?pin=${s.settings.pin}" }
    Row(Modifier.fillMaxWidth().clickable { big = !big }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (url != null) {
            val img = remember(url) { qr(url, 360) }
            Image(img, "QR do controle", Modifier.size(if (big) 220.dp else 84.dp).clip(RoundedCornerShape(8.dp)))
        } else {
            Box(Modifier.size(84.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceContainerHigh), contentAlignment = Alignment.Center) { Text("sem rede", style = MaterialTheme.typography.labelSmall) }
        }
        Column {
            Text(s.device.name, style = MaterialTheme.typography.titleMedium)
            Text(ip?.let { "$it:${RemoteServer.PORT}" } ?: "Conecte ao Wi-Fi", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text("PIN ${s.settings.pin}", style = MaterialTheme.typography.titleMedium, color = Nd.Accent)
            if (s.device.usb) Text("Cabo USB ligado", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
