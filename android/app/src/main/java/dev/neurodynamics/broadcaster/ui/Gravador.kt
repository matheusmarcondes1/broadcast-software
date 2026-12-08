package dev.neurodynamics.broadcaster.ui

import android.view.SurfaceHolder
import android.view.SurfaceView
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BatteryAlert
import androidx.compose.material.icons.outlined.BatteryChargingFull
import androidx.compose.material.icons.outlined.BatteryFull
import androidx.compose.material.icons.outlined.ControlCamera
import androidx.compose.material.icons.outlined.FiberManualRecord
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MicNone
import androidx.compose.material.icons.outlined.MicOff
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.Sensors
import androidx.compose.material.icons.outlined.Smartphone
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material.icons.outlined.Thermostat
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Videocam
import androidx.compose.material.icons.outlined.VideocamOff
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.EngineState
import dev.neurodynamics.broadcaster.core.Vitals
import kotlinx.coroutines.delay
import kotlin.random.Random

/**
 * A tela do celular que grava: preta, com o brilho no mínimo. Só um aviso
 * pulsando devagar e os ícones do que importa (câmera, cada microfone,
 * para onde está saindo, controles, gimbal, bateria e temperatura). Um
 * toque mostra o QR dos controles, a foto, o gravar e os ajustes.
 */
@Composable
fun Gravador(engine: Engine, activity: MainActivity, onConta: () -> Unit) {
    val st by engine.state.collectAsState()
    var awake by remember { mutableStateOf(false) }
    var touched by remember { mutableLongStateOf(0L) }
    var preview by remember { mutableStateOf(false) }
    var ajustes by remember { mutableStateOf(false) }
    var toast by remember { mutableStateOf<Pair<String, String>?>(null) }

    LaunchedEffect(Unit) { engine.toasts.collect { toast = it } }
    LaunchedEffect(toast) { if (toast != null) { delay(4500); toast = null } }
    // apaga sozinho depois de 25 s sem toque
    LaunchedEffect(awake, touched, ajustes) { if (awake && !ajustes) { delay(25_000); awake = false } }
    LaunchedEffect(awake) { if (!awake) preview = false }
    LaunchedEffect(preview) { if (preview) { delay(45_000); preview = false } }
    LaunchedEffect(awake, ajustes) { activity.dim(!awake && !ajustes) }
    DisposableEffect(Unit) { onDispose { activity.dim(false) } }
    BackHandler(enabled = awake) { awake = false }

    Box(
        Modifier
            .fillMaxSize()
            .background(Nd.Black)
            .pointerInput(Unit) { detectTapGestures { awake = !awake; touched = System.currentTimeMillis() } },
    ) {
        val state = st
        if (state == null) {
            Text("Ligando a câmera…", color = Nd.Grafite, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.align(Alignment.Center))
        } else {
            AnimatedVisibility(!awake, enter = fadeIn(tween(600)), exit = fadeOut(tween(250)), modifier = Modifier.fillMaxSize()) {
                Repouso(state)
            }
            AnimatedVisibility(awake, enter = fadeIn(tween(220)), exit = fadeOut(tween(300)), modifier = Modifier.fillMaxSize()) {
                Acordado(
                    state, engine, preview,
                    onTouch = { touched = System.currentTimeMillis() },
                    onPreview = { preview = !preview; touched = System.currentTimeMillis() },
                    onAjustes = { ajustes = true },
                )
            }
        }
        toast?.let { (text, kind) ->
            Text(
                text,
                color = when (kind) { "erro" -> Nd.BadTx; "aviso" -> Nd.WarnTx; "rec" -> Nd.Rec; else -> Nd.Nevoa },
                style = MaterialTheme.typography.bodyMedium,
                textAlign = TextAlign.Center,
                modifier = Modifier.align(Alignment.BottomCenter).systemBarsPadding().padding(24.dp).widthIn(max = 520.dp),
            )
        }
    }
    if (ajustes) Ajustes(engine, activity, onConta = { ajustes = false; onConta() }) { ajustes = false; touched = System.currentTimeMillis() }
}

/* ======================= repouso: a tela apagada ======================= */

private data class Aviso(val text: String, val color: Color, val seconds: Long?)

private fun aviso(s: EngineState): Aviso {
    val live = s.live.state
    val rec = s.record.active
    return when {
        s.camera.error != null -> Aviso("Câmera com problema", Nd.Warn, null)
        rec && live == "ao_vivo" -> Aviso("Gravando e ao vivo", Nd.Rec, s.record.seconds)
        live == "ao_vivo" -> Aviso("Ao vivo", Nd.Rec, s.live.seconds)
        live == "conectando" || live == "reconectando" -> Aviso("Conectando a live", Nd.Warn, null)
        rec -> Aviso("Gravando", Nd.Rec, s.record.seconds)
        s.rtspClients > 0 -> Aviso("Enviando para o OBS", Nd.Synapse, null)
        s.camera.stalled -> Aviso("Esperando a câmera", Nd.Warn, null)
        else -> Aviso("Pronto", Nd.Synapse, null)
    }
}

