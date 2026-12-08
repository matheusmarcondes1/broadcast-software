package dev.neurodynamics.broadcaster.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import dev.neurodynamics.broadcaster.core.BroadcastService
import dev.neurodynamics.broadcaster.core.Engine

/** As permissões do OM7 por BLE (opcionais: sem elas, o resto funciona). */
val bluetooth: List<String> = if (Build.VERSION.SDK_INT >= 31) listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
    else listOf(Manifest.permission.ACCESS_FINE_LOCATION)

/** As telas do celular. */
enum class Tela { entrada, painel, termo, pastas, ajustes, preta }

class MainActivity : ComponentActivity() {
    private val needed = buildList {
        add(Manifest.permission.CAMERA)
        add(Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        addAll(bluetooth)
    }
    private var granted by mutableStateOf(false)

    private val ask = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        granted = hasAll()
        if (granted) BroadcastService.start(this)
    }

    private val askBt = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { }

    /** O OM7 pede Bluetooth; se a pessoa negou na entrada, pede de novo quando ela tocar em Buscar. */
    fun askBluetooth() = askBt.launch(bluetooth.toTypedArray())

    private fun hasAll() = listOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
        .all { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        granted = hasAll()
        if (granted) BroadcastService.start(this)
        val engine = Engine.get(this)
        setContent {
            BroadcasterTheme {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    if (!granted) Permissoes { ask.launch(needed.toTypedArray()) }
                    else App(engine)
                }
            }
        }
    }
}

@Composable
private fun Permissoes(onAsk: () -> Unit) {
    LaunchedEffect(Unit) { onAsk() }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(Modifier.widthIn(max = 460.dp).padding(32.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text("O Broadcaster precisa da câmera e do microfone", style = MaterialTheme.typography.headlineSmall)
            Text("Eles ficam ligados enquanto o app estiver aberto ou transmitindo. Nada sai do celular sem você mandar.",
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Button(onClick = onAsk) { Text("Permitir") }
        }
    }
}

@Composable
fun App(engine: Engine) {
    val s by engine.store.flow.collectAsStateCompat()
    var tela by remember { mutableStateOf(if (s.onboarded) Tela.painel else Tela.entrada) }
    when (tela) {
        Tela.entrada -> Entrada(engine) { engine.store.update { it.copy(onboarded = true) }; tela = Tela.painel }
        Tela.painel -> Painel(engine) { tela = it }
        Tela.termo -> TermoTela(engine) { tela = Tela.painel }
        Tela.pastas -> Pastas(engine) { tela = Tela.painel }
        Tela.ajustes -> Ajustes(engine, onSair = { engine.studio.sair(); engine.store.update { it.copy(onboarded = false) }; tela = Tela.entrada }) { tela = Tela.painel }
        Tela.preta -> TelaPreta(engine) { tela = Tela.painel }
    }
}
