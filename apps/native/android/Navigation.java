package dev.kucino.recipes.demo;

import java.util.Set;

final class Navigation {
    static final String HOME = "http://127.0.0.1:4173/";
    enum Action { PAGE, SOURCE, BLOCK }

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

    Action decide(String url, boolean main, boolean get, boolean tapped) {
        if (!main || !get || url == null) return Action.BLOCK;
        if (isPage(url)) return Action.PAGE;
        return tapped && url.startsWith("https://") && sources.contains(url)
                ? Action.SOURCE : Action.BLOCK;
    }
}
