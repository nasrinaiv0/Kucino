package androidx.window.extensions;

/**
 * Stand-in for the library a phone's maker puts on the phone, with the few names Fold.java asks for.
 * They were read in the source of Jetpack androidx.window 1.5.1, which asks for the same ones.
 */
public final class WindowExtensionsProvider {
    public static WindowExtensions extensions;

    private WindowExtensionsProvider() {}

    public static WindowExtensions getWindowExtensions() {
        if (extensions == null) throw new UnsupportedOperationException("No bend on this phone");
        return extensions;
    }
}
