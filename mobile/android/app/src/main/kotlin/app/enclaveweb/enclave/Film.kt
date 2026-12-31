package app.enclaveweb.enclave

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import java.io.File
import java.nio.ByteBuffer
import java.util.concurrent.Executor
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Makes a video small enough to send, in two steps. First Media3 encodes it again. Then only the picture and sound samples are copied
 * into a new, empty file. Whatever else the phone wrote into the video (the place, the phone's name, the time) is never copied.
 */
@OptIn(UnstableApi::class)
class Film(private val context: Context, private val away: Executor, private val done: (error: String?) -> Unit) {
    private var running: Transformer? = null
    private var draft: File? = null

    /** 0 to 100. */
    fun progress(): Int {
        val at = ProgressHolder()
        return if (running?.getProgress(at) == Transformer.PROGRESS_STATE_AVAILABLE) at.progress else 0
    }
    fun stop() { running?.cancel(); running = null; draft?.delete() }

    fun start(from: String, to: String, most: Long, sharp: Boolean) {
        val about = MediaMetadataRetriever()
        val seconds: Double; val w: Int; val h: Int; val sound: Boolean
        try {
            about.setDataSource(from)
            fun number(key: Int) = about.extractMetadata(key)?.toIntOrNull() ?: 0
            val turned = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) % 180 != 0
            val a = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH); val b = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
            w = if (turned) b else a; h = if (turned) a else b
            seconds = number(MediaMetadataRetriever.METADATA_KEY_DURATION) / 1000.0
            sound = about.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) != null
        } finally { about.release() }
        require(w > 0 && h > 0 && seconds > 0) { "This video could not be read." }

        // As many bits as fit, but never more than a clear 720p (or 1080p, in high quality) needs.
        val rate = min(if (sharp) 5_500_000.0 else 2_500_000.0, most * 8 * .9 / seconds - 128_000).toInt()
        require(rate >= 350_000) { "This video is too long to send. Cut it to about ${(most * 8 * .9 / 478_000 / 60).toInt()} minutes." }
        val short = min(min(w, h), if (sharp && rate > 3_200_000) 1080 else if (rate > 1_200_000) 720 else 480)
        val height = (h.toDouble() * short / min(w, h) / 2).roundToInt() * 2

        val item = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(File(from)))).setRemoveAudio(!sound)
            .setEffects(Effects(emptyList(), listOf(Presentation.createForHeight(height)))).build()
        val kinds = if (sound) setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO) else setOf(C.TRACK_TYPE_VIDEO)
        val whole = Composition.Builder(listOf(EditedMediaItemSequence.Builder(kinds).addItem(item).build()))
            .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL).build()
        val half = File("$to.half").also { draft = it }
        running = Transformer.Builder(context)
            .setVideoMimeType(MimeTypes.VIDEO_H264).setAudioMimeType(MimeTypes.AUDIO_AAC)
            .setEncoderFactory(DefaultEncoderFactory.Builder(context).setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(rate).build()).build())
            .addListener(object : Transformer.Listener {
                override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                    running = null
                    away.execute {
                        val wrong = try { copy(half, to); null } catch (e: Exception) { File(to).delete(); e.message ?: "This video could not be prepared." }
                        half.delete()
                        done(wrong)
                    }
                }
                override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
                    running = null
                    half.delete()
                    done("This video could not be prepared.")
                }
            }).build().also { it.start(whole, half.path) }
    }

    /** Only the first picture track and the first sound track, into a file that starts empty. */
    private fun copy(from: File, to: String) {
        val read = MediaExtractor()
        var write: MediaMuxer? = null
        try {
            read.setDataSource(from.path)
            val out = MediaMuxer(to, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4).also { write = it }
            val tracks = HashMap<Int, Int>()
            var room = 1 shl 20
            val had = HashSet<String>()
            for (n in 0 until read.trackCount) {
                val f = read.getTrackFormat(n)
                val kind = f.getString(MediaFormat.KEY_MIME)?.substringBefore('/') ?: continue
                if ((kind != "video" && kind != "audio") || !had.add(kind)) continue
                if (f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) room = maxOf(room, f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
                if (kind == "video" && f.containsKey(MediaFormat.KEY_ROTATION)) out.setOrientationHint(f.getInteger(MediaFormat.KEY_ROTATION))
                read.selectTrack(n)
                tracks[n] = out.addTrack(f)
            }
            require("video" in had) { "This video could not be read." }
            out.start()
            val bytes = ByteBuffer.allocateDirect(room)
            val about = MediaCodec.BufferInfo()
            while (true) {
                val size = read.readSampleData(bytes, 0)
                if (size < 0) break
                val key = read.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0
                about.set(0, size, read.sampleTime, if (key) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
                out.writeSampleData(tracks.getValue(read.sampleTrackIndex), bytes, about)
                read.advance()
            }
            out.stop()
        } finally { read.release(); write?.release() }
    }
}
