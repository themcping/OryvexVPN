import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// The release key lives outside the repository. Without it, release APKs come out unsigned and are signed afterwards.
val releaseKeystore: String? = System.getenv("ORYVEX_KEYSTORE")?.takeIf { file(it).exists() }

android {
    namespace = "com.muvixo.oryvexvpn"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.muvixo.oryvexvpn"
        // libbox.aar is built for Android 7 and up.
        minSdk = 24
        targetSdk = 35
        versionCode = System.getenv("ORYVEX_VERSION_CODE")?.toIntOrNull() ?: 10008
        versionName = System.getenv("ORYVEX_VERSION")?.takeIf { it.isNotBlank() } ?: "1.0.8"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        if (releaseKeystore != null) {
            create("release") {
                storeFile = file(releaseKeystore)
                storePassword = System.getenv("ORYVEX_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ORYVEX_KEY_ALIAS")?.takeIf { it.isNotBlank() } ?: "oryvex"
                keyPassword = System.getenv("ORYVEX_KEY_PASSWORD")?.takeIf { it.isNotBlank() }
                    ?: System.getenv("ORYVEX_KEYSTORE_PASSWORD")
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
                enableV4Signing = false
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }

    // One APK per processor type: sing-box and Xray are about 30 MB each for each. x86_64 is for the emulator test.
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a", "x86_64")
            // Also one APK for every phone, for people who don't know which kind theirs is.
            isUniversalApk = true
        }
    }

    packaging {
        // Compressed in the APK, so the download is much smaller.
        jniLibs {
            useLegacyPackaging = true
            // libxray.so is the Xray program itself (see scripts/ci/get-xray.sh), already stripped by its builders.
            keepDebugSymbols += "**/libxray.so"
            // Aether and Psiphon, for OryvexVPN Direct / Free WARP (see scripts/ci/get-aether.sh).
            keepDebugSymbols += "**/libaether.so"
            keepDebugSymbols += "**/libpsiphon.so"
            // Native Go cores and Tor/PT binaries (see scripts/ci/get-free.sh).
            for (name in listOf("free", "hello", "tor", "lyrebird", "oryvex_pt", "oryvex_direct", "proton", "fox", "lantern")) {
                keepDebugSymbols += "**/lib$name.so"
            }
        }
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        checkReleaseBuilds = false
    }

    testOptions {
        unitTests {
            // For PageShots, which draws the pages on the build machine (Robolectric).
            isIncludeAndroidResources = true
            all {
                it.systemProperty("roborazzi.test.record", "true")
                System.getenv("ORYVEX_SHOTS")?.let { dir -> it.environment("ORYVEX_SHOTS", dir) }
                for (prop in listOf("robolectric.dependency.repo.url", "robolectric.dependency.repo.id", "robolectric.dependency.dir")) {
                    System.getProperty(prop)?.let { v -> it.systemProperty(prop, v) }
                }
            }
        }
    }

    sourceSets {
        getByName("main") {
            assets.srcDir(layout.buildDirectory.dir("generated/shared-assets"))
            res.srcDir(layout.buildDirectory.dir("generated/shared-res"))
        }
    }

    dependenciesInfo {
        includeInApk = false
    }
}

// Resolve monorepo Assets/ and Mirror/ cleanly relative to settings.gradle.kts (Android/ or root)
val repoRootDir = if (rootProject.file("Assets").isDirectory) rootProject.projectDir else rootProject.file("..")
val sharedAssetsRoot = File(repoRootDir, "Assets")
val sharedMirrorRoot = File(repoRootDir, "Mirror")

val syncSharedAssets by tasks.registering(Sync::class) {
    into(layout.buildDirectory.dir("generated/shared-assets"))
    from(sharedAssetsRoot) {
        include("sni.txt")
        include("flags/**")
    }
    from(File(sharedAssetsRoot, "logos")) {
        into("logos")
        include("tor.svg", "veepn.svg")
    }
    from(File(sharedAssetsRoot, "logos/lantern-android.svg")) {
        into("logos")
        rename { "lantern.svg" }
    }
    from(sharedMirrorRoot) {
        include("tor-bridges.json", "tor-bridges.txt")
    }
}

val syncSharedRes by tasks.registering(Sync::class) {
    into(layout.buildDirectory.dir("generated/shared-res"))
    from(File(sharedAssetsRoot, "logos/onevpn.png")) {
        into("drawable-nodpi")
        rename { "ic_onevpn.png" }
    }
    // Strictly copy ONLY lowercase [a-z0-9_]+ .ttf font files required by aapt2 (never .woff2, licenses/, or uppercase names)
    from(File(sharedAssetsRoot, "fonts")) {
        into("font")
        include("geist_mono_regular.ttf", "geist_regular.ttf", "geist_medium.ttf", "geist_semibold.ttf", "geist_bold.ttf", "vazirmatn_*.ttf")
        exclude("*.woff2", "licenses/**", "Vazirmatn-*")
    }
}

tasks.named("preBuild") {
    dependsOn(syncSharedAssets, syncSharedRes)
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(files("libs/libbox.aar"))
    // appcompat only for the per-app language setting.
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation(platform("androidx.compose:compose-bom:2026.06.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    // Proton's check page has to load through the same way in as its sign-in (WebView proxy override).
    implementation("androidx.webkit:webkit:1.12.1")
    // QR codes: ZXing (Apache-2.0) draws them, and its Android screen reads them with the camera.
    implementation("com.google.zxing:core:3.5.3")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0") { isTransitive = false }
    // Country flags: SVGs (country-flag-icons, MIT) in assets/flags, drawn with AndroidSVG (Apache-2.0).
    implementation("com.caverock:androidsvg-aar:1.4")

    testImplementation("junit:junit:4.13.2")
    // Android's org.json only exists on a device; unit tests run on the build machine.
    testImplementation("org.json:json:20250517")
    testImplementation("org.robolectric:robolectric:4.16.1")
    testImplementation("io.github.takahirom.roborazzi:roborazzi:1.77.0")
    testImplementation("io.github.takahirom.roborazzi:roborazzi-compose:1.77.0")
    testImplementation(platform("androidx.compose:compose-bom:2026.06.01"))
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")

    androidTestImplementation("androidx.test:core:1.6.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}
