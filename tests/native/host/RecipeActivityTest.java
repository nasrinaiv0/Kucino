package dev.kucino.recipes.demo;

import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ServiceWorkerWebSettings;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.widget.Button;
import android.window.WindowOnBackInvokedDispatcher;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Map;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.shadows.ShadowAlertDialog;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

// This exercises the Activity and its callbacks. WebView and the worker provider are test doubles.
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, shadows = RecipeActivityTest.Workers.class)
public final class RecipeActivityTest {
    @Implements(ServiceWorkerController.class)
    public static final class Workers {
        static boolean exists = true;
        static ServiceWorkerClient client;

        @Implementation
        @SuppressWarnings("deprecation")
        protected static ServiceWorkerController getInstance() {
            if (!exists) throw new UnsupportedOperationException();
            return new ServiceWorkerController() {
                @Override public ServiceWorkerWebSettings getServiceWorkerWebSettings() {
                    return new WorkerSettings();
                }
                @Override public void setServiceWorkerClient(ServiceWorkerClient c) {
                    client = c;
                }
            };
        }
    }

    static final class WorkerSettings extends ServiceWorkerWebSettings {
        @Override public void setCacheMode(int mode) {}
        @Override public int getCacheMode() { return 0; }
        @Override public void setBlockNetworkLoads(boolean block) {}
        @Override public boolean getBlockNetworkLoads() { return false; }
        @Override public void setAllowContentAccess(boolean value) { assertFalse(value); }
        @Override public boolean getAllowContentAccess() { return false; }
        @Override public void setAllowFileAccess(boolean value) { assertFalse(value); }
        @Override public boolean getAllowFileAccess() { return false; }
    }

    record Request(String uri, boolean gesture, boolean redirect, boolean main, String method)
            implements WebResourceRequest {
        @Override public Uri getUrl() { return Uri.parse(uri); }
        @Override public boolean isForMainFrame() { return main; }
        @Override public boolean isRedirect() { return redirect; }
        @Override public boolean hasGesture() { return gesture; }
        @Override public String getMethod() { return method; }
        @Override public Map<String, String> getRequestHeaders() { return Collections.emptyMap(); }
    }

    private static ViewGroup frame(RecipeActivity activity) {
        ViewGroup content = activity.findViewById(android.R.id.content);
        return (ViewGroup) content.getChildAt(0);
    }

    private static void retry(RecipeActivity activity) {
        ArrayList<View> buttons = new ArrayList<>();
        frame(activity).findViewsWithText(buttons, activity.getString(R.string.retry), View.FIND_VIEWS_WITH_TEXT);
        assertEquals(1, buttons.size());
        assertTrue(buttons.get(0) instanceof Button);
        buttons.get(0).performClick();
    }

