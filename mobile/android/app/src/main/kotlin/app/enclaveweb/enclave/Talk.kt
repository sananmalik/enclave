package app.enclaveweb.enclave

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.net.ConnectivityManager
import android.net.Network
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.PowerManager
import com.cloudwebrtc.webrtc.audio.AudioSwitchManager
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.min

/** The phone's part of a voice call: ringing, where the sound comes out, and staying alive in the background. lib/native/wire.dart calls it. */
class Talk(private val activity: Activity, messenger: BinaryMessenger) : MethodChannel.MethodCallHandler {
    private val screen = Handler(Looper.getMainLooper())
    // Android can take seconds to answer while a Bluetooth headset wakes up. On the main thread that froze the app, and the call could not connect.
    // Everything about the sound's way runs here, one after the other.
    private val line = HandlerThread("enclave-call").also { it.start() }
    private val hand = Handler(line.looper)
    private val channel = MethodChannel(messenger, "enclave/call").also { it.setMethodCallHandler(this) }
    private val audio = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val net = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    @Volatile private var on = false // the phone is set up for a call
    private var near = false        // talking has begun: turn the screen off at the ear
    private var chosen: String? = null
    private var loud = false        // before Android 12 the phone does not say where the sound goes
    private var focus: AudioFocusRequest? = null
    private var network: Network? = null
    private val sensor: PowerManager.WakeLock? = (activity.getSystemService(Context.POWER_SERVICE) as PowerManager).let {
        if (it.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) it.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "enclave:call") else null
    }

    init {
        AudioSwitchManager.setAudioSessionManagementEnabled(false) // this file does it: one hand on the sound, not two
        CallService.onEnd = { screen.post { channel.invokeMethod("end", null) } }
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        try {
            when (call.method) {
                "begin" -> {
                    val title = call.argument<String>("title")!!
                    screen.removeCallbacks(rest)
                    CallService.start(activity, title)
                    return later(result) { begin() }
                }
                "end" -> screen.postDelayed(rest, if (tune == "off") 520 else 0) // the last notes are still playing
                "play" -> play(call.argument("tone"), call.argument("who"), call.argument("id"), call.argument<Boolean>("group") == true)
                "pick" -> { val id = call.argument<String>("id"); return later(result) { chosen = id; route() } }
                "near" -> { val now = call.argument<Boolean>("on")!!; return later(result) { near = now; sense() } }
                "back" -> activity.moveTaskToBack(true)
                else -> return result.notImplemented()
            }
            result.success(null)
        } catch (e: Exception) { result.error("failed", e.message, null) }
    }
    private fun later(result: MethodChannel.Result, work: () -> Unit) {
        hand.post {
            val wrong = try { work(); null } catch (e: Exception) { e }
            screen.post { if (wrong == null) result.success(null) else result.error("failed", wrong.message, null) }
        }
    }

    // ---------- a call begins and ends ----------
    private fun begin() {
        if (on) return
        on = true
        chosen = null
        loud = false
        focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(voice(AudioAttributes.USAGE_VOICE_COMMUNICATION)).setOnAudioFocusChangeListener { }.build().also { audio.requestAudioFocus(it) }
        audio.mode = AudioManager.MODE_IN_COMMUNICATION
        audio.registerAudioDeviceCallback(devices, hand)
        if (Build.VERSION.SDK_INT >= 31) audio.addOnCommunicationDeviceChangedListener({ hand.post(it) }, changed as AudioManager.OnCommunicationDeviceChangedListener)
        network = net.activeNetwork
        net.registerDefaultNetworkCallback(moved)
        route()
    }
    private val rest = Runnable { CallService.stop(activity); hand.post(finish) }
    private val finish = Runnable {
        if (!on) return@Runnable
        on = false
        near = false
        sense()
        audio.unregisterAudioDeviceCallback(devices)
        if (Build.VERSION.SDK_INT >= 31) {
            audio.removeOnCommunicationDeviceChangedListener(changed as AudioManager.OnCommunicationDeviceChangedListener)
            audio.clearCommunicationDevice()
        } else old(null)
        audio.mode = AudioManager.MODE_NORMAL
        focus?.let { audio.abandonAudioFocusRequest(it) }
        focus = null
        try { net.unregisterNetworkCallback(moved) } catch (_: IllegalArgumentException) { }
    }
    private val moved = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(to: Network) { hand.post { if (on && to != network) { network = to; screen.post { channel.invokeMethod("moved", null) } } } }
    }

    // ---------- where the sound comes out ----------
    private val devices = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(added: Array<AudioDeviceInfo>) { if (!on) return; if (added.any { it.isSink && kind(it) in HEADSETS }) chosen = null; route() } // headset put on: the sound goes there
        override fun onAudioDevicesRemoved(removed: Array<AudioDeviceInfo>) { if (on) route() }
    }
    private val changed: Any? = if (Build.VERSION.SDK_INT >= 31) AudioManager.OnCommunicationDeviceChangedListener { tell() } else null

    private fun kind(d: AudioDeviceInfo) = when (d.type) {
        AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "ear"
        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "speaker"
        AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET -> "wired"
        AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_HEARING_AID, AudioDeviceInfo.TYPE_BLE_HEADSET -> "bluetooth"
        else -> null
    }
    private fun all(): List<AudioDeviceInfo> {
        val list = if (Build.VERSION.SDK_INT >= 31) audio.availableCommunicationDevices else audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).toList()
        return list.filter { kind(it) != null }.distinctBy { kind(it) + it.productName }.sortedBy { ORDER.indexOf(kind(it)) }
    }
    private fun id(d: AudioDeviceInfo) = "${kind(d)}:${d.id}"
    /** The chosen one while it is there, else a headset, else the earpiece. */
    private fun wanted(all: List<AudioDeviceInfo>) = all.firstOrNull { id(it) == chosen } ?: all.firstOrNull()
    private fun route() {
        val to = wanted(all())
        if (to != null) { if (Build.VERSION.SDK_INT >= 31) audio.setCommunicationDevice(to) else old(to) }
        tell()
        sense()
    }
    @Suppress("DEPRECATION")
    private fun old(to: AudioDeviceInfo?) {
        val kind = to?.let { kind(it) }
        if (kind == "bluetooth") { audio.startBluetoothSco(); audio.isBluetoothScoOn = true } else { audio.isBluetoothScoOn = false; audio.stopBluetoothSco() }
        loud = kind == "speaker"
        audio.isSpeakerphoneOn = loud
    }
    private fun now(): AudioDeviceInfo? = if (Build.VERSION.SDK_INT >= 31) audio.communicationDevice ?: wanted(all()) else wanted(all())
    private fun tell() {
        if (!on) return
        val now = now()
        val news = mapOf("now" to (now?.let { id(it) } ?: ""), "all" to all().map { mapOf("id" to id(it), "kind" to kind(it), "name" to it.productName.toString()) })
        screen.post { if (on) channel.invokeMethod("outlets", news) }
        sense()
    }
    /** At the ear the screen goes dark, so the cheek presses nothing. */
    @SuppressLint("WakelockTimeout")
    private fun sense() {
        val lock = sensor ?: return
        val want = on && near && now()?.let { kind(it) } == "ear"
        if (want && !lock.isHeld) lock.acquire() else if (!want && lock.isHeld) lock.release(PowerManager.RELEASE_FLAG_WAIT_FOR_NO_PROXIMITY)
    }

    // ---------- the small sounds of a call. The bell itself: Ring.kt ----------
    private var track: AudioTrack? = null
    private var tune: String? = null
    private val again = Runnable { sound() }

    private fun play(name: String?, who: String?, id: String?, group: Boolean) {
        hush()
        if (name == "ring") return Ring.start(activity, id ?: "", who ?: "Enclave", group)
        Ring.stop(activity)
        tune = name ?: return
        sound()
    }
    private fun sound() {
        val name = tune ?: return
        try {
            val notes = TUNES.getValue(name)
            track?.release()
            track = AudioTrack.Builder()
                .setAudioAttributes(voice(AudioAttributes.USAGE_VOICE_COMMUNICATION_SIGNALLING))
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(notes.size * 2).build().also { it.write(notes, 0, notes.size); it.play() }
        } catch (_: Exception) { /* no sound: the screen still shows the call */ }
        if (name == "back") screen.postDelayed(again, 3400) else screen.postDelayed(over, 700)
    }
    private val over = Runnable { hush() }
    private fun hush() {
        screen.removeCallbacks(again)
        screen.removeCallbacks(over)
        tune = null
        track?.let { try { it.stop() } catch (_: IllegalStateException) { }; it.release() }
        track = null
    }
    private fun voice(usage: Int) = AudioAttributes.Builder().setUsage(usage).setContentType(if (usage == AudioAttributes.USAGE_VOICE_COMMUNICATION) AudioAttributes.CONTENT_TYPE_SPEECH else AudioAttributes.CONTENT_TYPE_SONIFICATION).build()

    // ---------- is the app in front ----------
    private val life = object : Application.ActivityLifecycleCallbacks {
        override fun onActivityResumed(a: Activity) { if (a === activity) { Notices.front = true; Ring.front(activity) } }
        override fun onActivityPaused(a: Activity) { if (a !== activity) return
            Notices.front = false
            // Left for another app while it rings: the notification takes over. Not when the screen was just turned off.
            screen.postDelayed({ if (!Notices.front && Ring.id != null && (activity.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive) Ring.back(activity) }, 600)
        }
        override fun onActivityCreated(a: Activity, b: Bundle?) {}
        override fun onActivityStarted(a: Activity) {}
        override fun onActivityStopped(a: Activity) {}
        override fun onActivitySaveInstanceState(a: Activity, b: Bundle) {}
        override fun onActivityDestroyed(a: Activity) {}
    }.also { activity.application.registerActivityLifecycleCallbacks(it) }

    fun close() {
        Notices.front = false
        hush()
        screen.removeCallbacks(rest)
        CallService.stop(activity)
        hand.post(finish)
        line.quitSafely()
        CallService.onEnd = null
        activity.application.unregisterActivityLifecycleCallbacks(life)
        channel.setMethodCallHandler(null)
    }

    companion object {
        private val HEADSETS = setOf("bluetooth", "wired")
        private val ORDER = listOf("bluetooth", "wired", "ear", "speaker")
        const val RATE = 24000
        /** The same tunes as on the website: pitch, when, how long, how loud. */
        val TUNES: Map<String, ShortArray> by lazy {
            fun n(vararg v: Double) = v
            mapOf(
                "ring" to drawn(n(659.0, .0, .5, .22), n(784.0, .16, .5, .22), n(988.0, .32, .6, .22), n(784.0, .52, .7, .18), n(659.0, 1.1, .5, .2), n(784.0, 1.26, .5, .2), n(988.0, 1.42, .8, .2), gain = 3.2),
                "back" to drawn(n(440.0, .0, 1.0, .05), n(554.0, .0, 1.0, .035), gain = 3.0),
                "on" to drawn(n(659.0, .0, .18, .09), n(988.0, .11, .3, .09), gain = 3.0),
                "off" to drawn(n(659.0, .0, .18, .08), n(440.0, .12, .34, .08), gain = 3.0),
            )
        }
        /** Soft triangle notes that fade away. */
        private fun drawn(vararg notes: DoubleArray, gain: Double): ShortArray {
            val out = DoubleArray((notes.maxOf { it[1] + it[2] } * RATE).toInt() + 1)
            for ((pitch, at, long, loud) in notes) {
                val from = (at * RATE).toInt()
                for (i in 0 until (long * RATE).toInt()) {
                    val t = i.toDouble() / RATE
                    val turn = (t * pitch) % 1.0
                    val shape = 4 * abs(turn - .5) - 1
                    out[from + i] += shape * loud * min(1.0, t / .015) * exp(-5.0 * t / long) * min(1.0, (long - t) / .02)
                }
            }
            return ShortArray(out.size) { (out[it] * gain).coerceIn(-1.0, 1.0).times(30000).toInt().toShort() }
        }
    }
}
