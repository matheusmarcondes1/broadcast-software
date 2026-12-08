package dev.neurodynamics.broadcaster.core

/**
 * As contas da orientação, separadas do Android para dar para testar.
 *
 * A matriz do SurfaceTexture já entrega a imagem da câmera de pé com o
 * celular em retrato (a "imagem natural"). O que sobra é girar o que o
 * acelerômetro diz, de acordo com a orientação escolhida: horizontal pede
 * quadro deitado; vertical, quadro em pé.
 */
object Orientation {
    /**
     * Os graus (no sentido horário) aplicados sobre a imagem natural.
     * [lastLandscape]: 90 ou 270, a última vez que o celular esteve deitado;
     * [lastPortrait]: 0 ou 180.
     */
    fun rotation(naturalPortrait: Boolean, wantLandscape: Boolean, lastLandscape: Int, lastPortrait: Int, flip: Boolean): Int {
        // com a imagem natural em pé, quadro deitado pede um quarto de volta
        val needsQuarter = wantLandscape == naturalPortrait
        var r = if (needsQuarter) lastLandscape else lastPortrait
        if (flip) r += 180
        return ((r % 360) + 360) % 360
    }

    /** O tamanho do quadro de pé depois de girar, a partir do tamanho do buffer da câmera. */
    fun frameSize(camW: Int, camH: Int, naturalPortrait: Boolean, rotation: Int): Pair<Int, Int> {
        val (nw, nh) = if (naturalPortrait) minOf(camW, camH) to maxOf(camW, camH) else maxOf(camW, camH) to minOf(camW, camH)
        return if (rotation % 180 == 90) nh to nw else nw to nh
    }

    /** Durante a gravação ou a live, só vale meia-volta (o formato do quadro não muda). */
    fun allowedWhileBusy(from: Int, to: Int): Boolean = ((to - from) % 180 + 180) % 180 == 0
}
