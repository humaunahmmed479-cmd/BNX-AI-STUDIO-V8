package com.bnx.aistudio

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

class AutomationBridge(
    private val context: Context,
    private val cacheManager: CacheBuildManager,
    private val notifier: BnxNotificationHelper,
    private val appIntegrityDigest: String = "",
    private val onRequestNotifications: (() -> Unit)? = null,
    private val onOpenFolderPicker: (() -> Unit)? = null,
    private val onOpenGgufPicker: (() -> Unit)? = null,
    private val onRequestAllFilesAccess: (() -> Unit)? = null
) {

    companion object {
        const val PREFS_NAME = "bnx_studio_prefs"
        const val KEY_BACKEND_URL = "backend_url"

        private val ALLOWED_EVENTS = setOf(
            "bnx-native-share",
            "bnx-native-voice-command",
            "bnx-native-speech-result",
            "bnx-native-speech-error",
            "bnx-folder-granted",
            "bnx-gguf-selected",
            "bnx-orientation-change"
        )

        @Volatile
        var pendingShareJson: String? = null

        @Volatile
        var pendingVoiceCommand: Boolean = false

        private var webViewRef: WeakReference<WebView>? = null

        fun attachWebView(webView: WebView?) {
            webViewRef = if (webView != null) WeakReference(webView) else null
        }

        fun dispatchJsEvent(eventName: String, detailJson: String) {
            if (!ALLOWED_EVENTS.contains(eventName)) return
            val wv = webViewRef?.get() ?: return
            val quotedPayload = JSONObject.quote(detailJson.ifBlank { "{}" })
            Handler(Looper.getMainLooper()).post {
                wv.evaluateJavascript(
                    "try { var __d = JSON.parse($quotedPayload); window.dispatchEvent(new CustomEvent('$eventName', { detail: __d })); } catch (_) {}",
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
            Uri.parse("package:${context.packageName}")
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    private fun isAllowedBackendUrl(url: String): Boolean {
        val clean = url.trim()
        if (clean.startsWith("https://")) return true
        return clean.startsWith("http://localhost") ||
            clean.startsWith("http://127.0.0.1") ||
            clean.startsWith("http://10.0.2.2")
    }

    @JavascriptInterface
    fun getBackendUrl(): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_BACKEND_URL, null)?.trim().orEmpty()
        return saved.ifBlank { BuildConfig.BNX_BACKEND_URL.trim() }.trimEnd('/')
    }

    @JavascriptInterface
    fun setBackendUrl(url: String): Boolean {
        val clean = url.trim().trimEnd('/')
        if (clean.isNotBlank() && !isAllowedBackendUrl(clean)) return false
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_BACKEND_URL, clean).apply()
        return true
    }

    @JavascriptInterface
    fun getAppIntegrityDigest(): String = appIntegrityDigest

    @JavascriptInterface
    fun getAppVersion(): String = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"

    @JavascriptInterface
    fun requestNotifications() {
        Handler(Looper.getMainLooper()).post {
            onRequestNotifications?.invoke()
        }
    }

    @JavascriptInterface
    fun notify(title: String, message: String) {
        notifier.notifyUser(title.take(120), message.take(500))
    }

    @JavascriptInterface
    fun openFolderPicker() {
        Handler(Looper.getMainLooper()).post {
            onOpenFolderPicker?.invoke()
        }
    }

    @JavascriptInterface
    fun stageCacheArtifact(filename: String, text: String): String {
        return try {
            val safeName = filename.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "bnx_artifact.txt" }
            val staged = cacheManager.stageBuildArtifact(
                appName = safeName.substringBeforeLast('.'),
                version = BuildConfig.VERSION_NAME,
                payloadBytes = text.toByteArray(Charsets.UTF_8)
            )
            JSONObject().apply {
                put("ok", true)
                put("path", staged.name)
                put("size", staged.length())
            }.toString()
        } catch (e: Exception) {
            JSONObject().apply {
                put("ok", false)
                put("error", e.message ?: "Cache staging failed")
            }.toString()
        }
    }

    @JavascriptInterface
    fun captureScreenFrame(): String {
        // Optional MediaProjection frame hook; return empty so web viewport snapshot fallback runs seamlessly
        return ""
    }

    @JavascriptInterface
    fun launchExternalUrl(url: String) {
        val clean = url.trim()
        val parsed = runCatching { Uri.parse(clean) }.getOrNull() ?: return
        val scheme = parsed.scheme?.lowercase(Locale.US).orEmpty()
        if (scheme !in setOf("https", "http", "vnd.youtube", "tg", "snssdk1233", "tiktok", "mailto", "tel")) {
            return
        }
        Handler(Looper.getMainLooper()).post {
            try {
                val intent = Intent(Intent.ACTION_VIEW, parsed).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
            } catch (_: Exception) {
                // Ignore unresolvable external intents safely
            }
        }
    }

    @JavascriptInterface
    fun getPermissionStatus(): String {
        return JSONObject().apply {
            put("accessibility", isAccessibilityEnabled())
            put("overlay", canDrawOverlay())
            put("notifications", notifier.hasNotificationPermission())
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
    fun getLocalGgufStatus(): String {
        return ExternalModelManager.buildStatusJson(context)
    }

    @JavascriptInterface
    fun getDeviceTelemetry(): String {
        return ExternalModelManager.getDeviceTelemetryJson(context)
    }

    @JavascriptInterface
    fun checkGgufSafety(sizeBytes: Long): String {
        return ExternalModelManager.evaluateModelSafety(context, sizeBytes).toString()
    }

    @JavascriptInterface
    fun markLocalModelLoaded(loaded: Boolean): String {
        return ExternalModelManager.setModelLoadedState(context, loaded)
    }

    @JavascriptInterface
    fun unloadLocalModel(): String {
        return ExternalModelManager.unloadModelAndFreeRam(context)
    }

    @JavascriptInterface
    fun performAccessibilityClick(targetText: String): Boolean {
        return BnxAccessibilityService.instance?.clickNodeByText(targetText) ?: false
    }

    @JavascriptInterface
    fun performAccessibilityScroll(forward: Boolean): Boolean {
        return BnxAccessibilityService.instance?.performScroll(forward) ?: false
    }

    @JavascriptInterface
    fun openGgufFilePicker(): Boolean {
        return try {
            onOpenGgufPicker?.invoke()
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun requestAllFilesAccess(): Boolean {
        return try {
            onRequestAllFilesAccess?.invoke()
            true
        } catch (_: Exception) {
            false
        }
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
                    engine.speak(clean, TextToSpeech.QUEUE_FLUSH, params, "bnx_tts_${System.currentTimeMillis()}")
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
        val resolvedLang = if (lang.isBlank() || lang.equals("auto", ignoreCase = true)) {
            "bn-BD"
        } else {
            lang.trim()
        }
        Handler(Looper.getMainLooper()).post {
            try {
                speechRecognizer?.destroy()
                val rec = SpeechRecognizer.createSpeechRecognizer(context)
                speechRecognizer = rec
                rec.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        dispatchJsEvent("bnx-native-speech-ready", JSONObject().apply {
                            put("lang", resolvedLang)
                        }.toString())
                    }
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) {
                        val (msg, recoverable) = when (error) {
                            SpeechRecognizer.ERROR_NO_MATCH -> "No clear speech detected" to true
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "Listening timed out" to true
                            SpeechRecognizer.ERROR_AUDIO -> "Microphone audio error" to true
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission required" to false
                            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network speech service unavailable" to true
                            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Speech recognizer busy, retrying" to true
                            else -> "Speech recognition error ($error)" to true
                        }
                        dispatchJsEvent("bnx-native-speech-error", JSONObject().apply {
                            put("code", error)
                            put("message", msg)
                            put("recoverable", recoverable)
                        }.toString())
                    }
                    override fun onResults(results: Bundle?) {
                        val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = list?.firstOrNull().orEmpty().trim()
                        if (text.isNotBlank()) {
                            dispatchJsEvent("bnx-native-speech-result", JSONObject().apply {
                                put("text", text)
                                put("lang", resolvedLang)
                            }.toString())
                        }
                    }
                    override fun onPartialResults(partialResults: Bundle?) {
                        val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = list?.firstOrNull().orEmpty().trim()
                        if (text.isNotBlank()) {
                            dispatchJsEvent("bnx-native-speech-partial", JSONObject().apply {
                                put("text", text)
                                put("lang", resolvedLang)
                            }.toString())
                        }
                    }
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, resolvedLang)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, resolvedLang)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 1200L)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1400L)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, false)
                }
                rec.startListening(intent)
            } catch (_: Exception) {
                dispatchJsEvent("bnx-native-speech-error", JSONObject().apply {
                    put("code", -1)
                    put("message", "Could not start native microphone recognizer")
                    put("recoverable", false)
                }.toString())
            }
        }
        return true
    }

    @JavascriptInterface
    fun stopNativeSpeech(): Boolean {
        Handler(Looper.getMainLooper()).post {
            try {
                speechRecognizer?.stopListening()
            } catch (_: Exception) {
                // ignore
            }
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
            val clickText = obj.optString("clickText", "").takeIf { it.isNotBlank() }
            val scrollDirection = obj.optString("scrollDirection", "").takeIf { it.isNotBlank() }
            val fillText = obj.optString("fillText", "").takeIf { it.isNotBlank() }
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("BNX Automation", command))

            val launched = when (targetApp) {
                "YouTube" -> {
                    val uri = Uri.parse("https://www.youtube.com/results?search_query=${Uri.encode(command)}")
                    context.startActivity(Intent(Intent.ACTION_VIEW, uri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    })
                    true
                }
                "Termux" -> {
                    return JSONObject(runTermuxCommand(command, "/data/data/com.termux/files/home")).toString()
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
                    val queryUri = if (command.startsWith("https://") || command.startsWith("http://")) {
                        Uri.parse(command)
                    } else {
                        Uri.parse("https://www.google.com/search?q=${Uri.encode(command)}")
                    }
                    context.startActivity(Intent(Intent.ACTION_VIEW, queryUri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    })
                    true
                }
            }

            if (launched && isAccessibilityEnabled() && (clickText != null || scrollDirection != null || fillText != null)) {
                BnxAccessibilityService.instance?.runUiActionSequence(
                    fillText = fillText,
                    scrollDirection = scrollDirection,
                    clickText = clickText
                )
            }

            JSONObject().apply {
                put("ok", launched)
                put("message", if (launched) "$targetApp launched with automation payload." else "$targetApp not installed; payload copied to clipboard.")
            }.toString()
        } catch (e: Exception) {
            JSONObject().apply {
                put("ok", false)
                put("message", e.message ?: "Automation error")
            }.toString()
        }
    }

    fun cleanup() {
        Handler(Looper.getMainLooper()).post {
            try {
                speechRecognizer?.destroy()
                speechRecognizer = null
                ttsEngine?.stop()
                ttsEngine?.shutdown()
                ttsEngine = null
            } catch (_: Exception) {
                // ignore
            }
        }
    }
}
