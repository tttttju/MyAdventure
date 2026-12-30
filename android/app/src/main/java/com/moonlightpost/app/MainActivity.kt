package com.moonlightpost.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import kotlin.math.roundToInt

/**
 * Minimal offline-first WebView host tailored for OPPO Pad Mini (8.8" 3:2 OLED, Android 16).
 * Serves synced game assets from APK assets/www/ via WebViewAssetLoader with zero network traffic.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var bridge: MoonlightBridge
    private var volumeReceiverRegistered = false
    private var pendingAudioPermissionCallback: ((Boolean) -> Unit)? = null

    private val audioPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val cb = pendingAudioPermissionCallback
        pendingAudioPermissionCallback = null
        cb?.invoke(granted)
    }

    fun requestAudioPermission(onResult: (Boolean) -> Unit) {
        pendingAudioPermissionCallback = onResult
        audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
    }

    private val volumeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (::bridge.isInitialized) {
                bridge.notifyAudioStateChanged()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        configureImmersiveMode()

        bridge = MoonlightBridge(this, webView) { onResult ->
            requestAudioPermission(onResult)
        }
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
        }
        webView.isHapticFeedbackEnabled = true
        webView.addJavascriptInterface(bridge, "MoonlightAndroid")

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val uri = request.url
                // Strictly serve local appassets; block any accidental external network request.
                if (uri.host == WebViewAssetLoader.DEFAULT_DOMAIN) {
                    return assetLoader.shouldInterceptRequest(uri)
                }
                return WebResourceResponse("text/plain", "utf-8", 403, "Offline Only", emptyMap(), null)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                bridge.notifySafeInsetsChanged()
                bridge.notifyAudioStateChanged()
            }
        }

        // Forward Android 16 system bar & cutout insets in CSS dp + 12dp narrow-bezel thumb guard.
        ViewCompat.setOnApplyWindowInsetsListener(webView) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            bridge.updateSafeInsets(
                top = (bars.top / density).roundToInt(),
                right = (bars.right / density).roundToInt(),
                bottom = (bars.bottom / density).roundToInt(),
                left = (bars.left / density).roundToInt(),
                bezelGuardX = 12
            )
            insets
        }

        // Intercept system back gesture so children do not accidentally exit from the 2.99mm edge.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                bridge.notifyBackPressed()
            }
        })

        if (savedInstanceState == null) {
            val startUrl = Uri.Builder()
                .scheme("https")
                .authority(WebViewAssetLoader.DEFAULT_DOMAIN)
                .appendPath("assets")
                .appendPath("www")
                .appendPath("index.html")
                .build()
                .toString()
            webView.loadUrl(startUrl)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    private fun configureImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) configureImmersiveMode()
    }

    override fun onStart() {
        super.onStart()
        if (!volumeReceiverRegistered) {
            val filter = IntentFilter("android.media.VOLUME_CHANGED_ACTION")
            ContextCompat.registerReceiver(
                this,
                volumeReceiver,
                filter,
                ContextCompat.RECEIVER_NOT_EXPORTED
            )
            volumeReceiverRegistered = true
        }
        bridge.notifyAudioStateChanged()
    }

    override fun onResume() {
        super.onResume()
        if (::bridge.isInitialized) {
            bridge.notifyLifecycle("resume")
        }
    }

    override fun onPause() {
        if (::bridge.isInitialized) {
            bridge.notifyLifecycle("pause")
        }
        super.onPause()
    }

    override fun onStop() {
        super.onStop()
        if (volumeReceiverRegistered) {
            try {
                unregisterReceiver(volumeReceiver)
            } catch (_: IllegalArgumentException) {
            }
            volumeReceiverRegistered = false
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        if (::bridge.isInitialized) {
            bridge.release()
        }
        webView.destroy()
        super.onDestroy()
    }
}
