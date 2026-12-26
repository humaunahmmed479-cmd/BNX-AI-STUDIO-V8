plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.bnx.aistudio"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.bnx.aistudio"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        val defaultPublicBackendUrl = "https://ais-pre-lnkzai73uidx5ysno3o7tb-763345106250.asia-northeast1.run.app"
        val rawConfiguredUrl = ((project.findProperty("bnxBackendUrl") as String?) ?: System.getenv("BNX_BACKEND_URL") ?: "").trim()
        val configuredUrl = (if (rawConfiguredUrl.isNotBlank()) rawConfiguredUrl else defaultPublicBackendUrl).trimEnd('/').replace("\"", "")
        val sslPinHost = ((project.findProperty("bnxSslPinHost") as String?) ?: System.getenv("BNX_SSL_PIN_HOST") ?: "").replace("\"", "")
        val sslPinSha = ((project.findProperty("bnxSslPinSha256") as String?) ?: System.getenv("BNX_SSL_PIN_SHA256") ?: "").replace("\"", "")
        val authorizedCertSha = ((project.findProperty("bnxAuthorizedCertSha256") as String?) ?: System.getenv("BNX_AUTHORIZED_CERT_SHA256") ?: "").replace("\"", "")
        buildConfigField("String", "BNX_BACKEND_URL", "\"$configuredUrl\"")
        buildConfigField("String", "BNX_SSL_PIN_HOST", "\"$sslPinHost\"")
        buildConfigField("String", "BNX_SSL_PIN_SHA256", "\"$sslPinSha\"")
        buildConfigField("String", "BNX_AUTHORIZED_CERT_SHA256", "\"$authorizedCertSha\"")
        vectorDrawables { useSupportLibrary = true }
        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a")
        }
        externalNativeBuild {
            cmake {
                cppFlags += "-std=c++17"
            }
        }
    }

    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("BNX_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("BNX_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("BNX_KEY_ALIAS") ?: ""
                keyPassword = System.getenv("BNX_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            val ksPath = System.getenv("BNX_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.documentfile:documentfile:1.0.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
