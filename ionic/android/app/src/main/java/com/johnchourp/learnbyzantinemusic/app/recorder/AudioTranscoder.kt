package com.johnchourp.learnbyzantinemusic.app.recorder

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.media.MediaMuxer
import android.os.Build
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.roundToInt

/**
 * Turns the capture WAV (16-bit mono, 44 100 Hz) into the chosen format with **Android's own
 * encoders** (`MediaCodec`, `MediaMuxer`). Replaced FFmpegKit, whose native libraries are not
 * 16 KB page aligned and so cannot ship on Google Play (ClickUp `869fhmxpt`).
 *
 * | format | encoder            | container                                  |
 * |--------|--------------------|--------------------------------------------|
 * | M4A    | AAC LC, 192 kb/s   | `MediaMuxer` MPEG-4                        |
 * | AAC    | AAC LC, 192 kb/s   | ADTS, header per frame ([AdtsHeader])      |
 * | FLAC   | FLAC, level 5      | the encoder's own stream ([FlacStreamHeader]) |
 * | OPUS   | Opus, 96 kb/s      | `MediaMuxer` Ogg, API 29+, at 48 000 Hz    |
 * | WAV    | —                  | a plain copy                               |
 *
 * **It never claims a success it did not have**: any missing encoder, exception, or output without a
 * single audio frame (a FLAC stream header alone included) is a failure, and the caller ([com.johnchourp.learnbyzantinemusic.recordings.session.RecordingSaver])
 * then saves the WAV with the «η μετατροπή απέτυχε» message. That is the FLAC fallback of decision D3
 * on a device without a FLAC encoder.
 */
object AudioTranscoder {
    data class TranscodeResult(
        val isSuccess: Boolean,
        val details: String
    )

    private const val AAC_BIT_RATE = 192_000
    private const val OPUS_BIT_RATE = 96_000
    private const val OPUS_SAMPLE_RATE = 48_000
    private const val FLAC_COMPRESSION_LEVEL = 5
    private const val TIMEOUT_US = 10_000L
    private const val CHUNK_SAMPLES = 4_096

    /** A run that makes no progress for this many dequeue rounds is stuck, not slow. */
    private const val MAX_IDLE_ROUNDS = 1_000

    fun transcode(
        sourceWav: File,
        outputFile: File,
        format: RecordingFormatOption
    ): TranscodeResult {
        if (format == RecordingFormatOption.WAV) {
            sourceWav.copyTo(outputFile, overwrite = true)
            return TranscodeResult(
                isSuccess = true,
                details = "wav_copy_ok"
            )
        }
        if (!format.isRecordableOn(Build.VERSION.SDK_INT)) {
            return TranscodeResult(isSuccess = false, details = "not_recordable_on_api_${Build.VERSION.SDK_INT}:$format")
        }
        return try {
            encode(sourceWav, outputFile, format)
            if (outputFile.length() > 0L) {
                TranscodeResult(isSuccess = true, details = "media_codec_ok")
            } else {
                outputFile.delete()
                TranscodeResult(isSuccess = false, details = "empty_output:$format")
            }
        } catch (error: Throwable) {
            outputFile.delete()
            TranscodeResult(isSuccess = false, details = "media_codec_failed:$format:${error.javaClass.simpleName}:${error.message}")
        }
    }

