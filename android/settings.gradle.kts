pluginManagement {
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2")
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        // O espelho do Maven Central no Google Cloud: o repo1 limita acessos vindos da nuvem
        maven("https://maven-central.storage-download.googleapis.com/maven2")
        mavenCentral()
        maven("https://jitpack.io")
    }
}

rootProject.name = "broadcaster"
include(":app")
