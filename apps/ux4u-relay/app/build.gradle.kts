plugins {
    id("com.android.application")
}

// Uses only what Android itself provides, so there are no library dependencies to download or update.
android {
    namespace = "site.ux4u.relay"
    compileSdk = 37

    defaultConfig {
        applicationId = "site.ux4u.relay"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
