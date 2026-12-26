package com.bnx.aistudio

import android.content.Context
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Debug
import java.io.File
import java.security.MessageDigest

data class SecurityAuditReport(
    val isSafe: Boolean,
    val nativeFlags: Int,
    val isDebuggerAttached: Boolean,
    val isRooted: Boolean,
    val isFridaOrXposedDetected: Boolean,
    val isTamperToolDetected: Boolean,
    val isSignatureWhitelisted: Boolean,
    val isApkIntegrityValid: Boolean,
    val isVpnActive: Boolean,
    val signingCertSha256: String,
    val studioNativeMarker: String,
    val reasons: List<String>
)

object BnxSecurityGuard {
    private var nativeLoaded = false

    init {
        nativeLoaded = try {
            System.loadLibrary("bnx_security")
            true
        } catch (_: UnsatisfiedLinkError) {
            false
        }
    }

    external fun detectTamperingNative(): Int
    external fun hardenProcessMemoryNative(): Boolean
    external fun computeSha256HexNative(data: ByteArray): String
    external fun verifySignatureWhitelistNative(certBytes: ByteArray, allowedCsv: String): Boolean
    external fun verifyApkReadableIntegrityNative(apkPath: String): Boolean
    external fun verifyIntegrityNative(expectedPackage: String): Boolean
    external fun getObfuscatedStudioMarkerNative(): String

    private const val GUARD_XOR_KEY = 0x5A

    private fun decodeToken(encoded: IntArray): String {
        return String(CharArray(encoded.size) { i -> (encoded[i] xor GUARD_XOR_KEY).toChar() })
    }

    // XOR-obfuscated "com.bnx.aistudio", "com.bnx.aistudio.debug", "BNX_STUDIO"
    private val RELEASE_PKG_BYTES = intArrayOf(
        0x39, 0x35, 0x37, 0x74, 0x38, 0x34, 0x22, 0x74, 0x3b, 0x33, 0x29, 0x2e, 0x2f, 0x3e, 0x33, 0x35
    )
    private val DEBUG_PKG_BYTES = intArrayOf(
        0x39, 0x35, 0x37, 0x74, 0x38, 0x34, 0x22, 0x74, 0x3b, 0x33, 0x29, 0x2e, 0x2f, 0x3e, 0x33, 0x35,
        0x74, 0x3e, 0x3f, 0x38, 0x2f, 0x3d
    )
    private val MARKER_BYTES = intArrayOf(
        0x18, 0x14, 0x02, 0x05, 0x09, 0x0e, 0x0f, 0x1e, 0x13, 0x15
    )

    private val TAMPER_PACKAGES = listOf(
        "bin.mt.plus",
        "bin.mt.plus.canary",
        "com.chelpus.lackypatch",
        "com.dimonvideo.luckypatcher",
        "com.forpda.lp",
        "com.gmail.heagoo.apkeditor.pro",
        "com.gmail.heagoo.apkeditor"
    )

    fun hardenProcessMemory(): Boolean {
        if (!nativeLoaded || BuildConfig.DEBUG) return false
        return runCatching { hardenProcessMemoryNative() }.getOrDefault(false)
    }

