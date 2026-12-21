export interface AndroidProjectConfig {
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  targetSdk: number;
  minSdk?: number;
  backendUrl?: string;
  includeOverlayService?: boolean;
  defaultThinkingLevel?: 'HIGH' | 'XHIGH' | 'MEDIUM' | 'LOW';
  embeddedHtml?: string;
  templateStyle?: 'compose' | 'webview';
  projectNotes?: string;
}

export interface GeneratedFile {
  path: string;
  content: string;
}

export function sanitizePackageId(raw: string): string {
  const cleaned = (raw || 'com.bnx.aistudio')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  const parts = cleaned.split('.').filter(Boolean);
  if (parts.length < 2) return 'com.bnx.aistudio';
  return parts.map((p) => (/^[0-9]/.test(p) ? `app_${p}` : p)).join('.');
}

export function generateGitHubApkWorkflow(): string {
  return `name: Build Android APK

on:
  workflow_dispatch:
    inputs:
      app_dir:
        description: 'Relative Android project folder inside repository'
        required: false
        default: '.'

permissions:
  contents: write

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          ref: \${{ github.ref }}
          token: \${{ secrets.GITHUB_TOKEN }}

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3
        with:
          api-level: 34
          build-tools: 34.0.0
          accept-android-sdk-licenses: true

      - name: Force Accept All SDK Licenses
        shell: bash
        run: |
          set +o pipefail
          SDK_ROOT="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          export ANDROID_HOME="\$SDK_ROOT"
          export ANDROID_SDK_ROOT="\$SDK_ROOT"
          export PATH="\$SDK_ROOT/cmdline-tools/latest/bin:\$SDK_ROOT/platform-tools:\$PATH"
          mkdir -p "\$SDK_ROOT/licenses"
          printf "\n24333f8a63b6825ea9c5514f83c2829b004d1fee\nd56f5187479451eabf01fb78af6dfcb131a6481e" > "\$SDK_ROOT/licenses/android-sdk-license"
          printf "\n84831b9409646a918e30573bab4c9c91346d8abd" > "\$SDK_ROOT/licenses/android-sdk-preview-license"
          printf "\n33b6a2b64607f11b759f320ef9dff4ae5c47d97a" > "\$SDK_ROOT/licenses/google-gdk-license"
          yes | sdkmanager --licenses >/dev/null 2>&1 || true
          sdkmanager --install "platform-tools" "platforms;android-35" "build-tools;35.0.0" || true

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'

      - name: Build Debug APK
        working-directory: \${{ github.event.inputs.app_dir || '.' }}
        run: |
          if [ -f "./gradlew" ]; then
            chmod +x ./gradlew
            ./gradlew assembleDebug --no-daemon --stacktrace
          else
            gradle assembleDebug --no-daemon --stacktrace
          fi

      - name: Locate Built APK & Copy to Project Root Folder
        id: find_apk
        run: |
          SEARCH_DIR="\${{ github.event.inputs.app_dir || '.' }}"
          APK_PATH=$(find "$SEARCH_DIR" \( -path "*/outputs/apk/release/*.apk" -o -path "*/outputs/apk/debug/*.apk" \) 2>/dev/null | head -n 1 | sed 's|^\\./||')
          if [ -z "$APK_PATH" ]; then
            echo "ERROR: No compiled APK found!"
            exit 1
          fi
          echo "apk_path=$APK_PATH" >> $GITHUB_OUTPUT
          cp -f "$APK_PATH" ./BNX-AI-STUDIO.apk
          ls -lh "$APK_PATH" ./BNX-AI-STUDIO.apk

      - name: Commit Compiled APK to Repository Root
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add -f BNX-AI-STUDIO.apk
          if git diff --staged --quiet; then
            echo "APK unchanged, skipping commit."
          else
            git commit -m "build: update root BNX-AI-STUDIO.apk [skip ci]"
            git push origin HEAD || true
          fi

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: bnx-debug-apk
          path: |
            BNX-AI-STUDIO.apk
            \${{ github.event.inputs.app_dir || '.' }}/\${{ steps.find_apk.outputs.apk_path }}
          retention-days: 30
`;
}

export function generateGitHubFfmpegWorkflow(): string {
  return `name: BNX Heavy Media FFmpeg Pipeline

on:
  workflow_dispatch:
    inputs:
      media_url:
        description: 'Source video/audio URL (user-owned or permitted)'
        required: true
      operation:
        description: 'trim | compress | extract_audio | speed_2x'
        required: true
        default: 'compress'
      start_sec:
        description: 'Start second for trim'
        required: false
        default: '0'
      duration_sec:
        description: 'Duration seconds for trim'
        required: false
        default: '15'

jobs:
  process-media:
    runs-on: ubuntu-latest
    steps:
      - name: Install FFmpeg
        run: sudo apt-get update && sudo apt-get install -y ffmpeg curl

      - name: Download Input Media
        run: curl -L "\${{ github.event.inputs.media_url }}" -o input_media

      - name: Run FFmpeg Job
        run: |
          OP="\${{ github.event.inputs.operation }}"
          START="\${{ github.event.inputs.start_sec }}"
          DUR="\${{ github.event.inputs.duration_sec }}"
          if [ "$OP" = "extract_audio" ]; then
            ffmpeg -y -i input_media -vn -c:a libmp3lame -b:a 192k output_result.mp3
          elif [ "$OP" = "trim" ]; then
            ffmpeg -y -ss "$START" -t "$DUR" -i input_media -c:v libx264 -preset fast -crf 23 -c:a aac output_result.mp4
          elif [ "$OP" = "speed_2x" ]; then
            ffmpeg -y -i input_media -filter_complex "[0:v]setpts=0.5*PTS[v];[0:a]atempo=2.0[a]" -map "[v]" -map "[a]" output_result.mp4
          else
            ffmpeg -y -i input_media -c:v libx264 -preset fast -crf 26 -c:a aac -b:a 128k output_result.mp4
          fi

      - name: Upload Processed Artifact
        uses: actions/upload-artifact@v4
        with:
          name: bnx-ffmpeg-output
          path: output_result.*
          retention-days: 14
`;
}

