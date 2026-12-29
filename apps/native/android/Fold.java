package dev.kucino.recipes.demo;

import android.app.Activity;
import android.graphics.Rect;
import java.lang.reflect.Method;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

/**
 * Where the screen bends while a folding phone stands half open.
 *
 * <p>Android itself has no call for this. The phone's maker puts a library on the phone, which the
 * manifest asks for, and Jetpack WindowManager is a wrapper around it. This asks the same library
 * for the one thing the page needs, in the form that is there since its first version, so the app
 * carries no library of its own. Where it is missing or different, there is no bend to tell of.
 */
final class Fold {
    private static final String LIBRARY = "androidx.window.extensions.";
    private static final int HALF_OPENED = 2;
    private static final int HINGE = 2;

    private final Activity activity;
    private final Runnable changed;
    private final Consumer<Object> heard = this::hear;
    private Object source;
    private Method remove;
    private Rect bend;

    Fold(Activity activity, Runnable changed) {
        this.activity = activity;
        this.changed = changed;
    }

    /** In the window's pixels, or null while the screen is flat. */
    Rect bend() { return bend; }

    /** The library answers at once with how things are, and again on every change. */
    void start() {
        try {
            Object library = type("WindowExtensionsProvider").getMethod("getWindowExtensions").invoke(null);
            Object layouts = type("WindowExtensions").getMethod("getWindowLayoutComponent").invoke(library);
            if (layouts == null) return;
            Class<?> component = type("layout.WindowLayoutComponent");
            remove = component.getMethod("removeWindowLayoutInfoListener", Consumer.class);
            component.getMethod("addWindowLayoutInfoListener", Activity.class, Consumer.class)
                    .invoke(layouts, activity, heard);
            source = layouts;
        } catch (ReflectiveOperationException | RuntimeException | LinkageError absent) {
            source = null;
        }
    }

    void stop() {
        if (source == null) return;
        try {
            remove.invoke(source, heard);
        } catch (ReflectiveOperationException | RuntimeException ignored) {
            // Then it goes on talking to a page that knows it already.
        }
        source = null;
    }

    private Class<?> type(String name) throws ClassNotFoundException {
        return Class.forName(LIBRARY + name, true, activity.getClassLoader());
    }

    /** The library does not say on which thread it speaks. */
    private void hear(Object layout) {
        Rect found = null;
        try {
            Class<?> folding = type("layout.FoldingFeature");
            List<?> parts = (List<?>) type("layout.WindowLayoutInfo").getMethod("getDisplayFeatures").invoke(layout);
            for (Object part : parts) {
                if (found == null && folding.isInstance(part) && divides(folding, part)) {
                    found = new Rect((Rect) folding.getMethod("getBounds").invoke(part));
                }
            }
        } catch (ReflectiveOperationException | RuntimeException | LinkageError unknown) {
            found = null;
        }
        Rect now = found;
        activity.runOnUiThread(() -> {
            bend = now;
            changed.run();
        });
    }

    /** A bendable screen divides while half open. Two screens with a hinge between them always do. */
    private static boolean divides(Class<?> folding, Object part) throws ReflectiveOperationException {
        return Integer.valueOf(HALF_OPENED).equals(folding.getMethod("getState").invoke(part))
                || Integer.valueOf(HINGE).equals(folding.getMethod("getType").invoke(part));
    }

    /** `x,y,width,height` in the page's points, counted from its corner, or `-`. */
    static String said(Rect bend, int left, int top, float point) {
        if (bend == null || bend.width() < 0 || bend.height() < 0 || bend.width() + bend.height() == 0) return "-";
        return String.format(Locale.ROOT, "%.2f,%.2f,%.2f,%.2f", (bend.left - left) / point,
                (bend.top - top) / point, bend.width() / point, bend.height() / point);
    }
}
