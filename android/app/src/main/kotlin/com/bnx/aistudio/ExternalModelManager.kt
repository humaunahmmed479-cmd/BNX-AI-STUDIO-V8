package com.bnx.aistudio

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/**
 * External-storage loader and live device safety monitor for offline `.gguf` models.
 *
 * CRITICAL: Large `.gguf` model files are NEVER bundled inside APK `assets/`.
 * This helper auto-detects the model in:
 *   1. /storage/emulated/0/BNX_AI/models/tinyllama-1.1b-Q4_K_M.gguf
 *   2. <app.getExternalFilesDir(null)>/tinyllama-1.1b-Q4_K_M.gguf
 * It also enforces RAM/CPU/thermal safety thresholds for low-end devices and
 * frees temporary memory caches cleanly when Offline Mode exits.
 */
object ExternalModelManager {
    const val DEFAULT_MODEL_FILENAME = "tinyllama-1.1b-Q4_K_M.gguf"
    private const val SHARED_MODEL_DIR = "/storage/emulated/0/BNX_AI/models"
    private const val MIN_TOTAL_RAM_MB_FOR_LARGE_MODEL = 2200L
    private const val SAFE_AVAILABLE_RAM_RATIO = 0.60

    @Volatile
    var isModelLoaded: Boolean = false
        private set

    @Volatile
    var loadedModelPath: String = ""
        private set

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
        for (candidate in getCandidatePaths(context)) {
            if (candidate.exists() && candidate.isFile && candidate.length() > 1024L) {
                return candidate
            }
        }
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

    private fun readBatteryTempC(context: Context): Double {
        return try {
            val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val tenths = intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0
            if (tenths > 0) Math.round(tenths / 10.0 * 10.0) / 10.0 else 0.0
        } catch (_: Exception) {
            0.0
        }
    }

