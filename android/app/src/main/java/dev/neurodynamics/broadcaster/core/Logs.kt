package dev.neurodynamics.broadcaster.core

import android.util.Log
import kotlinx.serialization.Serializable
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Serializable
data class LogLine(val t: Long, val level: String, val msg: String)

/**
 * O registro do app: vai para o logcat e fica nas últimas 600 linhas, para
 * o controle mostrar em Diagnóstico e para o relatório que você me manda.
 */
object Logs {
    private const val TAG = "Broadcaster"
    private val lines = ArrayDeque<LogLine>()
    var listener: ((LogLine) -> Unit)? = null

    private fun add(level: String, msg: String) {
        val l = LogLine(System.currentTimeMillis(), level, msg)
        synchronized(lines) {
            lines.addLast(l)
            while (lines.size > 600) lines.removeFirst()
        }
        listener?.invoke(l)
    }

    fun i(msg: String) { Log.i(TAG, msg); add("i", msg) }
    fun w(msg: String) { Log.w(TAG, msg); add("w", msg) }
    fun e(msg: String, t: Throwable? = null) {
        Log.e(TAG, msg, t)
        add("e", if (t != null) "$msg: ${t.javaClass.simpleName}: ${t.message}" else msg)
    }

    fun snapshot(): List<LogLine> = synchronized(lines) { lines.toList() }

    fun text(): String {
        val f = SimpleDateFormat("HH:mm:ss.SSS", Locale.US)
        return snapshot().joinToString("\n") { "${f.format(Date(it.t))} ${it.level.uppercase()} ${it.msg}" }
    }
}
