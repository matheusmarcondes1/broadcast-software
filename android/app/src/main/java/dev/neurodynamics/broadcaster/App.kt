package dev.neurodynamics.broadcaster

import android.app.Application
import dev.neurodynamics.broadcaster.core.Logs
import java.io.File

/** Guarda o último erro fatal num arquivo, para o controle e o relatório mostrarem depois. */
class App : Application() {
    override fun onCreate() {
        super.onCreate()
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            try {
                File(filesDir, "ultimo-erro.txt").writeText(
                    "${java.time.Instant.now()} [${t.name}]\n${e.stackTraceToString()}\n\n${Logs.text().takeLast(20000)}"
                )
            } catch (_: Exception) {}
            previous?.uncaughtException(t, e)
        }
    }
}
