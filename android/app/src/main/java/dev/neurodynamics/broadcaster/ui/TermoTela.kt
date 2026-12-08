package dev.neurodynamics.broadcaster.ui

import android.view.MotionEvent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.pointerInteropFilter
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.media.Assinatura
import dev.neurodynamics.broadcaster.media.DadosTermo
import dev.neurodynamics.broadcaster.media.Docs
import dev.neurodynamics.broadcaster.media.Ponto
import dev.neurodynamics.broadcaster.media.Termo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * O termo de autorização de uso de imagem (NRO-MKT-006), assinado com a
 * S Pen na tela. O dedo é ignorado na área da assinatura quando a caneta
 * já foi usada (a mão apoiada não risca).
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun TermoTela(engine: Engine, onBack: () -> Unit) {
    val ctx = LocalContext.current
    var pessoa by remember { mutableStateOf("") }
    var documento by remember { mutableStateOf("") }
    var contato by remember { mutableStateOf("") }
    var local by remember { mutableStateOf("") }
    var menor by remember { mutableStateOf(false) }
    var responsavel by remember { mutableStateOf("") }
    var docResp by remember { mutableStateOf("") }
    val tracos = remember { mutableStateListOf<List<Ponto>>() }
    var atual by remember { mutableStateOf<List<Ponto>>(emptyList()) }
    var size by remember { mutableStateOf(IntSize(1, 1)) }
    var caneta by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val st by engine.state.collectAsStateCompat()
    val pasta = st?.pasta

    Column(Modifier.fillMaxSize()) {
        TopBar("Termo de autorização de uso de imagem", onBack)
        Row(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            Column(Modifier.width(380.dp).fillMaxHeight().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(pasta?.let { "Vai para a pasta: ${it.nome} (${it.data})" } ?: "Sem pasta ativa: o termo vai para a pasta de gravações do dia.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedTextField(pessoa, { pessoa = it }, label = { Text("Nome completo da pessoa retratada") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(documento, { documento = it }, label = { Text("Documento (CPF ou RG)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(contato, { contato = it }, label = { Text("Contato (e-mail ou telefone)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(local, { local = it }, label = { Text("Local") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(menor, { menor = it }); Text("Menor de 18 anos (assina o responsável)")
                }
                if (menor) {
                    OutlinedTextField(responsavel, { responsavel = it }, label = { Text("Responsável legal") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(docResp, { docResp = it }, label = { Text("Documento do responsável") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
                Text(Docs.textoAutorizacao(pessoa.ifBlank { "A PESSOA RETRATADA" }), style = MaterialTheme.typography.bodySmall)
                Docs.FINALIDADES.forEachIndexed { i, f -> Text("${i + 1}. $f", style = MaterialTheme.typography.bodySmall) }
                Text(Docs.VEDACOES, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Column(Modifier.weight(1f).fillMaxHeight()) {
                Text(if (menor) "Assinatura do responsável" else "Assinatura", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                Box(
                    Modifier.weight(1f).fillMaxWidth().clip16().background(Color.White).border(1.dp, Nd.Pia, RoundedCornerShape(16.dp))
                        .onSizeChanged { size = it }
                        .pointerInteropFilter { e ->
                            val tool = e.getToolType(0)
                            val isPen = tool == MotionEvent.TOOL_TYPE_STYLUS
                            if (isPen) caneta = true
                            if (caneta && !isPen && tool != MotionEvent.TOOL_TYPE_ERASER) return@pointerInteropFilter false
                            fun pt(x: Float, y: Float, p: Float, t: Long) = Ponto(x / size.width, y / size.height, if (isPen) p.coerceIn(0f, 1f) else 0.5f, t)
                            when (e.actionMasked) {
                                MotionEvent.ACTION_DOWN -> atual = listOf(pt(e.x, e.y, e.pressure, e.eventTime))
                                MotionEvent.ACTION_MOVE -> {
                                    val l = atual.toMutableList()
                                    for (h in 0 until e.historySize) l += pt(e.getHistoricalX(h), e.getHistoricalY(h), e.getHistoricalPressure(h), e.getHistoricalEventTime(h))
                                    l += pt(e.x, e.y, e.pressure, e.eventTime)
                                    atual = l
                                }
                                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { if (atual.isNotEmpty()) tracos += atual; atual = emptyList() }
                            }
                            true
                        },
                ) {
                    Canvas(Modifier.fillMaxSize()) {
                        (tracos + listOf(atual)).forEach { t ->
                            for (k in 1 until t.size) {
                                val a = t[k - 1]; val b = t[k]
                                drawLine(Nd.Sulco, Offset(a.x * this.size.width, a.y * this.size.height), Offset(b.x * this.size.width, b.y * this.size.height),
                                    strokeWidth = 2f + 5f * (a.p + b.p) / 2f, cap = StrokeCap.Round)
                            }
                        }
                    }
                    if (tracos.isEmpty() && atual.isEmpty()) Text("Assine aqui com a caneta", color = Nd.Pia, modifier = Modifier.align(Alignment.Center))
                }
                Spacer(Modifier.height(10.dp))
                msg?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = Nd.Accent) }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick = { tracos.clear(); atual = emptyList() }) { Text("Limpar") }
                    Button(
                        enabled = !busy && pessoa.isNotBlank() && tracos.isNotEmpty() && (!menor || responsavel.isNotBlank()),
                        onClick = {
                            busy = true
                            scope.launch {
                                val r = withContext(Dispatchers.IO) {
                                    runCatching {
                                        val por = engine.usuario()
                                        val dir = engine.settings.activePasta?.let { engine.library.dir(it) } ?: engine.library.pastaDoDia(por)
                                        val t = Termo.gerar(ctx, dir, DadosTermo(pessoa, documento, contato, menor, responsavel, docResp, local),
                                            Assinatura(size.width, size.height, tracos.toList()), por)
                                        engine.library.adicionarTermo(dir, t)
                                        engine.refreshPasta()
                                        t
                                    }
                                }
                                busy = false
                                r.onSuccess {
                                    msg = "Termo de ${it.pessoa} salvo (válido até ${it.validaAte})."
                                    pessoa = ""; documento = ""; contato = ""; responsavel = ""; docResp = ""; menor = false; tracos.clear(); caneta = false
                                }.onFailure { msg = "Não salvou: ${it.message}" }
                            }
                        },
                    ) { Text(if (busy) "Salvando…" else "Assinar e salvar") }
                }
            }
        }
    }
}

private fun Modifier.clip16() = this.clip(RoundedCornerShape(16.dp))
