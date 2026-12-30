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
        versionCode = 4
        versionName = "1.3"
    }

    buildFeatures { buildConfig = true }

    // Same app, two versions. The dashboard offers "texts": Play Protect blocks downloaded apps that
    // have an accessibility service, and only WhatsApp needs one.
    flavorDimensions += "sends"
    productFlavors {
        create("texts") {
            dimension = "sends"
            // The dashboard reads this ending to know the phone cannot send WhatsApp.
            versionNameSuffix = "-texts"
        }
        create("whatsapp") { dimension = "sends" }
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
