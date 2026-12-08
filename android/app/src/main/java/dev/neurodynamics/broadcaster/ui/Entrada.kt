package dev.neurodynamics.broadcaster.ui

import android.graphics.BitmapFactory
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.json
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private data class Foto(val arquivo: String, val autor: String, val banco: String)

/**
 * A entrada: uma foto do banco de imagens da marca, em tela cheia, e uma
 * faixa sólida com o login do SOMA (o mesmo do Studio). Dá para seguir sem conta.
 */
@Composable
fun Entrada(engine: Engine, onDone: () -> Unit) {
    val ctx = LocalContext.current
    val fotos = remember {
        try {
            json.parseToJsonElement(ctx.assets.open("fotos/creditos.json").bufferedReader().readText()).jsonArray.map {
                val o = it.jsonObject
                Foto(o["arquivo"]!!.jsonPrimitive.content, o["autor"]?.jsonPrimitive?.content ?: "", o["banco"]?.jsonPrimitive?.content ?: "")
            }
        } catch (_: Exception) { emptyList() }
    }
    var i by remember { mutableIntStateOf(0) }
    LaunchedEffect(fotos) { while (fotos.size > 1) { delay(9000); i = (i + 1) % fotos.size } }
    var email by remember { mutableStateOf(engine.studio.sessao?.email ?: "") }
    var senha by remember { mutableStateOf("") }
    var erro by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Row(Modifier.fillMaxSize()) {
        Box(Modifier.weight(1.4f).fillMaxHeight()) {
            Crossfade(targetState = fotos.getOrNull(i), label = "foto") { f ->
                val bmp = remember(f) { f?.let { runCatching { ctx.assets.open("fotos/${it.arquivo}").use { s -> BitmapFactory.decodeStream(s) } }.getOrNull() } }
                if (bmp != null) Image(bmp.asImageBitmap(), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                else Box(Modifier.fillMaxSize().background(Nd.CortexDark))
            }
            fotos.getOrNull(i)?.let { f ->
                Text("Foto: ${f.autor} / ${f.banco.replaceFirstChar { it.uppercase() }}", style = MaterialTheme.typography.labelSmall,
                    color = Nd.Medula, modifier = Modifier.align(Alignment.BottomStart).background(Nd.Sulco.copy(alpha = 0.7f)).padding(horizontal = 10.dp, vertical = 6.dp))
            }
        }
        Column(
            Modifier.width(420.dp).fillMaxHeight().background(Nd.CortexDark).padding(40.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            val logo = remember { runCatching { ctx.assets.open("logos/imagotipo-branco.png").use { BitmapFactory.decodeStream(it) } }.getOrNull() }
            logo?.let { Image(it.asImageBitmap(), "NeuroDynamics", Modifier.width(220.dp)) }
            Spacer(Modifier.height(28.dp))
            Box(Modifier.width(48.dp).height(5.dp).background(Nd.Accent))
            Spacer(Modifier.height(16.dp))
            Text("Broadcaster", style = MaterialTheme.typography.displaySmall, color = Nd.Medula)
            Text("Transmita, grave e controle a câmera de qualquer aparelho da rede.", style = MaterialTheme.typography.bodyMedium, color = Nd.CortexLight)
            Spacer(Modifier.height(28.dp))
            OutlinedTextField(email, { email = it }, label = { Text("E-mail do SOMA") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(senha, { senha = it }, label = { Text("Senha") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
            erro?.let { Text(it, color = Nd.Warn, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 8.dp)) }
            Spacer(Modifier.height(16.dp))
            Button(
                onClick = {
                    busy = true; erro = null
                    scope.launch {
                        val r = withContext(Dispatchers.IO) { engine.studio.entrar(email, senha) }
                        busy = false
                        if (r == null) { engine.markDirty(); onDone() } else erro = r
                    }
                },
                enabled = !busy && email.isNotBlank() && senha.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
            ) { Text(if (busy) "Entrando…" else "Entrar") }
            TextButton(onClick = onDone, modifier = Modifier.fillMaxWidth()) { Text("Seguir sem conta", color = Nd.CortexLight) }
            Spacer(Modifier.height(8.dp))
            Text("Com a conta, os takes vão para o Studio e o seu nome assina as pastas e os termos.",
                style = MaterialTheme.typography.bodySmall, color = Nd.CortexMedium)
        }
    }
}
