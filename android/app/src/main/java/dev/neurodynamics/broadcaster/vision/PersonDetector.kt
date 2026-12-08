package dev.neurodynamics.broadcaster.vision

import android.content.Context
import android.graphics.Bitmap
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.objectdetector.ObjectDetector
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.ptz.Box

/**
 * Acha pessoas num quadro pequeno (MediaPipe, EfficientDet-Lite0, no próprio
 * celular). Só é criado quando uma cena de seguir vai ao ar e é fechado
 * quando ela sai, para não ocupar memória nem processador à toa.
 */
class PersonDetector(context: Context) {
    private val detector: ObjectDetector? = try {
        val base = BaseOptions.builder()
            .setModelAssetPath("models/efficientdet_lite0.tflite")
            .setDelegate(Delegate.CPU)
            .build()
        val opts = ObjectDetector.ObjectDetectorOptions.builder()
            .setBaseOptions(base)
            .setRunningMode(RunningMode.IMAGE)
            .setMaxResults(8)
            .setScoreThreshold(0.35f)
            .setCategoryAllowlist(listOf("person"))
            .build()
        ObjectDetector.createFromOptions(context, opts)
    } catch (e: Throwable) {
        Logs.e("Detector de pessoas indisponível", e)
        null
    }

    val available get() = detector != null
    @Volatile var lastMs = 0L
        private set

    fun detect(bitmap: Bitmap): List<Detection> {
        val d = detector ?: return emptyList()
        val t0 = System.nanoTime()
        val result = d.detect(BitmapImageBuilder(bitmap).build())
        lastMs = (System.nanoTime() - t0) / 1_000_000
        val w = bitmap.width.toFloat(); val h = bitmap.height.toFloat()
        return result.detections().mapNotNull { det ->
            val r = det.boundingBox()
            val score = det.categories().firstOrNull()?.score() ?: 0f
            val b = Box(r.left / w, r.top / h, r.width() / w, r.height() / h).clampToUnit()
            // descarta caixas minúsculas (ruído) e as que são a sala inteira
            if (b.h < 0.06f || b.area > 0.9f) null else Detection(b, score)
        }
    }

    fun close() { try { detector?.close() } catch (_: Exception) {} }
}
