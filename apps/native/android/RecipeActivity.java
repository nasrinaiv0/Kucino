package dev.kucino.recipes.demo;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.AndroidRuntimeException;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ServiceWorkerWebSettings;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.ScrollView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

public final class RecipeActivity extends Activity {
    private static final String PLACE = "place";
    private static final long MINUTE = 60_000;

    private FrameLayout frame;
    private WebView page;
    private Navigation policy;
    private Shell shell;
    private Voice voice;
    private Shop shop;
    private boolean linked;
    /** The page to open. After dark mode, text size or low memory restarts the app, the one left. */
    private String place = Navigation.HOME;
    /** Kept registered only while the page can go back, so Android can show its own way home. */
    private OnBackInvokedCallback back;
    /** When Android last took the page's renderer away. */
    private long lost = -MINUTE;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.surface));
        setContentView(frame);
        voice = new Voice(this, detail -> tellPage("kucino-voice", detail));
        shop = new Shop(this, detail -> tellPage("kucino-shop", detail));
        shell = new Shell(this, frame, this::ordered);
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);
        // Never take an initial URL, script, session or file from the launching intent.
        policy = new Navigation(sourceLinks());
        // Android hands back only what this app itself had put aside.
        String left = savedInstanceState == null ? null : savedInstanceState.getString(PLACE);
        if (Navigation.isPage(left)) place = left;
        startPage();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        String shown = page == null ? null : page.getUrl();
        if (Navigation.isPage(shown)) state.putString(PLACE, shown);
    }

    /** Hands one event to the page itself. The video player's frame does not see it. */
    private void tellPage(String event, String detail) {
        // What is said or bought goes to our own page and to no other.
        if (page != null && Navigation.isPage(page.getUrl())) {
            page.evaluateJavascript("window.dispatchEvent(new CustomEvent('" + event + "', { detail: "
                    + detail + " }))", null);
        }
    }

    /** One JSON order from the page: for the shop if it is one of the shop's, else for the voice. */
    private void ordered(String message) {
        ShopOrder order = ShopOrder.of(message);
        if (order == null) voice.receive(message);
        else shop.receive(order);
    }

    private void followHistory() {
        if (Build.VERSION.SDK_INT < 33) return;
        boolean wanted = page != null && page.canGoBack();
        if (wanted == (back != null)) return;
        if (wanted) {
            back = () -> {
                if (!goBack()) moveTaskToBack(true);
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, back);
        } else {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(back);
            back = null;
        }
    }

    private Set<String> sourceLinks() {
        Set<String> sources = new HashSet<>();
        try (BufferedReader input = new BufferedReader(new InputStreamReader(
                getAssets().open("sources.txt"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = input.readLine()) != null) sources.add(line);
        } catch (IOException ignored) {
            return Collections.emptySet();
        }
        return sources;
    }

    private static boolean isLocal(WebResourceRequest request) {
        String url = request.getUrl().toString();
        return request.isForMainFrame()
                ? "GET".equals(request.getMethod()) && Navigation.isPage(url)
                : Navigation.isResource(url);
    }

    // Android does not say which frame asks. The page's own content policy keeps
    // the video hosts to the player's frame.
    private static boolean isVideo(WebResourceRequest request) {
        return !request.isForMainFrame() && Navigation.isVideo(request.getUrl().toString());
    }

    private static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    // A service worker can outlive an Activity. Keep the client independent of the view.
    private static void configureWorkers() {
        ServiceWorkerController workers = ServiceWorkerController.getInstance();
        ServiceWorkerWebSettings settings = workers.getServiceWorkerWebSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        workers.setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return isLocal(request) ? null : blocked();
            }
        });
    }

    private void startPage() {
        frame.removeAllViews();
        try {
            WebView.setWebContentsDebuggingEnabled(false);
            configureWorkers();
            page = new WebView(this);
        } catch (UnsupportedOperationException | AndroidRuntimeException unavailable) {
            showRetry(R.string.viewer);
            return;
        }
        page.setBackgroundColor(getColor(R.color.surface));
        page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        page.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS);
        WebSettings settings = page.getSettings();
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(true); // No WebChromeClient will create a popup.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(page, false);
        page.setDownloadListener((url, agent, disposition, type, size) -> {});
        page.setWebViewClient(new Client());
        frame.addView(page);
        page.loadUrl(place);
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (view != page) return true;
            Uri uri = request.getUrl();
            Navigation.Action action = policy.decide(uri.toString(), request.isForMainFrame(),
                    "GET".equals(request.getMethod()), request.hasGesture()
                        && !request.isRedirect() && Navigation.isPage(view.getUrl()));
            if (action == Navigation.Action.SOURCE) confirmExternal(uri);
            return action != Navigation.Action.PAGE && action != Navigation.Action.PLAYER;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return isLocal(request) || isVideo(request) ? null : blocked();
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            linked = false;
            // A page that loads again knows nothing of what was being said.
            voice.close();
            if (!Navigation.isPage(url)) {
                view.stopLoading();
                fail(view);
            }
        }

        // Also called for each step within the page, which keeps the channel it has.
        @Override
        public void onPageFinished(WebView view, String url) {
            if (view != page || linked || !Navigation.isPage(url)) return;
            linked = true;
            shell.link(view);
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
            if (view == page) followHistory();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) fail(view);
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request,
                WebResourceResponse response) {
            if (request.isForMainFrame()) fail(view);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            reopen(view);
            return true;
        }
    }

    private void confirmExternal(Uri uri) {
        new AlertDialog.Builder(this)
                .setTitle(R.string.source)
                .setMessage(uri.toString())
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(R.string.open, (dialog, which) -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri)
                                .addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException | SecurityException error) {
                        Toast.makeText(this, R.string.missing_browser, Toast.LENGTH_LONG).show();
                    }
                }).show();
    }

    private void fail(WebView failed) {
        // Do not destroy a WebView inside its navigation callback.
        frame.post(() -> {
            if (failed != page || isFinishing() || isDestroyed()) return;
            disposePage();
            showRetry(R.string.offline);
        });
    }

    /**
     * Android takes the page's renderer away when memory runs short, mostly while the app is out
     * of sight. The page opens again by itself where it was. Twice within a minute is a page that
     * cannot stay, and then the person is asked.
     */
    private void reopen(WebView gone) {
        // Do not destroy a WebView inside its own callback.
        frame.post(() -> {
            if (gone != page || isFinishing() || isDestroyed()) return;
            String shown = gone.getUrl();
            if (Navigation.isPage(shown)) place = shown;
            long now = SystemClock.elapsedRealtime();
            boolean again = now - lost < MINUTE;
            lost = now;
            disposePage();
            if (again) showRetry(R.string.offline);
            else startPage();
        });
    }

    private void showRetry(int resource) {
        LinearLayout message = new LinearLayout(this);
        message.setOrientation(LinearLayout.VERTICAL);
        message.setGravity(Gravity.CENTER);
        int space = Math.round(24 * getResources().getDisplayMetrics().density);
        message.setPadding(space, space, space, space);
        TextView text = new TextView(this);
        text.setText(resource);
        text.setTextSize(18);
        text.setGravity(Gravity.CENTER);
        message.addView(text);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(button -> startPage());
        message.addView(retry, ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(message);
        frame.addView(scroll);
    }

    private void disposePage() {
        voice.close();
        if (page == null) return;
        shell.unlink();
        frame.removeView(page);
        page.destroy();
        page = null;
        followHistory();
    }

    private boolean goBack() {
        if (page == null || !page.canGoBack()) return false;
        page.goBack();
        return true;
    }

    @SuppressWarnings("deprecation") // For platform back gestures on Android 11 and 12.
    @Override
    public void onBackPressed() {
        if (!goBack()) super.onBackPressed();
    }

    /** Folding, turning or another window size. The page stays; only its measures are taken again. */
    @Override
    public void onConfigurationChanged(Configuration now) {
        super.onConfigurationChanged(now);
        shell.measure();
    }

    @Override
    protected void onStart() {
        super.onStart();
        shell.start();
    }

    @Override
    protected void onPause() {
        frame.setVisibility(View.INVISIBLE);
        if (page != null) page.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (page != null) page.onResume();
        frame.setVisibility(View.VISIBLE);
    }

    /** The app is out of sight. A permission question alone does not come here. */
    @Override
    protected void onStop() {
        voice.leave();
        shell.stop();
        super.onStop();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == Voice.PERMISSION) {
            voice.answer(results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED);
        }
    }

    @Override
    protected void onDestroy() {
        shop.close();
        disposePage();
        super.onDestroy();
    }
}
