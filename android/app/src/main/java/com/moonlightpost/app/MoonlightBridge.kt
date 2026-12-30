package com.moonlightpost.app

import android.app.Activity
import android.content.Context
import android.content.pm.ActivityInfo
import android.media.AudioManager
import android.os.Build
import android.os.Environment
import android.os.SystemClock
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.File

/**
 * Frozen Wave 0 (P01/P04) Android <-> Web bridge matching src/native-bridge.js.
 * Exposes window.MoonlightAndroid to the local WebView with zero network dependencies.
 */
class MoonlightBridge(
    private val activity: Activity,
    private val webView: WebView,
    private val requestAudioPermission: (onResult: (Boolean) -> Unit) -> Unit = { it(false) }
) {
    private val audioManager = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val savesDir: File = File(activity.filesDir, "saves").apply { mkdirs() }
    private val asrEngine = OfflineAsrEngine(activity, ::dispatchEvent, requestAudioPermission)
    private val ttsEngine = OfflineTtsEngine(activity, ::dispatchEvent)

    @Volatile
    private var safeInsets = SafeInsets(top = 0, right = 0, bottom = 0, left = 0, bezelGuardX = 12)

    data class SafeInsets(
        val top: Int,
        val right: Int,
        val bottom: Int,
        val left: Int,
        val bezelGuardX: Int
    ) {
        fun toJson(): JSONObject = JSONObject()
            .put("top", top)
            .put("right", right)
            .put("bottom", bottom)
            .put("left", left)
            .put("bezelGuardX", bezelGuardX)
    }

    fun updateSafeInsets(top: Int, right: Int, bottom: Int, left: Int, bezelGuardX: Int = 12) {
        safeInsets = SafeInsets(top, right, bottom, left, bezelGuardX)
        notifySafeInsetsChanged()
    }

    fun notifySafeInsetsChanged() {
        dispatchEvent("safe_insets", safeInsets.toJson().toString())
    }

    fun notifyAudioStateChanged() {
        dispatchEvent("audio_state", getAudioStateJson())
    }

    fun notifyBackPressed() {
        dispatchEvent("back_pressed", "{}")
    }

    fun notifyLifecycle(state: String) {
        val payload = JSONObject()
            .put("state", state)
            .put("elapsedRealtimeMs", SystemClock.elapsedRealtime())
            .toString()
        dispatchEvent("app_lifecycle", payload)
    }

    fun dispatchEvent(type: String, payloadJson: String) {
        val safeType = JSONObject.quote(type)
        val safePayload = JSONObject.quote(payloadJson)
        val js = "window.NativeBridge && window.NativeBridge._onNativeEvent($safeType, $safePayload);"
        activity.runOnUiThread {
            webView.evaluateJavascript(js, null)
        }
    }

    private fun safeFileName(raw: String, fallback: String): String {
        val cleaned = raw.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(96)
        return if (cleaned.isBlank() || cleaned.startsWith(".")) fallback else cleaned
    }

    @JavascriptInterface
    fun getRuntimeInfoJson(): String {
        val capabilities = JSONObject()
            .put("localAssets", true)
            .put("audioVolume", true)
            .put("offlineASR", asrEngine.isModelPresent())
            .put("offlineTTS", ttsEngine.isModelPresent())
            .put("nativeStorage", true)
            .put("immersiveUI", true)
            .put("stylus", true)

        return JSONObject()
            .put("protocolVersion", 1)
            .put("platform", "android")
            .put("device", Build.MODEL ?: "Android Pad")
            .put("androidApi", Build.VERSION.SDK_INT)
            .put("appVersion", BuildConfig.VERSION_NAME)
            .put("capabilities", capabilities)
            .toString()
    }

    @JavascriptInterface
    fun getAudioStateJson(): String {
        val volume = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
        val maxVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val streamMuted = audioManager.isStreamMute(AudioManager.STREAM_MUSIC)
        val muted = streamMuted || volume <= 0
        val ratio = volume.toDouble() / maxVolume.toDouble()
        return JSONObject()
            .put("muted", muted)
            .put("volume", volume)
            .put("maxVolume", maxVolume)
            .put("volumeRatio", ratio)
            .put("source", "android")
            .toString()
    }

    @JavascriptInterface
    fun getSafeInsetsJson(): String = safeInsets.toJson().toString()

    @JavascriptInterface
    fun loadState(key: String): String? {
        return try {
            val target = File(savesDir, safeFileName(key, "state") + ".json")
            if (target.isFile) target.readText(Charsets.UTF_8) else null
        } catch (_: Exception) {
            null
        }
    }

    @JavascriptInterface
    fun saveState(key: String, json: String): Boolean {
        return try {
            val base = safeFileName(key, "state")
            val tmp = File(savesDir, "$base.json.tmp")
            val target = File(savesDir, "$base.json")
            tmp.writeText(json, Charsets.UTF_8)
            if (target.exists()) target.delete()
            tmp.renameTo(target)
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun exportReport(filename: String, content: String): String {
        return try {
            val docsRoot = activity.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS) ?: activity.filesDir
            val reportsDir = File(docsRoot, "reports").apply { mkdirs() }
            val outFile = File(reportsDir, safeFileName(filename, "moonlight-report.json"))
            outFile.writeText(content, Charsets.UTF_8)
            JSONObject()
                .put("ok", true)
                .put("path", outFile.absolutePath)
                .toString()
        } catch (err: Exception) {
            JSONObject()
                .put("ok", false)
                .put("reason", err.message ?: "export_failed")
                .toString()
        }
    }

    @JavascriptInterface
    fun setOrientationHint(mode: String): Boolean {
        val orientation = when (mode) {
            "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
            else -> ActivityInfo.SCREEN_ORIENTATION_FULL_USER
        }
        activity.runOnUiThread {
            activity.requestedOrientation = orientation
        }
        return true
    }

    @JavascriptInterface
    fun confirmExit() {
        activity.runOnUiThread {
            activity.finish()
        }
    }

    // Phase 1 Sherpa-ONNX offline ASR (Silero VAD + Moonshine) & Kokoro-82M dual-accent TTS.
    @JavascriptInterface
    fun startASR(optionsJson: String): String = asrEngine.start(optionsJson)

    @JavascriptInterface
    fun stopASR(sessionId: String): Boolean = asrEngine.stop(sessionId)

    @JavascriptInterface
    fun cancelASR(sessionId: String): Boolean = asrEngine.cancel(sessionId)

    @JavascriptInterface
    fun speakOfflineTTS(optionsJson: String): String = ttsEngine.speak(optionsJson)

    @JavascriptInterface
    fun stopTTS(playId: String): Boolean = ttsEngine.stop(playId)

    fun release() {
        asrEngine.release()
        ttsEngine.release()
    }
}
