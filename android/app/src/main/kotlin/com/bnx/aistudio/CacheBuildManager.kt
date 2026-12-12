package com.bnx.aistudio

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
        val outFile = File(apkCacheRoot, "${safeName}_v${version}_${stamp}.apk")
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
