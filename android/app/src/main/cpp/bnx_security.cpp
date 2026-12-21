#include <jni.h>
#include <string>
#include <fstream>
#include <sstream>
#include <unistd.h>
#include <fcntl.h>
#include <sys/socket.h>
#include <arpa/inet.h>
#include <sys/select.h>

namespace {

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
    while (std::getline(mapsFile, line)) {
        if (line.find("frida") != std::string::npos ||
            line.find("gum-js-loop") != std::string::npos ||
            line.find("xposed") != std::string::npos ||
            line.find("XposedBridge") != std::string::npos ||
            line.find("substrate") != std::string::npos) {
            return true;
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
    return static_cast<jint>(flags);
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