export function generateNativeAndroidProject(cfg: AndroidProjectConfig): GeneratedFile[] {
  const pkg = sanitizePackageId(cfg.packageId);
  const pkgPath = pkg.replace(/\./g, '/');
  const appName = (cfg.appName || 'BNX AI Studio').replace(/[<>&"]/g, '');
  const versionName = cfg.versionName || '1.0.0';
  const versionCode = Number.isFinite(cfg.versionCode) && cfg.versionCode > 0 ? Math.floor(cfg.versionCode) : 1;
  const targetSdk = Number.isFinite(cfg.targetSdk) ? cfg.targetSdk : 35;
  const minSdk = cfg.minSdk ?? 26;
  const thinking = cfg.defaultThinkingLevel || 'HIGH';
  const templateStyle = cfg.templateStyle || 'compose';
  const defaultBackend = (
    cfg.backendUrl ||
    process.env.APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    'https://ais-pre-lnkzai73uidx5ysno3o7tb-763345106250.asia-northeast1.run.app'
  ).replace(/\/+$/, '');

  const files: GeneratedFile[] = [];

  files.push({
    path: 'settings.gradle.kts',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${appName.replace(/"/g, '\\"')}"
include(":app")
`,
  });

  files.push({
    path: 'build.gradle.kts',
    content: `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
`,
  });

  files.push({
    path: 'gradle.properties',
    content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
  });

  files.push({
    path: 'gradle/wrapper/gradle-wrapper.properties',
    content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.9-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
  });

  files.push({
    path: 'gradlew',
    content: `#!/bin/sh
exec gradle "$@"
`,
  });

  files.push({
    path: 'gradlew.bat',
    content: `@echo off
gradle %*
`,
  });

  files.push({
    path: 'app/build.gradle.kts',
    content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "${pkg}"
    compileSdk = ${targetSdk}

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = ${minSdk}
        targetSdk = ${targetSdk}
        versionCode = ${versionCode}
        versionName = "${versionName}"
        vectorDrawables { useSupportLibrary = true }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.documentfile:documentfile:1.0.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
`,
  });

  files.push({
    path: 'app/proguard-rules.pro',
    content: `-keepattributes Signature
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class ${pkg}.AutomationBridge { *; }
-keep class ${pkg}.FloatingAiOverlayService { *; }
-dontwarn okhttp3.**
-dontwarn javax.annotation.**
`,
  });

  files.push({
    path: 'app/src/main/AndroidManifest.xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="com.termux.permission.RUN_COMMAND" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission
        android:name="android.permission.READ_EXTERNAL_STORAGE"
        android:maxSdkVersion="32" />
    <uses-permission
        android:name="android.permission.WRITE_EXTERNAL_STORAGE"
        android:maxSdkVersion="29" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />

    <queries>
        <package android:name="com.termux" />
        <package android:name="com.google.android.youtube" />
        <package android:name="com.foxdebug.acode" />
        <package android:name="io.spck" />
        <intent>
            <action android:name="com.termux.RUN_COMMAND" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
    </queries>

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="${appName}"
        android:supportsRtl="true"
        android:theme="@style/Theme.BNXStudio"
        android:usesCleartextTraffic="false">

        <meta-data
            android:name="com.bnx.BUILT_WITH"
            android:value="Built with BNX AI STUDIO" />

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
        </activity>

        <service
            android:name=".FloatingAiOverlayService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="specialUse" />

        <service
            android:name=".BnxAccessibilityService"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/bnx_accessibility_config" />
        </service>
    </application>
</manifest>
`,
  });

  files.push({
    path: 'app/src/main/res/values/styles.xml',
    content: `<resources>
    <style name="Theme.BNXStudio" parent="android:Theme.Material.NoActionBar">
        <item name="android:statusBarColor">#070B14</item>
        <item name="android:navigationBarColor">#070B14</item>
    </style>
</resources>
`,
  });

  files.push({
    path: 'app/src/main/res/xml/bnx_accessibility_config.xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault|flagRetrieveInteractiveWindows"
    android:canPerformGestures="true"
    android:canRetrieveWindowContent="true"
    android:description="@string/bnx_accessibility_desc"
    android:notificationTimeout="150" />
`,
  });

  files.push({
    path: 'app/src/main/res/values/strings.xml',
    content: `<resources>
    <string name="app_name">${appName}</string>
    <string name="bnx_accessibility_desc">BNX AI Studio Universal App Automation (Termux, Code Editors, Browser, Search).</string>
</resources>
`,
  });

  files.push({
    path: `app/src/main/kotlin/${pkgPath}/BnxAccessibilityService.kt`,
    content: `package ${pkg}

import android.accessibilityservice.AccessibilityService
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class BnxAccessibilityService : AccessibilityService() {

    companion object {
        @Volatile
        var instance: BnxAccessibilityService? = null
            private set
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Controlled on-demand via AutomationBridge only
    }

    override fun onInterrupt() {
        // No-op
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    fun fillEditableNode(commandText: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        while (queue.isNotEmpty()) {
            val node = queue.removeFirst()
            if (node.isEditable && node.isEnabled) {
                val args = Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, commandText)
                }
                val ok = node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
                if (ok) return true
            }
            for (i in 0 until node.childCount) {
                node.getChild(i)?.let { queue.add(it) }
            }
        }
        return false
    }
}
`,
  });

  files.push({
    path: `app/src/main/kotlin/${pkgPath}/AutomationBridge.kt`,
    content: `package ${pkg}

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.lang.ref.WeakReference
import java.util.Locale

class AutomationBridge(private val context: Context) {

    companion object {
        @Volatile
        var pendingShareJson: String? = null
        @Volatile
        var pendingVoiceCommand: Boolean = false
        private var webViewRef: WeakReference<WebView>? = null

        fun attachWebView(webView: WebView?) {
            webViewRef = if (webView != null) WeakReference(webView) else null
        }

        fun dispatchJsEvent(eventName: String, detailJson: String) {
            val wv = webViewRef?.get() ?: return
            Handler(Looper.getMainLooper()).post {
                val safeDetail = detailJson.ifBlank { "{}" }
                wv.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('\$eventName', { detail: \$safeDetail }));",
                    null
                )
            }
        }
    }

    private var ttsEngine: TextToSpeech? = null
    private var ttsReady: Boolean = false
    private var speechRecognizer: SpeechRecognizer? = null

    fun isAccessibilityEnabled(): Boolean {
        val enabledServices = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        val expected = ComponentName(context, BnxAccessibilityService::class.java).flattenToString()
        return enabledServices.split(':').any { it.equals(expected, ignoreCase = true) }
    }

    fun canDrawOverlay(): Boolean = Settings.canDrawOverlays(context)

    fun isTermuxInstalled(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo("com.termux", PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo("com.termux", 0)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    fun hasTermuxRunCommandPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            "com.termux.permission.RUN_COMMAND"
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun launchAccessibilitySettings() {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun launchOverlaySettings() {
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:\${context.packageName}")
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    @JavascriptInterface
    fun getPermissionStatus(): String {
        return JSONObject().apply {
            put("accessibility", isAccessibilityEnabled())
            put("overlay", canDrawOverlay())
            put("intentLauncher", true)
        }.toString()
    }

    @JavascriptInterface
    fun checkTermuxBridgeStatus(): String {
        return JSONObject().apply {
            put("installed", isTermuxInstalled())
            put("hasRunCommandPermission", hasTermuxRunCommandPermission())
            put("accessibility", isAccessibilityEnabled())
            put("overlay", canDrawOverlay())
        }.toString()
    }

    @JavascriptInterface
    fun openAccessibilitySettings() {
        launchAccessibilitySettings()
    }

    @JavascriptInterface
    fun requestOverlaySettings() {
        launchOverlaySettings()
    }

    @JavascriptInterface
    fun requestOverlayBubble(): String {
        if (!canDrawOverlay()) {
            launchOverlaySettings()
            return JSONObject().apply {
                put("ok", false)
                put("requested", true)
            }.toString()
        }
        val svc = Intent(context, FloatingAiOverlayService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(svc)
        } else {
            context.startService(svc)
        }
        return JSONObject().apply {
            put("ok", true)
            put("active", true)
        }.toString()
    }

    @JavascriptInterface
    fun hideOverlayBubble() {
        val svc = Intent(context, FloatingAiOverlayService::class.java).apply {
            action = "BNX_ACTION_HIDE_OVERLAY"
        }
        context.stopService(svc)
    }

    @JavascriptInterface
    fun startFloatingVoiceOverlay(): String {
        pendingVoiceCommand = true
        return requestOverlayBubble()
    }

    @JavascriptInterface
    fun consumePendingSharePayload(): String {
        val out = pendingShareJson ?: ""
        pendingShareJson = null
        return out
    }

    @JavascriptInterface
    fun configureVoiceAudioFocus(enable: Boolean): Boolean {
        return try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
            if (enable) {
                am.mode = AudioManager.MODE_NORMAL
                val current = am.getStreamVolume(AudioManager.STREAM_MUSIC)
                val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                if (current == 0 && max > 0) {
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, (max * 0.7).toInt().coerceAtLeast(1), 0)
                }
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun speakNativeTts(text: String, lang: String, rate: Float, pitch: Float): Boolean {
        val clean = text.trim()
        if (clean.isBlank()) return false
        Handler(Looper.getMainLooper()).post {
            configureVoiceAudioFocus(true)
            val runSpeak = {
                ttsEngine?.let { engine ->
                    val locale = Locale.forLanguageTag(lang.ifBlank { "bn-BD" })
                    engine.language = locale
                    engine.setSpeechRate(rate.coerceIn(0.6f, 1.8f))
                    engine.setPitch(pitch.coerceIn(0.7f, 1.5f))
                    engine.setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
                    )
                    val params = Bundle().apply {
                        putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f)
                    }
                    engine.speak(clean, TextToSpeech.QUEUE_FLUSH, params, "bnx_tts_\${System.currentTimeMillis()}")
                }
            }
            if (ttsEngine == null) {
                ttsEngine = TextToSpeech(context.applicationContext) { status ->
                    ttsReady = (status == TextToSpeech.SUCCESS)
                    if (ttsReady) runSpeak()
                }
            } else if (ttsReady) {
                runSpeak()
            }
        }
        return true
    }

    @JavascriptInterface
    fun startNativeSpeech(lang: String): Boolean {
        if (!SpeechRecognizer.isRecognitionAvailable(context)) return false
        Handler(Looper.getMainLooper()).post {
            try {
                speechRecognizer?.destroy()
                val rec = SpeechRecognizer.createSpeechRecognizer(context)
                speechRecognizer = rec
                rec.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) {
                        dispatchJsEvent("bnx-native-speech-error", JSONObject().apply { put("code", error) }.toString())
                    }
                    override fun onResults(results: Bundle?) {
                        val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = list?.firstOrNull().orEmpty()
                        if (text.isNotBlank()) {
                            dispatchJsEvent("bnx-native-speech-result", JSONObject().apply { put("text", text) }.toString())
                        }
                    }
                    override fun onPartialResults(partialResults: Bundle?) {}
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang.ifBlank { "bn-BD" })
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                }
                rec.startListening(intent)
            } catch (_: Exception) {}
        }
        return true
    }

    @JavascriptInterface
    fun stopNativeSpeech(): Boolean {
        Handler(Looper.getMainLooper()).post {
            try {
                speechRecognizer?.stopListening()
            } catch (_: Exception) {}
        }
        return true
    }

    @JavascriptInterface
    fun runTermuxCommand(command: String, workdir: String): String {
        return try {
            val clean = command.trim()
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("BNX Termux Command", clean))

            if (!isTermuxInstalled()) {
                return JSONObject().apply {
                    put("ok", false)
                    put("method", "clipboard-sandbox")
                    put("message", "Termux অ্যাপ ইনস্টল করা নেই — কমান্ড ক্লিপবোর্ডে কপি হয়েছে।")
                }.toString()
            }

            if (hasTermuxRunCommandPermission()) {
                try {
                    val cmdIntent = Intent("com.termux.RUN_COMMAND").apply {
                        setClassName("com.termux", "com.termux.app.RunCommandService")
                        putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
                        putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-c", clean))
                        putExtra("com.termux.RUN_COMMAND_WORKDIR", workdir.ifBlank { "/data/data/com.termux/files/home" })
                        putExtra("com.termux.RUN_COMMAND_BACKGROUND", false)
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        context.startForegroundService(cmdIntent)
                    } else {
                        context.startService(cmdIntent)
                    }
                    return JSONObject().apply {
                        put("ok", true)
                        put("method", "termux-service")
                        put("message", "Termux RUN_COMMAND ব্রিজে সরাসরি কমান্ড পাঠানো হয়েছে!")
                    }.toString()
                } catch (_: Exception) {
                    // Fall through to launch + paste
                }
            }

            val pkgIntent = context.packageManager.getLaunchIntentForPackage("com.termux")?.apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (pkgIntent != null) {
                context.startActivity(pkgIntent)
                if (isAccessibilityEnabled()) {
                    Handler(Looper.getMainLooper()).postDelayed({
                        BnxAccessibilityService.instance?.fillEditableNode(clean)
                    }, 950L)
                }
                return JSONObject().apply {
                    put("ok", true)
                    put("method", "termux-launch")
                    put("message", "Termux ওপেন হয়েছে এবং কমান্ড ক্লিপবোর্ডে কপি করা হয়েছে (পেস্ট করুন)।")
                }.toString()
            }

            JSONObject().apply {
                put("ok", false)
                put("method", "clipboard-sandbox")
                put("message", "Termux চালু করা যায়নি; কমান্ড ক্লিপবোর্ডে আছে।")
            }.toString()
        } catch (e: Exception) {
            JSONObject().apply {
                put("ok", false)
                put("method", "clipboard-sandbox")
                put("message", e.message ?: "Termux bridge error")
            }.toString()
        }
    }

    @JavascriptInterface
    fun executeAppAction(payloadJson: String): String {
        return try {
            val obj = JSONObject(payloadJson)
            val targetApp = obj.optString("targetApp", "Browser")
            val command = obj.optString("command", "")
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("BNX Automation", command))

            val launched = when (targetApp) {
                "YouTube" -> {
                    val uri = Uri.parse("https://www.youtube.com/results?search_query=\${Uri.encode(command)}")
                    val ytIntent = Intent(Intent.ACTION_VIEW, uri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(ytIntent)
                    true
                }
                "Termux" -> {
                    val res = JSONObject(runTermuxCommand(command, "/data/data/com.termux/files/home"))
                    return res.toString()
                }
                "Code Editor" -> {
                    val editorPkg = listOf("com.foxdebug.acode", "io.spck").firstOrNull {
                        context.packageManager.getLaunchIntentForPackage(it) != null
                    }
                    val launch = editorPkg?.let { context.packageManager.getLaunchIntentForPackage(it) }?.apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    if (launch != null) {
                        context.startActivity(launch)
                        true
                    } else false
                }
                else -> {
                    val queryUri = if (command.startsWith("http")) Uri.parse(command)
                    else Uri.parse("https://www.google.com/search?q=\${Uri.encode(command)}")
                    context.startActivity(Intent(Intent.ACTION_VIEW, queryUri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    })
                    true
                }
            }

            JSONObject().apply {
                put("ok", launched)
                put("message", if (launched) "\$targetApp launched with automation payload." else "\$targetApp not installed; payload copied to clipboard.")
            }.toString()
        } catch (e: Exception) {
            JSONObject().apply {
                put("ok", false)
                put("message", e.message ?: "Automation error")
            }.toString()
        }
    }
}
`,
  });

  files.push({
    path: `app/src/main/kotlin/${pkgPath}/BnxNotificationHelper.kt`,
    content: `package ${pkg}

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

class BnxNotificationHelper(private val context: Context) {

    companion object {
        const val CHANNEL_STUDIO = "bnx_studio_updates"
    }

    var notificationsMuted: Boolean = false

    init {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                CHANNEL_STUDIO,
                "BNX AI Studio Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "AI responses, screen capture status, and build updates"
            }
            manager?.createNotificationChannel(channel)
        }
    }

    fun hasNotificationPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun notifyUser(title: String, message: String, id: Int = (System.currentTimeMillis() % 10000).toInt()) {
        if (notificationsMuted || !hasNotificationPermission()) return
        val notification = NotificationCompat.Builder(context, CHANNEL_STUDIO)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        val manager = context.getSystemService(NotificationManager::class.java)
        manager?.notify(id, notification)
    }
}
`,
  });

  files.push({
    path: `app/src/main/kotlin/${pkgPath}/CacheBuildManager.kt`,
    content: `package ${pkg}

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class CacheBuildManager(private val context: Context) {

    private val apkCacheRoot: File
        get() = File(context.cacheDir, "bnx_apk_builds").apply {
            if (!exists()) mkdirs()
        }

    fun stageBuildArtifact(appName: String, version: String, payloadBytes: ByteArray): File {
        pruneOldCacheBuilds(maxAgeHours = 24)
        val safeName = appName.replace(Regex("[^a-zA-Z0-9_-]"), "_")
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        val outFile = File(apkCacheRoot, "\${safeName}_v\${version}_\${stamp}.apk")
        outFile.writeBytes(payloadBytes)
        return outFile
    }

    fun writeNamedFileToGrantedFolder(
        treeUri: Uri,
        exactFileName: String,
        mimeType: String,
        contentBytes: ByteArray
    ): Uri? {
        val folder = DocumentFile.fromTreeUri(context, treeUri) ?: return null
        val existing = folder.findFile(exactFileName)
        val target = existing ?: folder.createFile(mimeType, exactFileName) ?: return null
        context.contentResolver.openOutputStream(target.uri, "wt")?.use { stream ->
            stream.write(contentBytes)
            stream.flush()
        }
        return target.uri
    }

    fun listCachedBuilds(): List<File> {
        return apkCacheRoot.listFiles()
            ?.filter { it.isFile }
            ?.sortedByDescending { it.lastModified() }
            ?: emptyList()
    }

    fun clearAllCacheBuilds(): Int {
        var count = 0
        apkCacheRoot.listFiles()?.forEach {
            if (it.deleteRecursively()) count++
        }
        return count
    }

    private fun pruneOldCacheBuilds(maxAgeHours: Long) {
        val cutoff = System.currentTimeMillis() - (maxAgeHours * 3600_000L)
        apkCacheRoot.listFiles()?.forEach { file ->
            if (file.lastModified() < cutoff) file.delete()
        }
    }
}
`,
  });

  files.push({
    path: `app/src/main/kotlin/${pkgPath}/FloatingAiOverlayService.kt`,
    content: `package ${pkg}

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import android.content.pm.ServiceInfo
import androidx.core.app.NotificationCompat

class FloatingAiOverlayService : Service() {

    private var windowManager: WindowManager? = null
    private var bubbleView: View? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "BNX_ACTION_HIDE_OVERLAY") {
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onCreate() {
        super.onCreate()
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return
        }
        startForegroundNotification()
        attachFloatingBubble()
    }

    private fun startForegroundNotification() {
        val channelId = "bnx_ai_overlay"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(channelId, "BNX AI Overlay", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
        val notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("${appName}")
            .setContentText("Floating AI voice orb active — Built with BNX AI STUDIO")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(1042, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(1042, notification)
        }
    }

    private fun attachFloatingBubble() {
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val density = resources.displayMetrics.density
        val sizePx = (58 * density).toInt()

        val badge = TextView(this).apply {
            text = "AI"
            textSize = 14f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(0xFF06B6D4.toInt(), 0xFF6366F1.toInt(), 0xFFEC4899.toInt())
            ).apply {
                shape = GradientDrawable.OVAL
                setStroke((3 * density).toInt(), 0xCC67E8F9.toInt())
            }
            elevation = 16f
        }

        val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            sizePx,
            sizePx,
            layoutType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = (20 * density).toInt()
            y = (180 * density).toInt()
        }

        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f

        badge.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = initialX + (event.rawX - touchX).toInt()
                    params.y = initialY + (event.rawY - touchY).toInt()
                    windowManager?.updateViewLayout(badge, params)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    val moved = Math.abs(event.rawX - touchX) + Math.abs(event.rawY - touchY)
                    if (moved < 12f) {
                        val launch = Intent(this, MainActivity::class.java).apply {
                            putExtra("bnx_action", "voice_command")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                        }
                        startActivity(launch)
                    }
                    true
                }
                else -> false
            }
        }

        bubbleView = badge
        windowManager?.addView(badge, params)
    }

    override fun onDestroy() {
        bubbleView?.let { windowManager?.removeView(it) }
        bubbleView = null
        super.onDestroy()
    }
}
`,
  });

  files.push({
    path: `app/src/main/kotlin/${pkgPath}/GeminiStudioClient.kt`,
    content: `package ${pkg}

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class GeminiStudioClient(private var backendBaseUrl: String) {

    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .build()

    fun updateBackendUrl(url: String) {
        if (url.startsWith("http")) {
            backendBaseUrl = url.trimEnd('/')
        }
    }

    suspend fun sendPrompt(
        prompt: String,
        model: String = "gemini-4-hydrogen",
        thinkingLevel: String = "${thinking}"
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val base = backendBaseUrl.trimEnd('/')
            if (base.isBlank()) error("Studio Server URL configure korun (Settings > Server URL).")
            val payload = JSONObject().apply {
                put("prompt", prompt)
                put("model", model)
                put("thinkingLevel", thinkingLevel)
                put("history", JSONArray())
            }
            val request = Request.Builder()
                .url("\$base/api/chat/generate")
                .post(payload.toString().toRequestBody("application/json".toMediaType()))
                .build()

            client.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    error("Server error (\${response.code}): \$raw")
                }
                JSONObject(raw).optString("text", "")
            }
        }
    }
}
`,
  });

  if (templateStyle === 'webview') {
    files.push({
      path: `app/src/main/kotlin/${pkgPath}/MainActivity.kt`,
      content: `package ${pkg}

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

class MainActivity : ComponentActivity() {
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null

    private val audioPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        val req = pendingWebPermissionRequest ?: return@registerForActivityResult
        pendingWebPermissionRequest = null
        req.grant(req.resources)
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val data = result.data
            val clip = data?.clipData
            if (clip != null && clip.itemCount > 0) {
                val uris = Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                callback.onReceiveValue(uris)
            } else if (data?.data != null) {
                callback.onReceiveValue(arrayOf(data.data!!))
            } else {
                callback.onReceiveValue(null)
            }
        } else {
            callback.onReceiveValue(null)
        }
    }

    private fun readUriAsCompressedDataUrl(uri: Uri): String? {
        return try {
            val mime = contentResolver.getType(uri) ?: "image/jpeg"
            if (!mime.startsWith("image/")) return null
            contentResolver.openInputStream(uri)?.use { stream ->
                val bmp = BitmapFactory.decodeStream(stream) ?: return null
                val maxDim = 1024
                val scale = minOf(1f, maxDim.toFloat() / maxOf(bmp.width, bmp.height).coerceAtLeast(1))
                val scaled = if (scale < 0.99f) {
                    Bitmap.createScaledBitmap(bmp, (bmp.width * scale).toInt().coerceAtLeast(1), (bmp.height * scale).toInt().coerceAtLeast(1), true)
                } else bmp
                val baos = ByteArrayOutputStream()
                scaled.compress(Bitmap.CompressFormat.JPEG, 82, baos)
                val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
                "data:image/jpeg;base64,\$b64"
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun handleIncomingIntent(intent: Intent?) {
        if (intent == null) return
        val action = intent.action
        if (action == Intent.ACTION_SEND || action == Intent.ACTION_SEND_MULTIPLE) {
            val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
            val sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT).orEmpty()
            val imagesArr = JSONArray()
            if (action == Intent.ACTION_SEND) {
                val streamUri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                }
                streamUri?.let { u ->
                    readUriAsCompressedDataUrl(u)?.let { dataUrl ->
                        imagesArr.put(JSONObject().apply {
                            put("name", "shared_image.jpg")
                            put("mimeType", "image/jpeg")
                            put("dataUrl", dataUrl)
                        })
                    }
                }
            } else {
                val uris = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
                }
                uris?.take(3)?.forEachIndexed { idx, u ->
                    readUriAsCompressedDataUrl(u)?.let { dataUrl ->
                        imagesArr.put(JSONObject().apply {
                            put("name", "shared_\${idx + 1}.jpg")
                            put("mimeType", "image/jpeg")
                            put("dataUrl", dataUrl)
                        })
                    }
                }
            }
            if (sharedText.isNotBlank() || sharedSubject.isNotBlank() || imagesArr.length() > 0) {
                val payload = JSONObject().apply {
                    put("text", sharedText)
                    put("subject", sharedSubject)
                    put("images", imagesArr)
                }.toString()
                AutomationBridge.pendingShareJson = payload
                AutomationBridge.dispatchJsEvent("bnx-native-share", payload)
            }
        }
        if (intent.getStringExtra("bnx_action") == "voice_command") {
            AutomationBridge.pendingVoiceCommand = true
            AutomationBridge.dispatchJsEvent("bnx-native-voice-command", "{}")
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleIncomingIntent(intent)
        setContent {
            var showAbout by remember { mutableStateOf(false) }
            Box(Modifier.fillMaxSize()) {
                AndroidView(
                    modifier = Modifier.fillMaxSize(),
                    factory = { ctx ->
                        WebView(ctx).apply {
                            setLayerType(View.LAYER_TYPE_HARDWARE, null)
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            settings.databaseEnabled = true
                            settings.cacheMode = WebSettings.LOAD_DEFAULT
                            settings.useWideViewPort = true
                            settings.loadWithOverviewMode = true
                            settings.setSupportZoom(false)
                            settings.allowFileAccess = true
                            settings.allowContentAccess = true
                            settings.mediaPlaybackRequiresUserGesture = false
                            AutomationBridge.attachWebView(this)
                            addJavascriptInterface(AutomationBridge(ctx), "BnxNative")
                            webViewClient = object : WebViewClient() {
                                override fun onPageFinished(view: WebView?, url: String?) {
                                    super.onPageFinished(view, url)
                                    AutomationBridge.pendingShareJson?.let { payload ->
                                        AutomationBridge.dispatchJsEvent("bnx-native-share", payload)
                                    }
                                    if (AutomationBridge.pendingVoiceCommand) {
                                        AutomationBridge.pendingVoiceCommand = false
                                        AutomationBridge.dispatchJsEvent("bnx-native-voice-command", "{}")
                                    }
                                }
                            }
                            webChromeClient = object : WebChromeClient() {
                                override fun onPermissionRequest(request: PermissionRequest?) {
                                    if (request == null) return
                                    runOnUiThread {
                                        val hasMic = ContextCompat.checkSelfPermission(
                                            this@MainActivity,
                                            Manifest.permission.RECORD_AUDIO
                                        ) == PackageManager.PERMISSION_GRANTED
                                        if (hasMic) {
                                            request.grant(request.resources)
                                        } else {
                                            pendingWebPermissionRequest = request
                                            audioPermLauncher.launch(
                                                arrayOf(
                                                    Manifest.permission.RECORD_AUDIO,
                                                    Manifest.permission.CAMERA
                                                )
                                            )
                                        }
                                    }
                                }

                                override fun onShowFileChooser(
                                    webView: WebView?,
                                    filePathCallback: ValueCallback<Array<Uri>>?,
                                    fileChooserParams: FileChooserParams?
                                ): Boolean {
                                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                                    this@MainActivity.filePathCallback = filePathCallback
                                    val acceptTypes = fileChooserParams?.acceptTypes?.filter { it.isNotBlank() }
                                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                                        addCategory(Intent.CATEGORY_OPENABLE)
                                        type = if (acceptTypes != null && acceptTypes.size == 1) acceptTypes.first() else "*/*"
                                        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "video/*", "audio/*", "application/*"))
                                        putExtra(
                                            Intent.EXTRA_ALLOW_MULTIPLE,
                                            fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                                        )
                                    }
                                    return try {
                                        fileChooserLauncher.launch(Intent.createChooser(intent, "Select Media / File"))
                                        true
                                    } catch (_: Exception) {
                                        this@MainActivity.filePathCallback = null
                                        false
                                    }
                                }
                            }
                            loadUrl("file:///android_asset/studio_preview.html")
                        }
                    }
                )
                FilledTonalButton(
                    onClick = { showAbout = true },
                    modifier = Modifier.align(Alignment.TopEnd).padding(12.dp)
                ) {
                    Text("About", fontSize = 11.sp)
                }
                if (showAbout) {
                    AlertDialog(
                        onDismissRequest = { showAbout = false },
                        confirmButton = {
                            TextButton(onClick = { showAbout = false }) { Text("OK") }
                        },
                        title = { Text("${appName}", fontWeight = FontWeight.Bold) },
                        text = {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Version ${versionName} (${versionCode})")
                                Text("Built with BNX AI STUDIO", color = Color(0xFF0284C7), fontWeight = FontWeight.SemiBold)
                            }
                        }
                    )
                }
            }
        }
    }
}
`,
    });
  } else {
    files.push({
      path: `app/src/main/kotlin/${pkgPath}/MainActivity.kt`,
      content: `package ${pkg}

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColor
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

enum class StudioStep { SPLASH, AUTH, MAIN }
enum class MainTab { CHAT, MUSIC, PROJECTS, SETTINGS }

data class ChatTurn(val prompt: String, val reply: String, val model: String)
data class MusicTrack(val title: String, val notes: String, val model: String)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val cacheManager = CacheBuildManager(this)
        val notifier = BnxNotificationHelper(this)

        setContent {
            BnxNativeApp(
                cacheManager = cacheManager,
                notifier = notifier,
                hasOverlay = { Settings.canDrawOverlays(this) },
                requestOverlay = {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:\$packageName")
                    )
                    startActivity(intent)
                },
                startOverlayBubble = {
                    if (Settings.canDrawOverlays(this)) {
                        val svc = Intent(this, FloatingAiOverlayService::class.java)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc)
                        else startService(svc)
                    }
                }
            )
        }
    }
}

@Composable
fun BnxNativeApp(
    cacheManager: CacheBuildManager,
    notifier: BnxNotificationHelper,
    hasOverlay: () -> Boolean,
    requestOverlay: () -> Unit,
    startOverlayBubble: () -> Unit
) {
    var step by remember { mutableStateOf(StudioStep.SPLASH) }
    var tab by remember { mutableStateOf(MainTab.CHAT) }
    var speed by remember { mutableStateOf("FAST") }
    var activeModel by remember { mutableStateOf("gemini-4-hydrogen") }
    var userEmail by remember { mutableStateOf("") }
    var selectedThemeIdx by remember { mutableStateOf(0) }

    val themeColors = listOf(
        Pair(Color(0xFF0B1F3A), Color(0xFF28123D)),
        Pair(Color(0xFF062C26), Color(0xFF0A1D37)),
        Pair(Color(0xFF2D1248), Color(0xFF3E1025)),
        Pair(Color(0xFF070B14), Color(0xFF0F172A))
    )

    val infiniteTransition = rememberInfiniteTransition(label = "geminiAura")
    val auraTop by infiniteTransition.animateColor(
        initialValue = themeColors[selectedThemeIdx].first,
        targetValue = themeColors[selectedThemeIdx].second,
        animationSpec = infiniteRepeatable(
            animation = tween(5500, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "auraTop"
    )
    val auraBottom by infiniteTransition.animateColor(
        initialValue = Color(0xFF070B14),
        targetValue = Color(0xFF0B2228),
        animationSpec = infiniteRepeatable(
            animation = tween(6800, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "auraBottom"
    )

    LaunchedEffect(Unit) {
        delay(900)
        step = StudioStep.AUTH
    }

    Surface(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(auraTop, Color(0xFF0A0F1E), auraBottom))),
        color = Color.Transparent
    ) {
        when (step) {
            StudioStep.SPLASH -> SplashScreen()
            StudioStep.AUTH -> LoginScreen(onSuccess = { email ->
                userEmail = email.trim().lowercase()
                step = StudioStep.MAIN
            })
            StudioStep.MAIN -> MainStudioScreen(
                tab = tab,
                speed = speed,
                activeModel = activeModel,
                isAdmin = userEmail == "humaunahmmed479@gmail.com",
                selectedThemeIdx = selectedThemeIdx,
                onSelectTab = { tab = it },
                onCycleSpeed = {
                    speed = when (speed) {
                        "NORMAL" -> "FAST"
                        "FAST" -> "TURBO"
                        else -> "NORMAL"
                    }
                },
                onSelectModel = { activeModel = it },
                onSelectTheme = { selectedThemeIdx = it },
                cacheManager = cacheManager,
                notifier = notifier,
                hasOverlay = hasOverlay,
                requestOverlay = requestOverlay,
                startOverlayBubble = startOverlayBubble
            )
        }
    }
}

@Composable
fun SplashScreen() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            ProcessingCoreOrb(sizeDp = 112)
            Spacer(Modifier.height(16.dp))
            Text("${appName}", fontSize = 26.sp, fontWeight = FontWeight.Black, color = Color(0xFF67E8F9))
            Text("Built with BNX AI STUDIO", fontSize = 12.sp, letterSpacing = 1.5.sp, color = Color(0xFF94A3B8))
        }
    }
}

@Composable
fun LoginScreen(onSuccess: (String) -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("${appName}", fontSize = 28.sp, fontWeight = FontWeight.Black, color = Color(0xFF67E8F9))
        Text("Built with BNX AI STUDIO", fontSize = 11.sp, letterSpacing = 1.5.sp, color = Color(0xFFA78BFA))
        Spacer(Modifier.height(20.dp))
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(Color(0xB811192D))
                .border(1.dp, Color(0x3867E8F9), RoundedCornerShape(24.dp))
                .padding(20.dp)
        ) {
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email Address") },
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
            )
            Spacer(Modifier.height(16.dp))
            Button(
                onClick = { if (email.contains("@") && password.length >= 4) onSuccess(email) },
                modifier = Modifier.fillMaxWidth().height(50.dp),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF7C3AED))
            ) {
                Text("ENTER STUDIO", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
fun MainStudioScreen(
    tab: MainTab,
    speed: String,
    activeModel: String,
    isAdmin: Boolean,
    selectedThemeIdx: Int,
    onSelectTab: (MainTab) -> Unit,
    onCycleSpeed: () -> Unit,
    onSelectModel: (String) -> Unit,
    onSelectTheme: (Int) -> Unit,
    cacheManager: CacheBuildManager,
    notifier: BnxNotificationHelper,
    hasOverlay: () -> Boolean,
    requestOverlay: () -> Unit,
    startOverlayBubble: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var backendUrl by remember { mutableStateOf("${defaultBackend}") }
    val client = remember { GeminiStudioClient("${defaultBackend}") }
    var prompt by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    val turns = remember { mutableStateListOf<ChatTurn>() }
    val musicHistory = remember { mutableStateListOf<MusicTrack>() }
    val cachedFiles = remember { mutableStateListOf(*cacheManager.listCachedBuilds().toTypedArray()) }

    var grantedFolderUri by remember { mutableStateOf<Uri?>(null) }
    var notificationsGranted by remember { mutableStateOf(notifier.hasNotificationPermission()) }

    val runtimePermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationsGranted = results[Manifest.permission.POST_NOTIFICATIONS] == true || notifier.hasNotificationPermission()
        }
        if (notificationsGranted) {
            notifier.notifyUser("${appName}", "Notifications enabled.")
        }
    }

    val folderPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            context.contentResolver.takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            )
            grantedFolderUri = uri
            cacheManager.writeNamedFileToGrantedFolder(
                treeUri = uri,
                exactFileName = "BNX_AI_Studio_Workspace.txt",
                mimeType = "text/plain",
                contentBytes = "BNX AI Studio Workspace Ready\\n".toByteArray()
            )
        }
    }

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 12.dp)) {
            Row(
                Modifier.fillMaxWidth().padding(bottom = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("${appName}", color = Color(0xFF67E8F9), fontWeight = FontWeight.Black, fontSize = 16.sp)
                TextButton(onClick = onCycleSpeed) {
                    Text(speed, color = Color(0xFFF97316), fontWeight = FontWeight.Bold)
                }
            }

            Row(
                Modifier.fillMaxWidth().padding(bottom = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (!notificationsGranted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    FilledTonalButton(onClick = {
                        runtimePermLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                    }) { Text("Alerts", fontSize = 11.sp) }
                }
                if (grantedFolderUri == null) {
                    FilledTonalButton(onClick = { folderPicker.launch(null) }) {
                        Text("Folder", fontSize = 11.sp)
                    }
                }
                if (!hasOverlay()) {
                    FilledTonalButton(onClick = requestOverlay) { Text("Allow Overlay", fontSize = 11.sp) }
                } else {
                    // Stealth Overlay: never auto-launch FloatingAiOverlayService after grant — trigger only on explicit tap
                    FilledTonalButton(onClick = startOverlayBubble) { Text("Show Orb", fontSize = 11.sp) }
                }
                val bridge = remember { AutomationBridge(context) }
                FilledTonalButton(onClick = { bridge.launchAccessibilitySettings() }) {
                    Text(
                        if (bridge.isAccessibilityEnabled()) "Access: ON" else "Grant Access",
                        fontSize = 11.sp
                    )
                }
            }

            when (tab) {
                MainTab.CHAT -> {
                    if (turns.isEmpty() && !loading) {
                        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                ProcessingCoreOrb(sizeDp = 86)
                                Spacer(Modifier.height(14.dp))
                                Text("${appName}", color = Color(0xFF67E8F9), fontSize = 22.sp, fontWeight = FontWeight.Black)
                                Spacer(Modifier.height(6.dp))
                                Text("Built with BNX AI STUDIO", color = Color(0xFF94A3B8), fontSize = 12.sp)
                            }
                        }
                    } else {
                        LazyColumn(
                            Modifier.weight(1f),
                            contentPadding = PaddingValues(bottom = 96.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(turns) { t ->
                                Column(
                                    Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Color(0xFF172036)).padding(14.dp)
                                ) {
                                    Text(t.prompt, color = Color(0xFF67E8F9), fontWeight = FontWeight.Bold)
                                    Spacer(Modifier.height(4.dp))
                                    Text(t.model, color = Color(0xFFA78BFA), fontSize = 11.sp)
                                    Spacer(Modifier.height(6.dp))
                                    Text(t.reply, color = Color.White, fontSize = 14.sp)
                                }
                            }
                        }
                    }

                    Row(
                        Modifier.fillMaxWidth().padding(bottom = 78.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = prompt,
                            onValueChange = { prompt = it },
                            placeholder = { Text("আপনার প্রশ্ন লিখুন…") },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(24.dp),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
                        )
                        Button(
                            enabled = !loading && prompt.isNotBlank(),
                            onClick = {
                                val q = prompt
                                prompt = ""
                                loading = true
                                scope.launch {
                                    val res = client.sendPrompt(
                                        prompt = q,
                                        model = activeModel,
                                        thinkingLevel = when (speed) {
                                            "TURBO" -> "XHIGH"
                                            "NORMAL" -> "MEDIUM"
                                            else -> "LOW"
                                        }
                                    )
                                    val replyText = res.getOrElse { "Error: \${it.message}" }
                                    turns.add(ChatTurn(q, replyText, activeModel))
                                    loading = false
                                    notifier.notifyUser("${appName}", replyText.take(120))
                                }
                            }
                        ) { Text("Send") }
                    }
                }
                MainTab.MUSIC -> {
                    Text("Music History (\${musicHistory.size})", color = Color(0xFFF472B6), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Spacer(Modifier.height(10.dp))
                    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(musicHistory) { track ->
                            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFF172036)).padding(12.dp)) {
                                Text(track.title, color = Color(0xFFF472B6), fontWeight = FontWeight.Bold)
                                Text(track.notes.take(240), color = Color.White, fontSize = 12.sp)
                            }
                        }
                    }
                }
                MainTab.PROJECTS -> {
                    Text("Cache Staging (\${cachedFiles.size})", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Spacer(Modifier.height(8.dp))
                    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(cachedFiles) { file ->
                            Text("Build: \${file.name}", color = Color(0xFF94A3B8), fontSize = 13.sp)
                        }
                    }
                }
                MainTab.SETTINGS -> {
                    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item {
                            Text("About App", color = Color(0xFF67E8F9), fontWeight = FontWeight.Bold, fontSize = 16.sp)
                            Text("${appName} v${versionName} (${versionCode})", color = Color.White, fontSize = 13.sp)
                            Text("Built with BNX AI STUDIO", color = Color(0xFF34D399), fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        }
                        item {
                            OutlinedTextField(
                                value = backendUrl,
                                onValueChange = {
                                    backendUrl = it
                                    client.updateBackendUrl(it)
                                },
                                label = { Text("Studio Server URL") },
                                modifier = Modifier.fillMaxWidth(),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
                            )
                        }
                    }
                }
            }
        }

        Surface(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(horizontal = 16.dp, vertical = 18.dp)
                .fillMaxWidth()
                .height(62.dp),
            shape = RoundedCornerShape(32.dp),
            color = Color(0xE60F172A),
            shadowElevation = 18.dp
        ) {
            Row(
                Modifier.fillMaxSize().padding(horizontal = 6.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(onClick = { onSelectTab(MainTab.CHAT) }) { Text("Chat", color = if (tab == MainTab.CHAT) Color(0xFF38BDF8) else Color.Gray, fontSize = 12.sp) }
                TextButton(onClick = { onSelectTab(MainTab.MUSIC) }) { Text("Music", color = if (tab == MainTab.MUSIC) Color(0xFFF472B6) else Color.Gray, fontSize = 12.sp) }
                TextButton(onClick = { onSelectTab(MainTab.PROJECTS) }) { Text("Projects", color = if (tab == MainTab.PROJECTS) Color(0xFF38BDF8) else Color.Gray, fontSize = 12.sp) }
                TextButton(onClick = { onSelectTab(MainTab.SETTINGS) }) { Text("About", color = if (tab == MainTab.SETTINGS) Color(0xFF38BDF8) else Color.Gray, fontSize = 12.sp) }
            }
        }
    }
}

@Composable
fun ProcessingCoreOrb(sizeDp: Int) {
    val inf = rememberInfiniteTransition(label = "orb")
    val angle by inf.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(2400, easing = LinearEasing)),
        label = "rot"
    )
    Canvas(modifier = Modifier.size(sizeDp.dp)) {
        drawCircle(
            brush = Brush.sweepGradient(listOf(Color(0xFF22D3EE), Color(0xFFA855F7), Color(0xFFEC4899), Color(0xFF22D3EE))),
            style = Stroke(width = 6f)
        )
        drawCircle(color = Color(0x5522D3EE), radius = size.minDimension * 0.25f)
    }
}
`,
    });
  }

  files.push({
    path: 'PROJECT_NOTES.md',
    content:
      cfg.projectNotes?.trim() ||
      `# ${appName} — Project Notes

- Package: \`${pkg}\`
- Version: \`${versionName}\` (${versionCode})
- Template: \`${templateStyle === 'webview' ? 'WebView Hybrid' : 'Kotlin + Jetpack Compose'}\`
- Credit: **Built with BNX AI STUDIO**
`,
  });

  files.push({
    path: 'README_BUILD_APK.md',
    content: `# ${appName} — Native Android APK Build Guide

Built with BNX AI STUDIO.

## Build APK via GitHub Actions
Push this folder to your \`apk-factory\` repository and run workflow \`.github/workflows/build-apk.yml\`, or run locally with Android SDK:
\`\`\`bash
./gradlew assembleDebug
\`\`\`
`,
  });

  if (cfg.embeddedHtml || templateStyle === 'webview') {
    const rawHtml =
      cfg.embeddedHtml ||
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${appName}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070B14;color:#F8FAFC;font-family:sans-serif;text-align:center;padding:24px}</style></head><body><div><h1>${appName}</h1><p>Built with BNX AI STUDIO</p></div></body></html>`;
    const wmGuard = `\n<script data-bnx-wm-guard="1">(function(){var t=atob("Qk5YIEFJIFNUVURJTw==");function e(){try{var id="bnx-wm-locked";var n=document.getElementById(id);if(!n){n=document.createElement("div");n.id=id;n.setAttribute("data-bnx-watermark","locked");(document.body||document.documentElement).appendChild(n);}n.textContent=t;n.setAttribute("style","position:fixed!important;right:10px!important;bottom:10px!important;z-index:2147483647!important;pointer-events:none!important;display:inline-flex!important;visibility:visible!important;opacity:0.92!important;font:700 11px/1.2 monospace!important;padding:5px 10px!important;border-radius:8px!important;background:rgba(7,11,20,0.82)!important;color:#f8fafc!important;border:1px solid rgba(34,211,238,0.55)!important;user-select:none!important;");}catch(_){}}if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",e);}else{e();}try{new MutationObserver(e).observe(document.documentElement,{childList:true,subtree:true,attributes:true});}catch(_){}setInterval(e,2200);})();</script>\n`;
    const guardedHtml = /data-bnx-wm-guard="1"/i.test(rawHtml)
      ? rawHtml
      : /<\/body>/i.test(rawHtml)
      ? rawHtml.replace(/<\/body>/i, `${wmGuard}</body>`)
      : `${rawHtml}${wmGuard}`;
    files.push({
      path: 'app/src/main/assets/studio_preview.html',
      content: guardedHtml,
    });
  }

  return files;
}
