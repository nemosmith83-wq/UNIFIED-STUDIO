package com.unifiedstudio.android;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.view.Gravity;
import android.view.View;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;
import android.widget.TextView;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import android.util.Base64;

public class MainActivity extends Activity {
    private static final String BASE_URL = "http://127.0.0.1:8765/";
    private static final String SD_URL = "http://127.0.0.1:8766/";
    private static final int FILE_CHOOSER = 7001;
    private static final int MODEL_PICKER = 7002;

    private WebView webView;
    private TextView startupStatus;
    private ValueCallback<Uri[]> fileCallback;
    private Process diffusionProcess;
    private volatile boolean sdServerReady = false;
    private volatile boolean sdWaitStarted = false;
    private LinearLayout sdControls;
    private File modelsDir;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        startupStatus = new TextView(this);
        startupStatus.setText("Unified Studio\nجاري تجهيز التطبيق لأول مرة...");
        startupStatus.setTextColor(Color.WHITE);
        startupStatus.setTextSize(18);
        startupStatus.setGravity(Gravity.CENTER);
        startupStatus.setPadding(28, 28, 28, 28);
        startupStatus.setBackgroundColor(Color.rgb(15, 22, 32));
        root.addView(startupStatus, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        sdControls = new LinearLayout(this);
        sdControls.setOrientation(LinearLayout.HORIZONTAL);
        sdControls.setGravity(Gravity.CENTER_VERTICAL);
        sdControls.setPadding(12, 10, 12, 10);
        sdControls.setBackgroundColor(Color.argb(220, 12, 18, 25));
        sdControls.setVisibility(View.GONE);

        Button importModel = new Button(this);
        importModel.setText("استيراد موديل");
        importModel.setOnClickListener(v -> launchModelPicker());
        sdControls.addView(importModel, new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        Button backToStudio = new Button(this);
        backToStudio.setText("العودة للاستوديو");
        backToStudio.setOnClickListener(v -> { if (webView.canGoBack()) webView.goBack(); else webView.loadUrl(BASE_URL); });
        sdControls.addView(backToStudio, new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        FrameLayout.LayoutParams controlsParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        root.addView(sdControls, controlsParams);
        setContentView(root);

        configureWebView();
        new Thread(() -> {
            try {
                File frontend = new File(getFilesDir(), "frontend");
                File guides = new File(getFilesDir(), "guides");
                File marker = new File(getFilesDir(), ".unified-assets-1.2.0");
                if (!marker.isFile()) {
                    setStartupStatus("Unified Studio\nجاري تجهيز ملفات التطبيق...");
                    copyAssetTree("frontend", frontend);
                    copyAssetTree("guides", guides);
                    try (FileOutputStream out = new FileOutputStream(marker)) {
                        out.write("1.2.0".getBytes("UTF-8"));
                        out.getFD().sync();
                    }
                }

                setStartupStatus("Unified Studio\nجاري إعداد مساحة العمل...");
                File outputs = new File(getFilesDir(), "outputs");
                if (!outputs.exists() && !outputs.mkdirs())
                    throw new IOException("Cannot create outputs directory");

                File db = new File(getFilesDir(), "data/unified.db");
                File parent = db.getParentFile();
                if (parent != null && !parent.exists() && !parent.mkdirs())
                    throw new IOException("Cannot create database directory");

                modelsDir = new File(getFilesDir(), "models");
                if (!modelsDir.exists() && !modelsDir.mkdirs())
                    throw new IOException("Cannot create models directory");

                setStartupStatus("Unified Studio\nجاري بدء محرك الصور المحلي...");
                startLocalDiffusionEngine();

                setStartupStatus("Unified Studio\nجاري تشغيل خدمات التطبيق...");
                Python py = Python.getInstance();
                PyObject bridge = py.getModule("android_server");
                bridge.callAttr("start_server", frontend.getAbsolutePath(),
                        outputs.getAbsolutePath(), db.getAbsolutePath(), null);
                waitForUnifiedServer();
            } catch (Exception e) {
                android.util.Log.e("UnifiedStudio", "Startup failed", e);
                showStartupError(e);
            }
        }, "UnifiedStudioBootstrap").start();
    }

    private void setStartupStatus(String message) {
        runOnUiThread(() -> {
            if (startupStatus != null) {
                startupStatus.setText(message);
                startupStatus.setVisibility(View.VISIBLE);
            }
        });
    }

    private void showStartupError(Exception error) {
        runOnUiThread(() -> {
            if (startupStatus != null) {
                startupStatus.setText("تعذر تشغيل Unified Studio\n\n"
                        + error.getClass().getSimpleName() + ": "
                        + (error.getMessage() == null ? "بدون تفاصيل" : error.getMessage())
                        + "\n\nأغلق التطبيق وافتحه مرة أخرى. إذا استمرت المشكلة، أرسل صورة هذه الشاشة.");
                startupStatus.setVisibility(View.VISIBLE);
            }
        });
    }

    private void startLocalDiffusionEngine() {
        try {
            // Android 10+ blocks execve() from writable app-data files.
            // Package sd-server as libsd-server.so so PackageManager extracts it
            // into the read-only nativeLibraryDir, which is executable by app processes.
            File nativeDir = new File(getApplicationInfo().nativeLibraryDir);
            File executable = new File(nativeDir, "libsd-server.so");
            File runtime = new File(nativeDir, "libsdserver_cxx.so");
            if (!executable.isFile() || !executable.canExecute())
                throw new IOException("Bundled sd-server is missing or not executable in nativeLibraryDir");
            if (!runtime.isFile())
                throw new IOException("Bundled SD C++ runtime is missing from nativeLibraryDir");

            File logFile = new File(getFilesDir(), "sd-server.log");
            ProcessBuilder builder = new ProcessBuilder(
                    executable.getAbsolutePath(),
                    "--model-dir", modelsDir.getAbsolutePath(),
                    "--listen-ip", "127.0.0.1",
                    "--listen-port", "8766",
                    "-v");
            builder.directory(getFilesDir());
            builder.environment().put("LD_LIBRARY_PATH", nativeDir.getAbsolutePath());
            builder.environment().put("TMPDIR", getCacheDir().getAbsolutePath());
            builder.redirectErrorStream(true);
            builder.redirectOutput(logFile);
            diffusionProcess = builder.start();
            waitForLocalSdServer();
        } catch (Exception e) {
            Toast.makeText(this, "Stable Diffusion لم يبدأ: " + e.getMessage(),
                    Toast.LENGTH_LONG).show();
        }
    }

    private void waitForLocalSdServer() {
        if (sdWaitStarted) return;
        sdWaitStarted = true;
        new Thread(() -> {
            for (int attempt = 0; attempt < 120; attempt++) {
                if (diffusionProcess != null && !diffusionProcess.isAlive()) {
                    String log = readLogTail(new File(getFilesDir(), "sd-server.log"));
                    runOnUiThread(() -> Toast.makeText(MainActivity.this,
                            "محرك Stable Diffusion توقف عند التشغيل. " + log,
                            Toast.LENGTH_LONG).show());
                    return;
                }
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(SD_URL).openConnection();
                    connection.setConnectTimeout(700);
                    connection.setReadTimeout(700);
                    int code = connection.getResponseCode();
                    if (code >= 200 && code < 500) {
                        sdServerReady = true;
                        return;
                    }
                } catch (Exception ignored) {
                } finally {
                    if (connection != null) connection.disconnect();
                }
                try { Thread.sleep(500); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); return; }
            }
        }, "StableDiffusionHealthCheck").start();
    }

