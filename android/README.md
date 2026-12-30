# 月光邮局 · Android Pad 原生离线壳（OPPO Pad Mini）

极简 Kotlin + Android WebView 离线容器，零第三方跨端框架、零联网权限，通过 `WebViewAssetLoader` 直读同步进来的前端静态资源，并通过 `window.MoonlightAndroid` 桥接实现真实音量/静音检测、应用私有目录持久化与 Android 16 沉浸防误退。

## 在具备 Android SDK / JDK 17 的开发机上一键编译

1. 在仓库根目录同步最新 Web 资源与音画素材（不提交进 Git）：
   ```bash
   npm run android:sync
   ```
2. 编译 Debug APK：
   - **方式 A（推荐，Android Studio）**：直接用 Android Studio 打开本 `android/` 目录，点 **Build APK(s)** 或直接 Run 到 USB 连接的 OPPO Pad Mini。
   - **方式 B（命令行 Gradle）**：若首次在本机使用命令行且尚未生成 `gradlew`，可先运行 `gradle wrapper`，之后统一执行：
     ```bash
     cd android && ./gradlew assembleDebug
     ```
3. 安装到 OPPO Pad Mini：
   ```bash
   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
   ```

## 目录约定

- `android/app/src/main/assets/www/`：由 `npm run android:sync` 自动镜像生成，已在 `.gitignore` 中排除，请勿手动提交。
- `MoonlightBridge.kt`：与前端 `src/native-bridge.js` 一一对应的冻结契约（Phase 1 将在此接入 Sherpa-ONNX 离线 ASR 与 Kokoro TTS）。
