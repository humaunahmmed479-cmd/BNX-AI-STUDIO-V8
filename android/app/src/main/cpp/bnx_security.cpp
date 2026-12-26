#include <jni.h>
#include <algorithm>
#include <cctype>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <unistd.h>
#include <fcntl.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <arpa/inet.h>
#include <sys/select.h>

namespace {

// Pure C++17 FIPS 180-4 SHA-256 (zero external dependencies)
inline uint32_t rotr(uint32_t x, uint32_t n) {
    return (x >> n) | (x << (32 - n));
}

std::string sha256Hex(const uint8_t* data, size_t len) {
    static const uint32_t K[64] = {
        0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
        0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
        0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
        0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
        0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
        0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
        0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
        0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90beffafu, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
    };

    uint32_t h[8] = {
        0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
        0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
    };

    std::vector<uint8_t> msg(data, data + len);
    uint64_t bitLen = static_cast<uint64_t>(len) * 8ULL;
    msg.push_back(0x80u);
    while ((msg.size() % 64) != 56) {
        msg.push_back(0x00u);
    }
    for (int i = 7; i >= 0; --i) {
        msg.push_back(static_cast<uint8_t>((bitLen >> (i * 8)) & 0xFFu));
    }

    uint32_t w[64];
    for (size_t offset = 0; offset < msg.size(); offset += 64) {
        for (int i = 0; i < 16; ++i) {
            size_t j = offset + static_cast<size_t>(i) * 4;
            w[i] = (static_cast<uint32_t>(msg[j]) << 24) |
                   (static_cast<uint32_t>(msg[j + 1]) << 16) |
                   (static_cast<uint32_t>(msg[j + 2]) << 8) |
                   static_cast<uint32_t>(msg[j + 3]);
        }
        for (int i = 16; i < 64; ++i) {
            uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
            uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }

        uint32_t a = h[0], b = h[1], c = h[2], d = h[3];
        uint32_t e = h[4], f = h[5], g = h[6], hh = h[7];

        for (int i = 0; i < 64; ++i) {
            uint32_t S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            uint32_t ch = (e & f) ^ ((~e) & g);
            uint32_t temp1 = hh + S1 + ch + K[i] + w[i];
            uint32_t S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t temp2 = S0 + maj;

            hh = g;
            g = f;
            f = e;
            e = d + temp1;
            d = c;
            c = b;
            b = a;
            a = temp1 + temp2;
        }

        h[0] += a; h[1] += b; h[2] += c; h[3] += d;
        h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }

    static const char kHex[] = "0123456789ABCDEF";
    std::string out;
    out.reserve(64);
    for (int i = 0; i < 8; ++i) {
        for (int shift = 28; shift >= 0; shift -= 4) {
            out.push_back(kHex[(h[i] >> shift) & 0x0Fu]);
        }
    }
    return out;
}

std::string normalizeHex(const std::string& input) {
    std::string out;
    out.reserve(input.size());
    for (unsigned char c : input) {
        if (std::isxdigit(c)) {
            out.push_back(static_cast<char>(std::toupper(c)));
        }
    }
    return out;
}

bool constantTimeEquals(const std::string& a, const std::string& b) {
    if (a.size() != b.size() || a.empty()) return false;
    unsigned char diff = 0;
    for (size_t i = 0; i < a.size(); ++i) {
        diff |= static_cast<unsigned char>(a[i] ^ b[i]);
    }
    return diff == 0;
}

std::string toLowerCopy(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (unsigned char c : s) {
        out.push_back(static_cast<char>(std::tolower(c)));
    }
    return out;
}

bool fileExists(const char* path) {
    return access(path, F_OK) == 0;
}

bool isDebuggerAttachedProc() {
    std::ifstream statusFile("/proc/self/status");
    if (!statusFile.is_open()) return false;
    std::string line;
    while (std::getline(statusFile, line)) {
        if (line.rfind("TracerPid:", 0) == 0) {
            std::istringstream iss(line.substr(10));
            int pid = 0;
            iss >> pid;
            return pid > 0;
        }
    }
    return false;
}

bool hasHookFrameworkInMaps() {
    std::ifstream mapsFile("/proc/self/maps");
    if (!mapsFile.is_open()) return false;
    std::string line;
    static const char* kSignatures[] = {
        "frida",
        "gum-js-loop",
        "xposed",
        "xposedbridge",
        "substrate",
        "libdpt",
        "dptkiller",
        "mt.bin",
        "bin.mt.plus",
        "npmanager",
        "luckypatcher",
        "libgadget"
    };
    while (std::getline(mapsFile, line)) {
        std::string lower = toLowerCopy(line);
        for (const char* sig : kSignatures) {
            if (lower.find(sig) != std::string::npos) {
                return true;
            }
        }
    }
    return false;
}

bool hasRootArtifacts() {
    static const char* kPaths[] = {
        "/system/app/Superuser.apk",
        "/sbin/su",
        "/system/bin/su",
        "/system/xbin/su",
        "/data/local/xbin/su",
        "/data/local/bin/su",
        "/system/sd/xbin/su",
        "/sbin/.magisk",
        "/data/local/tmp/frida-server",
        "/data/local/tmp/re.frida.server"
    };
    for (const char* p : kPaths) {
        if (fileExists(p)) return true;
    }
    return false;
}

bool hasTamperToolArtifacts() {
    static const char* kPaths[] = {
        "/data/data/bin.mt.plus",
        "/data/data/bin.mt.plus.canary",
        "/data/data/com.chelpus.lackypatch",
        "/data/data/com.dimonvideo.luckypatcher",
        "/data/data/com.forpda.lp",
        "/data/local/tmp/mt.bin"
    };
    for (const char* p : kPaths) {
        if (fileExists(p)) return true;
    }
    return false;
}

bool isFridaPortOpen() {
    int sock = socket(AF_INET, SOCK_STREAM, 0);
    if (sock < 0) return false;

    int flags = fcntl(sock, F_GETFL, 0);
    if (flags >= 0) {
        fcntl(sock, F_SETFL, flags | O_NONBLOCK);
    }

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(27042);
    addr.sin_addr.s_addr = inet_addr("127.0.0.1");

    int res = connect(sock, reinterpret_cast<sockaddr*>(&addr), sizeof(addr));
    bool detected = false;
    if (res == 0) {
        detected = true;
    } else {
        fd_set wfds;
        FD_ZERO(&wfds);
        FD_SET(sock, &wfds);
        timeval tv{};
        tv.tv_sec = 0;
        tv.tv_usec = 80000;
        if (select(sock + 1, nullptr, &wfds, nullptr, &tv) > 0) {
            int err = 0;
            socklen_t len = sizeof(err);
            if (getsockopt(sock, SOL_SOCKET, SO_ERROR, &err, &len) == 0 && err == 0) {
                detected = true;
            }
        }
    }
    close(sock);
    return detected;
}

} // namespace

