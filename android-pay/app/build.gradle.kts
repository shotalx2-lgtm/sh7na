plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.sh7na.pay"
    compileSdk = 35

    defaultConfig {
        // Use a fresh package id so a failed/older sideloaded build cannot block this install.
        applicationId = "com.sh7na.pay.mobile"
        minSdk = 23
        // Match the Infinix HOT 30's Android 13 API level for the first field rollout.
        targetSdk = 33
        versionCode = 2
        versionName = "1.0.1"
        buildConfigField("String", "API_BASE_URL", "\"https://sh7na.vercel.app\"")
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
