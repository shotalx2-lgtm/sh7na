plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.sh7na.pay"
    compileSdk = 35

    signingConfigs {
        create("sh7naField") {
            storeFile = file("$projectDir/sh7na-pay-debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    defaultConfig {
        // Fresh package id avoids conflicts with any earlier sideloaded package.
        applicationId = "com.sh7na.pay.mobile"
        minSdk = 23
        targetSdk = 33
        versionCode = 2
        versionName = "1.0.1"
        buildConfigField("String", "API_BASE_URL", "\"https://sh7na.vercel.app\"")
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("sh7naField")
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    testImplementation("junit:junit:4.13.2")
}