extern "C" JNIEXPORT jint JNICALL
Java_com_bnx_aistudio_BnxSecurityGuard_detectTamperingNative(
    JNIEnv* /* env */,
    jobject /* thiz */
) {
    int flags = 0;
    if (isDebuggerAttachedProc()) flags |= 1;
    if (hasHookFrameworkInMaps()) flags |= 2;
    if (hasRootArtifacts()) flags |= 4;
    if (isFridaPortOpen()) flags |= 8;
    if (hasTamperToolArtifacts()) flags |= 16;
    return static_cast<jint>(flags);
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_bnx_aistudio_BnxSecurityGuard_hardenProcessMemoryNative(
    JNIEnv* /* env */,
    jobject /* thiz */
) {
    // Disallow core dumps and unauthorized ptrace memory inspection in release builds
    return prctl(PR_SET_DUMPABLE, 0, 0, 0, 0) == 0 ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_bnx_aistudio_BnxSecurityGuard_computeSha256HexNative(
    JNIEnv* env,
    jobject /* thiz */,
    jbyteArray data
) {
    if (data == nullptr) return env->NewStringUTF("");
    jsize len = env->GetArrayLength(data);
    if (len <= 0) return env->NewStringUTF("");
    std::vector<uint8_t> buf(static_cast<size_t>(len));
    env->GetByteArrayRegion(data, 0, len, reinterpret_cast<jbyte*>(buf.data()));
    std::string digest = sha256Hex(buf.data(), buf.size());
    return env->NewStringUTF(digest.c_str());
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_bnx_aistudio_BnxSecurityGuard_verifySignatureWhitelistNative(
    JNIEnv* env,
    jobject /* thiz */,
    jbyteArray certBytes,
    jstring allowedCsv
) {
    if (certBytes == nullptr) return JNI_FALSE;
    if (allowedCsv == nullptr) return JNI_TRUE;

    const char* rawCsv = env->GetStringUTFChars(allowedCsv, nullptr);
    if (rawCsv == nullptr) return JNI_TRUE;
    std::string csv(rawCsv);
    env->ReleaseStringUTFChars(allowedCsv, rawCsv);

    // If no whitelist was configured for this build, allow valid signed builds
    std::string cleanedCsv = normalizeHex(csv);
    if (cleanedCsv.empty()) return JNI_TRUE;

    jsize len = env->GetArrayLength(certBytes);
    if (len <= 0) return JNI_FALSE;
    std::vector<uint8_t> buf(static_cast<size_t>(len));
    env->GetByteArrayRegion(certBytes, 0, len, reinterpret_cast<jbyte*>(buf.data()));
    std::string actualDigest = sha256Hex(buf.data(), buf.size());

    std::istringstream iss(csv);
    std::string token;
    while (std::getline(iss, token, ',')) {
        std::string expected = normalizeHex(token);
        if (expected.size() == 64 && constantTimeEquals(actualDigest, expected)) {
            return JNI_TRUE;
        }
    }
    return JNI_FALSE;
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_bnx_aistudio_BnxSecurityGuard_verifyApkReadableIntegrityNative(
    JNIEnv* env,
    jobject /* thiz */,
    jstring apkPath
) {
    if (apkPath == nullptr) return JNI_FALSE;
    const char* rawPath = env->GetStringUTFChars(apkPath, nullptr);
    if (rawPath == nullptr) return JNI_FALSE;
    std::string path(rawPath);
    env->ReleaseStringUTFChars(apkPath, rawPath);

    struct stat st{};
    if (stat(path.c_str(), &st) != 0 || st.st_size < 1024) {
        return JNI_FALSE;
    }

    std::ifstream apkFile(path, std::ios::binary);
    if (!apkFile.is_open()) return JNI_FALSE;
    unsigned char header[4] = {0, 0, 0, 0};
    apkFile.read(reinterpret_cast<char*>(header), 4);
    if (apkFile.gcount() != 4) return JNI_FALSE;

    // Valid APK must begin with standard ZIP local file header PK\x03\x04
    bool validZipMagic = (header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x03 && header[3] == 0x04);
    return validZipMagic ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_bnx_aistudio_BnxSecurityGuard_verifyIntegrityNative(
    JNIEnv* env,
    jobject /* thiz */,
    jstring expectedPkg
) {
    if (expectedPkg == nullptr) return JNI_FALSE;
    const char* rawExpected = env->GetStringUTFChars(expectedPkg, nullptr);
    if (rawExpected == nullptr) return JNI_FALSE;
    std::string expected(rawExpected);
    env->ReleaseStringUTFChars(expectedPkg, rawExpected);

    std::ifstream cmdFile("/proc/self/cmdline");
    if (!cmdFile.is_open()) return JNI_TRUE;
    std::string cmdline;
    std::getline(cmdFile, cmdline, '\0');
    if (cmdline.empty()) return JNI_TRUE;

    bool matches = (cmdline == expected) ||
                   (cmdline == "com.bnx.aistudio") ||
                   (cmdline == "com.bnx.aistudio.debug");
    return matches ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_bnx_aistudio_BnxSecurityGuard_getObfuscatedStudioMarkerNative(
    JNIEnv* env,
    jobject /* thiz */
) {
    static const unsigned char kXorBytes[] = {
        0x17, 0x1B, 0x0D, 0x0A, 0x06, 0x01, 0x00, 0x11, 0x1C, 0x1A,
        0x0A, 0x05, 0x07, 0x1A, 0x0A, 0x03, 0x66, 0x0A, 0x1B, 0x14,
        0x01, 0x1C, 0x03, 0x10
    };
    const unsigned char kKey = 0x55;
    std::string out;
    out.reserve(sizeof(kXorBytes));
    for (unsigned char b : kXorBytes) {
        out.push_back(static_cast<char>(b ^ kKey));
    }
    return env->NewStringUTF(out.c_str());
}
