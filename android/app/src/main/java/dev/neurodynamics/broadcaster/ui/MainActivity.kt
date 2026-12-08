package dev.neurodynamics.broadcaster.ui

import android.Manifest
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.addCallback
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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

/**
 * O app do celular gravador. Duas telas só: a entrada (em pé, com o login
 * do SOMA) e a tela preta do gravador. Todo o resto mora no controle e no
 * estúdio do computador.
 */
class MainActivity : ComponentActivity() {
    private val needed = buildList {
        add(Manifest.permission.CAMERA)
        add(Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        addAll(bluetooth)
    }
    private var granted by mutableStateOf(false)

    private val ask = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        granted = hasAll()
        if (granted) BroadcastService.start(this)
    }

    private val askBt = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        Engine.peek()?.gimbalScan()
    }

    /** O OM7 pede Bluetooth; se a pessoa negou na entrada, pede de novo quando ela tocar em Buscar. */
    fun askBluetooth() = askBt.launch(bluetooth.toTypedArray())

    fun hasBluetooth() = bluetooth.all { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }

    private fun hasAll() = listOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
        .all { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }

    /** A entrada fica em pé; o gravador acompanha o celular no gimbal. */
    fun lockPortrait(on: Boolean) {
        requestedOrientation = if (on) ActivityInfo.SCREEN_ORIENTATION_PORTRAIT else ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR
    }

    /** O brilho da tela: no mínimo enquanto está preta, o do sistema quando alguém mexe. */
    fun dim(on: Boolean) {
        val lp = window.attributes
        val want = if (on) 0.01f else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        if (lp.screenBrightness != want) { lp.screenBrightness = want; window.attributes = lp }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        immersive()
        // voltar não fecha o app sem querer: gravando ou ao vivo, não sai; parado, pede o segundo toque
        onBackPressedDispatcher.addCallback(this) {
            val st = Engine.peek()?.state?.value
            val busy = st != null && (st.record.active || st.live.state == "ao_vivo" || st.live.state == "conectando" || st.live.state == "reconectando")
            val now = System.currentTimeMillis()
            when {
                busy -> Toast.makeText(this@MainActivity, "Pare a gravação e a live antes de sair", Toast.LENGTH_SHORT).show()
                now - lastBack < 2500 -> finish()
                else -> { lastBack = now; Toast.makeText(this@MainActivity, "Para sair, volte de novo", Toast.LENGTH_SHORT).show() }
            }
        }
        granted = hasAll()
        if (granted) BroadcastService.start(this)
        val engine = Engine.get(this)
        setContent {
            BroadcasterTheme {
                Box(Modifier.fillMaxSize().background(Nd.Black)) {
                    if (!granted) Permissoes { ask.launch(needed.toTypedArray()) }
                    else App(engine, this@MainActivity)
                }
            }
        }
    }

    private var lastBack = 0L

    /** Tela cheia: as barras do Android só aparecem com um deslize na borda e somem sozinhas. */
    private fun immersive() {
        WindowCompat.getInsetsController(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onResume() {
        super.onResume()
        immersive()
    }

    // depois de um pedido de permissão, do teclado ou de outro app, as barras voltam: esconde de novo
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) immersive()
    }

    override fun onPause() {
        super.onPause()
        dim(false)
    }
}

@Composable
private fun Permissoes(onAsk: () -> Unit) {
    LaunchedEffect(Unit) { onAsk() }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(Modifier.widthIn(max = 420.dp).padding(32.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text("O Broadcaster precisa da câmera e do microfone", style = MaterialTheme.typography.headlineSmall, color = Nd.Ink)
            Text("Eles ficam ligados enquanto o app estiver aberto. Nada sai do celular sem alguém mandar pelo controle ou pelo estúdio.",
                style = MaterialTheme.typography.bodyMedium, color = Nd.Nevoa)
            Button(onClick = onAsk, modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = Nd.Synapse, contentColor = Nd.CortexDark)) { Text("Permitir") }
        }
    }
}

@Composable
fun App(engine: Engine, activity: MainActivity) {
    val s by engine.store.flow.collectAsState()
    var entrada by remember { mutableStateOf(!s.onboarded) }
    LaunchedEffect(entrada) { activity.lockPortrait(entrada); if (entrada) activity.dim(false) }
    if (entrada) Entrada(engine) { engine.store.update { it.copy(onboarded = true) }; entrada = false }
    else Gravador(engine, activity, onConta = { entrada = true })
}