    private String readLogTail(File file) {
        try {
            if (!file.exists()) return "لا يوجد سجل تشغيل.";
            byte[] bytes = new byte[(int) Math.min(file.length(), 900)];
            try (java.io.RandomAccessFile raf = new java.io.RandomAccessFile(file, "r")) {
                raf.seek(Math.max(0, file.length() - bytes.length));
                raf.readFully(bytes);
            }
            String value = new String(bytes, "UTF-8").replace('\n', ' ').trim();
            return value.length() > 240 ? value.substring(value.length() - 240) : value;
        } catch (Exception ignored) {
            return "تعذر قراءة سجل المحرك.";
        }
    }

    private void openLocalStableDiffusion() {
        if (diffusionProcess == null || !diffusionProcess.isAlive()) {
            Toast.makeText(this, "محرك Stable Diffusion متوقف. أعد فتح التطبيق.",
                    Toast.LENGTH_LONG).show();
            return;
        }
        if (sdServerReady) {
            webView.loadUrl(SD_URL);
            return;
        }
        Toast.makeText(this, "جاري تشغيل واجهة Stable Diffusion...", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            for (int i = 0; i < 60; i++) {
                if (sdServerReady) {
                    runOnUiThread(() -> webView.loadUrl(SD_URL));
                    return;
                }
                try { Thread.sleep(500); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); return; }
            }
            String log = readLogTail(new File(getFilesDir(), "sd-server.log"));
            runOnUiThread(() -> Toast.makeText(MainActivity.this,
                    "واجهة Stable Diffusion لم تبدأ. " + log, Toast.LENGTH_LONG).show());
        }, "OpenStableDiffusion").start();
    }

    private void launchModelPicker() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_TITLE, "اختيار ملف موديل Stable Diffusion");
        try {
            startActivityForResult(intent, MODEL_PICKER);
        } catch (Exception e) {
            Toast.makeText(this, "تعذر فتح مدير الملفات: " + e.getMessage(),
                    Toast.LENGTH_LONG).show();
        }
    }

    private String getDisplayName(Uri uri) {
        String name = null;
        try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (column >= 0) name = cursor.getString(column);
            }
        } catch (Exception ignored) {
        }
        if (name == null || name.trim().isEmpty()) name = "stable-diffusion-model.safetensors";
        return name;
    }

    private void importModel(Uri uri) {
        final String originalName = getDisplayName(uri);
        final String lower = originalName.toLowerCase(Locale.ROOT);
        if (!(lower.endsWith(".safetensors") || lower.endsWith(".ckpt") ||
                lower.endsWith(".gguf") || lower.endsWith(".pt") ||
                lower.endsWith(".bin") || lower.endsWith(".pth") ||
                lower.endsWith(".sft"))) {
            Toast.makeText(this,
                    "اختر ملف موديل مدعومًا: safetensors أو ckpt أو gguf",
                    Toast.LENGTH_LONG).show();
            return;
        }

        Toast.makeText(this, "جاري نسخ ملف الموديل إلى مساحة التطبيق...",
                Toast.LENGTH_LONG).show();
        new Thread(() -> {
            String safeName = originalName.replaceAll("[^A-Za-z0-9._-]", "_");
            File category = lower.endsWith(".gguf")
                    ? new File(modelsDir, "diffusion_models")
                    : new File(modelsDir, "checkpoints");
            if (!category.exists() && !category.mkdirs()) {
                runOnUiThread(() -> Toast.makeText(this, "تعذر إنشاء مجلد الموديلات.",
                        Toast.LENGTH_LONG).show());
                return;
            }
            File destination = new File(category, safeName);
            try (InputStream in = getContentResolver().openInputStream(uri);
                 FileOutputStream out = new FileOutputStream(destination)) {
                if (in == null) throw new IOException("تعذر فتح الملف المختار");
                byte[] buffer = new byte[1024 * 1024];
                int count;
                while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                out.getFD().sync();
                runOnUiThread(() -> {
                    Toast.makeText(this, "تم استيراد الموديل. افتح Models ثم حدّث قائمة الملفات واضغط Load models.",
                            Toast.LENGTH_LONG).show();
                    if (webView != null && webView.getUrl() != null &&
                            webView.getUrl().startsWith(SD_URL)) webView.reload();
                });
            } catch (Exception e) {
                if (destination.exists()) destination.delete();
                runOnUiThread(() -> Toast.makeText(this,
                        "فشل استيراد الموديل: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }, "StableDiffusionModelImport").start();
    }

    private class AndroidBridge {
        @JavascriptInterface
        public void openLocalStableDiffusion() {
            runOnUiThread(() -> openLocalStableDiffusion());
        }

        @JavascriptInterface
        public void importStableDiffusionModel() {
            runOnUiThread(() -> launchModelPicker());
        }

        @JavascriptInterface
        public void saveImageToDownloads(String filename, String mimeType, String source) {
            new Thread(() -> {
                Uri savedUri = null;
                try {
                    String safeName = (filename == null ? "FadeL_Image.png" : filename)
                            .replaceAll("[^A-Za-z0-9._-]", "_");
                    String safeMime = (mimeType == null || !mimeType.matches("[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+"))
                            ? "image/png" : mimeType;
                    InputStream input;
                    if (source != null && source.startsWith("data:")) {
                        int comma = source.indexOf(',');
                        if (comma < 0) throw new IOException("Invalid image data");
                        byte[] bytes = Base64.decode(source.substring(comma + 1), Base64.DEFAULT);
                        input = new java.io.ByteArrayInputStream(bytes);
                    } else {
                        Uri remote = Uri.parse(source == null ? "" : source);
                        if (!"https".equalsIgnoreCase(remote.getScheme()))
                            throw new IOException("Unsupported image URL");
                        HttpURLConnection connection = (HttpURLConnection) new URL(source).openConnection();
                        connection.setConnectTimeout(20000);
                        connection.setReadTimeout(60000);
                        connection.setInstanceFollowRedirects(true);
                        int code = connection.getResponseCode();
                        if (code < 200 || code >= 300) {
                            connection.disconnect();
                            throw new IOException("Image download failed: HTTP " + code);
                        }
                        input = new java.io.FilterInputStream(connection.getInputStream()) {
                            @Override public void close() throws IOException {
                                try { super.close(); } finally { connection.disconnect(); }
                            }
                        };
                    }

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                        values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                        values.put(MediaStore.Downloads.IS_PENDING, 1);
                        savedUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                        if (savedUri == null) throw new IOException("Could not create Downloads file");
                        try (InputStream in = input;
                             OutputStream out = getContentResolver().openOutputStream(savedUri, "w")) {
                            if (out == null) throw new IOException("Could not open Downloads file");
                            byte[] buffer = new byte[64 * 1024];
                            int count;
                            while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                            out.flush();
                        }
                        ContentValues ready = new ContentValues();
                        ready.put(MediaStore.Downloads.IS_PENDING, 0);
                        getContentResolver().update(savedUri, ready, null, null);
                    } else {
                        File downloads = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (downloads == null || (!downloads.exists() && !downloads.mkdirs()))
                            throw new IOException("Could not create app Downloads folder");
                        File output = new File(downloads, safeName);
                        try (InputStream in = input; FileOutputStream out = new FileOutputStream(output)) {
                            byte[] buffer = new byte[64 * 1024];
                            int count;
                            while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                            out.getFD().sync();
                        }
                    }
                    runOnUiThread(() -> Toast.makeText(MainActivity.this,
                            "تم حفظ الصورة في مجلد Downloads", Toast.LENGTH_LONG).show());
                } catch (Exception error) {
                    if (savedUri != null) getContentResolver().delete(savedUri, null, null);
                    String message = error.getMessage() == null ? "Unknown download error" : error.getMessage();
                    runOnUiThread(() -> Toast.makeText(MainActivity.this,
                            "فشل حفظ الصورة: " + message, Toast.LENGTH_LONG).show());
                }
            }, "FaceSwapImageDownload").start();
        }
    }

    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                String url = uri.toString();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    if (url.startsWith(BASE_URL) || url.startsWith(SD_URL)) return false;
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception ignored) {}
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (sdControls != null)
                    sdControls.setVisibility(url != null && url.startsWith(SD_URL)
                            ? View.VISIBLE : View.GONE);
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try { startActivityForResult(params.createIntent(), FILE_CHOOSER); }
                catch (Exception e) { fileCallback = null; return false; }
                return true;
            }
        });
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
            catch (Exception ignored) {}
        });
    }

    private void waitForUnifiedServer() {
        new Thread(() -> {
            for (int attempt = 0; attempt < 60; attempt++) {
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(BASE_URL + "health").openConnection();
                    connection.setRequestMethod("GET");
                    connection.setConnectTimeout(1200);
                    connection.setReadTimeout(1200);
                    if (connection.getResponseCode() == HttpURLConnection.HTTP_OK) {
                        runOnUiThread(() -> {
                            if (webView != null && !isFinishing()) {
                                webView.loadUrl(BASE_URL);
                                if (startupStatus != null) startupStatus.setVisibility(View.GONE);
                            }
                        });
                        return;
                    }
                } catch (Exception ignored) {
                } finally {
                    if (connection != null) connection.disconnect();
                }
                try { Thread.sleep(500); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); return; }
            }
            runOnUiThread(() -> {
                if (startupStatus != null) {
                    startupStatus.setText("خدمات Unified Studio لم تبدأ\n\nتحقق من مساحة التخزين ثم أعد فتح التطبيق.");
                    startupStatus.setVisibility(View.VISIBLE);
                }
                Toast.makeText(MainActivity.this,
                        "Unified Studio server did not become ready. Check the bundled Python runtime.",
                        Toast.LENGTH_LONG).show();
            });
        }, "UnifiedStudioHealthCheck").start();
    }

    private void copyAssetTree(String assetPath, File destination) throws IOException {
        String[] children = getAssets().list(assetPath);
        if (children == null || children.length == 0) {
            copyAssetFile(assetPath, destination);
            return;
        }
        if (!destination.exists() && !destination.mkdirs())
            throw new IOException("Cannot create " + destination);
        for (String child : children)
            copyAssetTree(assetPath + "/" + child, new File(destination, child));
    }

    private void copyAssetFile(String assetPath, File destination) throws IOException {
        File parent = destination.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs())
            throw new IOException("Cannot create " + parent);
        if (destination.exists() && !destination.canWrite()) destination.setWritable(true, true);
        try (InputStream in = getAssets().open(assetPath);
             FileOutputStream out = new FileOutputStream(destination)) {
            byte[] buffer = new byte[8192];
            int n;
            while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == MODEL_PICKER) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null)
                importModel(data.getData());
            return;
        }
        if (requestCode == FILE_CHOOSER && fileCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++)
                        results[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) results = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(results);
            fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (diffusionProcess != null && diffusionProcess.isAlive()) diffusionProcess.destroy();
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
