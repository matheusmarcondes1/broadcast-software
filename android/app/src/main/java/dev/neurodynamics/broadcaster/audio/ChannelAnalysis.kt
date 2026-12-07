package dev.neurodynamics.broadcaster.audio

import kotlinx.serialization.Serializable
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.sqrt

/**
 * O diagnóstico dos canais de um receptor com dois microfones, portado do
 * Aurora (src/core/audio/channel-analysis.ts):
 * - Estéreo: Mic 1 e Mic 2 em canais diferentes: falando num mic, um canal
 *   fica bem mais alto e a correlação é baixa;
 * - Mono (o padrão de fábrica): os dois mics misturados nos dois canais,
 *   correlação ≈ 1 e o mesmo volume;
 * - Safety Track (A2): o mesmo sinal nos dois canais, um 6 dB mais baixo.
 */
data class ChannelSample(val levels: FloatArray, val corr: Float)

@Serializable
data class ChannelVerdict(
    /** insufficient, single-channel, mono, safety-track, separated, ambiguous */
    val kind: String,
    val dominant: Int? = null,
    val corr: Float? = null,
    val levelDiffDb: Float? = null,
)

object ChannelAnalysis {
    fun analyze(samples: List<ChannelSample>, gate: Float = 0.01f, minFrames: Int = 20): ChannelVerdict {
        if (samples.isNotEmpty() && samples.all { it.levels.size < 2 }) return ChannelVerdict("single-channel")
        val voiced = samples.filter { it.levels.size >= 2 && max(it.levels[0], it.levels[1]) > gate }
        if (voiced.size < minFrames) return ChannelVerdict("insufficient")
        var sumL = 0.0; var sumR = 0.0; var sumCorr = 0.0; var n = 0
        for (s in voiced) {
            sumL += s.levels[0] * s.levels[0]
            sumR += s.levels[1] * s.levels[1]
            if (s.corr.isFinite()) { sumCorr += s.corr; n++ }
        }
        val levelL = sqrt(sumL / voiced.size)
        val levelR = sqrt(sumR / voiced.size)
        val diff = (20 * log10(max(levelL, 1e-9) / max(levelR, 1e-9))).toFloat()
        val corr = if (n > 0) (sumCorr / n).toFloat() else 0f
        if (corr > 0.95f) {
            if (abs(diff) < 2f) return ChannelVerdict("mono", corr = corr, levelDiffDb = diff)
            if (abs(abs(diff) - 6f) < 2.5f) return ChannelVerdict("safety-track", corr = corr, levelDiffDb = diff)
        }
        if (abs(diff) >= 6f) return ChannelVerdict("separated", dominant = if (diff > 0) 0 else 1, corr = corr, levelDiffDb = diff)
        return ChannelVerdict("ambiguous", corr = corr, levelDiffDb = diff)
    }

    /** O nível (RMS) de cada canal e a correlação entre eles, de um bloco intercalado L,R,L,R… */
    fun measure(pcm: ShortArray, frames: Int, channels: Int): ChannelSample {
        if (channels < 2) {
            var s = 0.0
            for (i in 0 until frames) { val v = pcm[i] / 32768.0; s += v * v }
            return ChannelSample(floatArrayOf(sqrt(s / max(frames, 1)).toFloat()), Float.NaN)
        }
        var sl = 0.0; var sr = 0.0; var slr = 0.0
        for (i in 0 until frames) {
            val l = pcm[2 * i] / 32768.0; val r = pcm[2 * i + 1] / 32768.0
            sl += l * l; sr += r * r; slr += l * r
        }
        val corr = if (sl > 0 && sr > 0) (slr / sqrt(sl * sr)).toFloat() else Float.NaN
        return ChannelSample(floatArrayOf(sqrt(sl / max(frames, 1)).toFloat(), sqrt(sr / max(frames, 1)).toFloat()), corr)
    }
}
