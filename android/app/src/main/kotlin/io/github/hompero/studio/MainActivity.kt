package io.github.hompero.studio

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Dialog
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.util.Base64
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.IOException

/**
 * Hompero Studio for Android: the web app from the APK assets (www/, served at https://appassets.androidplatform.net/,
 * a secure context, no network needed) in a WebView, plus what Android's WebView lacks: Web MIDI (USB, [MidiBridge]),
 * Bluetooth MIDI ([BleConnector]), saving files (Storage Access Framework) and the TONE3000 sign-in window.
 * The page side is www/android-shim.js (android/shim/), loaded before the app's own scripts.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var midi: MidiBridge
    private lateinit var ble: BleConnector
    private lateinit var loader: WebViewAssetLoader
    private val ui = Handler(Looper.getMainLooper())

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingSave: Pair<Int, ByteArray>? = null
    private var popup: Dialog? = null

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG) // chrome://inspect on debug builds
        loader = WebViewAssetLoader.Builder().addPathHandler("/", WwwHandler(this)).build()

        web = WebView(this)
        web.setBackgroundColor(BG)
        configure(web)
        web.webViewClient = MainClient()
        web.webChromeClient = MainChrome()

        midi = MidiBridge(this, ::js)
        ble = BleConnector(this, midi)
        web.addJavascriptInterface(Bridge(), "HomperoAndroid")

        val root = FrameLayout(this)
        root.setBackgroundColor(BG)
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        padForBars(root)
        setContentView(root)

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        if (web.url == null) web.loadUrl(START)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        popup?.dismiss()
        ble.release()
        midi.release()
        web.destroy()
        super.onDestroy()
    }

    private fun configure(v: WebView) {
        v.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
            allowFileAccess = false
            textZoom = 100
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString HomperoStudioAndroid/${BuildConfig.VERSION_NAME}"
        }
    }

    /** Android 15 draws apps under the system bars: keep the page inside them (and above the keyboard). */
    private fun padForBars(v: View) {
        v.setOnApplyWindowInsetsListener { view, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val i = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(i.left, i.top, i.right, i.bottom)
                WindowInsets.CONSUMED
            } else {
                @Suppress("DEPRECATION")
                view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
                @Suppress("DEPRECATION")
                insets.consumeSystemWindowInsets()
            }
        }
    }

    /** Runs a script in the page on the UI thread; the producer may return null (nothing to do any more). */
    fun js(producer: () -> String?) {
        ui.post {
            if (isDestroyed) return@post
            producer()?.let { web.evaluateJavascript(it, null) }
        }
    }

    private fun reply(id: Int, error: String?, valueJson: String = "null") =
        js { "window.__hompero&&__hompero.done($id,${if (error == null) "null" else JSONObject.quote(error)},$valueJson)" }

    fun toast(text: String) = ui.post { Toast.makeText(this, text, Toast.LENGTH_SHORT).show() }

    @Deprecated("Activity back handling (targetSdk 35, no predictive back)")
    override fun onBackPressed() {
        // first let the page close an open dialog or menu
        web.evaluateJavascript("window.__hompero?__hompero.back():false") { r ->
            if (r == "true") return@evaluateJavascript
            if (web.canGoBack()) web.goBack() else @Suppress("DEPRECATION") super.onBackPressed()
        }
    }

    // ------------------------------------------------------------------ page <-> native

    /** window.HomperoAndroid (called from android-shim.js on a background thread). */
    inner class Bridge {
        @JavascriptInterface fun hasMidi(): Boolean = midi.manager != null
        @JavascriptInterface fun ports(): String = midi.portsJson()
        @JavascriptInterface fun open(id: Int, port: String) = midi.openPort(port) { err -> reply(id, err) }
        @JavascriptInterface fun close(id: Int, port: String) = midi.closePort(port) { reply(id, null) }
        @JavascriptInterface fun send(port: String, base64: String) = midi.send(port, base64)
        @JavascriptInterface fun bleConnect(id: Int) {
            ui.post { ble.connect { r -> r.fold({ reply(id, null, it.toString()) }, { reply(id, it.message ?: "Bluetooth connection failed.") }) } }
        }
        @JavascriptInterface fun save(id: Int, name: String, mime: String, base64: String) {
            val bytes = try { Base64.decode(base64, Base64.DEFAULT) } catch (e: IllegalArgumentException) { reply(id, "The file could not be read."); return }
            ui.post { startSave(id, name, mime, bytes) }
        }
        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
    }

    // ------------------------------------------------------------------ files

    private fun startSave(id: Int, name: String, mime: String, bytes: ByteArray) {
        pendingSave?.let { reply(it.first, "Another file is being saved.") }
        pendingSave = id to bytes
        val type = mime.substringBefore(';').trim().ifEmpty {
            MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name)
        try { startActivityForResult(intent, REQ_SAVE) } catch (e: ActivityNotFoundException) {
            pendingSave = null; reply(id, "This Android device has no file picker to save with.")
        }
    }

    @Deprecated("Activity result API of android.app.Activity")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        when (requestCode) {
            REQ_FILE -> {
                val cb = fileCallback ?: return
                fileCallback = null
                val uris = if (resultCode != RESULT_OK || data == null) null else {
                    val clip = data.clipData
                    if (clip != null) Array(clip.itemCount) { clip.getItemAt(it).uri } else data.data?.let { arrayOf(it) }
                }
                cb.onReceiveValue(uris)
            }
            REQ_SAVE -> {
                val (id, bytes) = pendingSave ?: return
                pendingSave = null
                val uri = data?.data
                if (resultCode != RESULT_OK || uri == null) { toast("Not saved."); reply(id, "cancelled"); return }
                Thread {
                    try {
                        contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }
                        toast("Saved."); reply(id, null)
                    } catch (e: Exception) {
                        Log.w(TAG, "save", e); toast("The file could not be saved."); reply(id, "The file could not be saved: ${e.message}")
                    }
                }.start()
            }
            REQ_BT_ENABLE -> ble.onEnableResult()
            else -> @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode == REQ_BT_PERMISSION) ble.onPermissionResult(grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED })
        else super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    }

    // ------------------------------------------------------------------ WebView clients

    private fun isApp(uri: Uri) = uri.scheme == "https" && uri.host == WebViewAssetLoader.DEFAULT_DOMAIN

    private fun openOutside(uri: Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (e: ActivityNotFoundException) { toast("No app can open $uri") }
    }

    private inner class MainClient : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? = loader.shouldInterceptRequest(request.url)
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (isApp(request.url)) return false
            openOutside(request.url) // links to other sites go to the browser
            return true
        }
    }

    private inner class MainChrome : WebChromeClient() {
        override fun onConsoleMessage(m: ConsoleMessage): Boolean {
            Log.println(if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.ERROR else Log.DEBUG, "HomperoPage", "${m.message()} (${m.sourceId()}:${m.lineNumber()})")
            return true
        }

        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback
            // .prst / .nam have no MIME type Android knows: offer every file, the page checks the name
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
            return try { startActivityForResult(intent, REQ_FILE); true } catch (e: ActivityNotFoundException) {
                fileCallback = null; toast("This Android device has no file picker."); false
            }
        }

        /** window.open: links (target=_blank) to other sites go to the browser; the TONE3000 window opens in the app. */
        override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
            val hit = view.hitTestResult
            if (hit.type == WebView.HitTestResult.SRC_ANCHOR_TYPE || hit.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) {
                val url = hit.extra?.let(Uri::parse)
                if (url != null && !isApp(url)) { openOutside(url); return false }
            }
            val child = openPopup()
            (resultMsg.obj as WebView.WebViewTransport).webView = child
            resultMsg.sendToTarget()
            return true
        }
    }

    // ------------------------------------------------------------------ the TONE3000 window

    private fun openPopup(): WebView {
        popup?.dismiss()
        val child = WebView(this)
        child.setBackgroundColor(BG)
        configure(child)
        val dp = { v: Int -> TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt() }
        val title = TextView(this).apply {
            text = "TONE3000"; setTextColor(Color.WHITE); textSize = 16f; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), 0, dp(8), 0)
        }
        val dialog = Dialog(this, R.style.Theme_Hompero_Popup)
        val close = Button(this).apply { text = "Close"; setOnClickListener { dialog.dismiss() } }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; setBackgroundColor(BG); gravity = Gravity.CENTER_VERTICAL
            addView(title, LinearLayout.LayoutParams(0, dp(52), 1f)); addView(close)
        }
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setBackgroundColor(BG)
            addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
            addView(child, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        }
        padForBars(box)
        child.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? = loader.shouldInterceptRequest(request.url)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val s = request.url.scheme
                if (s == "https" || s == "http" || s == "about") return false // sign-in pages stay in this window
                openOutside(request.url)
                return true
            }
            override fun onPageFinished(view: WebView, url: String?) {
                val host = Uri.parse(url ?: "").host.orEmpty()
                title.text = view.title?.takeIf { it.isNotBlank() && !it.startsWith("http") && it != "about:blank" } ?: host.ifEmpty { "TONE3000" }
            }
        }
        child.webChromeClient = object : WebChromeClient() {
            override fun onCloseWindow(window: WebView) { dialog.dismiss() } // window.close() in t3k_callback.html
            override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
                view.hitTestResult.extra?.let(Uri::parse)?.let(::openOutside)
                return false
            }
        }
        dialog.setContentView(box)
        dialog.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        dialog.setOnKeyListener { _, keyCode, event ->
            if (keyCode == android.view.KeyEvent.KEYCODE_BACK && event.action == android.view.KeyEvent.ACTION_UP) {
                if (child.canGoBack()) child.goBack() else dialog.dismiss()
                true
            } else keyCode == android.view.KeyEvent.KEYCODE_BACK
        }
        dialog.setOnDismissListener {
            if (popup === dialog) popup = null
            child.stopLoading()
            ui.postDelayed({ child.destroy() }, 300)
            // the page checks for a stored TONE3000 reply when it gets the focus back (t3k.js); also its timer sees win.closed
            js { "window.dispatchEvent(new Event('focus'))" }
        }
        popup = dialog
        dialog.show()
        return child
    }

    /** www/ from the APK assets; missing files get a real 404 instead of going to the network. */
    private class WwwHandler(private val context: Context) : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse {
            val p = if (path.isEmpty() || path.endsWith("/")) "${path}index.html" else path
            if (p.split('/').any { it == ".." }) return notFound()
            return try {
                val stream = context.assets.open("www/$p")
                val mime = mimeOf(p)
                WebResourceResponse(mime, if (mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("javascript")) "utf-8" else null, stream)
            } catch (e: IOException) { notFound() }
        }

        private fun notFound() = WebResourceResponse("text/plain", "utf-8", 404, "Not Found", mapOf(), ByteArrayInputStream("Not found".toByteArray()))

        companion object {
            fun mimeOf(path: String): String = when (path.substringAfterLast('.', "").lowercase()) {
                "html", "htm" -> "text/html"
                "js", "mjs" -> "text/javascript"
                "css" -> "text/css"
                "json" -> "application/json"
                "svg" -> "image/svg+xml"
                "webp" -> "image/webp"
                "png" -> "image/png"
                "jpg", "jpeg" -> "image/jpeg"
                "woff2" -> "font/woff2"
                "woff" -> "font/woff"
                "ttf" -> "font/ttf"
                "otf" -> "font/otf"
                "wasm" -> "application/wasm"
                "txt", "md" -> "text/plain"
                "wav" -> "audio/wav"
                "zip" -> "application/zip"
                else -> "application/octet-stream"
            }
        }
    }

    companion object {
        const val TAG = "Hompero"
        const val START = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}/index.html"
        const val REQ_FILE = 1
        const val REQ_SAVE = 2
        const val REQ_BT_ENABLE = 3
        const val REQ_BT_PERMISSION = 4
        val BG = Color.rgb(0x14, 0x15, 0x1b)
    }
}
