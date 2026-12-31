import groovy.json.JsonOutput
import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
}

val appVersion = "0.1.10"
/** The address TONE3000 sends the sign-in back to inside the app (must be registered for the key on TONE3000). */
val t3kRedirect = "https://appassets.androidplatform.net/t3k_callback.html"

android {
    namespace = "io.github.hompero.studio"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.hompero.studio"
        minSdk = 26
        targetSdk = 35
        versionCode = 11 // +1 at every release: Android installs an update only over a lower versionCode (update.js notice)
        versionName = appVersion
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
    buildFeatures {
        buildConfig = true
    }
    androidResources {
        // keep the web files exactly as they are (no compression rules needed, but never drop "_" or "." files)
        ignoreAssetsPattern = "!.svn:!.git:!.ds_store:!*.scc:!CVS:!thumbs.db:!picasa.ini:!*~"
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    testImplementation("junit:junit:4.13.2")
}

/**
 * Copies the web app (../../app, without test/) into the APK assets as www/, at build time:
 * index.html gets the Android shim as its first script, t3k_config.json gets the in-app redirect address.
 */
abstract class PrepareWebAssets : DefaultTask() {
    @get:InputDirectory
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val webApp: DirectoryProperty

    @get:InputFile
    @get:PathSensitive(PathSensitivity.NONE)
    abstract val shim: RegularFileProperty

    @get:Input
    abstract val redirectUri: Property<String>

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun run() {
        val src = webApp.get().asFile
        val root = outputDir.get().asFile
        root.deleteRecursively()
        val www = File(root, "www")
        val skip = setOf("test", "node_modules")
        src.walkTopDown()
            .onEnter { d -> d == src || (d.name !in skip || d.parentFile != src) && !d.name.startsWith(".") }
            .filter { it.isFile && !it.name.startsWith(".") }
            .forEach { f -> f.copyTo(File(www, f.relativeTo(src).path), overwrite = true) }

        val index = File(www, "index.html")
        val html = index.readText()
        val head = Regex("<head>", RegexOption.IGNORE_CASE).find(html) ?: throw GradleException("index.html has no <head>")
        index.writeText(html.replaceRange(head.range, "<head>\n<script src=\"android-shim.js\"></script>"))

        shim.get().asFile.copyTo(File(www, "android-shim.js"), overwrite = true)

        val cfgFile = File(src, "t3k_config.json")
        val cfg = LinkedHashMap<String, Any?>()
        if (cfgFile.isFile) {
            @Suppress("UNCHECKED_CAST")
            (JsonSlurper().parse(cfgFile) as? Map<String, Any?>)?.let { cfg.putAll(it) }
        }
        cfg["redirect_uri"] = redirectUri.get()
        File(www, "t3k_config.json").writeText(JsonOutput.prettyPrint(JsonOutput.toJson(cfg)) + "\n")
    }
}

val prepareWebAssets = tasks.register<PrepareWebAssets>("prepareWebAssets") {
    webApp.set(rootProject.layout.projectDirectory.dir("../app"))
    shim.set(rootProject.layout.projectDirectory.file("shim/android-shim.js"))
    redirectUri.set(t3kRedirect)
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(prepareWebAssets, PrepareWebAssets::outputDir)
    }
}

/** gradlew distDebug: builds the debug APK and puts it into android/dist/. */
tasks.register<Copy>("distDebug") {
    dependsOn("assembleDebug")
    from(layout.buildDirectory.file("outputs/apk/debug/app-debug.apk"))
    into(rootProject.layout.projectDirectory.dir("dist"))
    rename { "HomperoStudio-$appVersion-debug.apk" }
}
