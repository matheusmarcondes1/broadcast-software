package dev.neurodynamics.broadcaster.ui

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.media.Docs
import dev.neurodynamics.broadcaster.media.PastaResumo
import dev.neurodynamics.broadcaster.studio.Publicacao
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

/* ============================ Pastas ============================ */

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Pastas(engine: Engine, onBack: () -> Unit) {
    val st by engine.state.collectAsStateCompat()
    var lista by remember { mutableStateOf<List<PastaResumo>>(emptyList()) }
    var tick by remember { mutableStateOf(0) }
    LaunchedEffect(tick, st?.pasta) { lista = withContext(Dispatchers.IO) { engine.library.pastas() } }
    var tipo by remember { mutableStateOf("evento") }
    var nome by remember { mutableStateOf("") }
    var local by remember { mutableStateOf("") }
    var pessoas by remember { mutableStateOf(true) }
    var retratados by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        TopBar("Pastas de mídia", onBack)
        Row(Modifier.fillMaxSize().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
            Column(Modifier.width(380.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Nova pasta", style = MaterialTheme.typography.titleMedium)
                Text("No formato do NRO Docs: o desktop leva para o OneDrive em ${Docs.RAIZ_ONEDRIVE}/AAAA/AAAA-MM-DD Nome.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Docs.TIPOS.forEach { (k, v) -> Chip(v, on = tipo == k) { tipo = k } } }
                OutlinedTextField(nome, { nome = it }, label = { Text("Nome (ex.: Oficina de neurociência na escola)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(local, { local = it }, label = { Text("Local") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(pessoas, { pessoas = it }); Text("Aparecem pessoas identificáveis") }
                if (pessoas) OutlinedTextField(retratados, { retratados = it }, label = { Text("Quem aparece (um por linha)") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                Button(enabled = nome.isNotBlank(), onClick = {
                    engine.createPasta(tipo, nome, null, local, pessoas, retratados.lines().map { it.trim() }.filter { it.isNotEmpty() })
                    nome = ""; local = ""; retratados = ""; tick++
                }) { Text("Criar e usar") }
            }
            LazyColumn(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(lista, key = { it.caminho }) { p ->
                    val ativa = st?.settings?.activePasta == p.caminho
                    Column(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                            .background(if (ativa) Nd.CortexDark else MaterialTheme.colorScheme.surfaceContainerHigh)
                            .clickable { engine.selectPasta(p.caminho) }.padding(14.dp),
                    ) {
                        Text("${p.data} ${p.nome}", style = MaterialTheme.typography.titleSmall)
                        Text("${Docs.TIPOS[p.tipo] ?: p.tipo} · ${p.arquivos} arquivo(s), ${tamanho(p.bytes)} · ${p.termos} termo(s) · direitos: ${p.direitos} · no OneDrive: ${p.sincronizados}/${p.arquivos}",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        if (ativa) Text("Pasta ativa: gravações e termos vão para cá", style = MaterialTheme.typography.labelMedium, color = Nd.Accent)
                    }
                }
            }
        }
    }
}

/* ============================ Ajustes ============================ */

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Ajustes(engine: Engine, onSair: () -> Unit, onBack: () -> Unit) {
    val stN by engine.state.collectAsStateCompat()
    val st = stN ?: return
    val s = st.settings
    var pubs by remember { mutableStateOf<List<Publicacao>?>(null) }
    var om7Confirm by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize()) {
        TopBar("Ajustes", onBack)
        Row(Modifier.fillMaxSize().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                SectionLabel("Este aparelho")
                var nome by remember { mutableStateOf(s.deviceName) }
                OutlinedTextField(nome, { nome = it; engine.setDeviceName(it) }, label = { Text("Nome na rede") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.padding(top = 8.dp)) {
                    Text("PIN do controle: ${s.pin}"); Chip("Trocar PIN") { engine.newPin() }
                }

                SectionLabel("Câmera")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    st.camera.options.forEach { o -> Chip(o.label, on = st.camera.id == o.id) { engine.setVideo(s.video.copy(cameraId = o.id)) } }
                }
                FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Chip("16:9", on = s.video.format == "16:9") { engine.setVideo(s.video.copy(format = "16:9")) }
                    Chip("9:16 (Reels)", on = s.video.format == "9:16") { engine.setVideo(s.video.copy(format = "9:16")) }
                    Chip("Captura 4K", on = s.video.capture4k) { engine.setVideo(s.video.copy(capture4k = !s.video.capture4k)) }
                    Chip("30 fps", on = s.video.fps == 30) { engine.setVideo(s.video.copy(fps = 30)) }
                    Chip("60 fps", on = s.video.fps == 60) { engine.setVideo(s.video.copy(fps = 60)) }
                }
                Text("Câmera: ${st.camera.width}×${st.camera.height}, imagem girada ${st.camera.rotation}°, detector ${if (st.camera.detector) "${st.camera.detectMs} ms" else "indisponível"}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
                FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Chip("Rastrear pessoas", on = s.video.tracking) { engine.setVideo(s.video.copy(tracking = !s.video.tracking)) }
                    Chip("Foco segue o quadro", on = s.video.focusFollows) { engine.setVideo(s.video.copy(focusFollows = !s.video.focusFollows)) }
                    Chip("Espaço à frente", on = s.video.leadRoom) { engine.setVideo(s.video.copy(leadRoom = !s.video.leadRoom)) }
                    Chip("Travar exposição", on = s.video.aeLock) { engine.setVideo(s.video.copy(aeLock = !s.video.aeLock)) }
                    Chip("Travar branco", on = s.video.awbLock) { engine.setVideo(s.video.copy(awbLock = !s.video.awbLock)) }
                }
                Labeled("Suavidade dos movimentos") { v -> engine.setVideo(s.video.copy(smoothness = v)) }.invoke(s.video.smoothness, 0f..1f)
                Labeled("Exposição (${s.video.exposure})") { v -> engine.setVideo(s.video.copy(exposure = v.toInt())) }
                    .invoke(s.video.exposure.toFloat(), st.camera.exposureRange.getOrElse(0) { -8 }.toFloat()..st.camera.exposureRange.getOrElse(1) { 8 }.toFloat())

                SectionLabel("Transmissão e gravação")
                var key by remember { mutableStateOf(s.stream.youtubeKey) }
                OutlinedTextField(key, { key = it; engine.setStream(s.stream.copy(youtubeKey = it.trim())) }, label = { Text("Chave de transmissão do YouTube") },
                    singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                Labeled("Transmissão: ${s.stream.bitrateKbps} kbps") { v -> engine.setStream(s.stream.copy(bitrateKbps = (v / 500).toInt() * 500)) }.invoke(s.stream.bitrateKbps.toFloat(), 2000f..12000f)
                Labeled("Gravação: ${s.record.bitrateKbps} kbps") { v -> engine.setRecord(s.record.copy(bitrateKbps = (v / 1000).toInt() * 1000)) }.invoke(s.record.bitrateKbps.toFloat(), 8000f..40000f)
                Text("O OBS do computador puxa o programa em rtsp://${st.device.ip ?: "<ip>"}:8554/ (ou 127.0.0.1 pelo cabo, com o app do desktop).",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

                SectionLabel("Telas")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    st.wallpapers.forEach { w -> Chip(w.replace('-', ' '), on = s.covers.wallpaper == w) { engine.setCovers(s.covers.copy(wallpaper = w)) } }
                }
                FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Chip("Fundo: papel de parede", on = s.covers.cardBackground == "wallpaper") { engine.setCovers(s.covers.copy(cardBackground = "wallpaper")) }
                    Chip("Fundo: Cortex", on = s.covers.cardBackground == "cor") { engine.setCovers(s.covers.copy(cardBackground = "cor")) }
                    Chip("Mudo com tela", on = s.audio.muteOnCover) { engine.setAudio(s.audio.copy(muteOnCover = !s.audio.muteOnCover)) }
                }
                listOf("voltamos", "comeca", "intervalo", "encerramento", "texto").forEach { k ->
                    val t = s.covers.texts[k]
                    var title by remember(k) { mutableStateOf(t?.title ?: "") }
                    var sub by remember(k) { mutableStateOf(t?.subtitle ?: "") }
                    Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(title, { title = it; engine.setCovers(s.covers.copy(texts = s.covers.texts + (k to dev.neurodynamics.broadcaster.core.CoverText(it, sub)))) },
                            label = { Text(k) }, singleLine = true, modifier = Modifier.weight(1f))
                        OutlinedTextField(sub, { sub = it; engine.setCovers(s.covers.copy(texts = s.covers.texts + (k to dev.neurodynamics.broadcaster.core.CoverText(title, it)))) },
                            label = { Text("subtítulo") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                SectionLabel("Áudio")
                Text("Entrada: ${st.audioDevice?.name ?: "—"}${st.audioError?.let { " ($it)" } ?: ""}", style = MaterialTheme.typography.bodyMedium)
                FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("auto" to "Automático", "usb" to "USB (Lark)", "interno" to "Celular").forEach { (k, v) -> Chip(v, on = s.audio.source == k) { engine.setAudio(s.audio.copy(source = k)) } }
                }
                FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("mix" to "Mics juntos", "estereo" to "Estéreo", "mic1" to "Só Mic 1", "mic2" to "Só Mic 2").forEach { (k, v) -> Chip(v, on = s.audio.routing == k) { engine.setAudio(s.audio.copy(routing = k)) } }
                }
                FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Chip("Mudo Mic 1", on = s.audio.muted.getOrElse(0) { false }, color = Nd.Warn) { engine.setAudio(s.audio.copy(muted = listOf(!s.audio.muted.getOrElse(0) { false }, s.audio.muted.getOrElse(1) { false }))) }
                    Chip("Mudo Mic 2", on = s.audio.muted.getOrElse(1) { false }, color = Nd.Warn) { engine.setAudio(s.audio.copy(muted = listOf(s.audio.muted.getOrElse(0) { false }, !s.audio.muted.getOrElse(1) { false }))) }
                    Chip("Teste de 5 s") { engine.audioTest() }
                    Chip("Qual canal é cada mic?") { engine.wizardStart() }
                    Chip("Concluir") { engine.wizardFinish() }
                }
                Labeled("Ganho geral: ${"%.0f".format(s.audio.masterGainDb)} dB") { v -> engine.setAudio(s.audio.copy(masterGainDb = v)) }.invoke(s.audio.masterGainDb, -12f..12f)
                Text(if (st.lark.connected) "Receptor do Lark no USB: ${st.lark.status?.let { l -> l.mics.mapIndexed { i, m -> "Mic ${i + 1} ${if (m.connected) "${m.battery ?: "?"}%${if (m.muted) " (mudo)" else ""}" else "desligado"}" }.joinToString(", ") } ?: "lendo…"}"
                     else if (st.lark.needsPermission) "Receptor do Lark: permita o acesso USB" else "Receptor do Lark: não está no USB do celular (no cabo do PC, o desktop cuida dele)",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
                val lp = s.audio.lark
                FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    (1..6).forEach { g -> Chip("Ganho $g", on = lp.gain == g) { engine.setAudio(s.audio.copy(lark = lp.copy(gain = g))) } }
                }
                FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(-1 to "Sem redução", 0 to "Redução baixa", 1 to "Média", 2 to "Alta").forEach { (k, v) -> Chip(v, on = lp.noise == k) { engine.setAudio(s.audio.copy(lark = lp.copy(noise = k))) } }
                    listOf(1 to "EQ equilibrada", 2 to "EQ grave", 3 to "EQ brilhante").forEach { (k, v) -> Chip(v, on = lp.eq == k) { engine.setAudio(s.audio.copy(lark = lp.copy(eq = k))) } }
                }

                SectionLabel("Studio")
                if (engine.studio.logado) {
                    Text("Conta: ${st.studio.email}", style = MaterialTheme.typography.bodyMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                        Chip("Publicações de vídeo") { pubs = null; Thread { pubs = try { engine.studio.publicacoes() } catch (e: Exception) { emptyList() } }.start() }
                        Chip("Sair") { onSair() }
                    }
                    st.studio.busy?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                    pubs?.let { l ->
                        if (l.isEmpty()) Text("Nenhuma publicação de vídeo com kit", style = MaterialTheme.typography.bodySmall)
                        l.forEach { p -> Chip("${p.codigo} ${p.titulo} (${p.takes.size} takes)", on = st.studio.pub?.id == p.id, modifier = Modifier.padding(top = 6.dp)) { engine.selectPub(p.id) } }
                    }
                } else {
                    Chip("Entrar com a conta do SOMA") { onSair() }
                }

                SectionLabel("OM7 (laboratório)")
                val om = st.om7
                Text("Estado: ${om.state}${om.name?.let { " · $it" } ?: ""}${om.battery?.let { " · bateria $it%" } ?: ""} · ${om.received} notificações${om.error?.let { " · $it" } ?: ""}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val act = androidx.compose.ui.platform.LocalContext.current as? MainActivity
                    Chip("Buscar") { if (!engine.om7.hasPermission()) act?.askBluetooth() else engine.om7.scan() }
                    om.found.forEach { n -> Chip(n, on = om.name == n) { engine.om7.connect(n) } }
                    Chip("Trama neutra") { engine.om7.neutral(true) }
                    Chip("Teste de movimento") { om7Confirm = true }
                    Chip("Parar", color = Nd.Rec, on = om.moving) { engine.om7.stopMotion() }
                    Chip("Desconectar") { engine.om7.disconnect() }
                }
                om.writes.takeLast(5).forEach { w ->
                    Text("[${w.label}] seq ${w.seq} ${w.key} gatt=${w.gattStatus ?: "…"} resposta=${w.response ?: "—"}${w.responseMs?.let { " ($it ms)" } ?: ""}",
                        style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace)
                }
                om.groups.take(10).forEach { g ->
                    Text("${g.key} de ${g.sender}: ${g.count} (${"%.1f".format(g.perSecond)}/s) ${g.lastPayload.take(48)}", style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace)
                }

                SectionLabel("Registro")
                var log by remember { mutableStateOf(Logs.text().takeLast(3000)) }
                LaunchedEffect(Unit) { while (true) { delay(2000); log = Logs.text().takeLast(3000) } }
                Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Color.Black).padding(8.dp)) {
                    Text(log, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace, color = Nd.CortexLight)
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
    if (om7Confirm) AlertDialog(
        onDismissRequest = { om7Confirm = false },
        title = { Text("Teste de movimento do OM7") },
        text = { Text("O gimbal vai girar devagar para um lado por 0,3 s, parar, voltar e parar de novo. Deixe espaço livre em volta e o celular bem preso. O botão Parar manda velocidade zero a qualquer momento.") },
        confirmButton = { TextButton(onClick = { om7Confirm = false; engine.om7.motionTest() }) { Text("Girar") } },
        dismissButton = { TextButton(onClick = { om7Confirm = false }) { Text("Cancelar") } },
    )
}

/** Um controle deslizante com rótulo, que só manda o valor ao soltar. */
@Composable
private fun Labeled(label: String, onSet: (Float) -> Unit): @Composable (Float, ClosedFloatingPointRange<Float>) -> Unit = { value, range ->
    var v by remember(value) { mutableFloatStateOf(value) }
    Column(Modifier.padding(top = 8.dp)) {
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Slider(v, { v = it }, valueRange = range, onValueChangeFinished = { onSet(v) })
    }
}

/* ============================ Tela preta ============================ */

/** Apaga a tela (economiza bateria e não chama atenção); tudo continua no ar. Toque para voltar. */
@Composable
fun TelaPreta(engine: Engine, onBack: () -> Unit) {
    val st by engine.state.collectAsStateCompat()
    val act = androidx.compose.ui.platform.LocalContext.current as? android.app.Activity
    androidx.compose.runtime.DisposableEffect(Unit) {
        val w = act?.window
        val old = w?.attributes?.screenBrightness
        w?.attributes = w?.attributes?.apply { screenBrightness = 0.01f }
        onDispose { w?.attributes = w?.attributes?.apply { screenBrightness = old ?: -1f } }
    }
    Box(Modifier.fillMaxSize().background(Color.Black).clickable(onClick = onBack), contentAlignment = Alignment.BottomStart) {
        st?.let { s ->
            Text(
                listOfNotNull(if (s.record.active) "REC ${tempo(s.record.seconds)}" else null, if (s.live.state == "ao_vivo") "AO VIVO" else null, "${s.device.battery}%").joinToString("  ·  "),
                color = Color(0xFF3A4744), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(16.dp),
            )
        }
    }
}
