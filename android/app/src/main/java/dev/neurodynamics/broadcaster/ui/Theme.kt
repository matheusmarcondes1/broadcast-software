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
import androidx.compose.ui.unit.sp
import dev.neurodynamics.broadcaster.R

/** As cores da marca (design-system/tokens.css), chapadas. */
object Nd {
    val Cortex = Color(0xFF00594F)
    val CortexDark = Color(0xFF00352F)
    val CortexMedium = Color(0xFFA9CCC4)
    val CortexLight = Color(0xFFE3EFEC)
    val Accent = Color(0xFFCEDC00)
    val Sulco = Color(0xFF0B1210)
    val SulcoMedium = Color(0xFF1D1D1F)
    val SulcoLight = Color(0xFF616C68)
    val Pia = Color(0xFF9AA5A1)
    val Medula = Color(0xFFF7F4EE)
    val Rec = Color(0xFFE5484D)
    val Live = Color(0xFFE5484D)
    val Warn = Color(0xFFF5A524)
}

@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun archivo(w: Int) = Font(R.font.archivo, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))
@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun instrument(w: Int) = Font(R.font.instrument_sans, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))

val Display = FontFamily(archivo(400), archivo(500), archivo(600), archivo(700))
val Body = FontFamily(instrument(400), instrument(500), instrument(600))

private val typography = Typography(
    displaySmall = TextStyle(fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 34.sp, letterSpacing = (-0.4).sp),
    headlineSmall = TextStyle(fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 24.sp),
    titleLarge = TextStyle(fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 20.sp),
    titleMedium = TextStyle(fontFamily = Display, fontWeight = FontWeight.Medium, fontSize = 16.sp),
    titleSmall = TextStyle(fontFamily = Body, fontWeight = FontWeight.SemiBold, fontSize = 14.sp),
    bodyLarge = TextStyle(fontFamily = Body, fontSize = 16.sp),
    bodyMedium = TextStyle(fontFamily = Body, fontSize = 14.sp),
    bodySmall = TextStyle(fontFamily = Body, fontSize = 12.sp),
    labelLarge = TextStyle(fontFamily = Body, fontWeight = FontWeight.SemiBold, fontSize = 14.sp),
    labelMedium = TextStyle(fontFamily = Body, fontWeight = FontWeight.Medium, fontSize = 12.sp),
    labelSmall = TextStyle(fontFamily = Body, fontWeight = FontWeight.Medium, fontSize = 11.sp, letterSpacing = 0.4.sp),
)

private val colors = darkColorScheme(
    primary = Nd.Accent,
    onPrimary = Nd.Sulco,
    secondary = Nd.CortexMedium,
    onSecondary = Nd.Sulco,
    tertiary = Nd.Cortex,
    background = Nd.Sulco,
    onBackground = Nd.Medula,
    surface = Color(0xFF111A18),
    onSurface = Nd.Medula,
    surfaceVariant = Color(0xFF1A2623),
    onSurfaceVariant = Nd.CortexMedium,
    surfaceContainer = Color(0xFF14201D),
    surfaceContainerHigh = Color(0xFF1A2623),
    surfaceContainerHighest = Color(0xFF213130),
    outline = Color(0xFF2E3B38),
    outlineVariant = Color(0xFF26322F),
    error = Nd.Rec,
)

@Composable
fun BroadcasterTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors, typography = typography, content = content)
}
