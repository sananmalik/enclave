import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// android/key.properties: storeFile, storePassword, keyAlias, keyPassword. It is only on the computers of the people who sign releases, never on GitHub.
val signing = Properties().apply { rootProject.file("key.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "app.enclaveweb.enclave"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "app.enclaveweb.enclave"
        minSdk = 26 // Android 8: calls need its sound and notification parts
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode // both come from version: in pubspec.yaml
        versionName = flutter.versionName
        manifestPlaceholders["label"] = "Enclave"
        manifestPlaceholders["cleartext"] = "false" // only https
        // libsodium only for the phones this build is for: flutter build apk --target-platform android-arm64
        val abis = mapOf("android-arm" to "armeabi-v7a", "android-arm64" to "arm64-v8a", "android-x64" to "x86_64")
        val wanted = (project.findProperty("target-platform") as String?)?.split(',')?.mapNotNull { abis[it] } ?: abis.values
        externalNativeBuild { cmake { abiFilters += wanted } }
        // The call library brings its code for every kind of phone. Leave out the ones this build is not for.
        packaging { jniLibs { excludes += (abis.values - wanted.toSet()).map { "lib/$it/**" } } }
    }

    // libsodium, see the file itself.
    externalNativeBuild { cmake { path = file("src/main/cpp/CMakeLists.txt") } }

    signingConfigs {
        if (signing.isNotEmpty()) create("release") {
            storeFile = rootProject.file(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("storePassword")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            // Without the real key a release build is signed with the test key: good for trying on your own phone, not for sharing.
            signingConfig = signingConfigs.getByName(if (signing.isNotEmpty()) "release" else "debug")
        }
        // A test build is an app of its own, next to the real one: it can never touch somebody's real chats.
        configureEach {
            if (name != "release") {
                applicationIdSuffix = ".test"
                manifestPlaceholders["label"] = "Enclave test"
                manifestPlaceholders["cleartext"] = "true" // a test server on your own computer
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

dependencies {
    // Makes videos small enough to send. The same version as video_player uses.
    val media3 = "1.9.2"
    implementation("androidx.media3:media3-transformer:$media3")
    implementation("androidx.media3:media3-effect:$media3")
    implementation("androidx.media3:media3-common:$media3")
}

flutter {
    source = "../.."
}
