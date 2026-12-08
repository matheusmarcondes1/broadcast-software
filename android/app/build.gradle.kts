import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

/* A assinatura vem do ambiente (a CI põe o keystore dos segredos do
   repositório). Sem ela, o release sai com a chave de depuração. */
val keystorePath: String? = System.getenv("BROADCASTER_KEYSTORE")
val buildNumber = (System.getenv("BUILD_NUMBER") ?: "1").toInt()

android {
    namespace = "dev.neurodynamics.broadcaster"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.neurodynamics.broadcaster"
        minSdk = 29
        targetSdk = 35
        versionCode = buildNumber
        versionName = "0.1.$buildNumber"
        ndk { abiFilters += listOf("arm64-v8a") }
    }

    signingConfigs {
        if (keystorePath != null && file(keystorePath).exists()) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("BROADCASTER_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("BROADCASTER_KEY_ALIAS") ?: "broadcaster"
                keyPassword = System.getenv("BROADCASTER_KEY_PASSWORD") ?: System.getenv("BROADCASTER_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += setOf(
                "META-INF/INDEX.LIST", "META-INF/DEPENDENCIES", "META-INF/io.netty.versions.properties",
                "META-INF/*.kotlin_module", "META-INF/versions/9/previous-compilation-data.bin",
            )
        }
    }

    androidResources {
        noCompress += listOf("tflite", "mp4")
    }

    // A interface web (controle e estúdio) vem do build do web/ (npm run build).
    sourceSets["main"].assets.srcDir(rootProject.file("../web/dist"))

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
        freeCompilerArgs.add("-opt-in=kotlinx.serialization.ExperimentalSerializationApi")
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.12.00")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.core:core-ktx:1.17.0")

    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")

    // Servidor do controle remoto (HTTP + WebSocket)
    implementation("io.ktor:ktor-server-core:3.5.2")
    implementation("io.ktor:ktor-server-cio:3.5.2")
    implementation("io.ktor:ktor-server-websockets:3.5.2")
    implementation("io.ktor:ktor-server-partial-content:3.5.2")

    // Protocolos de transmissão: RTMP (YouTube) e servidor RTSP (OBS)
    implementation("com.github.pedroSG94.RootEncoder:rtmp:2.7.2")
    implementation("com.github.pedroSG94:RTSP-Server:1.4.1")

    // QR do endereço do controle
    implementation("com.google.zxing:core:3.5.3")
    // o seguimento de pessoa: detector no próprio celular (EfficientDet-Lite0)
    implementation("com.google.mediapipe:tasks-vision:0.10.26")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
}
