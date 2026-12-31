package app.enclaveweb.enclave

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Handler
import android.os.Looper
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.security.DigestInputStream
import java.security.MessageDigest
import java.util.concurrent.Executors

/**
 * Hands a newer version of this app to Android, which asks the person and installs it. lib/native/phone.dart calls it.
 * Android refuses a file that is not signed with the key of the app that is already here.
 */
class Update(private val activity: Activity, messenger: BinaryMessenger) : MethodChannel.MethodCallHandler {
    private val work = Executors.newSingleThreadExecutor()
    private val screen = Handler(Looper.getMainLooper())
    private val channel = MethodChannel(messenger, "enclave/update").also { it.setMethodCallHandler(this) }
    private val said = "${activity.packageName}.UPDATE"
    private var waiting: MethodChannel.Result? = null
    @Volatile private var session = -1

    private val ear = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -2) != session) return
            when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
                PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                    @Suppress("DEPRECATION")
                    val ask = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else intent.getParcelableExtra(Intent.EXTRA_INTENT)
                    try { activity.startActivity(ask!!) } catch (e: Exception) { over("The phone did not open its install screen.") }
                }
                PackageInstaller.STATUS_SUCCESS, PackageInstaller.STATUS_FAILURE_ABORTED -> over(null)
                PackageInstaller.STATUS_FAILURE_STORAGE -> over("There is not enough space on this phone.")
                PackageInstaller.STATUS_FAILURE_BLOCKED -> over("This phone blocked the update.")
                PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE, PackageInstaller.STATUS_FAILURE_INVALID ->
                    over("This update does not fit the app on this phone. Nothing was changed.")
                else -> over("The update could not be installed.")
            }
        }
    }

    init {
        val filter = IntentFilter(said)
        if (Build.VERSION.SDK_INT >= 33) activity.registerReceiver(ear, filter, Context.RECEIVER_NOT_EXPORTED)
        else @Suppress("UnspecifiedRegisterReceiverFlag") activity.registerReceiver(ear, filter)
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        if (call.method != "install") return result.notImplemented()
        over(null)
        waiting = result
        val file = File(call.argument<String>("path")!!)
        val sha = call.argument<String>("sha")!!
        work.execute {
            val wrong = try { hand(file, sha); null } catch (e: Wrong) { e.message } catch (e: Exception) { "The update could not be installed." }
            if (wrong != null) screen.post { over(wrong) }
        }
    }

    private class Wrong(text: String) : Exception(text)

    private fun hand(file: File, sha: String) {
        val installer = activity.packageManager.packageInstaller
        for (old in installer.mySessions) try { installer.abandonSession(old.sessionId) } catch (_: Exception) { }
        val id = installer.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(activity.packageName)
            setSize(file.length())
        })
        session = id
        try {
            installer.openSession(id).use { to ->
                val hash = MessageDigest.getInstance("SHA-256")
                DigestInputStream(file.inputStream(), hash).use { from -> to.openWrite("enclave", 0, file.length()).use { out -> from.copyTo(out, 1 shl 16); to.fsync(out) } }
                if (hash.digest().joinToString("") { "%02x".format(it) } != sha) {
                    file.delete()
                    throw Wrong("The file was damaged on the way. Download it again.")
                }
                // Android fills in its answer, so the intent must be mutable. It can only reach this app.
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
                to.commit(PendingIntent.getBroadcast(activity, id, Intent(said).setPackage(activity.packageName), flags).intentSender)
            }
        } catch (e: Exception) {
            try { installer.abandonSession(id) } catch (_: Exception) { }
            throw e
        }
    }

    private fun over(wrong: String?) {
        val r = waiting ?: return
        waiting = null
        if (wrong == null) r.success(null) else r.error("failed", wrong, null)
    }

    fun close() {
        channel.setMethodCallHandler(null)
        try { activity.unregisterReceiver(ear) } catch (_: IllegalArgumentException) { }
        work.shutdown()
        waiting = null
    }
}