    @Test
    public void unsupportedProviderFailsClosed() {
        Workers.exists = false;
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            assertFalse(frame(controller.get()).getChildAt(0) instanceof WebView);
            Workers.exists = true;
            retry(controller.get());
            assertTrue(frame(controller.get()).getChildAt(0) instanceof WebView);
        } finally {
            Workers.exists = true;
        }
    }

    @Test
    public void ignoresExternalLaunchAndRestrictsPage() {
        Intent bad = new Intent(Intent.ACTION_VIEW, Uri.parse("https://evil.invalid/"));
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class, bad).setup()) {
            RecipeActivity activity = controller.get();
            WebView web = (WebView) frame(activity).getChildAt(0);
            assertEquals(Navigation.HOME, shadowOf(web).getLastLoadedUrl());
            assertFalse(web.getSettings().getAllowFileAccess());
            assertFalse(web.getSettings().getAllowContentAccess());
            assertTrue(web.getSettings().getJavaScriptEnabled());
            assertTrue(web.getSettings().getDomStorageEnabled());
            WebViewClient client = shadowOf(web).getWebViewClient();
            Request remote = new Request("https://evil.invalid/", true, false, false, "GET");
            Request local = new Request(Navigation.HOME + "v1/demo", false, false, false, "POST");
            assertEquals(403, client.shouldInterceptRequest(web, remote).getStatusCode());
            assertEquals(403, Workers.client.shouldInterceptRequest(remote).getStatusCode());
            assertNull(client.shouldInterceptRequest(web, local));
            assertNull(Workers.client.shouldInterceptRequest(local));
            assertTrue(client.shouldOverrideUrlLoading(web,
                    new Request(local.uri(), true, false, true, "GET")));
            assertFalse(client.shouldOverrideUrlLoading(web,
                    new Request(Navigation.HOME + "#/recipe/adobo", true, false, true, "GET")));
        }
    }

    @Test
    public void videoPlaysOnlyInsideTheRecipePage() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            WebView web = (WebView) frame(controller.get()).getChildAt(0);
            WebViewClient client = shadowOf(web).getWebViewClient();
            String player = "https://www.youtube-nocookie.com/embed/FWjp0ieChzs?autoplay=1";
            Request inside = new Request(player, false, false, false, "GET");
            Request instead = new Request(player, true, false, true, "GET");
            Request media = new Request("https://rr4---sn-a.googlevideo.com/videoplayback",
                    false, false, false, "POST");
            Request fake = new Request("https://a.googlevideo.com.evil.invalid/", false, false, false, "GET");
            assertNull(client.shouldInterceptRequest(web, inside));
            assertNull(client.shouldInterceptRequest(web, media));
            assertFalse(client.shouldOverrideUrlLoading(web, inside));
            // The player may not replace the page, and a lookalike host gets nothing.
            assertEquals(403, client.shouldInterceptRequest(web, instead).getStatusCode());
            assertTrue(client.shouldOverrideUrlLoading(web, instead));
            assertEquals(403, client.shouldInterceptRequest(web, fake).getStatusCode());
            // The offline worker belongs to the recipes and has no business with video.
            assertEquals(403, Workers.client.shouldInterceptRequest(inside).getStatusCode());
            assertEquals(403, Workers.client.shouldInterceptRequest(media).getStatusCode());
            assertNull(ShadowAlertDialog.getLatestAlertDialog());
        }
    }

    @Test
    public void sourceNeedsTapAndNativeConfirmation() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            RecipeActivity activity = controller.get();
            WebView web = (WebView) frame(activity).getChildAt(0);
            WebViewClient client = shadowOf(web).getWebViewClient();
            String source = "https://creativecommons.org/licenses/by-sa/4.0/";
            assertTrue(client.shouldOverrideUrlLoading(web, new Request(source, false, false, true, "GET")));
            assertTrue(client.shouldOverrideUrlLoading(web, new Request(source, true, true, true, "GET")));
            assertTrue(client.shouldOverrideUrlLoading(web, new Request(source, true, false, false, "GET")));
            assertTrue(client.shouldOverrideUrlLoading(web, new Request(source, true, false, true, "POST")));
            assertNull(ShadowAlertDialog.getLatestAlertDialog());
            assertTrue(client.shouldOverrideUrlLoading(web, new Request(source, true, false, true, "GET")));
            AlertDialog dialog = ShadowAlertDialog.getLatestAlertDialog();
            assertNotNull(dialog);
            assertNull(shadowOf(activity).getNextStartedActivity());
            dialog.cancel();
            shadowOf(Looper.getMainLooper()).idle();
            assertNull(shadowOf(activity).getNextStartedActivity());
            assertTrue(client.shouldOverrideUrlLoading(web, new Request(source, true, false, true, "GET")));
            ShadowAlertDialog.getLatestAlertDialog().getButton(AlertDialog.BUTTON_POSITIVE).performClick();
            shadowOf(Looper.getMainLooper()).idle();
            Intent intent = shadowOf(activity).getNextStartedActivity();
            assertEquals(Intent.ACTION_VIEW, intent.getAction());
            assertTrue(intent.hasCategory(Intent.CATEGORY_BROWSABLE));
            assertEquals(source, intent.getDataString());
        }
    }

    @Test
    public void nativePrivacySettings() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            RecipeActivity activity = controller.get();
            WebView web = (WebView) frame(activity).getChildAt(0);
            assertEquals(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS, web.getImportantForAutofill());
            assertEquals(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS,
                    web.getImportantForContentCapture());
            assertFalse(CookieManager.getInstance().acceptThirdPartyCookies(web));
            assertFalse(web.getSettings().getJavaScriptCanOpenWindowsAutomatically());
            assertTrue(web.getSettings().getMediaPlaybackRequiresUserGesture());
            assertEquals(WebSettings.MIXED_CONTENT_NEVER_ALLOW, web.getSettings().getMixedContentMode());
            assertNull(web.getWebChromeClient());
            assertNull(shadowOf(web).getLastEvaluatedJavascript());
        }
    }

    @Test
    public void systemBackDismissesSheetBeforeLeavingActivity() {
        // Binary resource mode skips the predictive-back flag in Robolectric's
        // synthetic ApplicationInfo. Mirror the manifest checked by check.py.
        org.robolectric.RuntimeEnvironment.getApplication().getApplicationInfo()
                .setEnableOnBackInvokedCallback(true);
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            RecipeActivity activity = controller.get();
            WebView web = (WebView) frame(activity).getChildAt(0);
            String detail = Navigation.HOME + "#/recipe/aglio";
            // Robolectric records loadUrl separately from the history stack.
            // Model a completed home load, navigation to a detail, then a sheet
            // that pushes the same URL as the current detail.
            assertEquals(Navigation.HOME, shadowOf(web).getLastLoadedUrl());
            shadowOf(web).pushEntryToHistory(Navigation.HOME);
            shadowOf(web).pushEntryToHistory(detail);
            shadowOf(web).pushEntryToHistory(detail);
            // The Activity delegates to this window through a proxy on API 35.
            WindowOnBackInvokedDispatcher dispatcher = web.getViewRootImpl().getOnBackInvokedDispatcher();
            assertTrue(dispatcher.isOnBackInvokedCallbackEnabled());
            assertNotNull(dispatcher.getTopCallback());
            dispatcher.getTopCallback().onBackInvoked();
            assertEquals(1, shadowOf(web).getGoBackInvocations());
            assertEquals(detail, web.getUrl());
            assertFalse(shadowOf(activity).isTaskMovedToBack());
            dispatcher.getTopCallback().onBackInvoked();
            assertEquals(Navigation.HOME, web.getUrl());
            assertFalse(shadowOf(activity).isTaskMovedToBack());
            dispatcher.getTopCallback().onBackInvoked();
            shadowOf(Looper.getMainLooper()).idle();
            assertEquals(2, shadowOf(web).getGoBackInvocations());
            assertFalse(web.canGoBack());
            assertTrue("Back callback " + dispatcher.getTopCallback() + ", finishing " + activity.isFinishing(),
                    shadowOf(activity).isTaskMovedToBack());
        }
    }

    @Test
    public void webHistoryThenResumeAndRendererRecovery() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            RecipeActivity activity = controller.get();
            WebView web = (WebView) frame(activity).getChildAt(0);
            String detail = Navigation.HOME + "#/recipe/aglio";
            shadowOf(web).pushEntryToHistory(detail);
            shadowOf(web).pushEntryToHistory(detail + "/ingredients");
            activity.onBackPressed();
            assertEquals(1, shadowOf(web).getGoBackInvocations());
            assertEquals(detail, web.getUrl());
            assertFalse(activity.isFinishing());
            controller.pause();
            assertEquals(View.INVISIBLE, frame(activity).getVisibility());
            assertTrue(shadowOf(web).wasOnPauseCalled());
            controller.resume();
            assertEquals(View.VISIBLE, frame(activity).getVisibility());
            assertSame(web, frame(activity).getChildAt(0));
            assertTrue(shadowOf(web).getWebViewClient().onRenderProcessGone(web, null));
            shadowOf(Looper.getMainLooper()).idle();
            retry(activity);
            WebView fresh = (WebView) frame(activity).getChildAt(0);
            assertNotSame(web, fresh);
            assertEquals(Navigation.HOME, shadowOf(fresh).getLastLoadedUrl());
        }
    }
}
