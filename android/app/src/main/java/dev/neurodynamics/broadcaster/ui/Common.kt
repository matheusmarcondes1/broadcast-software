package dev.neurodynamics.broadcaster.ui

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter

/**
 * Uma superfície de vidro sobre o preto: um véu claro quase invisível e
 * uma borda que acende em cima (a luz vem de cima). Sem blur: no celular
 * que já está gravando em 4K, blur em tempo real só esquenta.
 */
fun Modifier.glass(radius: Dp = 22.dp, tint: Color = Nd.Glass): Modifier {
    val shape = RoundedCornerShape(radius)
    return this
        .clip(shape)
        .background(Brush.verticalGradient(listOf(tint.copy(alpha = tint.alpha * 1.6f), tint.copy(alpha = tint.alpha * 0.5f))))
        .border(1.dp, Brush.verticalGradient(listOf(Color(0x33E8EDEB), Color(0x0AE8EDEB))), shape)
}

/** Um botão de vidro com ícone e texto; [accent] pinta o ícone (Synapse por padrão). */
@Composable
fun GlassButton(
    icon: ImageVector,
    text: String,
    modifier: Modifier = Modifier,
    accent: Color = Nd.Ink,
    filled: Color? = null,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier
            .clip(shape)
            .then(if (filled != null) Modifier.background(filled) else Modifier.glass(18.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(icon, null, tint = if (filled != null) Nd.CortexDark else accent, modifier = Modifier.size(26.dp))
        Text(text, style = MaterialTheme.typography.labelLarge, color = if (filled != null) Nd.CortexDark else Nd.Ink)
    }
}

/** Uma linha de ajuste: rótulo à esquerda, controle à direita. */
@Composable
fun SettingRow(label: String, detail: String? = null, trailing: @Composable () -> Unit) {
    Row(Modifier.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f)) {
            Text(label, style = MaterialTheme.typography.bodyLarge, color = Nd.Ink)
            detail?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Nd.Nevoa) }
        }
        trailing()
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleMedium, color = Nd.Ink, modifier = modifier.padding(top = 18.dp, bottom = 4.dp))
}

/** Um seletor de duas a quatro opções, em vidro. */
@Composable
fun Segmented(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    Row(Modifier.glass(12.dp).padding(3.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        options.forEach { (value, label) ->
            val on = value == selected
            Box(
                Modifier
                    .clip(RoundedCornerShape(9.dp))
                    .background(if (on) Nd.Synapse else Color.Transparent)
                    .clickable(role = Role.RadioButton) { onSelect(value) }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
            ) {
                Text(label, style = MaterialTheme.typography.labelLarge, color = if (on) Nd.CortexDark else Nd.Ink)
            }
        }
    }
}

fun qr(text: String, size: Int = 512): ImageBitmap {
    val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size, mapOf(EncodeHintType.MARGIN to 1))
    val px = IntArray(size * size)
    for (y in 0 until size) for (x in 0 until size) px[y * size + x] = if (m[x, y]) android.graphics.Color.BLACK else android.graphics.Color.WHITE
    return Bitmap.createBitmap(px, size, size, Bitmap.Config.ARGB_8888).asImageBitmap()
}

fun tempo(s: Long): String = if (s >= 3600) "%d:%02d:%02d".format(s / 3600, s / 60 % 60, s % 60) else "%02d:%02d".format(s / 60, s % 60)

fun tamanho(b: Long): String = when {
    b >= 1_000_000_000 -> "%.1f GB".format(b / 1e9).replace('.', ',')
    b >= 1_000_000 -> "%.0f MB".format(b / 1e6)
    else -> "%.0f kB".format(b / 1e3)
}

fun graus(t: Float): String = "%.0f °C".format(t)
