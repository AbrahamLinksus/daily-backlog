package app.dailybacklog.nativekit.sounds

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.SystemClock
import android.util.Log
import java.io.File
import java.io.IOException

private const val TAG = "BacklogNative"
private const val LIMIT_MS = 5_000L
private const val WAIT_US = 10_000L
private const val US_PER_MS = 1_000L
private const val US_PER_S = 1_000_000.0

/** Whether Android can play a file: decodes its first audio track to the end. */
internal object SoundDecoder {
    /**
     * The decoded length in milliseconds, or null if there is no audio track, it cannot be decoded
     * or it takes over 5 s. A call into the platform that never returns is ended by the time limit
     * of the whole import, whose thread this runs on.
     */
    fun lengthMs(file: File): Long? {
        val extractor = MediaExtractor()
        val deadline = SystemClock.elapsedRealtime() + LIMIT_MS
        return try {
            extractor.setDataSource(file.path)
            decodeAudio(extractor, deadline)
        } catch (error: IOException) {
            refused(error)
        } catch (error: RuntimeException) {
            refused(error)
        } finally {
            extractor.release()
        }
    }

    private fun refused(error: Exception): Long? {
        Log.w(TAG, "sound not decoded: ${error.javaClass.simpleName}")
        return null
    }

    private fun decodeAudio(
        extractor: MediaExtractor,
        deadline: Long,
    ): Long? {
        val formats = (0 until extractor.trackCount).map(extractor::getTrackFormat)
        val track = formats.indexOfFirst { mimeOf(it).startsWith("audio/") }
        if (track < 0) return null
        extractor.selectTrack(track)
        return decodeTrack(extractor, formats[track], deadline)
    }

    private fun mimeOf(format: MediaFormat): String = format.getString(MediaFormat.KEY_MIME).orEmpty()

    private fun decodeTrack(
        extractor: MediaExtractor,
        format: MediaFormat,
        deadline: Long,
    ): Long? {
        val codec = MediaCodec.createDecoderByType(mimeOf(format))
        try {
            codec.configure(format, null, null, 0)
            codec.start()
            val info = MediaCodec.BufferInfo()
            var fed = false
            var playedUs = 0.0
            while (SystemClock.elapsedRealtime() < deadline) {
                if (!fed) fed = feed(codec, extractor)
                val index = codec.dequeueOutputBuffer(info, WAIT_US)
                if (index >= 0) {
                    playedUs += durationUs(info.size, codec.outputFormat)
                    codec.releaseOutputBuffer(index, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
                        return (playedUs / US_PER_MS).toLong().takeIf { playedUs > 0 }
                    }
                }
            }
            return null
        } finally {
            codec.release()
        }
    }

    /** True once the end of the file has been handed to [codec]. */
    private fun feed(
        codec: MediaCodec,
        extractor: MediaExtractor,
    ): Boolean {
        val index = codec.dequeueInputBuffer(WAIT_US)
        val buffer = if (index >= 0) codec.getInputBuffer(index) else null
        if (buffer == null) return false
        val size = extractor.readSampleData(buffer, 0)
        if (size < 0) {
            codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            return true
        }
        codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
        extractor.advance()
        return false
    }

    private fun durationUs(
        bytes: Int,
        format: MediaFormat,
    ): Double {
        val rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        val channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        val frame = channels * sampleBytes(format)
        return bytes * US_PER_S / (frame * rate)
    }

    private fun sampleBytes(format: MediaFormat): Int {
        if (!format.containsKey(MediaFormat.KEY_PCM_ENCODING)) return 2
        return when (format.getInteger(MediaFormat.KEY_PCM_ENCODING)) {
            AudioFormat.ENCODING_PCM_8BIT -> 1
            AudioFormat.ENCODING_PCM_16BIT -> 2
            AudioFormat.ENCODING_PCM_24BIT_PACKED -> 3
            else -> Int.SIZE_BYTES
        }
    }
}
