package app.enclaveweb.enclave

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Notifications while the app is closed. The signal from outside (Push.kt) is empty; what is new is asked from the server here, on this phone.
 * The same rules and words as on the website (web/public/sw.js). Messages stay locked: a notification says who, never what.
 */
object Notices {
    private const val MESSAGES = "messages"
    private const val PEOPLE = "people"
    private const val TEAM = "team"
    private const val NOTE = 10
    private val line = Executors.newSingleThreadExecutor() // one at a time: two signals must not tell the same thing twice
    /** The app is on the screen and shows everything by itself. */
    @Volatile var front = false

    fun manager(c: Context) = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    fun allowed(c: Context) = manager(c).areNotificationsEnabled()

    // ---------- what the app left here: login, names, muted chats. Locked with a key that never leaves this phone. ----------
    private fun prefs(c: Context) = c.getSharedPreferences("notices", Context.MODE_PRIVATE)
    private val making = Any() // not this object: Remind.kt comes here while it holds its own
    private fun lock(): SecretKey = synchronized(making) {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey("enclave.notices", null) as? SecretKey)?.let { return it }
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder("enclave.notices", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    @Volatile private var known: JSONObject? = null
    /** null: logged out. Nothing stays, and nothing stays on the screen. */
    @Synchronized fun keep(c: Context, text: String?) {
        if (text == null) {
            known = null
            prefs(c).edit().clear().apply()
            manager(c).cancelAll()
            Remind.clear(c)
            return
        }
        // An app lock was just turned on: names that are already on the screen go away.
        if (JSONObject(text).optBoolean("hide") && kept(c)?.optBoolean("hide") == false) for (n in manager(c).activeNotifications) if (n.id == NOTE) manager(c).cancel(n.tag, n.id)
        prefs(c).edit().putString("kept", lockUp(text)).apply()
        known = JSONObject(text)
    }
    @Synchronized fun kept(c: Context): JSONObject? {
        known?.let { return it }
        return unlock(prefs(c).getString("kept", null))?.let { JSONObject(it) }?.also { known = it }
    }
    /** For what has to stay on the phone while the app is closed. */
    fun lockUp(text: String): String {
        val box = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, lock()) }
        return Base64.encodeToString(box.iv + box.doFinal(text.toByteArray()), Base64.NO_WRAP)
    }
    /** null: nothing there, or the key is gone. The next time the app opens it writes it again. */
    fun unlock(text: String?): String? = try {
        val all = Base64.decode(text ?: return null, Base64.NO_WRAP)
        val box = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, lock(), GCMParameterSpec(128, all, 0, 12)) }
        String(box.doFinal(all, 12, all.size - 12))
    } catch (_: Exception) { null }

    // ---------- the server ----------
    class Answer(val code: Int, val body: JSONObject?)
    /** Never on the main thread. Throws when the server cannot be reached. */
    fun ask(kept: JSONObject, path: String, body: JSONObject? = null, wait: Int = 4000): Answer {
        val server = kept.getString("server")
        val line = URL("$server/api/$path").openConnection() as HttpURLConnection
        try {
            line.connectTimeout = wait
            line.readTimeout = wait
            line.instanceFollowRedirects = false // the login never goes to another address
            line.useCaches = false
            line.setRequestProperty("Origin", server)
            line.setRequestProperty("Cookie", "sid=${kept.getString("sid")}")
            line.setRequestProperty("User-Agent", "Enclave app (Android)")
            if (body != null) {
                line.requestMethod = "POST"
                line.doOutput = true
                line.setRequestProperty("Content-Type", "application/json")
                line.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val code = line.responseCode
            val text = (if (code < 400) line.inputStream else line.errorStream)?.bufferedReader()?.use { it.readText() }
            return Answer(code, try { text?.let { JSONObject(it) } } catch (_: org.json.JSONException) { null })
        } finally { line.disconnect() }
    }

    // ---------- the signal came ----------
    /** done: Android may put the app back to sleep. Must come within ten seconds. */
    fun look(context: Context, done: () -> Unit) {
        val c = context.applicationContext
        val awake = (c.getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "enclave:news").apply { setReferenceCounted(false); acquire(10_000) }
        line.execute {
            try { describe(c) } catch (_: Exception) { /* the next signal tells it again */ } finally { if (awake.isHeld) awake.release(); done() }
        }
    }

    private class News(val at: Long, val tag: String, val title: String, val body: String, val channel: String = MESSAGES, val count: Int = 0)

    private fun describe(c: Context) {
        val kept = kept(c) ?: return
        if (!allowed(c)) return
        val memory = prefs(c)
        val tested = memory.getLong("test", 0)
        if (tested > 0) {
            memory.edit().remove("test").apply()
            if (System.currentTimeMillis() - tested < 120_000) return show(c, News(0, "test", "Enclave", "Notifications are working on this phone."), true)
        }
        if (front) return
        val r = try { ask(kept, "me?brief=1") } catch (_: java.io.IOException) {
            try { ask(kept, "me?brief=1", wait = 2000) } catch (_: java.io.IOException) { return show(c, News(0, "enclave", "Enclave", "You may have new messages"), true) }
        }
        if (r.code == 401) return keep(c, null) // logged out from another device
        val data = r.body?.takeIf { r.code == 200 } ?: return show(c, News(0, "enclave", "Enclave", "You may have new messages"), true)
        if (front) return // opened meanwhile
        manager(c).cancel("enclave", NOTE)

        val hide = kept.optBoolean("hide")
        val chats = kept.optJSONArray("chats").each().associateBy { it.getString("id") }
        val people = data.optJSONArray("members").each().associate { it.getString("username") to it.getString("name") }
        fun muted(id: String) = chats[id]?.optBoolean("muted") == true
        /** With an app lock the name stays inside the app. */
        fun name(id: String, other: String) = if (hide) "Enclave" else chats[id]?.optString("name")?.ifEmpty { null } ?: other

        data.optJSONObject("call")?.let { call ->
            val chat = call.getString("chat")
            val group = call.optBoolean("group")
            memory.edit().putString("rang", chat).putLong("rangAt", System.currentTimeMillis()).apply()
            return Ring.start(c, call.getString("id"), name(chat, people[call.optString("from")] ?: "Enclave"), group)
        }
        Ring.stop(c) // it no longer rings
        val missed = memory.getString("rang", null).takeIf { System.currentTimeMillis() - memory.getLong("rangAt", 0) < 70_000 }

        val list = mutableListOf<News>()
        for (chat in data.optJSONArray("chats").each()) {
            val id = chat.getString("id")
            if (muted(id)) continue
            val group = chat.optString("kind") == "group"
            val last = chat.optJSONObject("last")
            val n = chat.optInt("unread")
            if (n > 0 && last != null) {
                val who = people[last.optString("from")] ?: "Someone"
                list += News(last.getLong("ts"), id, name(id, if (group) "Group" else who), when {
                    missed == id -> if (n == 1) "Missed voice call" else "Missed voice call, and ${n - 1} other new ${if (n == 2) "message" else "messages"}"
                    n > 1 -> "$n new messages"
                    group && !hide -> "$who: new message"
                    else -> "New message"
                }, count = n)
            }
            val asking = chat.optJSONArray("asking")
            if (asking != null && asking.length() > 0) list += News(chat.optLong("askedAt"), "join:$id", name(id, "Group"), when {
                asking.length() > 1 -> "${asking.length()} people want to join"
                hide -> "Someone wants to join a group"
                else -> "${people[asking.optString(0)] ?: "Someone"} wants to join"
            }, PEOPLE)
        }
        for (r in data.optJSONArray("requests").each()) list += News(r.optLong("ts"), "requests", "Enclave", if (hide) "Someone wants to add you as a contact" else "${r.optString("name")} wants to add you as a contact", PEOPLE)
        list.sortByDescending { it.at }
        tidy(c, list.map { it.tag }.toSet())

        // Everything since the last time: when two people write at once, both are shown. The first time not the old things.
        val last = memory.getLong("shown", 0)
        val newest = list.firstOrNull()?.at ?: 0
        if (newest > last) memory.edit().putLong("shown", newest).apply()
        val fresh = list.filter { it.at > if (last > 0) last else newest - 60_000 }.take(5)
        for (n in fresh.reversed()) show(c, n, true)
        team(c, data.optJSONObject("team")?.optJSONArray("news").each())
    }

    /** For the owner, admins and moderators. The server only says what kind and how many: never a name. */
    private fun team(c: Context, news: List<JSONObject>) {
        val memory = prefs(c)
        val open = news.map { "team:${it.optString("kind")}" }.toSet()
        for (n in manager(c).activeNotifications) if (n.tag?.startsWith("team:") == true && n.tag !in open) manager(c).cancel(n.tag, n.id)
        for (g in news) {
            val kind = g.optString("kind")
            val (one, many) = WORDS[kind] ?: continue
            val at = g.optLong("at")
            if (at <= memory.getLong("team:$kind", 0)) continue
            memory.edit().putLong("team:$kind", at).apply()
            val n = g.optInt("n")
            show(c, News(at, "team:$kind", "Enclave team", if (n == 1) one else "$n $many", TEAM), true)
        }
    }
    private val WORDS = mapOf(
        "reports" to ("New report to review" to "reports to review"), "bugs" to ("New bug report" to "new bug reports"), "crashes" to ("The app crashed for someone" to "new app crashes"),
        "security" to ("Security alert" to "security alerts"), "server" to ("The server needs a look" to "server problems"),
    )

    // ---------- on the screen ----------
    /** What was read, here or on another device, goes away. */
    private fun tidy(c: Context, open: Set<String>) {
        for (n in manager(c).activeNotifications) if (n.id == NOTE && n.tag !in open && n.tag != "test" && n.tag?.startsWith("team:") != true) manager(c).cancel(n.tag, n.id)
    }
    /** The app is open and has the newest list: only unread chats may keep their notification, and nothing up to here is told again. */
    fun seen(c: Context, open: Set<String>, last: Long) {
        tidy(c, open)
        for (n in manager(c).activeNotifications) if (n.tag?.startsWith("team:") == true) manager(c).cancel(n.tag, n.id)
        if (last > prefs(c).getLong("shown", 0)) prefs(c).edit().putLong("shown", last).apply()
        noticed(c)
    }
    /** The call that rang was answered or declined here: what comes next from that chat is not a missed call. */
    fun noticed(c: Context) = prefs(c).edit().remove("rang").apply()
    fun expectTest(c: Context) = prefs(c).edit().putLong("test", System.currentTimeMillis()).apply()

    private fun channels(c: Context) = manager(c).createNotificationChannels(listOf(
        NotificationChannel(MESSAGES, "Messages", NotificationManager.IMPORTANCE_HIGH),
        NotificationChannel(PEOPLE, "Requests", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "Someone wants to add you, or to join your group" },
    ))
    @SuppressLint("NotificationPermission") // asked in the app; without it Android simply shows nothing
    private fun show(c: Context, n: News, ring: Boolean) {
        channels(c)
        if (n.channel == TEAM) manager(c).createNotificationChannel(NotificationChannel(TEAM, "News for the team", NotificationManager.IMPORTANCE_DEFAULT))
        manager(c).notify(n.tag, NOTE, Notification.Builder(c, n.channel).setSmallIcon(R.drawable.ic_note).setColor(BLUE).setContentTitle(n.title).setContentText(n.body)
            .setContentIntent(open(c, n.tag)).setAutoCancel(true).setOnlyAlertOnce(!ring).setNumber(n.count).setShowWhen(n.at > 0).setWhen(n.at)
            .setCategory(if (n.channel == MESSAGES) Notification.CATEGORY_MESSAGE else Notification.CATEGORY_SOCIAL).setVisibility(Notification.VISIBILITY_PRIVATE).build())
    }
    fun open(c: Context, tag: String) = PendingIntent.getActivity(c, tag.hashCode(), Intent(c, MainActivity::class.java).setAction("open:$tag").putExtra("open", tag).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    const val BLUE = 0xFF283F90.toInt()

    fun JSONArray?.each(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
}
