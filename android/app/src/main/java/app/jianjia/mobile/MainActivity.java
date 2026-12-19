package app.jianjia.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.ClipData;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Arrays;
import java.util.UUID;

public final class MainActivity extends Activity {
    private static final String HOME = "https://jianjia-biji.netlify.app/";
    private static final String HOST = "jianjia-biji.netlify.app";
    private static final int PICK_IMAGE = 1001;
    private static final int MAX_IMAGE_BYTES = 18 * 1024 * 1024;
    private static final int CHUNK_SIZE = 48 * 1024;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private Uri pendingShare;
    private boolean loading;
    private int shareGeneration;
    private int pageGeneration;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(255, 254, 250));
        web.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets safe = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets.consumeSystemWindowInsets();
        });
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        // The system picker grants access to the selected content URI.
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setUserAgentString(settings.getUserAgentString() + " JianjiaAndroid/1.0");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                return handleNavigation(request.getUrl());
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                pageGeneration++;
                loading = true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                loading = false;
                if (trusted(Uri.parse(url))) {
                    web.evaluateJavascript("(function(){if(!document.getElementById('jj-native-style')){"
                        + "var s=document.createElement('style');s.id='jj-native-style';"
                        + "s.textContent='[data-act=install]{display:none!important}';document.head.append(s);}})()", null);
                    deliverShare();
                }
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    loading = false;
                    if (!isFinishing()) new AlertDialog.Builder(MainActivity.this)
                        .setTitle("暂时无法连接见价").setMessage("请检查网络连接后再试。")
                        .setPositiveButton("重试", (dialog, which) -> web.loadUrl(HOME))
                        .setNegativeButton("返回", (dialog, which) -> finish()).show();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!trusted(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))) {
                    callback.onReceiveValue(null);
                    return true;
                }
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);
                picker.setType("image/*");
                try {
                    startActivityForResult(picker, PICK_IMAGE);
                } catch (ActivityNotFoundException e) {
                    chooser.onReceiveValue(null);
                    chooser = null;
                    notice("系统没有可用的图片选择器。");
                }
                return true;
            }
            @Override public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, Message result) {
                if (!userGesture) return false;
                WebView popup = new WebView(MainActivity.this);
                popup.setWebViewClient(new WebViewClient() {
                    private boolean handled;
                    private void open(WebView child, Uri uri) {
                        if (handled || uri == null || "about".equals(uri.getScheme())) return;
                        handled = true;
                        child.stopLoading();
                        if (!handleNavigation(uri) && trusted(uri)) web.loadUrl(uri.toString());
                        child.post(child::destroy);
                    }
                    @Override public boolean shouldOverrideUrlLoading(WebView child, WebResourceRequest request) {
                        if (request.isForMainFrame()) open(child, request.getUrl());
                        return true;
                    }
                    @Override public void onPageStarted(WebView child, String url, android.graphics.Bitmap icon) {
                        open(child, Uri.parse(url));
                    }
                });
                ((WebView.WebViewTransport) result.obj).setWebView(popup);
                result.sendToTarget();
                return true;
            }
        });
        acceptShare(getIntent());
        web.loadUrl(HOME);
    }

    private static boolean trusted(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443) && uri.getUserInfo() == null;
    }

    private boolean handleNavigation(Uri uri) {
        if (trusted(uri)) return false;
        if (uri != null && "https".equals(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
            } catch (ActivityNotFoundException e) {
                notice("无法打开商品页面，请检查是否安装浏览器。");
            }
        }
        return true;
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_IMAGE && chooser != null) {
            Uri uri = data == null ? null : data.getData();
            chooser.onReceiveValue(result == RESULT_OK && isContent(uri) ? new Uri[]{uri} : null);
            chooser = null;
        }
    }

    private static boolean isContent(Uri uri) {
        return uri != null && "content".equals(uri.getScheme());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        acceptShare(intent);
        if (!loading) deliverShare();
    }

    private void acceptShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())
                || intent.getType() == null || !intent.getType().startsWith("image/")) return;
        Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        ClipData clip = intent.getClipData();
        if (uri == null && clip != null && clip.getItemCount() == 1) uri = clip.getItemAt(0).getUri();
        if (isContent(uri)) {
            shareGeneration++;
            pendingShare = uri;
        }
        // Avoid re-reading the shared photo after a configuration or task restart.
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_STREAM);
        intent.setClipData(null);
    }

    private void deliverShare() {
        if (pendingShare == null || loading || web.getUrl() == null || !trusted(Uri.parse(web.getUrl()))) return;
        Uri image = pendingShare;
        pendingShare = null;
        int generation = shareGeneration;
        int page = pageGeneration;
        String slot = "__jjShared_" + UUID.randomUUID().toString().replace("-", "");
        new Thread(() -> {
            byte[] bytes = null;
            try {
                String mime = getContentResolver().getType(image);
                if (mime == null || !mime.startsWith("image/")) mime = "image/jpeg";
                try (InputStream stream = getContentResolver().openInputStream(image);
                     ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    if (stream == null) throw new IllegalArgumentException("empty");
                    byte[] buffer = new byte[65536];
                    int count;
                    while ((count = stream.read(buffer)) != -1) {
                        if (output.size() + count > MAX_IMAGE_BYTES) throw new IllegalArgumentException("size");
                        output.write(buffer, 0, count);
                    }
                    bytes = output.toByteArray();
                    Arrays.fill(buffer, (byte)0);
                }
                if (bytes.length == 0) throw new IllegalArgumentException("empty");
                final byte[] content = bytes;
                final String format = mime;
                runOnUiThread(() -> {
                    if (!shareActive(generation, page)) {
                        Arrays.fill(content, (byte)0);
                        return;
                    }
                    transfer(content, format, slot, 0, generation, page);
                });
            } catch (Exception e) {
                if (bytes != null) Arrays.fill(bytes, (byte)0);
                runOnUiThread(() -> notice("无法读取分享的图片，请从相册选择一张小于 18 MB 的图片。"));
            }
        }, "jianjia-image-read").start();
    }

    private boolean shareActive(int generation, int page) {
        return !isFinishing() && !isDestroyed() && !loading && generation == shareGeneration
            && page == pageGeneration && web != null && web.getUrl() != null && trusted(Uri.parse(web.getUrl()));
    }

    private void transfer(byte[] bytes, String mime, String slot, int offset, int generation, int page) {
        if (!shareActive(generation, page)) {
            Arrays.fill(bytes, (byte)0);
            return;
        }
        String property = "window[" + JSONObject.quote(slot) + "]";
        if (offset == bytes.length) {
            Arrays.fill(bytes, (byte)0);
            String extension = mime.contains("heic") ? "heic" : mime.contains("heif") ? "heif" : mime.contains("png") ? "png" : "jpg";
            String script = "(function(){if(location.origin!=='https://" + HOST + "')return false;"
                + "var f=document.getElementById('input-photo'),parts=" + property + ";delete " + property + ";"
                + "if(!f||!parts)return false;var d=new DataTransfer();"
                + "d.items.add(new File(parts,'shared." + extension + "',{type:" + JSONObject.quote(mime) + "}));"
                + "f.files=d.files;f.dispatchEvent(new Event('change',{bubbles:true}));return true;})()";
            web.evaluateJavascript(script, value -> {
                if (!"true".equals(value) && shareActive(generation, page)) notice("请在见价首页重新选择图片。");
            });
            return;
        }
        int count = Math.min(CHUNK_SIZE, bytes.length - offset);
        String chunk = Base64.encodeToString(bytes, offset, count, Base64.NO_WRAP);
        String script = "(function(){if(location.origin!=='https://" + HOST + "')return false;"
            + (offset == 0 ? property + "=[];" : "")
            + "var a=atob(" + JSONObject.quote(chunk) + "),b=new Uint8Array(a.length);"
            + "for(var i=0;i<a.length;i++)b[i]=a.charCodeAt(i);" + property + ".push(b);return true;})()";
        web.evaluateJavascript(script, value -> {
            if ("true".equals(value)) transfer(bytes, mime, slot, offset + count, generation, page);
            else {
                Arrays.fill(bytes, (byte)0);
                if (shareActive(generation, page)) {
                    web.evaluateJavascript("delete " + property, null);
                    notice("导入图片失败，请从相册重新选择。");
                }
            }
        });
    }

    private void notice(String message) {
        if (!isFinishing() && !isDestroyed()) new AlertDialog.Builder(this)
            .setMessage(message).setPositiveButton("确定", null).show();
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("(function(){var d=document.querySelector('dialog[open]');if(!d)return false;"
            + "var b=d.querySelector('[data-act=close]');if(!b)return false;b.click();return true;})()",
            value -> {
                if ("true".equals(value)) return;
                if (web.canGoBack()) web.goBack();
                else finish();
            });
    }

    @Override protected void onDestroy() {
        shareGeneration++;
        if (chooser != null) chooser.onReceiveValue(null);
        chooser = null;
        super.onDestroy();
        if (web != null) web.destroy();
    }
}
