# Keep JS bridge methods exposed to WebView JavascriptInterface.
-keepclassmembers class com.moonlightpost.app.MoonlightBridge {
    @android.webkit.JavascriptInterface <methods>;
}
