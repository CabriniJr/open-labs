package dev.srejourney;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * A tela do jogo: o WebView esperando o motor responder. No tablet (tela de
 * 600 dp ou mais) é a interface do PC, deitada; no celular, a ?celular em pé.
 */
public class Jogo extends Activity {
    WebView web;
    final Handler h = new Handler(Looper.getMainLooper());

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setRequestedOrientation(tablet() ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                                         : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().setStatusBarColor(Color.rgb(18, 26, 20));
        getWindow().setNavigationBarColor(Color.rgb(22, 29, 24));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 15, 12));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.loadData("<body style='background:#0b0f0c;color:#5dff8b;font:18px monospace;padding:40px'>ligando o motor…<br><small style='color:#7c9483'>na primeira vez o Ubuntu é aberto (uns segundos)</small></body>", "text/html; charset=utf-8", null);
        setContentView(web);
        startForegroundService(new Intent(this, Motor.class));
        esperar();
    }

    void esperar() {
        new Thread(() -> {
            for (int i = 0; i < 600; i++) {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL("http://127.0.0.1:" + Motor.PORTA + "/api/levels").openConnection();
                    c.setConnectTimeout(500);
                    if (c.getResponseCode() == 200) {
                        h.post(() -> web.loadUrl("http://127.0.0.1:" + Motor.PORTA + (tablet() ? "/?pc=1" : "/?celular=1")));
                        return;
                    }
                } catch (Exception ignored) { }
                try { Thread.sleep(300); } catch (InterruptedException e) { return; }
            }
        }).start();
    }

    boolean tablet() {
        return getResources().getConfiguration().smallestScreenWidthDp >= 600;
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
    }
}