@Composable
private fun Repouso(s: EngineState) {
    val a = aviso(s)
    val pulse = rememberInfiniteTransition(label = "pulso")
    val k by pulse.animateFloat(0.25f, 1f, infiniteRepeatable(tween(2200, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "k")
    // muda de lugar a cada minuto, devagar, para a tela não marcar
    val drift by produceState(Offset.Zero) {
        while (true) { delay(60_000); value = Offset(Random.nextInt(-28, 29).toFloat(), Random.nextInt(-40, 41).toFloat()) }
    }
    Box(Modifier.fillMaxSize().systemBarsPadding(), contentAlignment = Alignment.Center) {
        Column(
            Modifier.offset(drift.x.dp, drift.y.dp).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Canvas(Modifier.size(28.dp)) {
                val r = size.minDimension / 2
                drawCircle(a.color.copy(alpha = 0.18f + 0.5f * k), radius = r * (0.55f + 0.45f * k), style = Stroke(1.5.dp.toPx()))
                drawCircle(a.color.copy(alpha = 0.55f + 0.35f * k), radius = r * 0.28f)
            }
            Text(a.text, color = a.color.copy(alpha = 0.45f + 0.4f * k), style = MaterialTheme.typography.titleLarge)
            a.seconds?.let {
                Text(tempo(it), color = Nd.Nevoa.copy(alpha = 0.7f), style = MaterialTheme.typography.headlineSmall.copy(fontFamily = FontFamily.Monospace, fontSize = 22.sp))
            }
            Spacer(Modifier.height(4.dp))
            Indicadores(s)
            if (s.vitals.level != "ok") s.vitals.reason?.let {
                Text(it, color = if (s.vitals.level == "critico") Nd.BadTx else Nd.WarnTx, style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 360.dp))
            }
        }
    }
}

/** Um ícone com o nome embaixo. [lit]: aceso (está acontecendo); [color]: o estado. */
@Composable
private fun Indicador(icon: ImageVector, label: String, color: Color, lit: Boolean = true) {
    Column(Modifier.width(62.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Icon(icon, null, tint = color.copy(alpha = if (lit) 0.85f else 0.35f), modifier = Modifier.size(22.dp))
        Text(label, color = Nd.Nevoa.copy(alpha = if (lit) 0.75f else 0.4f), style = MaterialTheme.typography.labelSmall, textAlign = TextAlign.Center, maxLines = 2)
    }
}

@Composable
private fun Indicadores(s: EngineState) {
    val sending = s.audio.sending
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Top) {
        // câmera
        if (s.camera.error != null || s.camera.stalled) Indicador(Icons.Outlined.VideocamOff, "Sem imagem", Nd.Warn)
        else Indicador(Icons.Outlined.Videocam, (if (s.camera.saver || !s.video.capture4k) "1080p" else "4K") + " ${s.video.fps}", if (sending) Nd.Ink else Nd.Nevoa)
        // cada microfone
        s.audio.mics.forEach { m ->
            val label = when (m.id) { "lark1" -> "Lark 1"; "lark2" -> "Lark 2"; else -> "Celular" }
            when {
                !m.available -> Indicador(Icons.Outlined.MicNone, label, Nd.Grafite, lit = false)
                m.muted || s.audio.masterMuted -> Indicador(Icons.Outlined.MicOff, label, Nd.Warn)
                else -> Indicador(Icons.Outlined.Mic, label, if (sending) Nd.Ink else Nd.Nevoa)
            }
        }
        // para onde está saindo
        val outs = buildList {
            if (s.record.active) add("Gravando")
            if (s.live.state == "ao_vivo") add("YouTube")
            if (s.rtspClients > 0) add("OBS")
        }
        if (outs.isEmpty()) Indicador(Icons.Outlined.Sensors, "Só captando", Nd.Nevoa, lit = false)
        else Indicador(if (s.record.active && outs.size == 1) Icons.Outlined.FiberManualRecord else Icons.Outlined.Sensors, outs.joinToString(" e "), Nd.Rec)
        // controles
        val n = s.people.size
        Indicador(Icons.Outlined.Smartphone, if (n == 0) "Ninguém" else if (n == 1) "1 controle" else "$n controles", Nd.Ink, lit = n > 0)
        // gimbal
        Indicador(Icons.Outlined.ControlCamera, if (s.gimbal.state == "pronto") "Gimbal" else "Sem gimbal", Nd.Ink, lit = s.gimbal.state == "pronto")
        // bateria e temperatura
        val b = s.device.battery
        Indicador(
            when { s.device.charging -> Icons.Outlined.BatteryChargingFull; b in 0..15 -> Icons.Outlined.BatteryAlert; else -> Icons.Outlined.BatteryFull },
            if (b >= 0) "$b%" else "?",
            if (b in 0..15 && !s.device.charging) Nd.Bad else Nd.Ink,
        )
        val t = s.device.temperature
        Indicador(Icons.Outlined.Thermostat, graus(t), when { t >= Vitals.TEMP_CRITICAL -> Nd.Bad; t >= Vitals.TEMP_WARN -> Nd.Warn; else -> Nd.Ink })
    }
}

/* ======================= acordado: QR, foto, gravar, ajustes ======================= */

@Composable
private fun Acordado(s: EngineState, engine: Engine, preview: Boolean, onTouch: () -> Unit, onPreview: () -> Unit, onAjustes: () -> Unit) {
    val settings by engine.store.flow.collectAsState()
    val ip = s.device.ip
    val url = ip?.let { "http://$it:${s.device.httpPort}/#pin=${settings.pin}" }
    BoxWithConstraints(Modifier.fillMaxSize().systemBarsPadding().padding(20.dp)) {
        val wide = maxWidth > maxHeight
        val qrBlock = @Composable {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (preview) Preview(engine, s.video.orientation == "vertical", Modifier.widthIn(max = if (wide) 420.dp else 320.dp))
                else if (url != null) {
                    val img = remember(url) { qr(url, 480) }
                    Box(Modifier.size(if (wide) 200.dp else 220.dp).clip(RoundedCornerShape(18.dp)).background(Color.White).padding(10.dp)) {
                        Image(img, "QR do controle", Modifier.fillMaxSize())
                    }
                } else {
                    Box(Modifier.size(200.dp).glass(18.dp), contentAlignment = Alignment.Center) {
                        Text("Sem Wi-Fi", color = Nd.WarnTx, style = MaterialTheme.typography.titleMedium)
                    }
                }
                Text("PIN ${settings.pin}", color = Nd.Ink, style = MaterialTheme.typography.headlineSmall.copy(fontFamily = FontFamily.Monospace, letterSpacing = 2.sp))
                Text(ip?.let { "$it:${s.device.httpPort}" } ?: "Conecte o celular ao Wi-Fi ou ao computador pelo cabo",
                    color = Nd.Nevoa, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center)
            }
        }
        val actions = @Composable { modifier: Modifier ->
            Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(settings.deviceName, color = Nd.Ink, style = MaterialTheme.typography.titleLarge)
                Text(engine.soma.conta?.let { "Operando como ${it.nome}" } ?: "Aponte a câmera do outro celular para o QR",
                    color = Nd.Nevoa, style = MaterialTheme.typography.bodyMedium)
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GlassButton(Icons.Outlined.PhotoCamera, "Foto", Modifier.weight(1f), accent = Nd.Synapse) { engine.takePhoto(); onTouch() }
                    if (s.record.active) GlassButton(Icons.Outlined.Stop, tempo(s.record.seconds), Modifier.weight(1f), accent = Nd.Rec) { engine.stopRecording(); onTouch() }
                    else GlassButton(Icons.Outlined.FiberManualRecord, "Gravar", Modifier.weight(1f), accent = Nd.Rec) { engine.startRecording(); onTouch() }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GlassButton(if (preview) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, if (preview) "Esconder" else "Ver imagem", Modifier.weight(1f)) { onPreview() }
                    GlassButton(Icons.Outlined.Tune, "Ajustes", Modifier.weight(1f)) { onAjustes() }
                }
                Spacer(Modifier.height(4.dp))
                Box(Modifier.alpha(0.9f)) { Indicadores(s) }
            }
        }
        if (wide) {
            Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(32.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
                qrBlock()
                actions(Modifier.widthIn(max = 460.dp).verticalScroll(rememberScrollState()))
            }
        } else {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(28.dp, Alignment.CenterVertically)) {
                qrBlock()
                actions(Modifier.fillMaxWidth().widthIn(max = 460.dp))
            }
        }
    }
}

/** A imagem que está saindo, para conferir o enquadramento (desliga sozinha). */
@Composable
private fun Preview(engine: Engine, vertical: Boolean, modifier: Modifier) {
    Box(modifier.fillMaxWidth().aspectRatio(if (vertical) 9f / 16f else 16f / 9f).clip(RoundedCornerShape(18.dp)).background(Nd.Void)) {
        AndroidView(factory = { ctx ->
            SurfaceView(ctx).apply {
                holder.addCallback(object : SurfaceHolder.Callback {
                    override fun surfaceCreated(h: SurfaceHolder) {}
                    override fun surfaceChanged(h: SurfaceHolder, format: Int, w: Int, hh: Int) { engine.setPreviewSurface(h.surface, w, hh) }
                    override fun surfaceDestroyed(h: SurfaceHolder) { engine.setPreviewSurface(null, 0, 0) }
                })
            }
        }, modifier = Modifier.fillMaxSize())
    }
}
