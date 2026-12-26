package com.bnx.aistudio

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.util.Base64
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.DownloadListener
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.Locale

class MainActivity : ComponentActivity() {

    companion object {
        private const val LOCAL_APP_ORIGIN = "https://appassets.androidplatform.net"
        private const val PUBLIC_ASSETS_PREFIX = "public/"
    }

    private var webViewInstance: WebView? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var automationBridge: AutomationBridge? = null
    private var triedFileAssetFallback = false
    private lateinit var cacheManager: CacheBuildManager
    private lateinit var notifier: BnxNotificationHelper

    private val runtimePermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val req = pendingWebPermissionRequest
        pendingWebPermissionRequest = null
        if (req != null) {
            val audioGranted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
            val camGranted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.CAMERA
            ) == PackageManager.PERMISSION_GRANTED
            val grantedResources = req.resources.filter { res ->
                when (res) {
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> audioGranted
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> camGranted
                    else -> true
                }
            }.toTypedArray()
            if (grantedResources.isNotEmpty()) {
                req.grant(grantedResources)
            } else {
                req.deny()
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            results[Manifest.permission.POST_NOTIFICATIONS] == true
        ) {
            notifier.notifyUser("BNX AI STUDIO", "Notifications enabled.")
        }
    }

    private val folderPickerLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            try {
                contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                )
            } catch (_: SecurityException) {
                // Persistable permission optional on some providers
            }
            cacheManager.writeNamedFileToGrantedFolder(
                treeUri = uri,
                exactFileName = "BNX_AI_Studio_Workspace.txt",
                mimeType = "text/plain",
                contentBytes = "BNX AI Studio Workspace Ready\n".toByteArray(Charsets.UTF_8)
            )
            AutomationBridge.dispatchJsEvent(
                "bnx-folder-granted",
                JSONObject().apply { put("uri", uri.toString()) }.toString()
            )
        }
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

    private val ggufPickerLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            Thread {
                val res = ExternalModelManager.copyPickedGgufIntoAppStorage(this, uri)
                runOnUiThread {
                    val payload = JSONObject().apply {
                        put("ok", res.isSuccess)
                        put("path", res.getOrNull()?.absolutePath ?: "")
                        put("error", res.exceptionOrNull()?.message ?: "")
                    }.toString()
                    AutomationBridge.dispatchJsEvent("bnx-gguf-selected", payload)
                }
            }.start()
        }
    }

    private fun openGgufModelPicker() {
        runCatching {
            ggufPickerLauncher.launch(arrayOf("application/octet-stream", "*/*"))
        }
    }

    private fun openAllFilesAccessSettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !Environment.isExternalStorageManager()) {
            runCatching {
                startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                        Uri.parse("package:$packageName")
                    ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                )
            }
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val orientationName =
            if (newConfig.orientation == Configuration.ORIENTATION_LANDSCAPE) "landscape" else "portrait"
        AutomationBridge.dispatchJsEvent(
            "bnx-orientation-change",
            JSONObject().apply { put("orientation", orientationName) }.toString()
        )
        webViewInstance?.requestLayout()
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
                    Bitmap.createScaledBitmap(
                        bmp,
                        (bmp.width * scale).toInt().coerceAtLeast(1),
                        (bmp.height * scale).toInt().coerceAtLeast(1),
                        true
                    )
                } else {
                    bmp
                }
                val baos = ByteArrayOutputStream()
                scaled.compress(Bitmap.CompressFormat.JPEG, 82, baos)
                val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
                "data:image/jpeg;base64,$b64"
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
                            put("name", "shared_${idx + 1}.jpg")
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
            val autoListen = intent.getBooleanExtra("auto_listen", true)
            AutomationBridge.pendingVoiceCommand = true
            AutomationBridge.dispatchJsEvent(
                "bnx-native-voice-command",
                JSONObject().apply { put("autoListen", autoListen) }.toString()
            )
        }
    }

    private fun guessMimeType(assetPath: String): String {
        val ext = assetPath.substringAfterLast('.', "").lowercase(Locale.US)
        return when (ext) {
            "html", "htm" -> "text/html"
            "js", "mjs", "cjs" -> "application/javascript"
            "css" -> "text/css"
            "json", "webmanifest" -> "application/json"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            "gif" -> "image/gif"
            "ico" -> "image/x-icon"
            "woff" -> "font/woff"
            "woff2" -> "font/woff2"
            "ttf" -> "font/ttf"
            "mp3" -> "audio/mpeg"
            "wav" -> "audio/wav"
            "mp4" -> "video/mp4"
            "wasm" -> "application/wasm"
            else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
        }
    }

    private fun isTextMimeType(mime: String): Boolean {
        return mime.startsWith("text/") ||
            mime == "application/javascript" ||
            mime == "application/json" ||
            mime == "image/svg+xml"
    }

    private fun buildAssetResponse(candidatePath: String, stream: java.io.InputStream): WebResourceResponse {
        val mime = guessMimeType(candidatePath)
        val encoding = if (isTextMimeType(mime)) "UTF-8" else null
        val headers = mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Cache-Control" to "no-cache"
        )
        return WebResourceResponse(mime, encoding, 200, "OK", headers, stream)
    }

    private fun buildAssetLoader(): WebViewAssetLoader {
        val pathHandler = WebViewAssetLoader.PathHandler { requestedPath ->
            val cleaned = requestedPath
                .replace('\\', '/')
                .substringBefore('?')
                .substringBefore('#')
                .trimStart('/')
                .removePrefix("./")

            if (cleaned.contains("..")) {
                return@PathHandler null
            }

            val candidatePath = if (cleaned.isBlank()) {
                "${PUBLIC_ASSETS_PREFIX}index.html"
            } else {
                "${PUBLIC_ASSETS_PREFIX}$cleaned"
            }

            try {
                val stream = assets.open(candidatePath)
                buildAssetResponse(candidatePath, stream)
            } catch (_: Exception) {
                // SPA fallback for client routes without a file extension
                if (!cleaned.substringAfterLast('/').contains('.')) {
                    runCatching {
                        val fallback = assets.open("${PUBLIC_ASSETS_PREFIX}index.html")
                        buildAssetResponse("${PUBLIC_ASSETS_PREFIX}index.html", fallback)
                    }.getOrNull()
                } else {
                    null
                }
            }
        }

        return WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/", pathHandler)
            .build()
    }

    private fun requestRuntimeNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !notifier.hasNotificationPermission()) {
            runtimePermissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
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
        cacheManager = CacheBuildManager(this)
        notifier = BnxNotificationHelper(this)
        handleIncomingIntent(intent)

        if (!BuildConfig.DEBUG) {
            BnxSecurityGuard.hardenProcessMemory()
        }
        val raspReport = BnxSecurityGuard.runRaspAudit(this)

        setContent {
            if (!raspReport.isSafe) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = Color(0xFF070B14)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Text(
                            "SECURITY CHECK FAILED",
                            color = Color(0xFFFB7185),
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Black
                        )
                        Spacer(Modifier.height(10.dp))
                        Text(
                            raspReport.reasons.firstOrNull() ?: "Tampering environment detected.",
                            color = Color(0xFFCBD5E1),
                            fontSize = 13.sp
                        )
                        Spacer(Modifier.height(20.dp))
                        Button(
                            onClick = { finishAffinity() },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE11D48))
                        ) {
                            Text("Exit App", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            } else {
                val assetLoader = remember { buildAssetLoader() }
                val bridge = remember {
                    AutomationBridge(
                        context = this,
                        cacheManager = cacheManager,
                        notifier = notifier,
                        appIntegrityDigest = raspReport.signingCertSha256,
                        onRequestNotifications = { requestRuntimeNotificationPermission() },
                        onOpenFolderPicker = { folderPickerLauncher.launch(null) },
                        onOpenGgufPicker = { openGgufModelPicker() },
                        onRequestAllFilesAccess = { openAllFilesAccessSettings() }
                    ).also { automationBridge = it }
                }

                BackHandler {
                    val wv = webViewInstance
                    if (wv != null && wv.canGoBack()) {
                        wv.goBack()
                    } else {
                        finish()
                    }
                }

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xFF070B14))
                ) {
                    AndroidView(
                        modifier = Modifier.fillMaxSize(),
                        factory = { ctx ->
                            WebView(ctx).apply {
                                webViewInstance = this
                                layoutParams = ViewGroup.LayoutParams(
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.MATCH_PARENT
                                )
                                setBackgroundColor(android.graphics.Color.parseColor("#070B14"))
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
                                settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                                settings.setSupportMultipleWindows(false)

                                AutomationBridge.attachWebView(this)
                                addJavascriptInterface(bridge, "BnxNative")

                                setDownloadListener(DownloadListener { url, _, _, _, _ ->
                                    if (url.startsWith("https://") || url.startsWith("http://")) {
                                        bridge.launchExternalUrl(url)
                                    }
                                })

                                webViewClient = object : WebViewClient() {
                                    override fun shouldInterceptRequest(
                                        view: WebView?,
                                        request: WebResourceRequest?
                                    ): WebResourceResponse? {
                                        val uri = request?.url ?: return null
                                        if (uri.scheme == "https" && uri.host == "appassets.androidplatform.net") {
                                            return assetLoader.shouldInterceptRequest(uri)
                                        }
                                        return super.shouldInterceptRequest(view, request)
                                    }

                                    override fun shouldOverrideUrlLoading(
                                        view: WebView?,
                                        request: WebResourceRequest?
                                    ): Boolean {
                                        val uri = request?.url ?: return false
                                        val scheme = uri.scheme?.lowercase(Locale.US).orEmpty()
                                        val host = uri.host?.lowercase(Locale.US).orEmpty()
                                        val isNativeScheme = scheme in setOf(
                                            "vnd.youtube", "tg", "snssdk1233", "tiktok", "mailto", "tel"
                                        )
                                        val isNativeSocialHost = (scheme == "https" || scheme == "http") && (
                                            host == "youtube.com" || host.endsWith(".youtube.com") || host == "youtu.be" ||
                                                host == "tiktok.com" || host.endsWith(".tiktok.com") ||
                                                host == "t.me" || host == "telegram.me" || host.endsWith(".telegram.me")
                                            )
                                        if (isNativeScheme || isNativeSocialHost) {
                                            bridge.launchExternalUrl(uri.toString())
                                            return true
                                        }
                                        return false
                                    }

                                    override fun onReceivedError(
                                        view: WebView?,
                                        request: WebResourceRequest?,
                                        error: WebResourceError?
                                    ) {
                                        super.onReceivedError(view, request, error)
                                        if (request?.isForMainFrame == true) {
                                            Log.e("BNXWebView", "Main frame load error: ${error?.description}")
                                            if (!triedFileAssetFallback) {
                                                triedFileAssetFallback = true
                                                view?.loadUrl("file:///android_asset/public/index.html")
                                            }
                                        }
                                    }

                                    override fun onRenderProcessGone(
                                        view: WebView?,
                                        detail: RenderProcessGoneDetail?
                                    ): Boolean {
                                        Log.e("BNXWebView", "Render process gone; reloading WebView")
                                        view?.post {
                                            view.loadUrl("$LOCAL_APP_ORIGIN/index.html")
                                        }
                                        return true
                                    }

                                    override fun onPageFinished(view: WebView?, url: String?) {
                                        super.onPageFinished(view, url)
                                        val backend = JSONObject.quote(bridge.getBackendUrl())
                                        view?.evaluateJavascript(
                                            "window.__BNX_BACKEND_URL__ = $backend;",
                                            null
                                        )
                                        AutomationBridge.pendingShareJson?.let { payload ->
                                            AutomationBridge.dispatchJsEvent("bnx-native-share", payload)
                                        }
                                        if (AutomationBridge.pendingVoiceCommand) {
                                            AutomationBridge.pendingVoiceCommand = false
                                            AutomationBridge.dispatchJsEvent(
                                                "bnx-native-voice-command",
                                                JSONObject().apply { put("autoListen", true) }.toString()
                                            )
                                        }
                                    }
                                }

                                webChromeClient = object : WebChromeClient() {
                                    override fun onPermissionRequest(request: PermissionRequest?) {
                                        if (request == null) return
                                        runOnUiThread {
                                            val needed = mutableListOf<String>()
                                            if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                                                ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
                                            ) {
                                                needed.add(Manifest.permission.RECORD_AUDIO)
                                            }
                                            if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                                                ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
                                            ) {
                                                needed.add(Manifest.permission.CAMERA)
                                            }
                                            if (needed.isEmpty()) {
                                                request.grant(request.resources)
                                            } else {
                                                pendingWebPermissionRequest = request
                                                runtimePermissionLauncher.launch(needed.toTypedArray())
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
                                        val pickIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                                            addCategory(Intent.CATEGORY_OPENABLE)
                                            type = if (acceptTypes != null && acceptTypes.size == 1) acceptTypes.first() else "*/*"
                                            putExtra(
                                                Intent.EXTRA_MIME_TYPES,
                                                arrayOf("image/*", "video/*", "audio/*", "application/*")
                                            )
                                            putExtra(
                                                Intent.EXTRA_ALLOW_MULTIPLE,
                                                fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                                            )
                                        }
                                        return try {
                                            fileChooserLauncher.launch(Intent.createChooser(pickIntent, "Select Media / File"))
                                            true
                                        } catch (_: Exception) {
                                            this@MainActivity.filePathCallback = null
                                            false
                                        }
                                    }

                                    override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                                        if (BuildConfig.DEBUG && consoleMessage != null) {
                                            Log.d(
                                                "BNXWebConsole",
                                                "${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                                            )
                                        }
                                        return super.onConsoleMessage(consoleMessage)
                                    }
                                }

                                loadUrl("$LOCAL_APP_ORIGIN/index.html")
                            }
                        }
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        ExternalModelManager.unloadModelAndFreeRam(this)
        AutomationBridge.attachWebView(null)
        automationBridge?.cleanup()
        webViewInstance?.destroy()
        webViewInstance = null
        super.onDestroy()
    }
}
