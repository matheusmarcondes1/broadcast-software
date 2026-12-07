package dev.neurodynamics.broadcaster.core

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import dev.neurodynamics.broadcaster.R
import dev.neurodynamics.broadcaster.remote.Discovery
import dev.neurodynamics.broadcaster.remote.RemoteServer
import dev.neurodynamics.broadcaster.ui.MainActivity

/**
 * Mantém tudo ligado com a tela apagada: a câmera, o microfone, o servidor
 * do controle e as saídas. O celular fica por conta do Broadcaster.
 */
class BroadcastService : Service() {
    private var engine: Engine? = null
    private var server: RemoteServer? = null
    private var discovery: Discovery? = null
    private var wake: PowerManager.WakeLock? = null
    private var wifi: WifiManager.WifiLock? = null
    private var multicast: WifiManager.MulticastLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Broadcaster ligado", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n: Notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle("NeuroDynamics Broadcaster")
            .setContentText("Câmera e controle remoto ligados")
            .setOngoing(true)
            .setContentIntent(open)
            .build()
        ServiceCompat.startForeground(this, 1, n,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)

        wake = (getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "broadcaster:engine").apply { acquire() }
        val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        @Suppress("DEPRECATION")
        wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "broadcaster:wifi").apply { acquire() }
        multicast = wm.createMulticastLock("broadcaster:discovery").apply { setReferenceCounted(false); acquire() }

        val e = Engine.get(this)
        engine = e
        e.start()
        server = RemoteServer(this, e).also { it.start() }
        discovery = Discovery(e).also { it.start() }
        running = true
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopSelf(); return START_NOT_STICKY }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        discovery?.stop()
        server?.stop()
        engine?.stop()
        wake?.let { if (it.isHeld) it.release() }
        wifi?.let { if (it.isHeld) it.release() }
        multicast?.let { if (it.isHeld) it.release() }
        super.onDestroy()
    }

    companion object {
        const val CHANNEL = "broadcaster"
        const val ACTION_STOP = "dev.neurodynamics.broadcaster.STOP"
        @Volatile var running = false
            private set

        fun start(context: Context) {
            context.startForegroundService(Intent(context, BroadcastService::class.java))
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, BroadcastService::class.java))
        }
    }
}
