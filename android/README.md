# 月光邮局 · Android Pad 原生离线壳（OPPO Pad Mini）

极简 Kotlin + Android WebView 离线容器，零第三方跨端框架、零联网权限，通过 `WebViewAssetLoader` 直读同步进来的前端静态资源，并通过 `window.MoonlightAndroid` 桥接实现真实音量/静音检测、应用私有目录持久化与 Android 16 沉浸防误退。

## 在具备 Android SDK / JDK 17 的开发机上一键编译

1. 在仓库根目录同步最新 Web 资源与 Phase 1 离线语音模型（均不提交进 Git）：
   ```bash
   npm run android:sync
   npm run android:models
   ```
2. 编译 Debug APK：
   - **方式 A（命令行，推荐）**：直接运行自带的 Gradle 8.11.1 Wrapper（本机 Mac 使用 Homebrew 工具链时可传入 `JAVA_HOME` 与 `ANDROID_HOME`）：
     ```bash
     export JAVA_HOME="/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home"
     export ANDROID_HOME="/opt/homebrew/share/android-commandlinetools"
     cd android && ./gradlew assembleDebug
     ```
   - **方式 B（Android Studio）**：直接用 Android Studio 打开本 `android/` 目录，点 **Build APK(s)** 或 Run 到 USB 连接的 OPPO Pad Mini。
3. 安装到 OPPO Pad Mini：
   ```bash
   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
   ```

## 无本地 Android SDK 时的云端出包方式（可选）

仓库已配套手动触发的 GitHub Actions 模板 `android/android-apk.workflow.yml.example`（仅 `workflow_dispatch`，不会在日常推送时自动消耗额度）。如需云端构建，将其复制到 `.github/workflows/android-apk.yml` 并推送（需具备 `workflow` 权限）后，即可在 GitHub 仓库 **Actions → Build OPPO Pad Mini Offline Debug APK → Run workflow** 下载 `app-debug.apk`。

## 目录约定

- `android/app/src/main/assets/www/`：由 `npm run android:sync` 自动镜像生成，已在 `.gitignore` 中排除，请勿手动提交。
- `MoonlightBridge.kt`：与前端 `src/native-bridge.js` 一一对应的冻结契约（Phase 1 将在此接入 Sherpa-ONNX 离线 ASR 与 Kokoro TTS）。
