package app.enclaveweb.enclave

import android.Manifest
import android.app.Activity
import android.app.ActivityManager
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Looper
import android.os.Handler
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * Between the notifications (Notices.kt, Ring.kt, Push.kt) and the open app. lib/state/notices.dart is the other end.
 * Also: the app above the phone's lock, for a call only. Then nothing but the call may be seen, so a blue sheet covers the app until Dart has hidden the chats.
 */
class News(private val activity: Activity) : MethodChannel.MethodCallHandler {
    private var channel: MethodChannel? = null
    private var asking: MethodChannel.Result? = null
    private var want: Map<String, Any?>? = null // what was tapped, until Dart asks for it
    private var count = 0 // Dart may hear of the same tap twice: once by itself, once from "take"
    private var over = false
    private var sheet: View? = null
    private val guard = activity.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    private val unlocked = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { below() } }

    init { activity.registerReceiver(unlocked, IntentFilter(Intent.ACTION_USER_PRESENT)) }
    fun join(messenger: BinaryMessenger) { channel = MethodChannel(messenger, "enclave/notices").also { it.setMethodCallHandler(this) } }

    /** A tapped notification, or a call that opened the app by itself. */
    fun read(i: Intent?) {
        if (i == null || i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        val call = i.getStringExtra("call")
        val open = i.getStringExtra("open")
        if (call == null && open == null) return
        val answer = i.getBooleanExtra("answer", false)
        for (k in listOf("call", "open", "answer")) i.removeExtra(k)
        // Only a call that rings right now may show the app above the lock.
        if (call != null && call == Ring.id && guard.isKeyguardLocked) above()
        want = mapOf("open" to open, "call" to call, "answer" to answer, "over" to over, "n" to ++count)
        channel?.invokeMethod("opened", want, object : MethodChannel.Result {
            override fun success(result: Any?) { want = null }
            override fun error(code: String, message: String?, details: Any?) {}
            override fun notImplemented() {} // Dart is still starting: it asks with "take"
        })
    }

    // ---------- above the lock ----------
    private fun above() {
        over = true
        if (sheet == null) sheet = View(activity).apply { setBackgroundColor(0xFF2F56D3.toInt()); isClickable = true }.also { activity.addContentView(it, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)) }
        lift(true)
    }
    @Suppress("DEPRECATION")
    private fun lift(on: Boolean) {
        if (Build.VERSION.SDK_INT >= 27) { activity.setShowWhenLocked(on); activity.setTurnScreenOn(on) }
        else (WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON).let { if (on) activity.window.addFlags(it) else activity.window.clearFlags(it) }
        if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
    private fun bare() { sheet?.let { (it.parent as? ViewGroup)?.removeView(it) }; sheet = null }
    /** The call above the lock is over. What came meanwhile counted as seen, because the app was on the screen: now it is told, a missed call too. */
    private fun putBack() {
        lift(false)
        val c = activity.applicationContext
        Handler(Looper.getMainLooper()).postDelayed({ Notices.look(c) {} }, 1200)
    }
    /** Unlocked: the app is an app again. */
    private fun below() {
        if (!over) return
        over = false
        lift(false)
        bare()
        channel?.invokeMethod("over", false)
    }
    fun resumed() { if (over && !guard.isKeyguardLocked) below() }

    // ---------- the questions of the app ----------
    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        try {
            when (call.method) {
                "take" -> { result.success(want ?: mapOf("over" to over)); want = null }
                "health" -> result.success(health())
                "ask" -> ask(result)
                "settings" -> { settings(call.argument("what")); result.success(null) }
                "register" -> Push.register(activity, call.argument("key")!!) { result.success(it) }
                "forget" -> { Ring.stop(activity); Notices.keep(activity, null); call.argument<String>("key")?.let { Push.forget(activity, it) }; result.success(null) }
                "drop" -> Push.forget(activity, call.argument("key")!!) { result.success(null) } // the next address is a new one
                "keep" -> { Notices.keep(activity, call.argument("all")!!); result.success(null) }
                "remind" -> result.success(call.argument<String>("all").let { if (it == null) { Remind.clear(activity); null } else Remind.keep(activity, it) })
                "exact" -> result.success(Remind.exact(activity))
                "seen" -> { Notices.seen(activity, call.argument<List<String>>("open")!!.toSet(), call.argument<Number>("last")!!.toLong()); result.success(null) }
                "test" -> { Notices.expectTest(activity); result.success(null) }
                "covered" -> { bare(); result.success(null) }
                "unlock" -> unlock(result)
                "leave" -> { if (over) putBack(); result.success(null) }
                else -> result.notImplemented()
            }
        } catch (e: Exception) { result.error("failed", e.message, null) }
    }
    private fun health() = mapOf(
        "allowed" to Notices.allowed(activity), "google" to Push.possible(activity),
        "free" to !(Build.VERSION.SDK_INT >= 28 && (activity.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).isBackgroundRestricted),
        "calls" to (Build.VERSION.SDK_INT < 34 || Notices.manager(activity).canUseFullScreenIntent()),
    )
    private fun ask(result: MethodChannel.Result) {
        if (Notices.allowed(activity)) return result.success(true)
        if (Build.VERSION.SDK_INT < 33 || activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED) { settings("allowed"); return result.success(false) }
        asking?.success(false)
        asking = result
        activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), ASK)
    }
    fun answered(code: Int): Boolean {
        if (code != ASK) return false
        val ok = Notices.allowed(activity)
        // Refused twice: Android no longer shows the question, so the phone's settings are the only way.
        if (!ok && Build.VERSION.SDK_INT >= 33 && asked && !activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) settings("allowed")
        asked = true
        asking?.success(ok)
        asking = null
        return true
    }
    private var asked = false
    private fun settings(what: String?) {
        val here = Uri.fromParts("package", activity.packageName, null)
        activity.startActivity(when (what) {
            "allowed" -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName)
            "calls" -> if (Build.VERSION.SDK_INT >= 34) Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, here) else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, here)
            "exact" -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, here) else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, here)
            else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, here)
        })
    }
    private fun unlock(result: MethodChannel.Result) {
        if (!guard.isKeyguardLocked) { below(); return result.success(true) }
        guard.requestDismissKeyguard(activity, object : KeyguardManager.KeyguardDismissCallback() {
            override fun onDismissSucceeded() { below(); result.success(true) }
            override fun onDismissCancelled() = result.success(false)
            override fun onDismissError() = result.success(false)
        })
    }

    fun close() { activity.unregisterReceiver(unlocked); asking?.success(false); asking = null; channel?.setMethodCallHandler(null); channel = null; bare() }
    private companion object { const val ASK = 42 }
}