    fun runRaspAudit(context: Context): SecurityAuditReport {
        val reasons = mutableListOf<String>()

        val nativeFlags = if (nativeLoaded) {
            runCatching { detectTamperingNative() }.getOrDefault(0)
        } else {
            0
        }

        val packageValid = if (nativeLoaded) {
            runCatching { verifyIntegrityNative(context.packageName) }.getOrDefault(true)
        } else {
            val expectedRelease = decodeToken(RELEASE_PKG_BYTES)
            val expectedDebug = decodeToken(DEBUG_PKG_BYTES)
            context.packageName == expectedRelease || context.packageName == expectedDebug
        }
        if (!packageValid) {
            reasons.add("Package identity mismatch detected.")
        }

        val marker = if (nativeLoaded) {
            runCatching { getObfuscatedStudioMarkerNative() }.getOrDefault(decodeToken(MARKER_BYTES))
        } else {
            decodeToken(MARKER_BYTES)
        }

        val debuggerAttached = Debug.isDebuggerConnected() ||
            Debug.waitingForDebugger() ||
            ((nativeFlags and 1) != 0)
        if (debuggerAttached && !BuildConfig.DEBUG) {
            reasons.add("Active debugger attached in release build.")
        }

        val fridaOrXposed = ((nativeFlags and 2) != 0) ||
            ((nativeFlags and 8) != 0) ||
            detectXposedStackTrace()
        if (fridaOrXposed) {
            reasons.add("Dynamic instrumentation or tampering hook detected.")
        }

        val tamperToolDetected = ((nativeFlags and 16) != 0) || detectTamperPackages(context)
        if (tamperToolDetected && !BuildConfig.DEBUG) {
            reasons.add("Unauthorized APK modification tool detected.")
        }

        val rooted = ((nativeFlags and 4) != 0) || checkRootPathsAndTags()
        if (rooted) {
            reasons.add("Root / su privilege environment detected.")
        }

        val apkPath = runCatching { context.applicationInfo.sourceDir }.getOrDefault("")
        val apkIntegrityValid = if (nativeLoaded && apkPath.isNotBlank()) {
            runCatching { verifyApkReadableIntegrityNative(apkPath) }.getOrDefault(true)
        } else {
            apkPath.isBlank() || File(apkPath).let { it.exists() && it.length() > 1024L }
        }
        if (!apkIntegrityValid && !BuildConfig.DEBUG) {
            reasons.add("APK container integrity verification failed.")
        }

        val rawCertBytes = getSigningCertificateBytes(context)
        val certHash = if (rawCertBytes != null && rawCertBytes.isNotEmpty()) {
            val nativeHex = if (nativeLoaded) {
                runCatching { computeSha256HexNative(rawCertBytes) }.getOrDefault("")
            } else {
                ""
            }
            if (nativeHex.length == 64) {
                nativeHex.chunked(2).joinToString(":")
            } else {
                formatDigestColonHex(rawCertBytes)
            }
        } else {
            ""
        }

        if (certHash.isBlank() && !BuildConfig.DEBUG) {
            reasons.add("Missing APK signing certificate.")
        }

        val whitelistCsv = BuildConfig.BNX_AUTHORIZED_CERT_SHA256.trim()
        val signatureWhitelisted = when {
            BuildConfig.DEBUG || whitelistCsv.isEmpty() -> true
            rawCertBytes == null || rawCertBytes.isEmpty() -> false
            nativeLoaded -> runCatching {
                verifySignatureWhitelistNative(rawCertBytes, whitelistCsv)
            }.getOrDefault(false)
            else -> {
                val normalizedActual = certHash.replace(":", "").uppercase()
                whitelistCsv.split(",").any { entry ->
                    val normalizedExpected = entry.replace(Regex("[^A-Fa-f0-9]"), "").uppercase()
                    normalizedExpected.length == 64 && constantTimeEquals(normalizedActual, normalizedExpected)
                }
            }
        }
        if (!signatureWhitelisted && !BuildConfig.DEBUG) {
            reasons.add("APK signature does not match the authorized release certificate.")
        }

        val vpnActive = detectActiveVpn(context)

        val safe = packageValid &&
            !fridaOrXposed &&
            !(debuggerAttached && !BuildConfig.DEBUG) &&
            !(tamperToolDetected && !BuildConfig.DEBUG) &&
            (apkIntegrityValid || BuildConfig.DEBUG) &&
            (signatureWhitelisted || BuildConfig.DEBUG)

        return SecurityAuditReport(
            isSafe = safe,
            nativeFlags = nativeFlags,
            isDebuggerAttached = debuggerAttached,
            isRooted = rooted,
            isFridaOrXposedDetected = fridaOrXposed,
            isTamperToolDetected = tamperToolDetected,
            isSignatureWhitelisted = signatureWhitelisted,
            isApkIntegrityValid = apkIntegrityValid,
            isVpnActive = vpnActive,
            signingCertSha256 = certHash,
            studioNativeMarker = marker,
            reasons = reasons
        )
    }

    private fun constantTimeEquals(a: String, b: String): Boolean {
        if (a.length != b.length || a.isEmpty()) return false
        var diff = 0
        for (i in a.indices) {
            diff = diff or (a[i].code xor b[i].code)
        }
        return diff == 0
    }

    private fun detectTamperPackages(context: Context): Boolean {
        val pm = context.packageManager
        return TAMPER_PACKAGES.any { pkg ->
            runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    pm.getPackageInfo(pkg, 0)
                }
                true
            }.getOrDefault(false)
        }
    }

    private fun checkRootPathsAndTags(): Boolean {
        val tags = Build.TAGS
        if (tags != null && tags.contains("test-keys")) return true
        val suPaths = listOf(
            "/system/app/Superuser.apk",
            "/sbin/su",
            "/system/bin/su",
            "/system/xbin/su",
            "/data/local/xbin/su",
            "/data/local/bin/su",
            "/system/sd/xbin/su",
            "/system/bin/failsafe/su",
            "/data/local/su"
        )
        return suPaths.any { File(it).exists() }
    }

    private fun detectXposedStackTrace(): Boolean {
        return try {
            throw Exception("RASP_STACK_CHECK")
        } catch (e: Exception) {
            e.stackTrace.any { frame ->
                val cls = frame.className.lowercase()
                cls.contains("xposed") ||
                    cls.contains("frida") ||
                    cls.contains("substrate") ||
                    cls.contains("dptkiller") ||
                    cls.contains("npmanager")
            }
        }
    }

    private fun detectActiveVpn(context: Context): Boolean {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
            val activeNet = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(activeNet) ?: return false
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
        } catch (_: Exception) {
            false
        }
    }

    private fun formatDigestColonHex(rawBytes: ByteArray): String {
        return runCatching {
            val digest = MessageDigest.getInstance("SHA-256").digest(rawBytes)
            digest.joinToString(":") { "%02X".format(it) }
        }.getOrDefault("")
    }

    @Suppress("DEPRECATION")
    private fun getSigningCertificateBytes(context: Context): ByteArray? {
        return try {
            val pm = context.packageManager
            val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val pkgInfo = pm.getPackageInfo(
                    context.packageName,
                    PackageManager.GET_SIGNING_CERTIFICATES
                )
                val signingInfo = pkgInfo.signingInfo
                if (signingInfo == null) emptyArray()
                else if (signingInfo.hasMultipleSigners()) signingInfo.apkContentsSigners
                else signingInfo.signingCertificateHistory
            } else {
                pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES).signatures
            }
            signatures?.firstOrNull()?.toByteArray()
        } catch (_: Exception) {
            null
        }
    }

    fun getSigningCertificateSha256(context: Context): String {
        val raw = getSigningCertificateBytes(context) ?: return ""
        return formatDigestColonHex(raw)
    }
}
