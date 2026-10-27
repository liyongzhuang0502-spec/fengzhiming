package com.fengwuzhi.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import java.util.Locale

/**
 * 风物志 · Android 壳
 *
 * 以本地资产（assets/www）全屏加载风物志页面，并注入 window.capsule 桥：
 *  - capsule.speakText(text) / capsule.stopSpeech()：端侧中文语音朗读（TextToSpeech）
 *  - capsule.getLocation()：Promise<Point>，返回端侧 GPS 原始坐标（WGS-84），
 *    页面侧与地图坐标比较前会自行转换，壳不做坐标变换。
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    @SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        tts = TextToSpeech(this) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.CHINESE
                tts?.setSpeechRate(0.92f)   // 稍缓，更有讲述感
                tts?.setPitch(1.05f)
                ttsReady = true
            }
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }

        webView.addJavascriptInterface(CapsuleBridge(), "FengwuzhiNative")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: android.webkit.WebResourceRequest
            ) = assetLoader.shouldInterceptRequest(request.url)

            override fun onPageFinished(view: WebView, url: String?) {
                // 注入 capsule 桥：语音同步直调；定位包装为 Promise（页面契约为 Promise<Point>）
                view.evaluateJavascript(
                    """
                    (function () {
                      if (window.capsule) return;
                      window.capsule = {
                        speakText: function (t) { FengwuzhiNative.speakText(String(t || '')); },
                        stopSpeech: function () { FengwuzhiNative.stopSpeech(); },
                        getLocation: function () {
                          return new Promise(function (resolve, reject) {
                            try {
                              var raw = FengwuzhiNative.getLocationJson();
                              if (!raw) { reject(new Error('端侧定位不可用')); return; }
                              resolve(JSON.parse(raw));
                            } catch (e) { reject(e); }
                          });
                        }
                      };
                    })();
                    """.trimIndent(), null
                )
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String,
                callback: GeolocationPermissions.Callback
            ) {
                ensureLocationPermission()
                callback.invoke(origin, true, false)
            }
        }

        ensureLocationPermission()
        webView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
    }

    private fun ensureLocationPermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
            != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(
                this,
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                ),
                REQ_LOCATION
            )
        }
    }

    private fun bestLastLocation(): Location? {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
            != PackageManager.PERMISSION_GRANTED
        ) return null
        val lm = getSystemService(LOCATION_SERVICE) as LocationManager
        val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
        return providers.mapNotNull { p ->
            try { lm.getLastKnownLocation(p) } catch (_: SecurityException) { null }
        }.maxByOrNull { it.time }
    }

    inner class CapsuleBridge {
        /** 端侧语音朗读；JS 接口在后台线程回调，须切主线程 */
        @JavascriptInterface
        fun speakText(text: String) {
            runOnUiThread {
                if (ttsReady && text.isNotBlank()) {
                    tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "fengwuzhi")
                }
            }
        }

        @JavascriptInterface
        fun stopSpeech() {
            runOnUiThread { tts?.stop() }
        }

        /**
         * 返回端侧最近一次定位的 JSON 字符串（WGS-84 原始坐标）。
         * 无权限或暂无定位时返回空串，由页面降级处理。
         */
        @JavascriptInterface
        fun getLocationJson(): String {
            val loc = bestLastLocation() ?: return ""
            return """{"latitude":${loc.latitude},"longitude":${loc.longitude}}"""
        }
    }

    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onDestroy() {
        tts?.stop(); tts?.shutdown()
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val REQ_LOCATION = 1001
    }
}
