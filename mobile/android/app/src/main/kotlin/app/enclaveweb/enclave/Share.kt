package app.enclaveweb.enclave

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Enclave in the Share list of other apps. It shows nothing itself: it hands everything to the one open Enclave and is gone.
 * (Without it Android would start a second Enclave inside the other app's window.)
 */
class ShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try {
            val i = intent
            if (savedInstanceState == null && i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0 && (i.action == Intent.ACTION_SEND || i.action == Intent.ACTION_SEND_MULTIPLE)) {
                val to = Intent(this, MainActivity::class.java).setAction(Share.GIVEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                val all = Share.streams(i)
                if (all.isNotEmpty()) {
                    to.clipData = android.content.ClipData.newRawUri(null, all.first()).also { for (u in all.drop(1)) it.addItem(android.content.ClipData.Item(u)) }
                    to.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                to.putExtra(Intent.EXTRA_TEXT, i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.take(Share.WORDS))
                to.putExtra(Intent.EXTRA_SUBJECT, i.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString()?.take(300))
                to.putExtra("kind", i.type)
                startActivity(to)
            }
        } catch (_: RuntimeException) { /* another app may put anything into an intent */ }
        finish()
    }
}

/**
 * What another app shared. The files are copied into our own cache first, because the permission to read them ends with this window.
 * Nothing is sent by itself: lib/state/share.dart asks the person for the chat.
 */
class Share(private val activity: Activity) : MethodChannel.MethodCallHandler {
    private var channel: MethodChannel? = null
    private val work = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private val room = File(activity.cacheDir, "shared")
    private var now: Map<String, Any?>? = null
    private var count = 0
    @Volatile private var turn = 0 // a newer share, or "no": the copying before it stops

    init { work.execute { room.deleteRecursively() } } // left over from an app that was closed in between
    fun join(messenger: BinaryMessenger) { channel = MethodChannel(messenger, "enclave/share").also { it.setMethodCallHandler(this) } }

    fun read(i: Intent?) {
        if (i == null || i.action != GIVEN || i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        try {
            val all = streams(i)
            val text = i.getStringExtra(Intent.EXTRA_TEXT)?.take(WORDS).orEmpty()
            val title = i.getStringExtra(Intent.EXTRA_SUBJECT)?.take(300).orEmpty()
            val kind = i.getStringExtra("kind")
            i.action = Intent.ACTION_MAIN
            i.clipData = null
            i.replaceExtras(null as Bundle?)
            if (all.isEmpty() && text.isBlank() && title.isBlank()) return
            val mine = ++turn
            val n = ++count
            val base = mapOf("n" to n, "text" to text, "title" to title, "many" to all.size)
            tell(base + ("busy" to all.isNotEmpty()))
            if (all.isEmpty()) return
            val c = activity.applicationContext
            work.execute {
                val (files, wrong) = copy(c, all.take(MOST), kind) { turn == mine }
                main.post { if (turn == mine) tell(base + mapOf("busy" to false, "files" to files, "wrong" to (wrong ?: if (all.size > MOST) "many" else null))) }
            }
        } catch (_: RuntimeException) { /* broken extras of another app */ }
    }
    private fun tell(what: Map<String, Any?>) { now = what; channel?.invokeMethod("shared", what) }

    private fun copy(c: Context, all: List<Uri>, kind: String?, go: () -> Boolean): Pair<List<Map<String, Any?>>, String?> {
        val home = File(room, UUID.randomUUID().toString())
        val out = ArrayList<Map<String, Any?>>()
        var wrong: String? = null
        var left = LARGEST
        for ((n, uri) in all.withIndex()) {
            if (!go()) { home.deleteRecursively(); return Pair(emptyList(), null) }
            if (!foreign(c, uri)) { wrong = "read"; continue }
            var to: File? = null
            try {
                var name = ""
                try { c.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) name = it.getString(0).orEmpty() } } catch (_: Exception) { /* some apps do not answer this */ }
                val type = (c.contentResolver.getType(uri) ?: kind?.takeIf { '*' !in it }).orEmpty().lowercase().take(100)
                name = name.replace(Regex("[\\\\/:*?\"<>|\\p{C}]"), "_").trimStart('.').trim().takeLast(120)
                val end = Regex("\\.([A-Za-z0-9]{1,5})$").find(name)?.groupValues?.get(1)?.lowercase() ?: MimeTypeMap.getSingleton().getExtensionFromMimeType(type) ?: "bin"
                if (name.isEmpty()) name = "file.$end"
                home.mkdirs()
                to = File(home, "$n.$end") // the name of the other app never becomes a place on the phone
                var size = 0L
                val from = c.contentResolver.openInputStream(uri) ?: throw IOException()
                from.use { a -> to.outputStream().use { b ->
                    val part = ByteArray(128 * 1024)
                    while (true) {
                        val got = a.read(part)
                        if (got < 0) break
                        if (!go()) throw IOException()
                        size += got
                        left -= got
                        if (left < 0 || (size and 0x3FFFFF < got && home.usableSpace < SPARE)) { wrong = "big"; throw IOException() }
                        b.write(part, 0, got)
                    }
                } }
                if (size == 0L) throw IOException()
                out += mapOf("path" to to.path, "name" to name, "type" to type, "size" to size)
            } catch (_: Exception) { // no permission, deleted meanwhile, no space
                to?.delete()
                if (wrong == null) wrong = "read"
                if (left < 0) break
            }
        }
        if (!go()) home.deleteRecursively()
        return Pair(out, wrong)
    }

    /** Only a content address of another app. With "file:" or our own provider, somebody could make Enclave send its own files. */
    private fun foreign(c: Context, u: Uri): Boolean {
        val who = u.authority?.substringAfterLast('@') ?: return false
        if (u.scheme != ContentResolver.SCHEME_CONTENT || who.isEmpty()) return false
        val owner = c.packageManager.resolveContentProvider(who, 0) ?: return true // hidden from us by Android, so not ours
        return owner.packageName != c.packageName
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "take" -> result.success(now)
            "done" -> { now = null; result.success(null) }
            "drop" -> { now = null; turn++; result.success(null) } // Dart deletes the copies it knows, the copying deletes the rest
            else -> result.notImplemented()
        }
    }
    fun close() { turn++; work.shutdown(); channel?.setMethodCallHandler(null); channel = null }

    companion object {
        const val GIVEN = "app.enclaveweb.enclave.GIVEN"
        const val WORDS = 20000
        private const val MOST = 10
        private const val LARGEST = 1024L * 1024 * 1024
        private const val SPARE = 200L * 1024 * 1024
        @Suppress("DEPRECATION")
        fun streams(i: Intent): List<Uri> {
            val all = LinkedHashSet<Uri>()
            when (i.action) {
                Intent.ACTION_SEND -> (i.getParcelableExtra<android.os.Parcelable>(Intent.EXTRA_STREAM) as? Uri)?.let { all += it }
                Intent.ACTION_SEND_MULTIPLE -> i.getParcelableArrayListExtra<android.os.Parcelable>(Intent.EXTRA_STREAM)?.forEach { if (it is Uri) all += it }
            }
            if (all.isEmpty()) i.clipData?.let { c -> for (n in 0 until c.itemCount) c.getItemAt(n)?.uri?.let { all += it } }
            return all.take(MOST + 1)
        }
    }
}
