package dev.neurodynamics.broadcaster.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.BorderStroke
import dev.neurodynamics.broadcaster.BuildConfig
import dev.neurodynamics.broadcaster.core.BroadcastService
import dev.neurodynamics.broadcaster.core.Engine

private val gimbalStates = mapOf(
    "desligado" to "Desconectado", "buscando" to "Procurando", "conectando" to "Conectando", "conectado" to "Conectado, preparando",
    "pronto" to "Pronto", "erro" to "Erro", "sem_permissao" to "Falta permitir o Bluetooth",
)

/**
 * Os poucos ajustes que fazem sentido no próprio celular: como ele está
 * preso no gimbal, a qualidade da câmera, o gimbal, o Lark, o PIN e a
 * conta. O resto fica no controle e no estúdio.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun Ajustes(engine: Engine, activity: MainActivity, onConta: () -> Unit, onClose: () -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val s by engine.store.flow.collectAsState()
    val st by engine.state.collectAsState()
    var encerrar by remember { mutableStateOf(false) }
    val sw = SwitchDefaults.colors(checkedTrackColor = Nd.Synapse, checkedThumbColor = Nd.CortexDark, uncheckedTrackColor = Color(0x14FFFFFF), uncheckedBorderColor = Nd.Line2)

    ModalBottomSheet(onDismissRequest = onClose, sheetState = sheet, containerColor = Nd.Void, contentColor = Nd.Ink, scrimColor = Color(0xCC000000)) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).navigationBarsPadding()) {
            Text("Ajustes deste celular", style = MaterialTheme.typography.headlineSmall)

            SectionTitle("Câmera")
            SettingRow("Posição no gimbal", "Deitado sai em 16:9; em pé, 9:16") {
                Segmented(listOf("horizontal" to "Deitado", "vertical" to "Em pé"), s.video.orientation) { engine.setVideo(s.video.copy(orientation = it)) }
            }
            SettingRow("Girar 180°", "Se a imagem sair de cabeça para baixo") {
                Switch(s.video.flip, { engine.setVideo(s.video.copy(flip = it)) }, colors = sw)
            }
            SettingRow("Qualidade", "4K deixa dar zoom sem perder nitidez até 2×; 1080p esquenta menos") {
                Segmented(listOf("4k" to "4K", "1080" to "1080p"), if (s.video.capture4k) "4k" else "1080") { engine.setVideo(s.video.copy(capture4k = it == "4k")) }
            }
            SettingRow("Baixar para 1080p no calor", "Só fora da gravação e da live") {
                Switch(s.video.thermalSaver, { engine.setVideo(s.video.copy(thermalSaver = it)) }, colors = sw)
            }

            SectionTitle("Gimbal")
            val g = st?.gimbal
            SettingRow(g?.name ?: "DJI Osmo Mobile", gimbalStates[g?.state] ?: g?.state) {
                if (g?.state == "pronto" || g?.state == "conectado") TextButton(onClick = { engine.om7.disconnect() }) { Text("Desconectar", color = Nd.Nevoa) }
                else TextButton(onClick = { if (activity.hasBluetooth()) engine.gimbalScan() else activity.askBluetooth() }) { Text("Procurar", color = Nd.Synapse) }
            }
            val found = g?.found.orEmpty().filter { it != g?.name }
            if (found.isNotEmpty() && g?.state != "pronto") FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                found.forEach { name -> OutlinedButton(onClick = { engine.om7.connect(name) }, shape = RoundedCornerShape(10.dp), border = BorderStroke(1.dp, Nd.Line2)) { Text(name, color = Nd.Ink) } }
            }
            g?.error?.let { Text(it, color = Nd.WarnTx, style = MaterialTheme.typography.bodySmall) }

            SectionTitle("Microfones")
            val a = st?.audio
            SettingRow("Receptor do Lark", when {
                a == null -> null
                a.larkNeedsPermission -> "Ligado no USB, falta permitir"
                a.larkConnected -> "Conectado pelo USB"
                else -> "Ligue o receptor na porta USB-C"
            }) {
                if (a?.larkNeedsPermission == true) TextButton(onClick = { engine.lark.scan() }) { Text("Permitir", color = Nd.Synapse) }
            }
            SettingRow("Microfone do celular junto com o Lark", "Nem todo aparelho deixa captar os dois") {
                Switch(s.audio.phoneWithLark, { engine.setAudio(s.audio.copy(phoneWithLark = it)) }, colors = sw)
            }

            SectionTitle("Acesso")
            SettingRow("PIN dos controles", s.pin) {
                TextButton(onClick = { engine.newPin() }) { Text("Trocar", color = Nd.Synapse) }
            }
            SettingRow("Conta do SOMA", engine.soma.conta?.let { "${it.nome}, ${it.email}" } ?: "Sem conta") {
                TextButton(onClick = onConta) { Text(if (engine.soma.conta != null) "Trocar" else "Entrar", color = Nd.Synapse) }
            }

            Spacer(Modifier.height(20.dp))
            OutlinedButton(
                onClick = { if (st?.record?.active == true || st?.live?.state == "ao_vivo") encerrar = true else { BroadcastService.stop(activity); activity.finishAndRemoveTask() } },
                modifier = Modifier.fillMaxWidth().height(50.dp), shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, Nd.Bad.copy(alpha = 0.5f)),
            ) { Text("Encerrar o Broadcaster", color = Nd.BadTx) }
            Text("Versão ${BuildConfig.VERSION_NAME}", color = Nd.Grafite, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 16.dp))
        }
    }

    if (encerrar) AlertDialog(
        onDismissRequest = { encerrar = false },
        containerColor = Nd.Painel,
        title = { Text("Parar tudo?") },
        text = { Text("A gravação e a live em andamento vão parar. A gravação fica salva na galeria.") },
        confirmButton = { TextButton(onClick = { BroadcastService.stop(activity); activity.finishAndRemoveTask() }) { Text("Encerrar", color = Nd.BadTx) } },
        dismissButton = { TextButton(onClick = { encerrar = false }) { Text("Continuar gravando", color = Nd.Ink) } },
    )
}