    private fun encode(sourceWav: File, outputFile: File, format: RecordingFormatOption) {
        sourceWav.inputStream().buffered().use { stream ->
            val reader = WavPcmReader.open(stream)
            val sampleRate = if (format == RecordingFormatOption.OPUS) OPUS_SAMPLE_RATE else reader.sampleRate
            val mediaFormat = mediaFormatFor(format, sampleRate)
            val codecName = MediaCodecList(MediaCodecList.REGULAR_CODECS).findEncoderForFormat(mediaFormat)
                ?: error("no_encoder:${mediaFormat.getString(MediaFormat.KEY_MIME)}@$sampleRate")
            val sink = sinkFor(format, outputFile, sampleRate)
            try {
                val codec = MediaCodec.createByCodecName(codecName)
                try {
                    codec.configure(mediaFormat, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
                    codec.start()
                    val source = PcmSource(reader, PcmResampler(reader.sampleRate, sampleRate))
                    val frames = pump(codec, source, sampleRate, sink, feedingWaitUs(format))
                    sink.finish(frames)
                } finally {
                    runCatching { codec.stop() }
                    runCatching { codec.release() }
                }
            } finally {
                sink.close()
            }
        }
    }

    private fun mediaFormatFor(format: RecordingFormatOption, sampleRate: Int): MediaFormat = when (format) {
        RecordingFormatOption.M4A, RecordingFormatOption.AAC ->
            MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, 1).apply {
                setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
                setInteger(MediaFormat.KEY_BIT_RATE, AAC_BIT_RATE)
            }
        RecordingFormatOption.FLAC ->
            MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_FLAC, sampleRate, 1).apply {
                setInteger(MediaFormat.KEY_FLAC_COMPRESSION_LEVEL, FLAC_COMPRESSION_LEVEL)
            }
        RecordingFormatOption.OPUS ->
            MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_OPUS, sampleRate, 1).apply {
                setInteger(MediaFormat.KEY_BIT_RATE, OPUS_BIT_RATE)
            }
        RecordingFormatOption.MP3, RecordingFormatOption.WAV -> error("not_encodable:$format")
    }.apply {
        setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, CHUNK_SAMPLES * 2)
    }

    /**
     * How long to wait for the encoder's output while there is more to feed it. The FLAC encoder of the Androids before
     * 10 answers only every second input or so, and the waits in between took six seconds for each minute of sound (seen
     * on Android 7 and 8, 1amndjnxbc1).
     */
    private fun feedingWaitUs(format: RecordingFormatOption): Long =
        if (format == RecordingFormatOption.FLAC && Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) 0L else TIMEOUT_US

    /** Feeds 16-bit little-endian PCM in and hands every encoded buffer to [sink], until end of stream. */
    /** Returns how many PCM frames went in. */
    private fun pump(
        codec: MediaCodec,
        source: PcmSource,
        sampleRate: Int,
        sink: EncodedSink,
        feedingWaitUs: Long,
    ): Long {
        val info = MediaCodec.BufferInfo()
        var inputDone = false
        var framesQueued = 0L
        var idleRounds = 0
        while (true) {
            var progressed = false
            if (!inputDone) {
                val inputIndex = codec.dequeueInputBuffer(TIMEOUT_US)
                if (inputIndex >= 0) {
                    val buffer = requireNotNull(codec.getInputBuffer(inputIndex))
                    buffer.clear()
                    val frames = source.fill(buffer)
                    val timeUs = framesQueued * 1_000_000L / sampleRate
                    if (frames > 0) {
                        codec.queueInputBuffer(inputIndex, 0, frames * 2, timeUs, 0)
                        framesQueued += frames
                    } else {
                        codec.queueInputBuffer(inputIndex, 0, 0, timeUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                        inputDone = true
                    }
                    progressed = true
                }
            }
            val outputIndex = codec.dequeueOutputBuffer(info, if (inputDone) TIMEOUT_US else feedingWaitUs)
            when {
                outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                    sink.onFormat(codec.outputFormat)
                    progressed = true
                }
                outputIndex >= 0 -> {
                    val buffer = requireNotNull(codec.getOutputBuffer(outputIndex))
                    if (info.size > 0) {
                        buffer.position(info.offset)
                        buffer.limit(info.offset + info.size)
                        sink.write(buffer, info)
                    }
                    codec.releaseOutputBuffer(outputIndex, false)
                    progressed = true
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return framesQueued
                }
            }
            idleRounds = if (progressed) 0 else idleRounds + 1
            check(idleRounds < MAX_IDLE_ROUNDS) { "encoder_stalled" }
        }
    }

    /** Mono floats from the WAV, resampled when the encoder needs another rate, as 16-bit PCM. */
    private class PcmSource(private val reader: WavPcmReader, private val resampler: PcmResampler) {
        private val chunk = FloatArray(CHUNK_SAMPLES)
        private var pending = FloatArray(0)
        private var pendingOffset = 0
        private var exhausted = false

        /** Writes as many whole frames as fit in [buffer]; 0 at the end. */
        fun fill(buffer: ByteBuffer): Int {
            buffer.order(ByteOrder.LITTLE_ENDIAN)
            var frames = 0
            while (buffer.remaining() >= 2) {
                if (pendingOffset >= pending.size) {
                    if (exhausted) break
                    val read = reader.read(chunk)
                    if (read < 0) {
                        exhausted = true
                        break
                    }
                    pending = resampler.process(chunk, read)
                    pendingOffset = 0
                    continue
                }
                val sample = (pending[pendingOffset++] * 32768f).roundToInt().coerceIn(-32768, 32767)
                buffer.putShort(sample.toShort())
                frames++
            }
            return frames
        }
    }

    private fun sinkFor(format: RecordingFormatOption, outputFile: File, sampleRate: Int): EncodedSink = when (format) {
        RecordingFormatOption.M4A -> MuxerSink(outputFile, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        RecordingFormatOption.OPUS ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                MuxerSink(outputFile, MediaMuxer.OutputFormat.MUXER_OUTPUT_OGG)
            } else {
                error("ogg_needs_api_29")
            }
        RecordingFormatOption.AAC -> AdtsSink(outputFile, sampleRate)
        RecordingFormatOption.FLAC -> FlacSink(outputFile, sampleRate)
        RecordingFormatOption.MP3, RecordingFormatOption.WAV -> error("not_encodable:$format")
    }

    private interface EncodedSink {
        fun onFormat(format: MediaFormat) {}
        fun write(data: ByteBuffer, info: MediaCodec.BufferInfo)
        fun finish(totalSamples: Long) {}
        fun close()
    }

    /** M4A and Ogg Opus: the muxer takes the codec config from the format, not from the stream. */
    private class MuxerSink(outputFile: File, outputFormat: Int) : EncodedSink {
        private val muxer = MediaMuxer(outputFile.absolutePath, outputFormat)
        private var track = -1
        private var started = false
        private var wroteSamples = false

        override fun onFormat(format: MediaFormat) {
            // A muxer takes one track format, before it starts. Some encoders report the format again
            // (an updated csd, for example); the track and its config are already set, so it is ignored.
            if (started) return
            track = muxer.addTrack(format)
            muxer.start()
            started = true
        }

        override fun write(data: ByteBuffer, info: MediaCodec.BufferInfo) {
            if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) return
            check(started) { "data_before_format" }
            muxer.writeSampleData(track, data, info)
            wroteSamples = true
        }

        override fun finish(totalSamples: Long) {
            check(wroteSamples) { "no_audio_written" }
            muxer.stop()
            started = false
        }

        override fun close() {
            if (started) runCatching { muxer.stop() }
            runCatching { muxer.release() }
        }
    }

    /** Raw AAC frames, each behind its own ADTS header. */
    private class AdtsSink(file: File, private val sampleRate: Int) : EncodedSink {
        init {
            // Checked before the file is opened, so a refused rate leaves no open stream behind.
            require(AdtsHeader.isSupportedRate(sampleRate)) { "adts_rate:$sampleRate" }
        }

        private val out = BufferedOutputStream(FileOutputStream(file))
        private val frame = ByteArray(8 * 1024)
        private var wroteFrames = false

        override fun write(data: ByteBuffer, info: MediaCodec.BufferInfo) {
            if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) return
            out.write(AdtsHeader.forFrame(info.size, sampleRate, channels = 1))
            copy(data, info.size, out, frame)
            wroteFrames = true
        }

        override fun finish(totalSamples: Long) {
            check(wroteFrames) { "no_audio_written" }
        }

        override fun close() {
            out.close()
        }
    }

    /**
     * The FLAC encoder emits the stream header (`fLaC` + STREAMINFO) as codec config before the frames,
     * possibly split over several config buffers and sometimes without the marker: every part is kept
     * until the first frame, then written as one header ([FlacStreamHeader.assemble]). The format's
     * `csd-0` is used only when no config buffer came. Once the encode is done, STREAMINFO gets the real
     * sample count, which the encoder could not know up front (a 0 there means a 0:00 duration and no
     * seeking in players).
     */
    private class FlacSink(private val file: File, private val sampleRate: Int) : EncodedSink {
        private val buffered = BufferedOutputStream(FileOutputStream(file))
        private val frame = ByteArray(16 * 1024)
        private val configParts = mutableListOf<ByteArray>()
        private var formatCsd: ByteArray? = null
        private var header: ByteArray? = null
        private var madeForBlocksOf: Int? = null
        private var wroteFrames = false

        override fun onFormat(format: MediaFormat) {
            if (formatCsd != null || !format.containsKey("csd-0")) return
            val csd = format.getByteBuffer("csd-0")?.duplicate() ?: return
            if (csd.remaining() > 0) formatCsd = ByteArray(csd.remaining()).also { csd.get(it) }
        }

        override fun write(data: ByteBuffer, info: MediaCodec.BufferInfo) {
            if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) {
                // Config after the frames (an encoder re-sending STREAMINFO at the end) is not part of
                // the file: the header is already written and gets the real length in finish().
                if (header == null) configParts += ByteArray(info.size).also { data.get(it) }
                return
            }
            if (header == null) {
                val parts = configParts.ifEmpty { listOfNotNull(formatCsd) }
                val start = if (parts.isNotEmpty()) FlacStreamHeader.assemble(parts) else headerFor(data, info.size)
                header = start.also { buffered.write(it) }
            }
            copy(data, info.size, buffered, frame)
            wroteFrames = true
        }

        /**
         * An older encoder gives the frames only, so the header is made from the first of them. Nor does it give the
         * last, unfilled block, a tenth of a second at most: [finish] counts the whole blocks (seen on Android 7).
         */
        private fun headerFor(data: ByteBuffer, size: Int): ByteArray {
            val start = ByteArray(minOf(size, FlacStreamHeader.FRAME_START_SIZE)).also { data.duplicate().get(it) }
            val blockSize = FlacStreamHeader.firstBlockSize(start)
            checkNotNull(blockSize) { "flac_frames_before_header" }
            madeForBlocksOf = blockSize
            return FlacStreamHeader.streamInfo(blockSize, sampleRate)
        }

        /** A stream header alone is not a recording: without frames the saver must keep the WAV. */
        override fun finish(totalSamples: Long) {
            check(wroteFrames) { "no_audio_written" }
            buffered.flush()
            val written = header ?: return
            if (!FlacStreamHeader.hasStreamInfo(written)) return
            val inFile = totalSamples - (madeForBlocksOf?.let { totalSamples % it } ?: 0)
            RandomAccessFile(file, "rw").use { raf ->
                val patch = FlacStreamHeader.totalSamplesPatch(written[FlacStreamHeader.TOTAL_SAMPLES_OFFSET], inFile)
                raf.seek(FlacStreamHeader.TOTAL_SAMPLES_OFFSET.toLong())
                raf.write(patch)
            }
        }

        override fun close() {
            runCatching { buffered.close() }
        }
    }

    private fun copy(data: ByteBuffer, size: Int, out: OutputStream, scratch: ByteArray) {
        var left = size
        while (left > 0) {
            val count = minOf(left, scratch.size)
            data.get(scratch, 0, count)
            out.write(scratch, 0, count)
            left -= count
        }
    }
}
