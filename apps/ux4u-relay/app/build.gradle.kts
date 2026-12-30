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
        versionCode = 5
        versionName = "1.4"
    }

    buildFeatures { buildConfig = true }

    // Same app, two versions. Texts go out by themselves in both. For WhatsApp, "tap" asks a person to
    // press Send and "auto" does it with an accessibility service. The dashboard offers "tap", because
    // Play Protect blocks downloaded apps that have such a service.
    flavorDimensions += "sends"
    productFlavors {
        create("tap") {
            dimension = "sends"
            // The dashboard reads this ending to know that a person presses Send in WhatsApp.
            versionNameSuffix = "-tap"
        }
        create("auto") { dimension = "sends" }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Signed with this computer's own Android key. A phone only accepts an update signed with the same key.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
