package com.bnx.aistudio

import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/**
 * External-storage loader for `tinyllama-1.1b-Q4_K_M.gguf`.
 *
 * CRITICAL: The 668 MB `.gguf` model file is NEVER bundled inside APK `assets/`.
 * This helper auto-detects the model in:
 *   1. /storage/emulated/0/BNX_AI/models/tinyllama-1.1b-Q4_K_M.gguf
 *   2. <app.getExternalFilesDir(null)>/tinyllama-1.1b-Q4_K_M.gguf
 * If missing, the user can pick a `.gguf` file from device storage and copy it
 * directly into the app model folder for the offline JNI engine (`Local-LLM-Model`).
 */
object ExternalModelManager {
    const val DEFAULT_MODEL_FILENAME = "tinyllama-1.1b-Q4_K_M.gguf"
    private const val SHARED_MODEL_DIR = "/storage/emulated/0/BNX_AI/models"

    fun getCandidatePaths(context: Context): List<File> {
        val sharedFile = File(SHARED_MODEL_DIR, DEFAULT_MODEL_FILENAME)
        val appExternalDir = context.getExternalFilesDir(null)
        val appExternalFile = if (appExternalDir != null) {
            File(appExternalDir, DEFAULT_MODEL_FILENAME)
        } else {
            File(context.filesDir, DEFAULT_MODEL_FILENAME)
        }
        return listOf(sharedFile, appExternalFile)
    }

    fun resolveExistingModelFile(context: Context): File? {
        // 1. Check exact default filename in both requested external storage locations
        for (candidate in getCandidatePaths(context)) {
            if (candidate.exists() && candidate.isFile && candidate.length() > 1024L) {
                return candidate
            }
        }
        // 2. Fallback: check any .gguf model placed in those directories
        val dirs = listOfNotNull(
            File(SHARED_MODEL_DIR),
            context.getExternalFilesDir(null),
            context.getExternalFilesDir("models")
        )
        for (dir in dirs) {
            if (dir.exists() && dir.isDirectory) {
                val found = dir.listFiles()?.firstOrNull { f ->
                    f.isFile && f.name.endsWith(".gguf", ignoreCase = true) && f.length() > 1024L
                }
                if (found != null) return found
            }
        }
        return null
    }

    fun hasAllFilesAccess(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            true
        }
    }

    fun buildStatusJson(context: Context): String {
        val existing = resolveExistingModelFile(context)
        val paths = JSONArray().apply {
            for (c in getCandidatePaths(context)) put(c.absolutePath)
        }
        return JSONObject().apply {
            put("found", existing != null)
            put("modelPath", existing?.absolutePath ?: "")
            put("fileName", existing?.name ?: DEFAULT_MODEL_FILENAME)
            put("sizeBytes", existing?.length() ?: 0L)
            put("sizeMb", if (existing != null) Math.round((existing.length() / (1024.0 * 1024.0)) * 10.0) / 10.0 else 0.0)
            put("allFilesAccess", hasAllFilesAccess())
            put("candidatePaths", paths)
            put("bundledInAssets", false)
        }.toString()
    }

    fun copyPickedGgufIntoAppStorage(
        context: Context,
        sourceUri: Uri,
        preferredFileName: String = DEFAULT_MODEL_FILENAME
    ): Result<File> {
        return runCatching {
            val safeName = preferredFileName
                .replace(Regex("[^a-zA-Z0-9._-]"), "_")
                .let { if (it.endsWith(".gguf", ignoreCase = true)) it else DEFAULT_MODEL_FILENAME }

            val targetDir = if (hasAllFilesAccess()) {
                File(SHARED_MODEL_DIR).apply { if (!exists()) mkdirs() }
                    .takeIf { it.exists() && it.canWrite() }
                    ?: (context.getExternalFilesDir(null) ?: context.filesDir)
            } else {
                context.getExternalFilesDir(null) ?: context.filesDir
            }
            if (!targetDir.exists()) targetDir.mkdirs()

            val targetFile = File(targetDir, safeName)
            val tmpFile = File(targetDir, "$safeName.tmp")
            context.contentResolver.openInputStream(sourceUri)?.use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buffer = ByteArray(64 * 1024)
                    var read: Int
                    while (input.read(buffer).also { read = it } != -1) {
                        output.write(buffer, 0, read)
                    }
                    output.flush()
                }
            } ?: throw IllegalStateException("Could not open selected .gguf file stream.")

            if (targetFile.exists()) targetFile.delete()
            if (!tmpFile.renameTo(targetFile)) {
                tmpFile.copyTo(targetFile, overwrite = true)
                tmpFile.delete()
            }
            targetFile
        }
    }
}
