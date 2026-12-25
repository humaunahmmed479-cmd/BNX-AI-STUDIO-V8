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
            reasons.add("Dynamic instrumentation framework detected.")
        }

        val rooted = ((nativeFlags and 4) != 0) || checkRootPathsAndTags()
        if (rooted) {
            reasons.add("Root / su privilege environment detected.")
        }

        val vpnActive = detectActiveVpn(context)
        val certHash = getSigningCertificateSha256(context)
        if (certHash.isBlank()) {
            reasons.add("Missing APK signing certificate.")
        }

        val safe = packageValid && !fridaOrXposed && !(debuggerAttached && !BuildConfig.DEBUG)
        return SecurityAuditReport(
            isSafe = safe,
            nativeFlags = nativeFlags,
            isDebuggerAttached = debuggerAttached,
            isRooted = rooted,
            isFridaOrXposedDetected = fridaOrXposed,
            isVpnActive = vpnActive,
            signingCertSha256 = certHash,
            studioNativeMarker = marker,
            reasons = reasons
        )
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
                cls.contains("xposed") || cls.contains("frida") || cls.contains("substrate")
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

    @Suppress("DEPRECATION")
    fun getSigningCertificateSha256(context: Context): String {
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
            val first = signatures?.firstOrNull() ?: return ""
            val digest = MessageDigest.getInstance("SHA-256").digest(first.toByteArray())
            digest.joinToString(":") { "%02X".format(it) }
        } catch (_: Exception) {
            ""
        }
    }
}
