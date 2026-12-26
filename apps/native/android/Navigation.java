package dev.kucino.recipes.demo;

import java.util.Set;
import java.util.regex.Pattern;

final class Navigation {
    static final String ORIGIN = "http://127.0.0.1:4173";
    static final String HOME = ORIGIN + "/";
    enum Action { PAGE, PLAYER, SOURCE, BLOCK }

    // YouTube's privacy-enhanced player, one named video at a time.
    private static final Pattern PLAYER = Pattern.compile(
            "https://www\\.youtube-nocookie\\.com/embed/[A-Za-z0-9_-]{11}(\\?.*)?");
    // Every host that player asks for, advertising included: YouTube's terms forbid altering it.
    private static final Pattern VIDEO = Pattern.compile("https://(www\\.youtube-nocookie\\.com"
            + "|www\\.youtube\\.com|[a-z0-9-]+\\.googlevideo\\.com|i\\.ytimg\\.com|yt3\\.ggpht\\.com"
            + "|jnn-pa\\.googleapis\\.com|www\\.google\\.com|www\\.gstatic\\.com|fonts\\.gstatic\\.com"
            + "|static\\.doubleclick\\.net|googleads\\.g\\.doubleclick\\.net)/.*");

    private final Set<String> sources;

    Navigation(Set<String> sources) {
        this.sources = sources;
    }

    static boolean isPage(String url) {
        return HOME.equals(url) || (url != null && url.startsWith(HOME + "#"));
    }

    // The slash terminating the literal authority is part of this comparison.
    static boolean isResource(String url) {
        return url != null && url.startsWith(HOME);
    }

    static boolean isPlayer(String url) {
        return url != null && PLAYER.matcher(url).matches();
    }

    static boolean isVideo(String url) {
        return url != null && VIDEO.matcher(url).matches();
    }

    Action decide(String url, boolean main, boolean get, boolean tapped) {
        if (!get || url == null) return Action.BLOCK;
        if (!main) return isPlayer(url) ? Action.PLAYER : Action.BLOCK;
        if (isPage(url)) return Action.PAGE;
        return tapped && url.startsWith("https://") && sources.contains(url)
                ? Action.SOURCE : Action.BLOCK;
    }
}
