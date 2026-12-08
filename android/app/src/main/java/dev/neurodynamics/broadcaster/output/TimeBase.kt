package dev.neurodynamics.broadcaster.output

import android.media.MediaCodec

/**
 * Zera o relógio de uma saída: começa no primeiro quadro-chave de vídeo e
 * descarta o que vier antes. Áudio e vídeo usam o mesmo zero.
 */
class TimeBase {
    private var baseUs = -1L
    private var lastV = -1L
    private var lastA = -1L
    val started get() = baseUs >= 0

    fun reset() { baseUs = -1; lastV = -1; lastA = -1 }

    /** O BufferInfo com o tempo da saída, ou null para descartar. */
    fun video(info: MediaCodec.BufferInfo): MediaCodec.BufferInfo? {
        if (baseUs < 0) {
            if (info.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME == 0) return null
            baseUs = info.presentationTimeUs
        }
        val t = info.presentationTimeUs - baseUs
        if (t < 0 || t <= lastV) return null
        lastV = t
        return MediaCodec.BufferInfo().apply { set(0, info.size, t, info.flags) }
    }

    fun audio(info: MediaCodec.BufferInfo): MediaCodec.BufferInfo? {
        if (baseUs < 0) return null
        val t = info.presentationTimeUs - baseUs
        if (t < 0 || t <= lastA) return null
        lastA = t
        return MediaCodec.BufferInfo().apply { set(0, info.size, t, info.flags) }
    }
}
