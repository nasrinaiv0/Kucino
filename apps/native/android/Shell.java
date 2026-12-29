package dev.kucino.recipes.demo;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.util.Locale;
import java.util.function.Consumer;

/**
 * Gives the page the parts of Android that a web page cannot reach: the size of the system bars,
 * so it can draw behind them, where the screen bends, bar icons that suit its theme, and a knock
 * in the hand.
 *
 * <p>They talk over a private channel, handed only to the page itself. An injected object would
 * be open to every frame, the video player's included.
 */
final class Shell {
    /** The word that tells the page this channel comes from the app (apps/mobile/shell/phone.ts). */
    static final String HELLO = "kucino-shell";

    private final Activity activity;
    private final View frame;
    private final Consumer<String> voice;
    private WebView page;
    private WebMessagePort port;
    /** Whether the page keeps clear of the bars itself. Until it says so, the frame does. */
    private boolean edges;
    private final Fold fold;
    /** What the page was last told of the bend. Nothing until it has asked. */
    private String room;

    @SuppressWarnings("deprecation") // Android 15 enforces edge-to-edge automatically.
    Shell(Activity activity, View frame, Consumer<String> voice) {
        this.activity = activity;
        this.frame = frame;
        this.voice = voice;
        if (Build.VERSION.SDK_INT < 35) activity.getWindow().setDecorFitsSystemWindows(false);
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            fit(insets);
            return WindowInsets.CONSUMED;
        });
        fold = new Fold(activity, this::tellRoom);
        // The bend is told from the page's own corner, which moves with the frame.
        frame.addOnLayoutChangeListener((view, l, t, r, b, wasL, wasT, wasR, wasB) -> tellRoom());
        frame.requestApplyInsets();
    }

    void start() { fold.start(); }

    void stop() { fold.stop(); }

    /** The window has another size or density, so everything told in points is no longer true. */
    void measure() {
        frame.requestApplyInsets();
        tellRoom();
    }

    /** The tabs stand where the page itself puts them on Android, so it is only told of the bend. */
    private void tellRoom() {
        if (room == null) return;
        int[] corner = new int[2];
        page.getLocationInWindow(corner);
        String now = "room:-:0:" + Fold.said(fold.bend(), corner[0], corner[1],
                activity.getResources().getDisplayMetrics().density);
        if (now.equals(room)) return;
        room = now;
        say(now);
    }

    private void fit(WindowInsets insets) {
        Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
        if (!edges) {
            Insets all = Insets.max(bars, keyboard);
            frame.setPadding(all.left, all.top, all.right, all.bottom);
            return;
        }
        // The keyboard still takes its room from the page, bar included.
        frame.setPadding(0, 0, 0, keyboard.bottom);
        float point = activity.getResources().getDisplayMetrics().density;
        say(String.format(Locale.ROOT, "edges:%.2f,%.2f,%.2f,%.2f", bars.left / point, bars.top / point,
                bars.right / point, keyboard.bottom > 0 ? 0f : bars.bottom / point));
    }

    /** Opens the channel. Called once for each page, when it has loaded. */
    void link(WebView loaded) {
        unlink();
        WebMessagePort[] ends = loaded.createWebMessageChannel();
        if (ends == null || ends.length != 2) return;
        page = loaded;
        port = ends[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override
            public void onMessage(WebMessagePort from, WebMessage message) {
                if (from == port) receive(message.getData());
            }
        });
        loaded.postWebMessage(new WebMessage(HELLO, new WebMessagePort[] {ends[1]}), Uri.parse(Navigation.ORIGIN));
    }

    void unlink() {
        if (port != null) port.close();
        port = null;
        if (page != null) page.setKeepScreenOn(false);
        page = null;
        edges = false;
        room = null;
        frame.requestApplyInsets();
    }

    private void say(String message) {
        if (port != null) port.postMessage(new WebMessage(message));
    }

    private void receive(String message) {
        // Voice orders carry text, so they come as JSON.
        if (message != null && message.startsWith("{")) {
            voice.accept(message);
            return;
        }
        ShellOrder order = ShellOrder.of(message);
        if (order == null) return;
        switch (order) {
            // Android stays silent by itself where the person turned this off.
            case TICK -> page.performHapticFeedback(Build.VERSION.SDK_INT >= 34
                    ? HapticFeedbackConstants.SEGMENT_TICK : HapticFeedbackConstants.CLOCK_TICK);
            case TAP -> page.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK);
            case DONE -> page.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
            case ON -> page.setKeepScreenOn(true);
            case OFF -> page.setKeepScreenOn(false);
            case EDGES -> {
                edges = true;
                frame.requestApplyInsets();
            }
            case ROOM -> {
                // Asked again, it is told again.
                room = "";
                tellRoom();
            }
            case SYSTEM -> dress(activity.getResources().getConfiguration().isNightModeActive());
            case LIGHT -> dress(false);
            case DARK -> dress(true);
        }
    }

    private void dress(boolean dark) {
        Configuration look = new Configuration(activity.getResources().getConfiguration());
        look.uiMode = look.uiMode & ~Configuration.UI_MODE_NIGHT_MASK
                | (dark ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        int surface = activity.createConfigurationContext(look).getColor(R.color.surface);
        frame.setBackgroundColor(surface);
        page.setBackgroundColor(surface);
        int bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        WindowInsetsController controller = activity.getWindow().getInsetsController();
        if (controller != null) controller.setSystemBarsAppearance(dark ? 0 : bars, bars);
    }
}
