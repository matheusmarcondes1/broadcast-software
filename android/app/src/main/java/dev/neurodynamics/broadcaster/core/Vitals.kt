package dev.neurodynamics.broadcaster.core

import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * O histórico de bateria e temperatura (um ponto a cada 30 s, três horas)
 * e a previsão: a reta dos últimos 20 minutos diz quanto tempo falta para
 * a bateria acabar (ou encher) e para onde a temperatura vai.
 */
class Vitals(private val capacity: Int = 360) {
    private val points = ArrayDeque<VitalPoint>()

    @Synchronized
    fun add(p: VitalPoint) {
        points.addLast(p)
        while (points.size > capacity) points.removeFirst()
    }

    @Synchronized
    fun history(): List<VitalPoint> = points.toList()

    /** O resumo para a barra de status. [headroom]: a folga térmica do Android, se houver. */
    @Synchronized
    fun summary(nowSec: Long, headroom: Float? = null): VitalsSummary {
        val last = points.lastOrNull() ?: return VitalsSummary(headroom = headroom)
        val window = points.filter { nowSec - it.t <= WINDOW_SEC && it.charging == last.charging }
        var eta: Int? = null
        var kind: String? = null
        var rate: Float? = null
        if (window.size >= 4 && window.last().t - window.first().t >= MIN_SPAN_SEC) {
            val slopePerSec = slope(window.map { it.t.toDouble() }, window.map { it.battery.toDouble() })
            rate = (slopePerSec * 3600).toFloat()
            if (slopePerSec < -1e-5 && !last.charging) {
                eta = (last.battery / -slopePerSec / 60).roundToInt(); kind = "descarga"
            } else if (slopePerSec > 1e-5 && last.charging && last.battery < 100) {
                eta = ((100 - last.battery) / slopePerSec / 60).roundToInt(); kind = "carga"
            } else if (last.charging && slopePerSec < -1e-5) {
                // carregando e mesmo assim caindo: o carregador não dá conta
                eta = (last.battery / -slopePerSec / 60).roundToInt(); kind = "descarga"
            }
        }
        val tWindow = points.filter { nowSec - it.t <= 600 }
        val trend = if (tWindow.size >= 4 && tWindow.last().t - tWindow.first().t >= 180)
            (slope(tWindow.map { it.t.toDouble() }, tWindow.map { it.temperature.toDouble() }) * 600).toFloat() else null

        val (level, reason) = when {
            last.temperature >= TEMP_CRITICAL || last.thermal >= 4 ->
                "critico" to "Celular muito quente (${fmt(last.temperature)} °C): o Android vai limitar a câmera"
            last.battery in 0..8 && !last.charging -> "critico" to "Bateria em ${last.battery}%"
            last.charging && (rate ?: 0f) < -2f -> "aviso" to "Carregando e mesmo assim caindo: use um carregador de parede"
            last.temperature >= TEMP_WARN || last.thermal >= 2 ->
                "aviso" to "Esquentando (${fmt(last.temperature)} °C)" + (trend?.takeIf { it > 0.4f }?.let { ", subindo ${fmt(it)} °C a cada 10 min" } ?: "")
            kind == "descarga" && (eta ?: Int.MAX_VALUE) < 30 -> "aviso" to "A bateria acaba em ${eta} min"
            else -> "ok" to null
        }
        return VitalsSummary(eta, kind, rate?.let { r -> (r * 10).roundToInt() / 10f }, trend?.let { (it * 10).roundToInt() / 10f },
            level = level, reason = reason, headroom = headroom)
    }

    private fun fmt(v: Float) = "%.1f".format(v).replace('.', ',')

    companion object {
        const val TEMP_WARN = 41f
        const val TEMP_CRITICAL = 45f
        const val WINDOW_SEC = 20 * 60L
        const val MIN_SPAN_SEC = 5 * 60L

        /** A inclinação da reta de mínimos quadrados. */
        fun slope(x: List<Double>, y: List<Double>): Double {
            val n = x.size
            if (n < 2) return 0.0
            val mx = x.average(); val my = y.average()
            var num = 0.0; var den = 0.0
            for (i in 0 until n) { num += (x[i] - mx) * (y[i] - my); den += (x[i] - mx) * (x[i] - mx) }
            return if (abs(den) < 1e-9) 0.0 else num / den
        }
    }
}
