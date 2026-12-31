package app.enclaveweb.enclave

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Rect
import android.graphics.drawable.ColorDrawable
import android.media.ExifInterface
import android.media.MediaMetadataRetriever
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.view.WindowManager
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat.Type
import androidx.core.view.WindowInsetsControllerCompat
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** What only Android itself can do: make photos smaller, record the voice, save a file. lib/native/phone.dart calls it. */
class Phone(private val activity: Activity, messenger: BinaryMessenger) : MethodChannel.MethodCallHandler {
    private val work = Executors.newSingleThreadExecutor()
    private val screen = Handler(Looper.getMainLooper())
    private val channel = MethodChannel(messenger, "enclave/phone").also { it.setMethodCallHandler(this) }
    private var recorder: MediaRecorder? = null
    private var asking: MethodChannel.Result? = null
    private var film: Film? = null

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "photo" -> away(result) { photo(call.argument("path")!!, call.argument("side")!!, call.argument("quality")!!) }
            "about" -> result.success("Android ${Build.VERSION.RELEASE}, ${Build.MANUFACTURER} ${Build.MODEL}".take(52))
            "face" -> away(result) { face(call.argument("path")!!) }
            "video" -> away(result) { video(call.argument("path")!!) }
            // A video made ready to send: takes a while, so its progress is asked for with "filming".
            "film" -> here(result) {
                film?.stop()
                film = Film(activity, work) { wrong -> screen.post { film = null; channel.invokeMethod("filmed", wrong) } }
                try { film!!.start(call.argument("path")!!, call.argument("to")!!, call.argument<Number>("most")!!.toLong(), call.argument<Boolean>("sharp") == true) } catch (e: Exception) { film = null; throw e }
            }
            "filming" -> result.success(film?.progress() ?: 0)
            "filmstop" -> here(result) { film?.stop(); film = null }
            "save" -> away(result) { save(File(call.argument<String>("path")!!), call.argument("name")!!, call.argument("type")!!) }
            // Only web links: a message must not be able to start anything else on the phone.
            "open" -> here(result) {
                val link = Uri.parse(call.argument("link")!!)
                require(link.scheme == "https" || link.scheme == "http") { "not a web link" }
                activity.startActivity(Intent(Intent.ACTION_VIEW, link).addCategory(Intent.CATEGORY_BROWSABLE))
            }
            "mic" -> mic(result, call.argument<Boolean>("call") == true)
            "record" -> here(result) { record(call.argument("path")!!) }
            "pause" -> here(result) { recorder?.pause() }
            "resume" -> here(result) { recorder?.resume() }
            "level" -> result.success(try { recorder?.maxAmplitude ?: 0 } catch (_: IllegalStateException) { 0 })
            "stop" -> here(result) { stop() }
            // Blue while the app starts, then the page colour, so no blue shows when the keyboard moves.
            "ground" -> here(result) { activity.window.setBackgroundDrawable(ColorDrawable(call.argument<Number>("colour")!!.toInt())) }
            // The list of recent apps shows a blank card instead of the chats.
            "cover" -> here(result) { if (Build.VERSION.SDK_INT >= 33) activity.setRecentsScreenshotEnabled(!call.argument<Boolean>("on")!!) }
            // No screenshots, and nothing in the list of recent apps, while a view-once photo is open.
            "secret" -> here(result) {
                if (call.argument("on")!!) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
            // The photo editor uses the edges of the screen for itself.
            "edges" -> here(result) { edges(call.argument("own")!!) }
            else -> result.notImplemented()
        }
    }

    /**
     * A line or a corner of the crop may begin at the edge of the screen, where Android would take the finger as "back".
     * Android gives an app the whole edge only while the bar at the bottom is hidden. Phones with buttons there have no such gesture and keep them.
     */
    private fun edges(own: Boolean) {
        val view = activity.window.decorView
        val bars = WindowCompat.getInsetsController(activity.window, view)
        val side = ViewCompat.getRootWindowInsets(view)?.getInsets(Type.systemGestures())?.left ?: 0
        if (own && side > 0) {
            bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            bars.hide(Type.navigationBars())
            // Square, so that it still fits when the phone is turned.
            val most = max(view.width, view.height)
            ViewCompat.setSystemGestureExclusionRects(view, listOf(Rect(0, 0, most, most)))
        } else if (!own) {
            bars.show(Type.navigationBars())
            ViewCompat.setSystemGestureExclusionRects(view, emptyList())
        }
    }

    /** Heavy work, off the screen's thread. */
    private fun away(result: MethodChannel.Result, job: () -> Any?) = work.execute {
        val (value, wrong) = try { job() to null } catch (e: Throwable) { null to (e.message ?: e.javaClass.simpleName) }
        screen.post { if (wrong == null) result.success(value) else result.error("failed", wrong, null) }
    }
    private fun here(result: MethodChannel.Result, job: () -> Unit) =
        try { job(); result.success(null) } catch (e: Exception) { result.error("failed", e.message, null) }

    // ---------- photo ----------
    /** Drawn again from its pixels, so nothing hidden in the file (place, phone, time) goes along. */
    private fun photo(path: String, side: Int, quality: Int): Map<String, Any> {
        val out = scaled(read(path, side), side)
        val bytes = ByteArrayOutputStream()
        @Suppress("DEPRECATION")
        out.compress(if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP, quality, bytes)
        return mapOf("bytes" to bytes.toByteArray(), "w" to out.width, "h" to out.height, "thumb" to blur(out))
    }
    /** The middle square, small enough for a profile. */
    private fun face(path: String): ByteArray {
        val b = read(path, 400)
        val side = min(b.width, b.height)
        val square = Bitmap.createScaledBitmap(Bitmap.createBitmap(b, (b.width - side) / 2, (b.height - side) / 2, side, side), 192, 192, true)
        val solid = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888)
        Canvas(solid).apply { drawColor(Color.WHITE); drawBitmap(square, 0f, 0f, null) }
        return ByteArrayOutputStream().also { solid.compress(Bitmap.CompressFormat.JPEG, 80, it) }.toByteArray()
    }
    /** Right way up, and not much bigger than asked. */
    private fun read(path: String, side: Int): Bitmap {
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, size)
        require(size.outWidth > 0) { "not a photo" }
        // First a cheap cut to near the wanted size: a 50 MP photo does not fit in memory whole.
        var step = 1
        while (max(size.outWidth, size.outHeight) / (step * 2) >= side) step *= 2
        val raw = requireNotNull(BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = step })) { "not a photo" }
        return turned(raw, path)
    }
    private fun scaled(b: Bitmap, side: Int): Bitmap {
        val by = min(1.0, side.toDouble() / max(b.width, b.height))
        return if (by == 1.0) b else Bitmap.createScaledBitmap(b, max(1, (b.width * by).roundToInt()), max(1, (b.height * by).roundToInt()), true)
    }
    private fun turned(b: Bitmap, path: String): Bitmap {
        val m = Matrix()
        when (try { ExifInterface(path).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1) } catch (_: Exception) { 1 }) {
            2 -> m.postScale(-1f, 1f)
            3 -> m.postRotate(180f)
            4 -> m.postScale(1f, -1f)
            5 -> { m.postRotate(90f); m.postScale(-1f, 1f) }
            6 -> m.postRotate(90f)
            7 -> { m.postRotate(270f); m.postScale(-1f, 1f) }
            8 -> m.postRotate(270f)
            else -> return b
        }
        return Bitmap.createBitmap(b, 0, 0, b.width, b.height, m, true)
    }
    /** The tiny blurred look that shows before the photo itself is there. */
    private fun blur(b: Bitmap): ByteArray {
        val small = scaled(b, 32)
        val solid = Bitmap.createBitmap(small.width, small.height, Bitmap.Config.ARGB_8888)
        Canvas(solid).apply { drawColor(Color.WHITE); drawBitmap(small, 0f, 0f, null) }
        return ByteArrayOutputStream().also { solid.compress(Bitmap.CompressFormat.JPEG, 50, it) }.toByteArray()
    }

    // ---------- video ----------
    /** Size, length and first picture. */
    private fun video(path: String): Map<String, Any> {
        val r = MediaMetadataRetriever()
        try {
            r.setDataSource(path)
            fun number(key: Int) = r.extractMetadata(key)?.toIntOrNull() ?: 0
            val turned = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) % 180 != 0
            val w = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
            val h = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
            val out = HashMap<String, Any>()
            out["w"] = if (turned) h else w
            out["h"] = if (turned) w else h
            out["seconds"] = number(MediaMetadataRetriever.METADATA_KEY_DURATION) / 1000.0
            r.getFrameAtTime(0)?.let { first ->
                out["thumb"] = blur(first)
                out["first"] = ByteArrayOutputStream().also { scaled(first, 720).compress(Bitmap.CompressFormat.JPEG, 78, it) }.toByteArray()
            }
            return out
        } finally { r.release() }
    }

    // ---------- save ----------
    private fun save(from: File, name: String, type: String): Boolean {
        if (Build.VERSION.SDK_INT < 29) error("Saving needs Android 10 or newer.")
        val (table, folder) = when {
            type.startsWith("image/") -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_PICTURES
            type.startsWith("video/") -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_MOVIES
            else -> MediaStore.Downloads.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_DOWNLOADS
        }
        val store = activity.contentResolver
        val about = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, type)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "$folder/Enclave")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val at = requireNotNull(store.insert(table, about)) { "The phone did not accept the file." }
        try {
            requireNotNull(store.openOutputStream(at)).use { out -> from.inputStream().use { it.copyTo(out) } }
            store.update(at, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) { store.delete(at, null, null); throw e }
        return true
    }

    // ---------- voice ----------
    /** For a call also, one time, whether the app may show a notification: that is the way back to a call that runs behind another app. */
    private fun mic(result: MethodChannel.Result, call: Boolean) {
        val kept = activity.getSharedPreferences("asked", Activity.MODE_PRIVATE)
        fun has(what: String) = activity.checkSelfPermission(what) == PackageManager.PERMISSION_GRANTED
        val want = ArrayList<String>()
        if (!has(Manifest.permission.RECORD_AUDIO)) want.add(Manifest.permission.RECORD_AUDIO)
        if (call && Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS) && !kept.getBoolean("notes", false)) {
            kept.edit().putBoolean("notes", true).apply()
            want.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (want.isEmpty()) return result.success("yes")
        asking?.success("no")
        asking = result
        activity.requestPermissions(want.toTypedArray(), ASK_MIC)
    }
    /** "now": allowed a moment ago, so the finger is no longer on the button. */
    fun answered(code: Int): Boolean {
        if (code != ASK_MIC) return false
        asking?.success(if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) "now" else "no")
        asking = null
        return true
    }
    private fun record(path: String) {
        stop()
        @Suppress("DEPRECATION")
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(activity) else MediaRecorder()
        try {
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioChannels(1)
            r.setAudioSamplingRate(44100)
            r.setAudioEncodingBitRate(48000)
            r.setOutputFile(path)
            r.prepare()
            r.start()
            recorder = r
        } catch (e: Exception) { r.release(); throw e }
    }
    private fun stop() {
        val r = recorder ?: return
        recorder = null
        try { r.stop() } catch (_: RuntimeException) { /* let go too soon: nothing was recorded */ } finally { r.release() }
    }

    fun close() { stop(); film?.stop(); channel.setMethodCallHandler(null); work.shutdown() }

    private companion object { const val ASK_MIC = 41 }
}
