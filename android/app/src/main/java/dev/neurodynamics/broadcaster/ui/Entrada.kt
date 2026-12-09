package dev.neurodynamics.broadcaster.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.sp
import dev.neurodynamics.broadcaster.R
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import dev.neurodynamics.broadcaster.core.Engine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * A entrada, em pé: a assinatura, o nome e o login do SOMA num cartão de
 * vidro sobre o preto. A conta dá nome a quem opera; dá para seguir sem.
 */
@Composable
fun Entrada(engine: Engine, onDone: () -> Unit) {
    val ctx = LocalContext.current
    var conta by remember { mutableStateOf(engine.soma.conta) }
    var email by remember { mutableStateOf(conta?.email ?: "") }
    var senha by remember { mutableStateOf("") }
    var erro by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val marca = remember { runCatching { ctx.assets.open("logos/imagotipo-branco.png").use { BitmapFactory.decodeStream(it) } }.getOrNull() }

    fun entrar() {
        if (busy || email.isBlank() || senha.isBlank()) return
        busy = true; erro = null
        scope.launch {
            val r = withContext(Dispatchers.IO) { engine.soma.entrar(email, senha) }
            busy = false
            if (r == null) { engine.markDirty(); onDone() } else erro = r
        }
    }

    Box(Modifier.fillMaxSize()) {
        // uma luz de Cortex vinda de cima, parada (o único brilho da tela)
        Canvas(Modifier.fillMaxSize()) {
            drawRect(Brush.radialGradient(listOf(Nd.Cortex.copy(alpha = 0.55f), Nd.CortexDark.copy(alpha = 0.25f), Color.Transparent),
                center = Offset(size.width * 0.5f, -size.height * 0.05f), radius = size.width * 1.1f))
        }
        Column(
            Modifier.fillMaxSize().systemBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 28.dp, vertical = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Spacer(Modifier.height(40.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                marca?.let { Image(it.asImageBitmap(), "NeuroDynamics", Modifier.size(width = 100.dp, height = 17.dp)) }
                Text("Broadcaster", fontFamily = FontFamily(Font(R.font.nro_letra)), fontSize = 14.sp, color = Nd.Ink)
            }
            Spacer(Modifier.height(8.dp))
            Text("Este celular grava. O controle e o estúdio fazem o resto.",
                style = MaterialTheme.typography.bodyLarge, color = Nd.Nevoa, modifier = Modifier.widthIn(max = 320.dp))
            Spacer(Modifier.height(36.dp))
            Column(Modifier.widthIn(max = 420.dp).fillMaxWidth().glass(24.dp).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(conta?.let { "Conectado como ${it.nome}" } ?: "Entre com a conta do SOMA", style = MaterialTheme.typography.titleMedium, color = Nd.Ink)
                val fieldColors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = Nd.Synapse, unfocusedBorderColor = Nd.Line2, cursorColor = Nd.Synapse,
                    focusedLabelColor = Nd.Synapse, unfocusedLabelColor = Nd.Nevoa,
                    focusedContainerColor = Color(0x0DFFFFFF), unfocusedContainerColor = Color(0x08FFFFFF),
                )
                if (conta == null) {
                    OutlinedTextField(email, { email = it }, label = { Text("E-mail") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp), colors = fieldColors,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next))
                    OutlinedTextField(senha, { senha = it }, label = { Text("Senha") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp), colors = fieldColors,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Go),
                        keyboardActions = KeyboardActions(onGo = { entrar() }))
                    erro?.let { Text(it, color = Nd.BadTx, style = MaterialTheme.typography.bodyMedium) }
                    Button(
                        onClick = ::entrar,
                        enabled = !busy && email.isNotBlank() && senha.isNotBlank(),
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Nd.Synapse, contentColor = Nd.CortexDark,
                            disabledContainerColor = Color(0x14FFFFFF), disabledContentColor = Nd.Nevoa),
                    ) { Text(if (busy) "Entrando…" else "Entrar", style = MaterialTheme.typography.labelLarge) }
                } else {
                    Text(conta!!.email, style = MaterialTheme.typography.bodyMedium, color = Nd.Nevoa)
                    Button(
                        onClick = onDone,
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Nd.Synapse, contentColor = Nd.CortexDark),
                    ) { Text("Continuar", style = MaterialTheme.typography.labelLarge) }
                    TextButton(onClick = { engine.soma.sair(); conta = null; email = ""; engine.markDirty() }, modifier = Modifier.fillMaxWidth()) {
                        Text("Sair da conta", color = Nd.Nevoa)
                    }
                }
            }
            if (conta == null) {
                Spacer(Modifier.height(12.dp))
                TextButton(onClick = onDone) { Text("Seguir sem conta", color = Nd.CortexMedium, style = MaterialTheme.typography.labelLarge) }
            }
            Spacer(Modifier.height(40.dp))
        }
    }
}
