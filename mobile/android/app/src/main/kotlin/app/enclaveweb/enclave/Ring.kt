package app.enclaveweb.enclave

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import org.json.JSONObject
import kotlin.concurrent.thread

/**
 * Someone calls. One bell for the whole phone: the open app (Talk.kt) and the signal from outside (Notices.kt) ring the same one, so it never rings twice.
 * While the app is not on the screen there is a notification with Answer and Decline, and on a locked phone Android opens the call by itself.
 */
object Ring {
    private const val CHANNEL = "ring"
    private const val NOTE = 2
    private const val LONGEST = 50_000L // the server stops after 45 seconds
    private val main = Handler(Looper.getMainLooper())
    var id: String? = null; private set
    private var who = ""
    private var group = false
    private var from = 0L
    private var shown = false
    private var up = false // the service runs. Stopping it before it has begun would crash the app
    private var track: AudioTrack? = null

    /** From any thread. */
    fun start(context: Context, id: String, who: String, group: Boolean) = on {
        val c = context.applicationContext
        if (this.id != id) {
            end(c)
            this.id = id; this.who = who; this.group = group
            from = SystemClock.uptimeMillis()
            again.c = c
            sound(c)
        }
        if (!Notices.front) show(c)
    }
    /** only: just this call. Another one may have started meanwhile. */
    fun stop(context: Context, only: String? = null) = on { if (only == null || only == id) end(context.applicationContext) }
    /** The app came to the screen: it shows the call itself, the bell goes on. */
    fun front(context: Context) = on { if (id != null) hide(context.applicationContext) }

    /** The app left the screen while it rings. */
    fun back(context: Context) = on { if (id != null) show(context.applicationContext) }

    private fun on(work: () -> Unit) { if (Looper.myLooper() == Looper.getMainLooper()) work() else main.post(work) }
    private fun end(c: Context) {
        if (id == null) return
        id = null
        main.removeCallbacks(again)
        vibrator(c).cancel()
        quiet()
        hide(c)
    }
    private fun quiet() { track?.let { try { it.stop() } catch (_: IllegalStateException) { }; it.release() }; track = null }

    // ---------- sound ----------
    private val again = object : Runnable { lateinit var c: Context; override fun run() { sound(c) } }
    private fun vibrator(c: Context) = c.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    private fun sound(c: Context) {
        val now = id ?: return
        val on = SystemClock.uptimeMillis() - from
        if (on > LONGEST) return end(c)
        val mode = (c.getSystemService(Context.AUDIO_SERVICE) as AudioManager).ringerMode
        val how = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        if (mode != AudioManager.RINGER_MODE_SILENT) vibrator(c).vibrate(VibrationEffect.createWaveform(longArrayOf(0, 420, 180, 420), -1), how)
        if (mode == AudioManager.RINGER_MODE_NORMAL) try {
            quiet()
            val notes = Talk.TUNES.getValue("ring")
            track = AudioTrack.Builder().setAudioAttributes(how)
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(Talk.RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(notes.size * 2).build().also { it.write(notes, 0, notes.size); it.play() }
        } catch (_: Exception) { /* no sound: the screen still shows the call */ }
        main.postDelayed(again, 3200)
        if (shown && on > 3000) still(c, now)
    }
    /** Answered elsewhere, given up, or declined: no signal comes for that, so the phone asks while it rings. */
    private fun still(c: Context, call: String) {
        val kept = Notices.kept(c) ?: return
        thread {
            val r = try { Notices.ask(kept, "call-now", wait = 3000) } catch (_: Exception) { return@thread } // no answer is not a "no"
            if (r.code == 401 || (r.code == 200 && r.body?.optJSONObject("call")?.optString("id") != call)) stop(c, call)
        }
    }

    // ---------- on the screen ----------
    private fun show(c: Context) {
        if (!Notices.allowed(c)) return
        // The service keeps the app awake for as long as it rings. Android allows it right after a signal; if it says no, the notification alone has to do.
        try { c.startForegroundService(Intent(c, Bell::class.java)) } catch (_: Exception) { if (!shown) Notices.manager(c).notify(NOTE, note(c)) }
        shown = true
    }
    private fun hide(c: Context) {
        if (!shown) return
        shown = false
        if (up) c.stopService(Intent(c, Bell::class.java))
        Notices.manager(c).cancel(NOTE)
    }
    private fun note(c: Context): Notification {
        Notices.manager(c).createNotificationChannel(NotificationChannel(CHANNEL, "Incoming calls", NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null); enableVibration(false) }) // the bell is above
        val call = id ?: ""
        fun app(what: String, answer: Boolean) = PendingIntent.getActivity(c, what.hashCode(), Intent(c, MainActivity::class.java).setAction("$what:$call").putExtra("call", call).putExtra("answer", answer).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val answer = app("answer", true)
        val look = app("call", false)
        val no = PendingIntent.getBroadcast(c, 3, Intent(c, No::class.java).setAction("no:$call").putExtra("call", call).putExtra("group", group), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val text = if (group) "Incoming group call" else "Incoming voice call"
        val b = Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_call).setColor(Notices.BLUE).setContentTitle(who).setContentText(text).setContentIntent(look).setFullScreenIntent(look, true)
            .setCategory(Notification.CATEGORY_CALL).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).setShowWhen(false).setTimeoutAfter(LONGEST)
        if (Build.VERSION.SDK_INT >= 31) b.setStyle(Notification.CallStyle.forIncomingCall(Person.Builder().setName(who).setImportant(true).build(), no, answer))
        else b.addAction(Notification.Action.Builder(null, "Decline", no).build()).addAction(Notification.Action.Builder(null, "Answer", answer).build())
        return b.build()
    }

    /** Only there so that Android does not put the app to sleep while it rings. */
    class Bell : Service() {
        override fun onBind(intent: Intent?): IBinder? = null
        override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
            try {
                val note = note(this)
                if (Build.VERSION.SDK_INT >= 34) startForeground(NOTE, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE) else startForeground(NOTE, note)
            } catch (_: Exception) { }
            up = true
            if (!shown) stopSelf() // it stopped ringing while the service was starting
            return START_NOT_STICKY
        }
        override fun onDestroy() { up = false }
        override fun onTimeout(startId: Int) { stop(this) }
    }

    /** "Decline" on the notification. The app does not open for it. */
    class No : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val call = i.getStringExtra("call") ?: return
            stop(c, call)
            Notices.noticed(c)
            val kept = Notices.kept(c) ?: return
            val wait = goAsync()
            thread {
                try { Notices.ask(kept, if (i.getBooleanExtra("group", false)) "room-hush" else "call-end", JSONObject().put("id", call).put("why", "declined")) }
                catch (_: Exception) { /* the caller hears it ring out */ } finally { wait.finish() }
            }
        }
    }
}
