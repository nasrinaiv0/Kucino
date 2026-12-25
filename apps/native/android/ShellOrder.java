package dev.kucino.recipes.demo;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What the page may ask of the app around it, in the same words as on iOS. The rest is refused. */
enum ShellOrder {
    /** A small knock in the hand, for a step or for something sent. */
    TICK, TAP,
    /** The theme now in use. The accent comes along for iOS and has no use here. */
    SYSTEM, LIGHT, DARK,
    /** The page is ready to draw behind the system bars and wants to know their size. */
    EDGES;

    private static final Pattern WORDS = Pattern.compile(
            "touch:(tick|tap)|look:(system|light|dark):#[0-9a-fA-F]{6}|(edges)");

    static ShellOrder of(String text) {
        Matcher words = WORDS.matcher(text == null ? "" : text);
        if (!words.matches()) return null;
        for (int part = 1; part <= words.groupCount(); part++) {
            if (words.group(part) != null) return valueOf(words.group(part).toUpperCase(java.util.Locale.ROOT));
        }
        return null;
    }
}
