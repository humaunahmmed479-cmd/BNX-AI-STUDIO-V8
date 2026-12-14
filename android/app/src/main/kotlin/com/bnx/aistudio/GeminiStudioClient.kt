package com.bnx.aistudio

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
        thinkingLevel: String = "XHIGH"
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val base = backendBaseUrl.trimEnd('/')
            if (base.isBlank()) {
                error("Settings > BNX Studio Backend Endpoint-এ সার্ভার লিংক দিন।")
            }
            val payload = JSONObject().apply {
                put("prompt", prompt)
                put("model", model)
                put("thinkingLevel", thinkingLevel)
                put("history", JSONArray())
            }
            val request = Request.Builder()
                .url("$base/api/chat/generate")
                .post(payload.toString().toRequestBody("application/json".toMediaType()))
                .build()

            client.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    error("Server error (${response.code}): $raw")
                }
                JSONObject(raw).optString("text", "")
            }
        }
    }
}
