package dev.neurodynamics.broadcaster.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.neurodynamics.broadcaster.R

/**
 * As cores da marca (tokens.css do repositório brand). O fundo é preto
 * de verdade: na tela AMOLED do Note10+, pixel preto é pixel apagado.
 */
object Nd {
    val SurfaceShape = RoundedCornerShape(4.dp)
    val Black = Color(0xFF000000)
    val Void = Color(0xFF050807)
    val Painel = Color(0xFF0B1210)
    val Cortex = Color(0xFF00594F)
    val CortexDark = Color(0xFF00352F)
    val CortexMedium = Color(0xFFA9CCC4)
    val CortexLight = Color(0xFFE3EFEC)
    val Synapse = Color(0xFFCEDC00)
    val Ink = Color(0xFFE8EDEB)
    val Nevoa = Color(0xFF9AA5A1)
    val Grafite = Color(0xFF616C68)
    val Line = Color(0x14E8EDEB)
    val Line2 = Color(0x29E8EDEB)
    val Glass = Color(0x0FFFFFFF)
    val Rec = Color(0xFFFF4F61)      // Impulso
    val RecDim = Color(0xFF6E0A1A)
    val Ok = Color(0xFF00F59B)
    val Warn = Color(0xFFFFAA00)
    val WarnTx = Color(0xFFFFD470)
    val Bad = Color(0xFFFF2D20)
    val BadTx = Color(0xFFFF948C)
    val Info = Color(0xFF00C8FF)
}

@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun archivo(w: Int) = Font(R.font.archivo, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))
@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun nroSerif(w: Int) = Font(R.font.nro_serif, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))

val Display = FontFamily(archivo(400), archivo(500), archivo(600), archivo(700))
val Body = FontFamily(nroSerif(400), nroSerif(500), nroSerif(600), nroSerif(700))

private val typography = Typography(
    displaySmall = TextStyle(fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 34.sp, letterSpacing = (-0.6).sp),
    headlineSmall = TextStyle(fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, letterSpacing = (-0.3).sp),
    titleLarge = TextStyle(fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 20.sp),
    titleMedium = TextStyle(fontFamily = Display, fontWeight = FontWeight.Medium, fontSize = 16.sp),
    titleSmall = TextStyle(fontFamily = Body, fontWeight = FontWeight.SemiBold, fontSize = 14.sp),
    bodyLarge = TextStyle(fontFamily = Body, fontSize = 16.sp),
    bodyMedium = TextStyle(fontFamily = Body, fontSize = 14.sp),
    bodySmall = TextStyle(fontFamily = Body, fontSize = 12.sp),
    labelLarge = TextStyle(fontFamily = Body, fontWeight = FontWeight.SemiBold, fontSize = 14.sp),
    labelMedium = TextStyle(fontFamily = Body, fontWeight = FontWeight.Medium, fontSize = 12.sp),
    labelSmall = TextStyle(fontFamily = Body, fontWeight = FontWeight.Medium, fontSize = 11.sp),
)

private val colors = darkColorScheme(
    primary = Nd.Synapse,
    onPrimary = Nd.CortexDark,
    secondary = Nd.CortexMedium,
    onSecondary = Nd.Void,
    tertiary = Nd.Cortex,
    background = Nd.Black,
    onBackground = Nd.Ink,
    surface = Nd.Void,
    onSurface = Nd.Ink,
    surfaceVariant = Color(0xFF111917),
    onSurfaceVariant = Nd.Nevoa,
    surfaceContainerLow = Color(0xFF070B0A),
    surfaceContainer = Color(0xFF0B1210),
    surfaceContainerHigh = Color(0xFF111917),
    surfaceContainerHighest = Color(0xFF17211E),
    outline = Color(0xFF2A3431),
    outlineVariant = Color(0xFF1B2422),
    error = Nd.Bad,
)

@Composable
fun BroadcasterTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors, typography = typography, content = content)
}
