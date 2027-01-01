package app.enclaveweb.enclave

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import app.enclaveweb.enclave.Notices.each
import org.json.JSONArray
import org.json.JSONObject

/**
 * Reminders about a message, with the app closed and without any server. lib/state/reminders.dart gives the whole list each time it changes:
 * which message, when, and the name of the chat. Never what the message says. It is kept locked with the same key as the login (Notices.kt).
 * There is one alarm, for the next one on the list.
 */
object Remind {
    private const val CHANNEL = "reminders"
    const val NOTE = 11 // not the one of messages: reading a chat must not take its reminder away
    private fun prefs(c: Context) = c.getSharedPreferences("reminders", Context.MODE_PRIVATE)
    private fun alarms(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    /** Android 12 and newer: an alarm on the minute needs a permission of its own. Without it, it may come late. Some phones (seen on an Infinix) freeze a closed app and hold such an alarm until the app is opened. */
    fun exact(c: Context) = Build.VERSION.SDK_INT < 31 || alarms(c).canScheduleExactAlarms()

    /** The new list. The answer: those that were already told, here or while the app was closed. */
    @Synchronized fun keep(c: Context, text: String): List<String> {
        val new = JSONObject(text)
        val old = kept(c)
        val ids = new.optJSONArray("list").each().map { mark(it) }.toSet()
        // An app lock was just turned on: names that are already on the screen go away.
        if (new.optBoolean("hide") && old?.optBoolean("hide") == false) for (n in Notices.manager(c).activeNotifications) if (n.id == NOTE) Notices.manager(c).cancel(n.tag, n.id)
        new.put("told", JSONArray(told(old).filter { it in ids }))
        return told(go(c, new))
    }
    /** Logged out. The alarm goes too. */
    @Synchronized fun clear(c: Context) {
        prefs(c).edit().clear().apply()
        alarms(c).cancel(alarm(c))
    }
    private fun kept(c: Context): JSONObject? = Notices.unlock(prefs(c).getString("kept", null))?.let { JSONObject(it) }
    private fun told(all: JSONObject?): List<String> = all?.optJSONArray("told")?.let { t -> (0 until t.length()).map { t.getString(it) } } ?: emptyList()

    /** Message and time: the same message with a new time is a new reminder. */
    private fun mark(r: JSONObject) = "${r.getString("cid")} ${r.getLong("at")}"

    /** Tells what is due, remembers that, and sets the alarm for the next one. */
    private fun go(c: Context, all: JSONObject): JSONObject {
        val now = System.currentTimeMillis()
        val told = told(all).toMutableSet()
        val left = all.optJSONArray("list").each().filter { mark(it) !in told }
        val (due, later) = left.partition { it.getLong("at") <= now }
        for (r in due) told += mark(r)
        all.put("told", JSONArray(told))
        prefs(c).edit().putString("kept", Notices.lockUp(all.toString())).commit() // first remembered, then told: never twice
        for (r in due) show(c, r, all.optBoolean("hide"))
        val next = later.minOfOrNull { it.getLong("at") }
        if (next == null) alarms(c).cancel(alarm(c))
        else if (exact(c)) alarms(c).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm(c))
        else alarms(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm(c))
        return all
    }
    private fun alarm(c: Context) = PendingIntent.getBroadcast(c, 0, Intent(c, Bell::class.java).setAction("remind"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    /** The alarm. Also after a restart or an update of the app, and when the permission for exact alarms changed: Android forgets alarms then. */
    class Bell : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            try { synchronized(Remind) { kept(c)?.let { go(c, it) } } } catch (_: Exception) { /* the app sets it again when it opens */ }
        }
    }

    @SuppressLint("NotificationPermission") // asked when the first reminder is set
    private fun show(c: Context, r: JSONObject, hide: Boolean) {
        val manager = Notices.manager(c)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH).apply { description = "Messages you asked to be reminded of" })
        val cid = r.getString("cid")
        manager.notify(cid, NOTE, Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_note).setColor(Notices.BLUE)
            .setContentTitle(if (hide) "Enclave" else r.getString("name")).setContentText("Reminder about a message")
            .setContentIntent(Notices.open(c, "remind:${r.getString("chat")}|${r.getLong("id")}|$cid")).setAutoCancel(true)
            .setShowWhen(true).setWhen(r.getLong("at")).setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PRIVATE).build())
    }
}