    private fun readThermalStatus(context: Context): Pair<String, Double> {
        val tempC = readBatteryTempC(context)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
                val code = pm?.currentThermalStatus ?: PowerManager.THERMAL_STATUS_NONE
                val status = when {
                    code >= PowerManager.THERMAL_STATUS_SEVERE -> "Hot"
                    code >= PowerManager.THERMAL_STATUS_LIGHT -> "Warm"
                    else -> if (tempC >= 43.0) "Hot" else if (tempC >= 38.0) "Warm" else "Normal"
                }
                return status to tempC
            } catch (_: Exception) {
                // Fall back to battery temperature
            }
        }
        val status = when {
            tempC >= 43.0 -> "Hot"
            tempC >= 38.0 -> "Warm"
            else -> "Normal"
        }
        return status to tempC
    }

    fun evaluateModelSafety(context: Context, modelSizeBytes: Long): JSONObject {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        am?.getMemoryInfo(memInfo)

        val totalMb = (memInfo.totalMem / (1024L * 1024L)).coerceAtLeast(1L)
        val availMb = (memInfo.availMem / (1024L * 1024L)).coerceAtLeast(0L)
        val usedMb = (totalMb - availMb).coerceAtLeast(0L)
        val ramPercent = ((usedMb.toDouble() / totalMb.toDouble()) * 100.0).toInt().coerceIn(0, 100)
        val cpuCores = Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
        val modelMb = Math.round((modelSizeBytes / (1024.0 * 1024.0)) * 10.0) / 10.0
        val (thermalStatus, thermalTempC) = readThermalStatus(context)

        val maxSafeModelMb = (availMb * SAFE_AVAILABLE_RAM_RATIO).coerceAtLeast(128.0)
        var safeToLoad = true
        var warning = ""

        if (memInfo.lowMemory) {
            safeToLoad = false
            warning = "Device RAM is critically low right now. Close background apps before loading a local model."
        } else if (modelMb >= 400.0 && totalMb < MIN_TOTAL_RAM_MB_FOR_LARGE_MODEL) {
            safeToLoad = false
            warning = "This device has ${totalMb} MB total RAM, which is below the safe minimum (${MIN_TOTAL_RAM_MB_FOR_LARGE_MODEL} MB) for a ${modelMb} MB model."
        } else if (modelSizeBytes > 0L && modelMb > maxSafeModelMb) {
            safeToLoad = false
            warning = "Model (${modelMb} MB) exceeds 60% of free RAM (${availMb} MB available). Use a smaller quantized model or free RAM first."
        } else if (thermalStatus == "Hot") {
            safeToLoad = false
            warning = "Device thermal status is Hot${if (thermalTempC > 0) " (${thermalTempC}°C)" else ""}. Let your phone cool down before loading Offline Mode."
        } else if (cpuCores <= 2 && modelMb >= 500.0) {
            warning = "Low CPU core count ($cpuCores cores) detected — offline responses may run slowly."
        } else if (thermalStatus == "Warm") {
            warning = "Device is warm${if (thermalTempC > 0) " (${thermalTempC}°C)" else ""} — keep sessions short to avoid throttling."
        }

        return JSONObject().apply {
            put("safeToLoad", safeToLoad)
            put("safetyWarning", warning)
            put("ramTotalMb", totalMb)
            put("ramAvailMb", availMb)
            put("ramUsedMb", usedMb)
            put("ramPercent", ramPercent)
            put("lowMemory", memInfo.lowMemory)
            put("cpuCores", cpuCores)
            put("thermalStatus", thermalStatus)
            put("thermalTempC", thermalTempC)
            put("modelSizeMb", modelMb)
        }
    }

    fun getDeviceTelemetryJson(context: Context): String {
        val existing = resolveExistingModelFile(context)
        val sizeBytes = existing?.length() ?: 0L
        val safety = evaluateModelSafety(context, sizeBytes)
        return safety.apply {
            put("modelFound", existing != null)
            put("modelFileName", existing?.name ?: DEFAULT_MODEL_FILENAME)
            put("modelPath", existing?.absolutePath ?: "")
            put("modelLoaded", isModelLoaded)
            put("loadedModelPath", loadedModelPath)
            put("timestamp", System.currentTimeMillis())
        }.toString()
    }

    fun setModelLoadedState(context: Context, loaded: Boolean): String {
        if (!loaded) {
            return unloadModelAndFreeRam(context)
        }
        val existing = resolveExistingModelFile(context)
        val safety = evaluateModelSafety(context, existing?.length() ?: 0L)
        if (!safety.optBoolean("safeToLoad", true)) {
            isModelLoaded = false
            loadedModelPath = ""
            return safety.apply {
                put("ok", false)
                put("modelLoaded", false)
            }.toString()
        }
        isModelLoaded = existing != null
        loadedModelPath = existing?.absolutePath ?: ""
        return safety.apply {
            put("ok", true)
            put("modelLoaded", isModelLoaded)
            put("modelPath", loadedModelPath)
        }.toString()
    }

    fun unloadModelAndFreeRam(context: Context): String {
        isModelLoaded = false
        loadedModelPath = ""
        var clearedFiles = 0
        try {
            val cache = context.cacheDir
            cache?.listFiles()?.forEach { file ->
                if (
                    file.isFile && (
                        file.name.endsWith(".tmp", ignoreCase = true) ||
                            file.name.endsWith(".gguf.cache", ignoreCase = true) ||
                            file.name.startsWith("bnx_llm_", ignoreCase = true)
                        )
                ) {
                    if (file.delete()) clearedFiles++
                }
            }
        } catch (_: Exception) {
            // Safe best-effort cleanup
        }
        try {
            System.gc()
            Runtime.getRuntime().gc()
        } catch (_: Exception) {
            // ignore
        }
        val telemetry = JSONObject(getDeviceTelemetryJson(context))
        return telemetry.apply {
            put("ok", true)
            put("clearedTempFiles", clearedFiles)
            put("modelLoaded", false)
        }.toString()
    }

    fun buildStatusJson(context: Context): String {
        val existing = resolveExistingModelFile(context)
        val sizeBytes = existing?.length() ?: 0L
        val safety = evaluateModelSafety(context, sizeBytes)
        val paths = JSONArray().apply {
            for (c in getCandidatePaths(context)) put(c.absolutePath)
        }
        return safety.apply {
            put("found", existing != null)
            put("modelPath", existing?.absolutePath ?: "")
            put("fileName", existing?.name ?: DEFAULT_MODEL_FILENAME)
            put("sizeBytes", sizeBytes)
            put("modelLoaded", isModelLoaded)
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
