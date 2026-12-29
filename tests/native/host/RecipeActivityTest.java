package dev.kucino.recipes.demo;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.graphics.Rect;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ServiceWorkerWebSettings;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.widget.Button;
import android.window.WindowOnBackInvokedDispatcher;
import androidx.window.extensions.WindowExtensionsProvider;
import androidx.window.extensions.layout.FoldingFeature;
import androidx.window.extensions.layout.WindowLayoutComponent;
import androidx.window.extensions.layout.WindowLayoutInfo;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Consumer;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowAlertDialog;
import org.robolectric.shadows.ShadowSpeechRecognizer;
import org.robolectric.shadows.ShadowTextToSpeech;
import org.robolectric.shadows.ShadowWebView;
import org.robolectric.util.ReflectionHelpers;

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
@Config(sdk = 35, shadows = {RecipeActivityTest.Workers.class, RecipeActivityTest.Page.class,
        RecipeActivityTest.Mouth.class})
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

    /** The app's end of the channel to the page, and what the page was handed. */
    static final class Port extends WebMessagePort {
        final List<String> sent = new ArrayList<>();
        WebMessageCallback callback;
        boolean closed;

        @Override public void postMessage(WebMessage message) { sent.add(message.getData()); }
        @Override public void close() { closed = true; }
        @Override public void setWebMessageCallback(WebMessageCallback callback) { this.callback = callback; }
        @Override public void setWebMessageCallback(WebMessageCallback callback, Handler handler) {
            this.callback = callback;
        }
        void say(String text) { callback.onMessage(this, new WebMessage(text)); }
    }

    @Implements(WebView.class)
    public static final class Page extends ShadowWebView {
        final Port port = new Port();
        final Port other = new Port();
        WebMessage hello;
        Uri origin;

        @Implementation
        protected WebMessagePort[] createWebMessageChannel() { return new WebMessagePort[] {port, other}; }
        @Implementation
        protected void postWebMessage(WebMessage message, Uri target) {
            hello = message;
            origin = target;
        }
    }

    /** Speaks until it is told that it has finished. Robolectric's own finishes at once. */
    @Implements(TextToSpeech.class)
    public static final class Mouth extends ShadowTextToSpeech {
        static String speaking;
        static String id;

        @Implementation
        @Override protected int speak(CharSequence text, int queue, Bundle settings, String utterance) {
            speaking = text.toString();
            id = utterance;
            return TextToSpeech.SUCCESS;
        }
        @Implementation
        @Override protected int stop() {
            speaking = null;
            return TextToSpeech.SUCCESS;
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

    private static String opened(ActivityController<RecipeActivity> controller) {
        return shadowOf((WebView) frame(controller.get()).getChildAt(0)).getLastLoadedUrl();
    }

    @Test
    public void comesBackToThePageThatWasLeft() {
        String recipe = Navigation.HOME + "#/recipe/adobo";
        Bundle state = new Bundle();
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            assertEquals(Navigation.HOME, opened(controller));
            shadowOf((WebView) frame(controller.get()).getChildAt(0)).pushEntryToHistory(recipe);
            controller.saveInstanceState(state);
        }
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup(state)) {
            assertEquals(recipe, opened(controller));
        }
        // Anything but a page of Kucino's own is left aside.
        state.putString("place", "https://evil.invalid/#/recipe/adobo");
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup(state)) {
            assertEquals(Navigation.HOME, opened(controller));
        }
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
            WebViewClient client = shadowOf(web).getWebViewClient();
            WindowOnBackInvokedDispatcher dispatcher = web.getViewRootImpl().getOnBackInvokedDispatcher();
            assertTrue(dispatcher.isOnBackInvokedCallbackEnabled());
            // With nothing to go back to, Android keeps the gesture and shows its own way home.
            Object system = dispatcher.getTopCallback();
            client.doUpdateVisitedHistory(web, detail, false);
            assertNotSame(system, dispatcher.getTopCallback());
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
            // The page has not reported its history yet, so the press still must not be lost.
            assertTrue("Back callback " + dispatcher.getTopCallback() + ", finishing " + activity.isFinishing(),
                    shadowOf(activity).isTaskMovedToBack());
            client.doUpdateVisitedHistory(web, Navigation.HOME, false);
            assertSame(system, dispatcher.getTopCallback());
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
            // Android took the renderer: the page comes back by itself, where it was.
            assertTrue(shadowOf(web).getWebViewClient().onRenderProcessGone(web, null));
            shadowOf(Looper.getMainLooper()).idle();
            assertEquals(1, frame(activity).getChildCount());
            WebView again = (WebView) frame(activity).getChildAt(0);
            assertNotSame(web, again);
            assertEquals(detail, shadowOf(again).getLastLoadedUrl());
            // A second time at once is a page that cannot stay, so the person is asked.
            assertTrue(shadowOf(again).getWebViewClient().onRenderProcessGone(again, null));
            shadowOf(Looper.getMainLooper()).idle();
            retry(activity);
            WebView fresh = (WebView) frame(activity).getChildAt(0);
            assertNotSame(again, fresh);
            assertEquals(detail, shadowOf(fresh).getLastLoadedUrl());
        }
    }

    private static Page load(WebView web) {
        Page page = Shadow.extract(web);
        page.pushEntryToHistory(Navigation.HOME);
        page.getWebViewClient().onPageStarted(web, Navigation.HOME, null);
        page.getWebViewClient().onPageFinished(web, Navigation.HOME);
        return page;
    }

    @Test
    public void onlyThePageItselfGetsTheChannel() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            WebView web = (WebView) frame(controller.get()).getChildAt(0);
            Page page = load(web);
            assertEquals(Shell.HELLO, page.hello.getData());
            assertSame(page.other, page.hello.getPorts()[0]);
            assertEquals("http://127.0.0.1:4173", page.origin.toString());
            // A step within the page keeps its channel.
            page.hello = null;
            page.getWebViewClient().onPageFinished(web, Navigation.HOME + "#/explore");
            assertNull(page.hello);
            page.port.say("touch:buzz");
            page.port.say(null);
            assertEquals(-1, page.lastHapticFeedbackPerformed());
            page.port.say("touch:tick");
            assertEquals(HapticFeedbackConstants.SEGMENT_TICK, page.lastHapticFeedbackPerformed());
            page.port.say("touch:tap");
            assertEquals(HapticFeedbackConstants.CONTEXT_CLICK, page.lastHapticFeedbackPerformed());
            page.port.say("touch:done");
            assertEquals(HapticFeedbackConstants.CONFIRM, page.lastHapticFeedbackPerformed());
            page.port.say("awake:on");
            assertTrue(web.getKeepScreenOn());
            page.port.say("awake:off");
            assertFalse(web.getKeepScreenOn());
        }
    }

    @Test
    public void barsPassFromTheFrameToThePage() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            RecipeActivity activity = controller.get();
            ViewGroup frame = frame(activity);
            WindowInsets bars = new WindowInsets.Builder()
                    .setInsets(WindowInsets.Type.systemBars(), Insets.of(0, 24, 0, 48)).build();
            WindowInsets typing = new WindowInsets.Builder(bars)
                    .setInsets(WindowInsets.Type.ime(), Insets.of(0, 0, 0, 300)).build();
            frame.dispatchApplyWindowInsets(bars);
            assertEquals(24, frame.getPaddingTop());
            assertEquals(48, frame.getPaddingBottom());
            Page page = load((WebView) frame.getChildAt(0));
            page.port.say("edges");
            frame.dispatchApplyWindowInsets(bars);
            assertEquals(0, frame.getPaddingTop());
            assertEquals(0, frame.getPaddingBottom());
            float point = activity.getResources().getDisplayMetrics().density;
            assertEquals(String.format(Locale.ROOT, "edges:0.00,%.2f,0.00,%.2f", 24 / point, 48 / point),
                    page.port.sent.get(page.port.sent.size() - 1));
            frame.dispatchApplyWindowInsets(typing);
            assertEquals(300, frame.getPaddingBottom());
            assertTrue(page.port.sent.get(page.port.sent.size() - 1).endsWith(",0.00"));

            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
            page.port.say("look:dark:#e6b15b");
            assertEquals(0xFF231610, ((ColorDrawable) frame.getBackground()).getColor());
            assertEquals(0, activity.getWindow().getInsetsController().getSystemBarsAppearance() & light);
            page.port.say("look:light:#9e472a");
            assertEquals(0xFFFBF7F2, ((ColorDrawable) frame.getBackground()).getColor());
            assertEquals(light, activity.getWindow().getInsetsController().getSystemBarsAppearance() & light);
        }
    }

    /** The library of a folding phone's maker. It answers at once, as the real one does. */
    private static final class Bends implements WindowLayoutComponent {
        final List<Consumer<WindowLayoutInfo>> heard = new ArrayList<>();
        WindowLayoutInfo now = new WindowLayoutInfo(List.of());

        @Override public void addWindowLayoutInfoListener(Activity activity, Consumer<WindowLayoutInfo> consumer) {
            heard.add(consumer);
            consumer.accept(now);
        }
        @Override public void removeWindowLayoutInfoListener(Consumer<WindowLayoutInfo> consumer) {
            assertTrue(heard.remove(consumer));
        }
        void bend(int type, int state, Rect bounds) {
            now = new WindowLayoutInfo(List.of(() -> new Rect(0, 0, 9, 9), new FoldingFeature(bounds, type, state)));
            for (Consumer<WindowLayoutInfo> one : List.copyOf(heard)) one.accept(now);
            shadowOf(Looper.getMainLooper()).idle();
        }
    }

    @Test
    public void bendPassesFromThePhoneToThePage() {
        Bends bends = new Bends();
        WindowExtensionsProvider.extensions = () -> bends;
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            assertEquals(1, bends.heard.size());
            ViewGroup frame = frame(controller.get());
            Page page = load((WebView) frame.getChildAt(0));
            // A page that has not asked is told nothing.
            bends.bend(FoldingFeature.TYPE_FOLD, FoldingFeature.STATE_HALF_OPENED, new Rect(100, 0, 100, 400));
            assertEquals(List.of(), page.port.sent);
            page.port.say("edges");
            page.port.say("room");
            List<String> sent = page.port.sent;
            float point = controller.get().getResources().getDisplayMetrics().density;
            String book = String.format(Locale.ROOT, "room:-:0:%.2f,0.00,0.00,%.2f", 100 / point, 400 / point);
            assertEquals(book, sent.get(sent.size() - 1));
            // The size of the bars comes in between, once the window has laid itself out.
            shadowOf(Looper.getMainLooper()).idle();
            // The same again is not said twice.
            int before = sent.size();
            bends.bend(FoldingFeature.TYPE_FOLD, FoldingFeature.STATE_HALF_OPENED, new Rect(100, 0, 100, 400));
            assertEquals(before, sent.size());
            // Lying flat there is no bend. Two screens with a hinge between them are always two.
            bends.bend(FoldingFeature.TYPE_FOLD, FoldingFeature.STATE_FLAT, new Rect(100, 0, 100, 400));
            assertEquals("room:-:0:-", sent.get(sent.size() - 1));
            bends.bend(FoldingFeature.TYPE_HINGE, FoldingFeature.STATE_FLAT, new Rect(0, 200, 300, 220));
            assertEquals(String.format(Locale.ROOT, "room:-:0:0.00,%.2f,%.2f,%.2f", 200 / point, 300 / point,
                    20 / point), sent.get(sent.size() - 1));
            controller.pause().stop();
            assertTrue(bends.heard.isEmpty());
            controller.restart().resume();
            assertEquals(1, bends.heard.size());
        } finally {
            WindowExtensionsProvider.extensions = null;
        }
    }

    @Test
    public void phoneWithoutABendSaysSo() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            Page page = load((WebView) frame(controller.get()).getChildAt(0));
            page.port.say("room");
            assertEquals(List.of("room:-:0:-"), page.port.sent);
        }
        assertEquals("-", Fold.said(null, 0, 0, 1));
        assertEquals("-", Fold.said(new Rect(5, 5, 5, 5), 0, 0, 1));
        assertEquals("-10.00,40.00,0.00,300.00", Fold.said(new Rect(0, 100, 0, 700), 20, 20, 2));
    }

    @Test
    public void foldingKeepsThePageOpen() throws Exception {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            RecipeActivity activity = controller.get();
            WebView web = (WebView) frame(activity).getChildAt(0);
            Page page = load(web);
            page.port.say("edges");
            page.port.say("room");
            Configuration open = new Configuration(activity.getResources().getConfiguration());
            open.screenWidthDp = 840;
            open.screenHeightDp = 900;
            open.smallestScreenWidthDp = 840;
            open.densityDpi = 420;
            open.screenLayout = Configuration.SCREENLAYOUT_SIZE_XLARGE | Configuration.SCREENLAYOUT_LONG_NO;
            open.colorMode = Configuration.COLOR_MODE_HDR_YES | Configuration.COLOR_MODE_WIDE_COLOR_GAMUT_YES;
            open.keyboard = Configuration.KEYBOARD_QWERTY;
            open.navigation = Configuration.NAVIGATION_TRACKBALL;
            // Robolectric reads configChanges from the manifest: one that is missing makes a new Activity.
            controller.configurationChange(open);
            assertSame(activity, controller.get());
            assertSame(web, frame(controller.get()).getChildAt(0));
            assertFalse(page.port.closed);
        }
    }

    private static String speak(String text) {
        return "{\"do\":\"speak\",\"text\":\"" + text + "\",\"language\":\"en-US\",\"rate\":1}";
    }

    @Test
    public void voiceOrdersAreChecked() {
        assertEquals(VoiceOrder.Kind.SPEAK, VoiceOrder.of(speak("Stir.")).kind);
        assertEquals("a".repeat(2000), VoiceOrder.of(speak("a".repeat(2000))).text);
        assertEquals(VoiceOrder.Kind.PAUSE, VoiceOrder.of("{\"do\":\"pause\"}").kind);
        assertEquals(Locale.forLanguageTag("fil-PH"),
                VoiceOrder.of("{\"do\":\"listen\",\"language\":\"fil-PH\"}").language);
        for (String refused : new String[] {null, "", "{}", "[]", "pause", "{\"do\":\"shout\"}", "{\"do\":5}",
                "{\"do\":\"PAUSE\"}", "{\"do\":\"pause\",\"more\":1}", "{\"do\":\"listen\"}",
                "{\"do\":\"listen\",\"language\":\"en_US\"}", "{\"do\":\"listen\",\"language\":7}",
                speak("  "), speak("a".repeat(2001)), speak("Stir.").replace(":1}", ":3}"),
                speak("Stir.").replace(":1}", ":\"1\"}"), speak("Stir.").replace(",\"rate\":1", ""),
                speak("a".repeat(20000))}) {
            assertNull(refused, VoiceOrder.of(refused));
        }
    }

    @Test
    public void shopOrdersAreChecked() {
        String ana = "11111111-1111-4111-8111-11111111aBcD";
        String buy = "{\"do\":\"buy\",\"plan\":\"yearly\",\"person\":\"" + ana + "\"}";
        assertEquals(ShopOrder.Kind.PLANS, ShopOrder.of("{\"do\":\"plans\"}").kind);
        assertEquals(ShopOrder.Kind.RESTORE, ShopOrder.of("{\"do\":\"restore\"}").kind);
        assertEquals(ShopOrder.Kind.MANAGE, ShopOrder.of("{\"do\":\"manage\"}").kind);
        assertEquals(ShopOrder.Kind.FINISH, ShopOrder.of("{\"do\":\"finish\",\"id\":\"2000000000000077\"}").kind);
        assertEquals("yearly", ShopOrder.of(buy).plan);
        // Google keeps the person in small letters, as the server compares it.
        assertEquals(ana.toLowerCase(Locale.ROOT), ShopOrder.of(buy).person);
        for (String refused : new String[] {null, "", "{}", "plans", "{\"do\":\"sell\"}", "{\"do\":\"PLANS\"}",
                "{\"do\":\"plans\",\"more\":1}", "{\"do\":\"manage\",\"url\":\"https://example.org\"}",
                "{\"do\":\"finish\"}", "{\"do\":\"finish\",\"id\":77}", "{\"do\":\"finish\",\"id\":\"-1\"}",
                buy.replace("yearly", "weekly"), buy.replace("\"yearly\"", "1"), buy.replace(ana, "ana"),
                buy.replace(ana, ana + "0"), buy.replace(ana, ana.replace('-', ' ')),
                buy.replace(",\"plan\":\"yearly\"", ""), buy.replace("}", ",\"price\":\"0\"}"),
                buy.replace("}", " ".repeat(200) + "}")}) {
            assertNull(refused, ShopOrder.of(refused));
        }
        // A voice order is not one of the shop's, and the other way round.
        assertNull(ShopOrder.of("{\"do\":\"pause\"}"));
        assertNull(VoiceOrder.of("{\"do\":\"plans\"}"));
        assertEquals("month", ShopOrder.period("P1M"));
        assertEquals("year", ShopOrder.period("P1Y"));
        for (String other : new String[] {null, "", "P1W", "P3M", "P12M", "p1m"}) assertNull(ShopOrder.period(other));
        // An invented price text, as the store would hand one over.
        assertEquals("{\"plans\":[{\"plan\":\"monthly\",\"price\":\"¤ 1.23\",\"period\":\"month\",\"title\":\"Made-up\"}]}",
                ShopOrder.plans(List.of(ShopOrder.offer("monthly", "¤ 1.23", "month", "Made-up"))));
        assertEquals("{\"bought\":{\"store\":\"google\",\"proof\":\"token\",\"plan\":\"yearly\"}}",
                ShopOrder.bought("token", "yearly"));
        assertEquals("{\"bought\":{\"store\":\"google\",\"proof\":\"token\"}}", ShopOrder.bought("token", null));
        assertEquals("{\"waiting\":true}", ShopOrder.news("waiting", true));
        assertEquals("{\"failed\":\"nothing\"}", ShopOrder.news("failed", "nothing"));
    }

    @Test
    public void shopSellsNothingItWasNotOffered() {
        try (ActivityController<RecipeActivity> controller = Robolectric.buildActivity(RecipeActivity.class)) {
            RecipeActivity activity = controller.setup().get();
            List<String> told = new ArrayList<>();
            Shop shop = new Shop(activity, told::add);
            // Nothing was fetched from the store, so there is nothing to buy and no sheet to show.
            shop.receive(ShopOrder.of("{\"do\":\"buy\",\"plan\":\"monthly\",\"person\":\"11111111-1111-4111-8111-111111111111\"}"));
            assertEquals(List.of("{\"failed\":\"unavailable\"}"), told);
            shop.receive(ShopOrder.of("{\"do\":\"finish\",\"id\":\"1\"}"));
            assertEquals(1, told.size());
            assertNull(shadowOf(activity).getNextStartedActivity());
            // "Manage" leaves for Google Play's own page of this one subscription.
            shop.receive(ShopOrder.of("{\"do\":\"manage\"}"));
            Intent left = shadowOf(activity).getNextStartedActivity();
            assertEquals(Intent.ACTION_VIEW, left.getAction());
            assertEquals("https://play.google.com/store/account/subscriptions?sku=premium&package="
                    + activity.getPackageName(), left.getDataString());
            shop.close();
        }
    }

    /** What the page would see, in order. */
    private static final class Told {
        final List<String> all = new ArrayList<>();
        final Voice voice;
        Told(RecipeActivity activity) { voice = new Voice(activity, all::add); }
        String take() {
            shadowOf(Looper.getMainLooper()).idle();
            String row = String.join(" ", all);
            all.clear();
            return row;
        }
    }

    @Test
    public void speechGoesOnFromTheSameWord() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            ShadowTextToSpeech.addLanguageAvailability(Locale.US);
            Told told = new Told(controller.get());
            told.voice.receive(speak("Stir the onions."));
            ShadowTextToSpeech mouth = shadowOf(ShadowTextToSpeech.getLastTextToSpeechInstance());
            mouth.getOnInitListener().onInit(TextToSpeech.SUCCESS);
            shadowOf(Looper.getMainLooper()).idle();
            assertEquals("Stir the onions.", Mouth.speaking);
            UtteranceProgressListener engine = mouth.getUtteranceProgressListener();
            String first = Mouth.id;
            engine.onRangeStart(first, 5, 8, 0);
            shadowOf(Looper.getMainLooper()).idle();
            told.voice.receive("{\"do\":\"pause\"}");
            assertNull(Mouth.speaking);
            // The engine reports the stop late. The page asked for it and hears nothing.
            engine.onStop(first, true);
            assertEquals("", told.take());
            told.voice.receive("{\"do\":\"resume\"}");
            assertEquals("the onions.", Mouth.speaking);
            engine.onRangeStart(Mouth.id, 4, 10, 0);
            shadowOf(Looper.getMainLooper()).idle();
            // Leaving the app keeps the place, and starts nothing again.
            told.voice.leave();
            assertEquals("{\"event\":\"interrupted\"}", told.take());
            told.voice.receive("{\"do\":\"resume\"}");
            assertEquals("onions.", Mouth.speaking);
            engine.onDone(Mouth.id);
            assertEquals("{\"event\":\"spoken\"}", told.take());
            told.voice.receive("{\"do\":\"resume\"}");
            assertEquals("", told.take());
            told.voice.receive(speak("Hola").replace("en-US", "es"));
            assertEquals("{\"event\":\"unavailable\",\"why\":\"language\"}", told.take());
            told.voice.close();
            assertTrue(mouth.isShutdown());
        }
    }

    private static Bundle result(String text) {
        Bundle results = new Bundle();
        results.putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, new ArrayList<>(List.of(text)));
        return results;
    }

    private static final String LISTEN = "{\"do\":\"listen\",\"language\":\"en-US\"}";

    @Test
    public void listensOnlyOnTheDeviceAndOnlyWhenAllowed() {
        try (ActivityController<RecipeActivity> controller =
                Robolectric.buildActivity(RecipeActivity.class).setup()) {
            RecipeActivity activity = controller.get();
            Told told = new Told(activity);
            ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(false);
            told.voice.receive(LISTEN);
            assertEquals("{\"event\":\"unavailable\",\"why\":\"device\"}", told.take());

            ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(true);
            ReflectionHelpers.setStaticField(Build.VERSION.class, "SDK_INT", 30);
            try {
                told.voice.receive(LISTEN);
            } finally {
                ReflectionHelpers.setStaticField(Build.VERSION.class, "SDK_INT", 35);
            }
            assertEquals("{\"event\":\"unavailable\",\"why\":\"device\"}", told.take());

            told.voice.receive(LISTEN);
            assertEquals(Manifest.permission.RECORD_AUDIO,
                    shadowOf(activity).getLastRequestedPermission().requestedPermissions[0]);
            told.voice.answer(false);
            assertEquals("{\"event\":\"refused\",\"what\":\"microphone\"}", told.take());
            // An answer that comes after the switch was turned off starts nothing.
            told.voice.receive(LISTEN);
            told.voice.receive("{\"do\":\"deafen\"}");
            shadowOf(activity).grantPermissions(Manifest.permission.RECORD_AUDIO);
            told.voice.answer(true);
            assertEquals("", told.take());

            told.voice.receive(LISTEN);
            told.take();
            ShadowSpeechRecognizer ears = shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer());
            assertEquals("en-US", ears.getLastRecognizerIntent().getStringExtra(RecognizerIntent.EXTRA_LANGUAGE));
            assertTrue(ears.getLastRecognizerIntent().getBooleanExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, false));
            ears.triggerOnReadyForSpeech(new Bundle());
            assertEquals("{\"event\":\"listening\",\"on\":true}", told.take());
            ears.triggerOnPartialResults(result("Pause"));
            ears.triggerOnResults(result("pause"));
            assertEquals("{\"event\":\"heard\",\"text\":\"pause\"}", told.take());
            // It goes on listening by itself, without saying so again.
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(1));
            ears.triggerOnReadyForSpeech(new Bundle());
            ears.triggerOnPartialResults(result("continue"));
            assertEquals("{\"event\":\"heard\",\"text\":\"continue\"}", told.take());
            told.voice.leave();
            assertEquals("{\"event\":\"listening\",\"on\":false}", told.take());
            assertTrue(ears.isDestroyed());

            told.voice.receive(LISTEN);
            told.take();
            shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer())
                    .triggerOnError(SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE);
            assertEquals("{\"event\":\"unavailable\",\"why\":\"language\"}", told.take());
        }
    }
}
