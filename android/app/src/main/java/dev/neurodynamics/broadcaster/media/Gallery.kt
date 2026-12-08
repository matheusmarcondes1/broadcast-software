package dev.neurodynamics.broadcaster.media

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.os.StatFs
import android.util.Size
import android.provider.MediaStore
import dev.neurodynamics.broadcaster.core.Logs
import kotlinx.serialization.Serializable
import java.io.InputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Uma gravação ou foto do Broadcaster na galeria do celular. */
@Serializable
data class MediaItem(val id: Long, val name: String, val kind: String, val bytes: Long, val dateMs: Long, val durationMs: Long? = null)

/**
 * As gravações e as fotos vão direto para a galeria (Filmes e Imagens,
 * pasta "NeuroDynamics Broadcaster"): ficam mesmo se o app for
 * desinstalado e aparecem no Google Fotos. Sem permissão de armazenamento.
 */
class Gallery(private val context: Context) {
    private val resolver get() = context.contentResolver
    private val stamp get() = SimpleDateFormat("yyyy-MM-dd HH.mm.ss", Locale("pt", "BR")).format(Date())

    /** Uma gravação aberta: o descritor para o MP4 e o que fazer no fim. */
    inner class Recording(val uri: Uri, val name: String, private val pfd: ParcelFileDescriptor) {
        val fd: java.io.FileDescriptor get() = pfd.fileDescriptor

        /** Fecha e publica (ou apaga, se nada foi gravado). */
        fun finish(keep: Boolean) {
            try { pfd.close() } catch (_: Exception) {}
            try {
                if (keep) resolver.update(uri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
                else resolver.delete(uri, null, null)
            } catch (e: Exception) { Logs.e("Fechando a gravação na galeria", e) }
        }
    }

    fun newRecording(): Recording? = try {
        val name = "Broadcaster $stamp.mp4"
        val values = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, name)
            put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/" + FOLDER)
            put(MediaStore.Video.Media.IS_PENDING, 1)
        }
        val uri = resolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values)!!
        val pfd = resolver.openFileDescriptor(uri, "rw")!!
        Recording(uri, name, pfd)
    } catch (e: Exception) {
        Logs.e("Não criou a gravação na galeria", e); null
    }

    /** Salva uma foto (JPEG) e devolve o nome. */
    fun savePhoto(bmp: Bitmap, quality: Int = 94): String? = try {
        val name = "Broadcaster $stamp.jpg"
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, name)
            put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
            put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + FOLDER)
            put(MediaStore.Images.Media.IS_PENDING, 1)
        }
        val uri = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values)!!
        resolver.openOutputStream(uri)!!.use { bmp.compress(Bitmap.CompressFormat.JPEG, quality, it) }
        resolver.update(uri, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
        name
    } catch (e: Exception) {
        Logs.e("Não salvou a foto", e); null
    }

    /** As gravações e fotos do Broadcaster, mais novas primeiro (para o estúdio copiar para o PC). */
    fun list(limit: Int = 200): List<MediaItem> {
        val out = mutableListOf<MediaItem>()
        fun query(uri: Uri, kind: String, path: String) {
            val proj = arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.SIZE,
                MediaStore.MediaColumns.DATE_ADDED, MediaStore.MediaColumns.DURATION)
            try {
                resolver.query(uri, proj, "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ?", arrayOf("$path/$FOLDER%"),
                    "${MediaStore.MediaColumns.DATE_ADDED} DESC")?.use { c ->
                    while (c.moveToNext() && out.size < limit) {
                        out += MediaItem(c.getLong(0), c.getString(1), kind, c.getLong(2), c.getLong(3) * 1000,
                            if (c.isNull(4)) null else c.getLong(4))
                    }
                }
            } catch (e: Exception) { Logs.w("Lista da galeria: ${e.message}") }
        }
        query(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), "video", Environment.DIRECTORY_MOVIES)
        query(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), "foto", Environment.DIRECTORY_PICTURES)
        return out.sortedByDescending { it.dateMs }
    }

    private fun uri(kind: String, id: Long): Uri {
        val base = if (kind == "foto") MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        else MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        return ContentUris.withAppendedId(base, id)
    }

    fun open(kind: String, id: Long): InputStream? = try {
        resolver.openInputStream(uri(kind, id))
    } catch (e: Exception) { Logs.w("Abrindo item da galeria: ${e.message}"); null }

    /** A miniatura que a galeria do Android já guarda (o lado maior com [size] px). */
    fun thumbnail(kind: String, id: Long, size: Int): Bitmap? = try {
        resolver.loadThumbnail(uri(kind, id), Size(size, size), null)
    } catch (e: Exception) { Logs.w("Miniatura da galeria: ${e.message}"); null }

    fun freeBytes(): Long = try { StatFs(Environment.getExternalStorageDirectory().path).availableBytes } catch (_: Exception) { -1 }

    companion object { const val FOLDER = "NeuroDynamics Broadcaster" }
}
