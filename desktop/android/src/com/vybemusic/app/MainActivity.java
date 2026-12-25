package com.vybemusic.app;

import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    private WebView webView;
    private LocalAppServer localServer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null && Build.VERSION.SDK_INT >= 21) {
            window.setStatusBarColor(Color.BLACK);
            window.setNavigationBarColor(Color.BLACK);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        if (Build.VERSION.SDK_INT >= 21) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return false;
            }
        });

        try {
            localServer = new LocalAppServer(getAssets());
            int port = localServer.start();
            webView.loadUrl("http://127.0.0.1:" + port + "/?desktop=1&native=1&nopopup=1");
        } catch (IOException e) {
            String fallbackHtml = "<!doctype html><html><body style='background:#000;color:#fff;font-family:sans-serif;padding:32px;'>"
                    + "<h2>Vybe Music</h2><p>Unable to start local audio engine: "
                    + e.getMessage() + "</p></body></html>";
            webView.loadDataWithBaseURL(null, fallbackHtml, "text/html", "utf-8", null);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (localServer != null) {
            localServer.stop();
            localServer = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private static final class LocalAppServer {
        private static final String BROWSER_UA =
                "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

        private final AssetManager assets;
        private ServerSocket serverSocket;
        private ExecutorService pool;
        private volatile boolean running;

        LocalAppServer(AssetManager assets) {
            this.assets = assets;
        }

        int start() throws IOException {
            serverSocket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
            int port = serverSocket.getLocalPort();
            running = true;
            pool = Executors.newCachedThreadPool();

            Thread acceptThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    while (running) {
                        try {
                            final Socket client = serverSocket.accept();
                            pool.execute(new Runnable() {
                                @Override
                                public void run() {
                                    handleClient(client);
                                }
                            });
                        } catch (IOException ignored) {
                            if (!running) break;
                        }
                    }
                }
            }, "VybeLocalHttpAccept");
            acceptThread.setDaemon(true);
            acceptThread.start();
            return port;
        }

        void stop() {
            running = false;
            if (serverSocket != null) {
                try {
                    serverSocket.close();
                } catch (IOException ignored) {
                }
            }
            if (pool != null) {
                pool.shutdownNow();
            }
        }

        private void handleClient(Socket client) {
            try {
                client.setSoTimeout(20000);
                InputStream in = new BufferedInputStream(client.getInputStream());
                OutputStream out = new BufferedOutputStream(client.getOutputStream());

                String requestLine = readLine(in);
                if (requestLine == null || requestLine.isEmpty()) {
                    return;
                }

                String[] parts = requestLine.split(" ");
                if (parts.length < 2) {
                    return;
                }
                String method = parts[0].toUpperCase(Locale.US);
                String rawTarget = parts[1];

                Map<String, String> headers = new HashMap<String, String>();
                String line;
                while ((line = readLine(in)) != null && !line.isEmpty()) {
                    int colon = line.indexOf(':');
                    if (colon > 0) {
                        headers.put(
                                line.substring(0, colon).trim().toLowerCase(Locale.US),
                                line.substring(colon + 1).trim()
                        );
                    }
                }

                if ("OPTIONS".equals(method)) {
                    writeSimpleResponse(out, 204, "No Content", "text/plain", new byte[0]);
                    return;
                }

                String pathOnly = rawTarget;
                String query = "";
                int qIdx = rawTarget.indexOf('?');
                if (qIdx >= 0) {
                    pathOnly = rawTarget.substring(0, qIdx);
                    query = rawTarget.substring(qIdx + 1);
                }

                if ("/api/health".equals(pathOnly)) {
                    byte[] body = "{\"ok\":true,\"platform\":\"android-native\"}".getBytes(StandardCharsets.UTF_8);
                    writeSimpleResponse(out, 200, "OK", "application/json; charset=utf-8", body);
                    return;
                }

                if (pathOnly.startsWith("/api/saavn/")) {
                    String saavnPath = pathOnly.substring("/api/saavn".length());
                    String suffix = saavnPath + (query.isEmpty() ? "" : "?" + query);
                    proxyWithFallback(out, new String[]{
                            "https://jiosaavn-api-privatecvc2.vercel.app" + suffix,
                            "https://saavn.sumit.co/api" + suffix
                    });
                    return;
                }

                if ("/api/desktop/fetch".equals(pathOnly)) {
                    String targetUrl = getQueryParam(query, "url");
                    if (targetUrl == null || !isAllowedCatalogUrl(targetUrl)) {
                        byte[] err = "{\"error\":\"Blocked URL\"}".getBytes(StandardCharsets.UTF_8);
                        writeSimpleResponse(out, 403, "Forbidden", "application/json", err);
                        return;
                    }
                    proxyWithFallback(out, new String[]{targetUrl});
                    return;
                }

                if ("/api/audio/proxy".equals(pathOnly)) {
                    String targetUrl = getQueryParam(query, "url");
                    if (targetUrl == null || !isAllowedAudioUrl(targetUrl)) {
                        byte[] err = "{\"error\":\"Blocked audio URL\"}".getBytes(StandardCharsets.UTF_8);
                        writeSimpleResponse(out, 403, "Forbidden", "application/json", err);
                        return;
                    }
                    proxyAudioStream(out, targetUrl, headers.get("range"));
                    return;
                }

                serveAsset(out, pathOnly);
            } catch (Exception ignored) {
            } finally {
                try {
                    client.close();
                } catch (IOException ignored) {
                }
            }
        }

        private void serveAsset(OutputStream out, String pathOnly) throws IOException {
            String clean = pathOnly;
            if (clean == null || clean.isEmpty() || "/".equals(clean)) {
                clean = "/index.html";
            }
            if (clean.contains("..")) {
                writeSimpleResponse(out, 400, "Bad Request", "text/plain", new byte[0]);
                return;
            }
            String rel = clean.startsWith("/") ? clean.substring(1) : clean;
            String assetPath = "public/" + rel;

            byte[] data = readAssetBytes(assetPath);
            if (data == null) {
                if (!rel.contains(".")) {
                    assetPath = "public/index.html";
                    data = readAssetBytes(assetPath);
                }
            }

            if (data == null) {
                writeSimpleResponse(out, 404, "Not Found", "text/plain", "Not Found".getBytes(StandardCharsets.UTF_8));
                return;
            }

            writeSimpleResponse(out, 200, "OK", guessMimeType(assetPath), data);
        }

        private byte[] readAssetBytes(String assetPath) {
            InputStream is = null;
            try {
                is = assets.open(assetPath);
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = is.read(buf)) != -1) {
                    baos.write(buf, 0, n);
                }
                return baos.toByteArray();
            } catch (IOException e) {
                return null;
            } finally {
                if (is != null) {
                    try {
                        is.close();
                    } catch (IOException ignored) {
                    }
                }
            }
        }

        private void proxyWithFallback(OutputStream out, String[] urls) throws IOException {
            for (int i = 0; i < urls.length; i++) {
                HttpURLConnection conn = null;
                try {
                    URL url = new URL(urls[i]);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(12000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty("User-Agent", BROWSER_UA);
                    conn.setRequestProperty("Accept", "application/json, text/plain, */*");

                    int code = conn.getResponseCode();
                    InputStream bodyStream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    byte[] body = readAll(bodyStream);
                    String contentType = conn.getContentType();
                    if (contentType == null || contentType.isEmpty()) {
                        contentType = "application/json; charset=utf-8";
                    }
                    if (code >= 200 && code < 300) {
                        writeSimpleResponse(out, code, "OK", contentType, body);
                        return;
                    }
                    if (i == urls.length - 1) {
                        writeSimpleResponse(out, code, "Upstream Error", contentType, body);
                        return;
                    }
                } catch (Exception ignored) {
                    if (i == urls.length - 1) {
                        byte[] err = "{\"error\":\"Offline or upstream unavailable\"}".getBytes(StandardCharsets.UTF_8);
                        writeSimpleResponse(out, 502, "Bad Gateway", "application/json", err);
                        return;
                    }
                } finally {
                    if (conn != null) {
                        conn.disconnect();
                    }
                }
            }
        }

        private void proxyAudioStream(OutputStream out, String targetUrl, String rangeHeader) throws IOException {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(targetUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(20000);
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("User-Agent", BROWSER_UA);
                if (rangeHeader != null && !rangeHeader.isEmpty()) {
                    conn.setRequestProperty("Range", rangeHeader);
                }

                int code = conn.getResponseCode();
                String statusText = code == 206 ? "Partial Content" : "OK";
                String contentType = conn.getContentType();
                if (contentType == null || contentType.isEmpty()) {
                    contentType = "audio/mp4";
                }
                long contentLength = conn.getContentLength();
                String contentLenHeader = conn.getHeaderField("Content-Length");
                if (contentLenHeader != null && !contentLenHeader.isEmpty()) {
                    try {
                        contentLength = Long.parseLong(contentLenHeader.trim());
                    } catch (NumberFormatException ignored) {
                    }
                }
                String contentRange = conn.getHeaderField("Content-Range");

                StringBuilder sb = new StringBuilder();
                sb.append("HTTP/1.1 ").append(code).append(" ").append(statusText).append("\r\n");
                sb.append("Content-Type: ").append(contentType).append("\r\n");
                sb.append("Accept-Ranges: bytes\r\n");
                sb.append("Access-Control-Allow-Origin: *\r\n");
                if (contentRange != null && !contentRange.isEmpty()) {
                    sb.append("Content-Range: ").append(contentRange).append("\r\n");
                }
                if (contentLength >= 0) {
                    sb.append("Content-Length: ").append(contentLength).append("\r\n");
                }
                sb.append("Connection: close\r\n\r\n");
                out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));

                InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                if (stream != null) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = stream.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    stream.close();
                }
                out.flush();
            } catch (Exception e) {
                byte[] err = "{\"error\":\"Audio stream unavailable\"}".getBytes(StandardCharsets.UTF_8);
                writeSimpleResponse(out, 502, "Bad Gateway", "application/json", err);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }

        private static void writeSimpleResponse(
                OutputStream out,
                int code,
                String reason,
                String contentType,
                byte[] body
        ) throws IOException {
            StringBuilder sb = new StringBuilder();
            sb.append("HTTP/1.1 ").append(code).append(" ").append(reason).append("\r\n");
            sb.append("Content-Type: ").append(contentType).append("\r\n");
            sb.append("Content-Length: ").append(body.length).append("\r\n");
            sb.append("Access-Control-Allow-Origin: *\r\n");
            sb.append("Cache-Control: no-cache\r\n");
            sb.append("Connection: close\r\n\r\n");
            out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
            if (body.length > 0) {
                out.write(body);
            }
            out.flush();
        }

        private static byte[] readAll(InputStream is) throws IOException {
            if (is == null) return new byte[0];
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) != -1) {
                baos.write(buf, 0, n);
            }
            is.close();
            return baos.toByteArray();
        }

        private static String readLine(InputStream in) throws IOException {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            int b;
            while ((b = in.read()) != -1) {
                if (b == '\n') break;
                if (b != '\r') baos.write(b);
            }
            if (b == -1 && baos.size() == 0) return null;
            return new String(baos.toByteArray(), StandardCharsets.UTF_8);
        }

        private static String getQueryParam(String query, String key) {
            if (query == null || query.isEmpty()) return null;
            String[] pairs = query.split("&");
            for (String pair : pairs) {
                int eq = pair.indexOf('=');
                if (eq > 0 && key.equals(pair.substring(0, eq))) {
                    try {
                        return URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                    } catch (Exception ignored) {
                        return pair.substring(eq + 1);
                    }
                }
            }
            return null;
        }

        private static boolean isAllowedCatalogUrl(String raw) {
            try {
                URL u = new URL(raw);
                if (!"https".equalsIgnoreCase(u.getProtocol())) return false;
                String h = u.getHost().toLowerCase(Locale.US);
                return "rss.marketingtools.apple.com".equals(h)
                        || "itunes.apple.com".equals(h)
                        || "jiosaavn-api-privatecvc2.vercel.app".equals(h)
                        || "saavn.sumit.co".equals(h)
                        || "api.audius.co".equals(h)
                        || h.endsWith(".saavncdn.com");
            } catch (Exception e) {
                return false;
            }
        }

        private static boolean isAllowedAudioUrl(String raw) {
            try {
                URL u = new URL(raw);
                if (!"https".equalsIgnoreCase(u.getProtocol()) && !"http".equalsIgnoreCase(u.getProtocol())) {
                    return false;
                }
                String h = u.getHost().toLowerCase(Locale.US);
                return h.equals("aac.saavncdn.com")
                        || h.endsWith(".saavncdn.com")
                        || h.equals("api.audius.co")
                        || h.endsWith(".audius.co")
                        || h.endsWith(".sndcdn.com");
            } catch (Exception e) {
                return false;
            }
        }

        private static String guessMimeType(String path) {
            String lower = path.toLowerCase(Locale.US);
            if (lower.endsWith(".html")) return "text/html; charset=utf-8";
            if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
            if (lower.endsWith(".css")) return "text/css; charset=utf-8";
            if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json; charset=utf-8";
            if (lower.endsWith(".svg")) return "image/svg+xml";
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
            if (lower.endsWith(".webp")) return "image/webp";
            if (lower.endsWith(".ico")) return "image/x-icon";
            if (lower.endsWith(".woff2")) return "font/woff2";
            if (lower.endsWith(".mp3")) return "audio/mpeg";
            if (lower.endsWith(".m4a")) return "audio/mp4";
            return "application/octet-stream";
        }
    }
}
