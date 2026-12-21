package com.bnx.aistudio

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.CertificatePinner
import okhttp3.ConnectionSpec
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class GeminiStudioClient(
    private var backendBaseUrl: String,
    private val appIntegrityDigest: String = ""
) {

    private val client: OkHttpClient = run {
        val builder = OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(120, TimeUnit.SECONDS)
            .connectionSpecs(listOf(ConnectionSpec.RESTRICTED_TLS, ConnectionSpec.MODERN_TLS))

        val pinnerBuilder = CertificatePinner.Builder()
            // Google Trust Services Root CA pins for Google/Firebase APIs
            .add("*.googleapis.com", "sha256/hxqRlPTu1bMS/0DITB1SSu0vd4u/8l8TjPgfaAp63Gc=")
            .add("*.googleapis.com", "sha256/mEflZT5enoR1FuXLgYYGqnVEoZvmf9c2bVBpiOjYQ0c=")

        val customHost = BuildConfig.BNX_SSL_PIN_HOST.trim()
        val customPin = BuildConfig.BNX_SSL_PIN_SHA256.trim()
        if (customHost.isNotBlank() && customPin.startsWith("sha256/")) {
            pinnerBuilder.add(customHost, customPin)
        }

        builder.certificatePinner(pinnerBuilder.build()).build()
    }

    fun updateBackendUrl(url: String) {
        val clean = url.trim().trimEnd('/')
        if (clean.startsWith("https://")) {
            backendBaseUrl = clean
        }
    }

    suspend fun sendPrompt(
        prompt: String,
        model: String = "gemini-4-hydrogen",
        thinkingLevel: String = "XHIGH"
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val base = backendBaseUrl.trim().ifBlank { BuildConfig.BNX_BACKEND_URL.trim() }.trimEnd('/')
            if (base.isBlank()) {
                error("Settings > BNX Studio Backend Endpoint-এ HTTPS সার্ভার লিংক দিন।")
            }
            if (!base.startsWith("https://")) {
                error("নিরাপত্তার জন্য শুধুমাত্র HTTPS ব্যাকএন্ড URL অনুমোদিত।")
            }
            val payload = JSONObject().apply {
                put("prompt", prompt)
                put("model", model)
                put("thinkingLevel", thinkingLevel)
                put("history", JSONArray())
            }
            val requestBuilder = Request.Builder()
                .url("$base/api/chat/generate")
                .post(payload.toString().toRequestBody("application/json".toMediaType()))

            if (appIntegrityDigest.isNotBlank()) {
                requestBuilder.header("X-BNX-App-Integrity", appIntegrityDigest)
            }

            client.newCall(requestBuilder.build()).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    error("Server error (${response.code}): $raw")
                }
                JSONObject(raw).optString("text", "")
            }
        }
    }
}
