package com.moonlightpost.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.SystemClock
import androidx.core.content.ContextCompat
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineMoonshineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Phase 1 (P11) On-device offline English ASR engine powered by Sherpa-ONNX
 * (Silero VAD + Moonshine Base EN quantized) with level-target hotword biasing.
 *
 * Child privacy guarantee:
 * - Audio frames are processed strictly in RAM and zeroed immediately after decoding.
 * - Never writes recordings to storage and never accesses the network.
 */
class OfflineAsrEngine(
    private val activity: Activity,
    private val onEvent: (type: String, payloadJson: String) -> Unit,
    private val requestPermission: (onResult: (Boolean) -> Unit) -> Unit
) {
    private val executor = Executors.newSingleThreadExecutor()
    private val activeSessionId = AtomicReference<String?>(null)
    private val stopRequested = AtomicBoolean(false)
    private val cancelRequested = AtomicBoolean(false)

    @Volatile
    private var recognizer: OfflineRecognizer? = null

    @Volatile
    private var vad: Vad? = null

    @Volatile
    private var released = false

    fun isModelPresent(): Boolean {
        return try {
            val vadFiles = activity.assets.list("models/vad")?.toSet() ?: emptySet()
            val asrFiles = activity.assets.list("models/asr")?.toSet() ?: emptySet()
            val hasVad = vadFiles.contains("silero_vad.onnx")
            val hasTokens = asrFiles.contains("tokens.txt")
            val hasMoonshineV2 = asrFiles.contains("encoder_model.ort") &&
                asrFiles.contains("decoder_model_merged.ort")
            val hasMoonshineV1 = asrFiles.contains("preprocess.onnx") &&
                asrFiles.contains("encode.int8.onnx") &&
                asrFiles.contains("uncached_decode.int8.onnx") &&
                asrFiles.contains("cached_decode.int8.onnx")
            hasVad && hasTokens && (hasMoonshineV2 || hasMoonshineV1)
        } catch (_: Exception) {
            false
        }
    }

    fun start(optionsJson: String): String {
        if (released) {
            return JSONObject().put("ok", false).put("reason", "engine_released").toString()
        }
        if (!isModelPresent()) {
            return JSONObject().put("ok", false).put("reason", "model_missing").toString()
        }
        val opts = try { JSONObject(optionsJson) } catch (_: Exception) { JSONObject() }
        val sessionId = opts.optString("sessionId").ifBlank { "asr-${SystemClock.elapsedRealtime()}" }
        val maxDurationMs = opts.optLong("maxDurationMs", 6000L).coerceIn(1800L, 12000L)
        val hints = mutableListOf<String>()
        val rawHints = opts.optJSONArray("hints")
        if (rawHints != null) {
            for (i in 0 until rawHints.length()) {
                val h = rawHints.optString(i).trim().lowercase(Locale.US)
                if (h.isNotEmpty() && !hints.contains(h)) hints.add(h)
            }
        }

        // Cancel any previous session cleanly.
        cancel(activeSessionId.get() ?: "")
        activeSessionId.set(sessionId)
        stopRequested.set(false)
        cancelRequested.set(false)

        val granted = ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        if (granted) {
            executor.execute { runSession(sessionId, hints, maxDurationMs) }
        } else {
            activity.runOnUiThread {
                requestPermission { allowed ->
                    if (activeSessionId.get() != sessionId || cancelRequested.get()) return@requestPermission
                    if (allowed) {
                        executor.execute { runSession(sessionId, hints, maxDurationMs) }
                    } else {
                        activeSessionId.compareAndSet(sessionId, null)
                        emitError(sessionId, "permission-denied")
                    }
                }
            }
        }

        return JSONObject()
            .put("ok", true)
            .put("sessionId", sessionId)
            .toString()
    }

    fun stop(sessionId: String): Boolean {
        val current = activeSessionId.get() ?: return false
        if (sessionId.isNotBlank() && sessionId != current) return false
        stopRequested.set(true)
        return true
    }

    fun cancel(sessionId: String): Boolean {
        val current = activeSessionId.get() ?: return false
        if (sessionId.isNotBlank() && sessionId != current) return false
        cancelRequested.set(true)
        stopRequested.set(true)
        activeSessionId.compareAndSet(current, null)
        return true
    }

    @Synchronized
    private fun ensureInitialized(): Boolean {
        if (recognizer != null && vad != null) return true
        val asrFiles = activity.assets.list("models/asr")?.toSet() ?: emptySet()
        val moonshineCfg = if (asrFiles.contains("encoder_model.ort")) {
            OfflineMoonshineModelConfig(
                encoder = "models/asr/encoder_model.ort",
                mergedDecoder = "models/asr/decoder_model_merged.ort"
            )
        } else {
            OfflineMoonshineModelConfig(
                preprocessor = "models/asr/preprocess.onnx",
                encoder = "models/asr/encode.int8.onnx",
                uncachedDecoder = "models/asr/uncached_decode.int8.onnx",
                cachedDecoder = "models/asr/cached_decode.int8.onnx"
            )
        }

        val recConfig = OfflineRecognizerConfig(
            featConfig = FeatureConfig(sampleRate = SAMPLE_RATE, featureDim = 80),
            modelConfig = OfflineModelConfig(
                moonshine = moonshineCfg,
                tokens = "models/asr/tokens.txt",
                numThreads = 2,
                provider = "cpu",
                debug = false
            ),
            decodingMethod = "greedy_search"
        )
        val vadConfig = VadModelConfig(
            sileroVadModelConfig = SileroVadModelConfig(
                model = "models/vad/silero_vad.onnx",
                threshold = 0.42f,
                minSilenceDuration = 0.65f,
                minSpeechDuration = 0.18f,
                windowSize = VAD_WINDOW,
                maxSpeechDuration = 8.0f
            ),
            sampleRate = SAMPLE_RATE,
            numThreads = 1,
            provider = "cpu",
            debug = false
        )

        recognizer = OfflineRecognizer(activity.assets, recConfig)
        vad = Vad(activity.assets, vadConfig)
        return true
    }

    @SuppressLint("MissingPermission")
    private fun runSession(sessionId: String, hints: List<String>, maxDurationMs: Long) {
        if (released || cancelRequested.get() || activeSessionId.get() != sessionId) return
        try {
            ensureInitialized()
        } catch (err: Exception) {
            activeSessionId.compareAndSet(sessionId, null)
            emitError(sessionId, "asr_init_failed:${err.message ?: "unknown"}")
            return
        }

        val activeVad = vad ?: return
        val activeRec = recognizer ?: return
        activeVad.reset()

        val minBufBytes = AudioRecord.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(VAD_WINDOW * 4)

        val audioRecord = createAudioRecord(minBufBytes * 2)
        if (audioRecord == null || audioRecord.state != AudioRecord.STATE_INITIALIZED) {
            audioRecord?.release()
            activeSessionId.compareAndSet(sessionId, null)
            emitError(sessionId, "audio-capture")
            return
        }

        val shortBuf = ShortArray(VAD_WINDOW)
        val floatChunk = FloatArray(VAD_WINDOW)
        val maxSamples = ((maxDurationMs + 1000L) * SAMPLE_RATE / 1000L).toInt().coerceAtMost(SAMPLE_RATE * 12)
        val fallbackPcm = FloatArray(maxSamples)
        var fallbackCount = 0
        var peakRms = 0f
        var sawSpeech = false
        var lastPartialAt = 0L
        val startedAt = SystemClock.elapsedRealtime()

        try {
            audioRecord.startRecording()
            while (!released && !cancelRequested.get() && activeSessionId.get() == sessionId) {
                val elapsed = SystemClock.elapsedRealtime() - startedAt
                if (stopRequested.get() || elapsed >= maxDurationMs) break

                val read = audioRecord.read(shortBuf, 0, VAD_WINDOW)
                if (read <= 0) continue

                var energySum = 0.0
                for (i in 0 until read) {
                    val sample = shortBuf[i] / 32768.0f
                    floatChunk[i] = sample
                    energySum += sample * sample
                    if (fallbackCount < fallbackPcm.size) {
                        fallbackPcm[fallbackCount++] = sample
                    }
                }
                val rms = sqrt((energySum / read).toFloat())
                if (rms > peakRms) peakRms = rms

                if (read == VAD_WINDOW) {
                    activeVad.acceptWaveform(floatChunk)
                }
                val speechNow = activeVad.isSpeechDetected()
                if (speechNow) sawSpeech = true

                val now = SystemClock.elapsedRealtime()
                if (now - lastPartialAt >= 150L) {
                    lastPartialAt = now
                    onEvent(
                        "asr_partial",
                        JSONObject()
                            .put("sessionId", sessionId)
                            .put("speechDetected", speechNow)
                            .put("rms", rms.toDouble())
                            .toString()
                    )
                }

                // Auto-end shortly after VAD segments a complete utterance.
                if (!activeVad.empty()) break
            }
        } catch (_: Exception) {
            activeSessionId.compareAndSet(sessionId, null)
            emitError(sessionId, "audio-capture")
            return
        } finally {
            try {
                if (audioRecord.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
                    audioRecord.stop()
                }
            } catch (_: Exception) {
            }
            audioRecord.release()
            shortBuf.fill(0)
            floatChunk.fill(0f)
        }

        if (released || cancelRequested.get() || activeSessionId.get() != sessionId) {
            fallbackPcm.fill(0f)
            return
        }

        activeVad.flush()
        val segments = mutableListOf<FloatArray>()
        while (!activeVad.empty()) {
            val seg = activeVad.front()
            if (seg.samples.isNotEmpty()) segments.add(seg.samples)
            activeVad.pop()
        }

        val decodeSamples: FloatArray = when {
            segments.isNotEmpty() -> {
                val total = segments.sumOf { it.size }
                val merged = FloatArray(total)
                var offset = 0
                for (s in segments) {
                    s.copyInto(merged, offset)
                    offset += s.size
                }
                merged
            }
            (sawSpeech || peakRms >= 0.015f) && fallbackCount >= SAMPLE_RATE / 5 -> {
                fallbackPcm.copyOf(fallbackCount)
            }
            else -> FloatArray(0)
        }

        // Zero raw fallback buffer immediately.
        fallbackPcm.fill(0f)

        if (decodeSamples.isEmpty()) {
            activeSessionId.compareAndSet(sessionId, null)
            emitError(sessionId, "no-speech")
            return
        }

        val decodeStart = SystemClock.elapsedRealtime()
        var rawText = ""
        try {
            val stream = activeRec.createStream()
            stream.acceptWaveform(decodeSamples, SAMPLE_RATE)
            activeRec.decode(stream)
            rawText = activeRec.getResult(stream).text.trim()
            stream.release()
        } catch (err: Exception) {
            activeSessionId.compareAndSet(sessionId, null)
            emitError(sessionId, "decode_failed:${err.message ?: "unknown"}")
            return
        } finally {
            decodeSamples.fill(0f)
        }

        val latencyMs = SystemClock.elapsedRealtime() - decodeStart
        activeSessionId.compareAndSet(sessionId, null)

        val cleaned = normalizeText(rawText)
        if (cleaned.isEmpty()) {
            emitError(sessionId, "no-speech")
            return
        }

        val alternatives = buildHotwordBiasedAlternatives(cleaned, hints)
        val altJson = JSONArray()
        for (alt in alternatives) altJson.put(alt)

        onEvent(
            "asr_result",
            JSONObject()
                .put("sessionId", sessionId)
                .put("transcript", alternatives.firstOrNull() ?: cleaned)
                .put("alternatives", altJson)
                .put("latencyMs", latencyMs)
                .put("source", "offline_asr")
                .toString()
        )
    }

    @SuppressLint("MissingPermission")
    private fun createAudioRecord(bufferBytes: Int): AudioRecord? {
        for (source in listOf(MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC)) {
            try {
                val rec = AudioRecord(
                    source,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufferBytes
                )
                if (rec.state == AudioRecord.STATE_INITIALIZED) return rec
                rec.release()
            } catch (_: Exception) {
            }
        }
        return null
    }

    private fun emitError(sessionId: String, code: String) {
        onEvent(
            "asr_error",
            JSONObject()
                .put("sessionId", sessionId)
                .put("code", code)
                .toString()
        )
    }

    fun release() {
        released = true
        cancelRequested.set(true)
        stopRequested.set(true)
        activeSessionId.set(null)
        executor.execute {
            try { vad?.release() } catch (_: Exception) {}
            try { recognizer?.release() } catch (_: Exception) {}
            vad = null
            recognizer = null
        }
        executor.shutdown()
    }

    companion object {
        private const val SAMPLE_RATE = 16000
        private const val VAD_WINDOW = 512

        // Phonetic neighbors for 6-7yo child English speech biased ONLY when target is in level hints.
        private val PHONETIC_BIAS = mapOf(
            "blue" to setOf("blew", "blu", "glue", "boo"),
            "red" to setOf("read", "rad", "wed"),
            "lamp" to setOf("lamb", "ramp", "lump"),
            "hat" to setOf("hot", "hut", "had"),
            "bag" to setOf("back", "bug", "beg"),
            "duck" to setOf("dock", "dark", "tuck", "luck"),
            "frog" to setOf("fog", "log", "frock"),
            "bird" to setOf("bud", "board", "bert"),
            "one" to setOf("won", "wan"),
            "two" to setOf("to", "too", "tu"),
            "three" to setOf("tree", "free"),
            "shoe" to setOf("show", "shoo", "chew"),
            "shoes" to setOf("shows", "choose"),
            "sock" to setOf("rock", "sack", "shock"),
            "socks" to setOf("rocks", "sacks", "shocks"),
            "shirt" to setOf("short", "shut"),
            "skirt" to setOf("squirt", "shirt"),
            "sheep" to setOf("ship", "cheap"),
            "goat" to setOf("coat", "boat")
        )

        internal fun normalizeText(text: String): String =
            text.lowercase(Locale.US)
                .replace(Regex("[^a-z0-9\\s]"), " ")
                .replace(Regex("\\s+"), " ")
                .trim()

        internal fun buildHotwordBiasedAlternatives(cleaned: String, hints: List<String>): List<String> {
            val out = LinkedHashSet<String>()
            if (hints.isEmpty()) {
                out.add(cleaned)
                return out.toList()
            }

            val hintWords = hints
                .flatMap { normalizeText(it).split(" ") }
                .filter { it.isNotEmpty() }
                .distinct()

            val tokens = cleaned.split(" ").filter { it.isNotEmpty() }
            var changed = false
            val biasedTokens = tokens.map { tok ->
                if (hintWords.contains(tok)) return@map tok
                // Only bias when a UNIQUE hint matches phonetically or at Levenshtein distance 1 (length >= 4).
                val matches = hintWords.filter { hint ->
                    val nearPhonetic = PHONETIC_BIAS[hint]?.contains(tok) == true
                    val nearEdit = hint.length >= 4 && tok.length >= 4 &&
                        abs(hint.length - tok.length) <= 1 &&
                        levenshtein(tok, hint) == 1
                    nearPhonetic || nearEdit
                }
                if (matches.size == 1) {
                    changed = true
                    matches.first()
                } else {
                    tok
                }
            }

            if (changed) {
                out.add(biasedTokens.joinToString(" "))
            }
            out.add(cleaned)
            return out.toList()
        }

        private fun levenshtein(a: String, b: String): Int {
            val dp = IntArray(b.length + 1) { it }
            for (i in 1..a.length) {
                var prev = dp[0]
                dp[0] = i
                for (j in 1..b.length) {
                    val temp = dp[j]
                    val cost = if (a[i - 1] == b[j - 1]) 0 else 1
                    dp[j] = min(min(dp[j] + 1, dp[j - 1] + 1), prev + cost)
                    prev = temp
                }
            }
            return dp[b.length]
        }
    }
}
