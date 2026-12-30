package com.moonlightpost.app

import android.app.Activity
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.SystemClock
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference

/**
 * Phase 1 (P13) On-device offline dual-accent English neural TTS powered by
 * Sherpa-ONNX Kokoro-82M int8 (kokoro-int8-en-v0_19).
 *
 * Serves zero-network fallback speech for dynamically composed review/transfer
 * phrases while preserving A01 playback start/done/error receipts.
 */
class OfflineTtsEngine(
    private val activity: Activity,
    private val onEvent: (type: String, payloadJson: String) -> Unit
) {
    private val executor = Executors.newSingleThreadExecutor()
    private val activePlayId = AtomicReference<String?>(null)
    private val activeTrack = AtomicReference<AudioTrack?>(null)

    @Volatile
    private var tts: OfflineTts? = null

    @Volatile
    private var released = false

    fun isModelPresent(): Boolean {
        return try {
            val files = activity.assets.list("models/tts")?.toSet() ?: emptySet()
            files.contains("model.int8.onnx") &&
                files.contains("voices.bin") &&
                files.contains("tokens.txt") &&
                files.contains("espeak-ng-data")
        } catch (_: Exception) {
            false
        }
    }

    fun speak(optionsJson: String): String {
        if (released) {
            return JSONObject().put("ok", false).put("reason", "engine_released").toString()
        }
        if (!isModelPresent()) {
            return JSONObject().put("ok", false).put("reason", "model_missing").toString()
        }
        val opts = try { JSONObject(optionsJson) } catch (_: Exception) { JSONObject() }
        val text = opts.optString("text").trim()
        if (text.isEmpty()) {
            return JSONObject().put("ok", false).put("reason", "empty_text").toString()
        }
        val accent = opts.optString("accent", "en-GB").ifBlank { "en-GB" }
        // Kokoro-en-v0_19 is English-only; decline non-English so Web/MP3 handles zh-* cleanly.
        if (accent.lowercase(Locale.US).startsWith("zh")) {
            return JSONObject().put("ok", false).put("reason", "unsupported_language").toString()
        }
        val playId = opts.optString("playId").ifBlank { "ntts-${SystemClock.elapsedRealtime()}" }
        val rate = opts.optDouble("rate", 0.92).toFloat().coerceIn(0.65f, 1.25f)

        stop("")
        activePlayId.set(playId)

        executor.execute {
            runSpeak(playId, text, accent, rate)
        }

        return JSONObject()
            .put("ok", true)
            .put("playId", playId)
            .toString()
    }

    fun stop(playId: String): Boolean {
        val current = activePlayId.get()
        if (playId.isNotBlank() && current != null && playId != current) return false
        activePlayId.set(null)
        val track = activeTrack.getAndSet(null)
        if (track != null) {
            try {
                if (track.playState == AudioTrack.PLAYSTATE_PLAYING) {
                    track.pause()
                    track.flush()
                    track.stop()
                }
            } catch (_: Exception) {
            }
        }
        return current != null || track != null
    }

    @Synchronized
    private fun ensureInitialized(): OfflineTts {
        tts?.let { return it }
        val espeakDir = ensureEspeakDataExtracted()
        val config = OfflineTtsConfig(
            model = OfflineTtsModelConfig(
                kokoro = OfflineTtsKokoroModelConfig(
                    model = "models/tts/model.int8.onnx",
                    voices = "models/tts/voices.bin",
                    tokens = "models/tts/tokens.txt",
                    dataDir = espeakDir.absolutePath,
                    lang = "en"
                ),
                numThreads = 2,
                provider = "cpu",
                debug = false
            ),
            maxNumSentences = 2,
            silenceScale = 0.2f
        )
        val engine = OfflineTts(activity.assets, config)
        tts = engine
        return engine
    }

    private fun ensureEspeakDataExtracted(): File {
        val root = File(activity.filesDir, "sherpa_tts")
        val target = File(root, "espeak-ng-data")
        val marker = File(target, ".kokoro_v0_19_ready")
        if (marker.isFile && File(target, "phontab").isFile) {
            return target
        }
        target.deleteRecursively()
        copyAssetDir("models/tts/espeak-ng-data", target)
        marker.writeText("ok")
        return target
    }

    private fun copyAssetDir(assetPath: String, destDir: File) {
        val entries = activity.assets.list(assetPath) ?: return
        if (entries.isEmpty()) {
            destDir.parentFile?.mkdirs()
            activity.assets.open(assetPath).use { input ->
                destDir.outputStream().use { output ->
                    input.copyTo(output)
                }
            }
            return
        }
        destDir.mkdirs()
        for (name in entries) {
            copyAssetDir("$assetPath/$name", File(destDir, name))
        }
    }

    private fun runSpeak(playId: String, text: String, accent: String, rate: Float) {
        if (released || activePlayId.get() != playId) return
        val engine = try {
            ensureInitialized()
        } catch (err: Exception) {
            activePlayId.compareAndSet(playId, null)
            emitError(playId, "tts_init_failed:${err.message ?: "unknown"}")
            return
        }

        if (released || activePlayId.get() != playId) return

        val sid = selectSpeakerId(accent, engine.numSpeakers())
        val genStart = SystemClock.elapsedRealtime()
        val audio = try {
            engine.generate(text = text, sid = sid, speed = rate)
        } catch (err: Exception) {
            activePlayId.compareAndSet(playId, null)
            emitError(playId, "tts_generate_failed:${err.message ?: "unknown"}")
            return
        }

        if (released || activePlayId.get() != playId) return

        val samples = audio.samples
        val sampleRate = audio.sampleRate.coerceAtLeast(16000)
        if (samples.isEmpty()) {
            activePlayId.compareAndSet(playId, null)
            emitError(playId, "empty_audio")
            return
        }

        val minBuf = AudioTrack.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_FLOAT
        ).coerceAtLeast(4096)

        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setBufferSizeInBytes(minBuf * 2)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()

        activeTrack.set(track)
        try {
            track.play()
            onEvent(
                "tts_start",
                JSONObject()
                    .put("playId", playId)
                    .put("accent", accent)
                    .put("sampleRate", sampleRate)
                    .put("synthMs", SystemClock.elapsedRealtime() - genStart)
                    .toString()
            )

            val chunkSize = 2048
            var offset = 0
            while (offset < samples.size && !released && activePlayId.get() == playId) {
                val count = minOf(chunkSize, samples.size - offset)
                val written = track.write(samples, offset, count, AudioTrack.WRITE_BLOCKING)
                if (written < 0) break
                offset += count
            }

            if (!released && activePlayId.get() == playId) {
                // Allow hardware audio buffer to finish draining cleanly before firing tts_done.
                val durationMs = (samples.size * 1000L) / sampleRate
                try {
                    track.stop()
                } catch (_: Exception) {
                }
                activePlayId.compareAndSet(playId, null)
                onEvent(
                    "tts_done",
                    JSONObject()
                        .put("playId", playId)
                        .put("accent", accent)
                        .put("durationMs", durationMs)
                        .toString()
                )
            }
        } catch (err: Exception) {
            if (activePlayId.compareAndSet(playId, null)) {
                emitError(playId, "tts_play_failed:${err.message ?: "unknown"}")
            }
        } finally {
            activeTrack.compareAndSet(track, null)
            try { track.release() } catch (_: Exception) {}
        }
    }

    private fun emitError(playId: String, reason: String) {
        onEvent(
            "tts_error",
            JSONObject()
                .put("playId", playId)
                .put("reason", reason)
                .toString()
        )
    }

    fun release() {
        released = true
        stop("")
        executor.execute {
            try { tts?.release() } catch (_: Exception) {}
            tts = null
        }
        executor.shutdown()
    }

    companion object {
        // kokoro-int8-en-v0_19 speakers:
        // 0: af, 1: af_bella, 2: af_nicole, 3: af_sarah, 4: af_sky,
        // 5: am_adam, 6: am_michael, 7: bf_emma, 8: bf_isabella, 9: bm_george, 10: bm_lewis
        internal const val SPEAKER_EN_GB = 7 // bf_emma (warm British storyteller)
        internal const val SPEAKER_EN_US = 1 // af_bella (warm American storyteller)

        internal fun selectSpeakerId(accent: String, numSpeakers: Int): Int {
            val preferred = if (accent.lowercase(Locale.US).startsWith("en-us")) {
                SPEAKER_EN_US
            } else {
                SPEAKER_EN_GB
            }
            return if (numSpeakers > 0) preferred.coerceIn(0, numSpeakers - 1) else 0
        }
    }
}
