package app.enclaveweb.enclave

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import app.enclaveweb.enclave.Notices.each
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import kotlin.concurrent.thread

/**
 * The wake-up signal from the server while the app is closed. It is the same Web Push that browsers get: empty, without a name or a text.
 * Google Play services carries it. The app asks them directly with the server's public key, so there is no Firebase project,
 * no Firebase code in the app, and no Google key on the server.
 * How to ask is taken from UnifiedPush (embedded-fcm-distributor, Apache License 2.0).
 */
object Push {
    private const val GMS = "com.google.android.gms"
    private val main = Handler(Looper.getMainLooper())

    // The name of this registration on this phone. Google takes a name only once: after logging out, clearing the data or installing again,
    // an address under an old name is dead from the start (410). So every new registration gets a new random name, as in Chrome.
    private fun prefs(c: Context) = c.getSharedPreferences("push", Context.MODE_PRIVATE)
    private fun name(c: Context): String? = prefs(c).getString("name", null)
    private fun newName(c: Context) = "wp:enclave#${UUID.randomUUID()}".also { prefs(c).edit().putString("name", it).apply() }

    fun possible(c: Context) = try { c.packageManager.getApplicationInfo(GMS, 0).enabled } catch (_: Exception) { false }

    /** done: the address the server sends to, or null when Google did not give one. On the main thread. */
    fun register(c: Context, key: String, done: (String?) -> Unit) = ask(c, key, name(c) ?: newName(c), false) { r ->
        done(token(c, r?.getString("registration_id"))?.let { address(it) })
    }
    fun forget(c: Context, key: String, done: () -> Unit = {}) {
        val old = name(c) ?: return done()
        prefs(c).edit().remove("name").apply() // even without an answer: the next address is a new one, and signals to the old one are ignored
        ask(c, key, old, true) { done() }
    }

    private fun address(token: String) = "https://fcm.googleapis.com/fcm/send/$token"
    /** "0:enclave:token". The name of the app in place of a token means: this registration is over. */
    private fun token(c: Context, s: String?) = s?.split(':', limit = 3)?.getOrNull(2)?.takeIf { it.length > 60 && it != c.packageName }

    private fun ask(c: Context, key: String, name: String, delete: Boolean, done: (Bundle?) -> Unit) = send(c, 1, false, Bundle().apply {
        putString("scope", "GCM")
        for (k in listOf("sender", "subscription", "X-subscription")) putString(k, key)
        for (k in listOf("subtype", "X-subtype")) putString(k, name)
        putString("kid", "0:enclave")
        if (delete) putString("delete", "1")
    }, done)

    /** Tells Play services that the signal arrived. */
    private fun received(c: Context, message: Bundle) = send(c, 2, true, Bundle().apply {
        message.getString("google.message_id")?.let { putString("google.message_id", it) }
        if (message.containsKey("google.product_id")) putInt("google.product_id", message.getInt("google.product_id"))
        putBoolean("supports_message_handled", true)
    }) {}

    /** One question to Play services, one answer. */
    private fun send(context: Context, what: Int, oneWay: Boolean, data: Bundle, done: (Bundle?) -> Unit) {
        val c = context.applicationContext
        var open = true
        lateinit var line: ServiceConnection
        fun close(answer: Bundle?) { if (!open) return; open = false; main.removeCallbacksAndMessages(line); try { c.unbindService(line) } catch (_: IllegalArgumentException) { }; done(answer) }
        val ear = Messenger(Handler(Looper.getMainLooper()) { m -> close(if (m.data.getBoolean("unsupported")) null else m.data.getBundle("data")); true })
        line = object : ServiceConnection {
            override fun onServiceConnected(name: ComponentName, binder: IBinder) {
                val m = Message.obtain().apply {
                    this.what = what
                    arg1 = 1
                    replyTo = ear
                    this.data = Bundle().apply { putBoolean("oneWay", oneWay); putString("pkg", c.packageName); putBundle("data", data) }
                }
                try { Messenger(binder).send(m) } catch (_: Exception) { close(null) }
            }
            override fun onServiceDisconnected(name: ComponentName) = close(null)
            override fun onNullBinding(name: ComponentName) = close(null)
            override fun onBindingDied(name: ComponentName) = close(null)
        }
        main.postAtTime({ close(null) }, line, android.os.SystemClock.uptimeMillis() + if (oneWay) 5_000 else 20_000)
        val bound = try { c.bindService(Intent("com.google.android.c2dm.intent.REGISTER").setPackage(GMS), line, Context.BIND_AUTO_CREATE) } catch (_: SecurityException) { false }
        if (!bound) close(null)
    }

    /** Only Play services may call this: see the permission in the manifest. */
    class Receiver : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val got = i.extras ?: return
            // Without this answer Play services writes "No response" for every signal, as if the app were gone.
            if (isOrderedBroadcast) resultCode = Activity.RESULT_OK
            when (i.action) {
                "com.google.android.c2dm.intent.RECEIVE" -> {
                    received(c, got)
                    if (got.getString("subtype") != name(c)) return
                    val wait = goAsync()
                    Notices.look(c) { wait.finish() }
                }
                // Google changed the address by itself: the server gets the new one, or the phone would stay silent until the app is opened.
                "com.google.android.c2dm.intent.REGISTRATION" -> {
                    val to = token(c, got.getString("registration_id")) ?: return
                    val kept = Notices.kept(c) ?: return
                    val muted = JSONArray(kept.optJSONArray("chats").each().filter { it.optBoolean("muted") }.map { it.getString("id") })
                    val wait = goAsync()
                    thread { try { Notices.ask(kept, "push", JSONObject().put("endpoint", address(to)).put("muted", muted)) } catch (_: Exception) { } finally { wait.finish() } }
                }
            }
        }
    }
}
