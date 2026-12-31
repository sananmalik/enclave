package app.enclaveweb.enclave

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

/** Runs while a call is on, so Android keeps the microphone and the connection alive when the screen is off or another app is open. */
class CallService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == END) { onEnd?.invoke() ?: stopSelf(); return START_NOT_STICKY }
        val title = intent?.getStringExtra("title") ?: "Enclave"
        val end = PendingIntent.getService(this, 1, Intent(this, CallService::class.java).setAction(END), PendingIntent.FLAG_IMMUTABLE)
        val note = note(this, title, "Voice call").setOngoing(true).setUsesChronometer(false)
            .addAction(Notification.Action.Builder(null, "End call", end).build()).build()
        try {
            if (Build.VERSION.SDK_INT >= 30) startForeground(1, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(1, note)
        } catch (_: Exception) { stopSelf() } // Android says no: the call still works while the app is open
        return START_NOT_STICKY
    }
    /** The app was swiped away: nothing is left that could run the call. */
    override fun onTaskRemoved(rootIntent: Intent?) { stopSelf() }

    companion object {
        private const val END = "end"
        private const val ON = "call"
        var onEnd: (() -> Unit)? = null

        fun start(c: Context, title: String) {
            try { c.startForegroundService(Intent(c, CallService::class.java).putExtra("title", title)) } catch (_: Exception) { /* not from the background */ }
        }
        fun stop(c: Context) { c.stopService(Intent(c, CallService::class.java)) }

        private fun note(c: Context, title: String, text: String): Notification.Builder {
            Notices.manager(c).createNotificationChannel(NotificationChannel(ON, "Call in progress", NotificationManager.IMPORTANCE_LOW))
            val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
            return Notification.Builder(c, ON).setSmallIcon(R.drawable.ic_call).setContentTitle(title).setContentText(text).setContentIntent(open)
                .setCategory(Notification.CATEGORY_CALL).setVisibility(Notification.VISIBILITY_PRIVATE).setColor(Notices.BLUE)
        }
    }
}
