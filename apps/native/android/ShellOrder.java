package dev.kucino.recipes.demo;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What the page may ask of the app around it, in the same words as on iOS. The rest is refused. */
enum ShellOrder {
    /** A small knock in the hand, for a step, for something sent, or for a timer that ended. */
    TICK, TAP, DONE,
    /** The theme now in use. The accent comes along for iOS and has no use here. */
    SYSTEM, LIGHT, DARK,
    /** The page is ready to draw behind the system bars and wants to know their size. */
    EDGES,
    /** Where the screen bends, now and each time that changes. */
    ROOM,
    /** A recipe is being cooked, so the screen stays on. Then it may sleep again. */
    ON, OFF;

    private static final Pattern WORDS = Pattern.compile(
            "touch:(tick|tap|done)|look:(system|light|dark):#[0-9a-fA-F]{6}|(edges|room)|awake:(on|off)");

    static ShellOrder of(String text) {
        Matcher words = WORDS.matcher(text == null ? "" : text);
        if (!words.matches()) return null;
        for (int part = 1; part <= words.groupCount(); part++) {
            if (words.group(part) != null) return valueOf(words.group(part).toUpperCase(java.util.Locale.ROOT));
        }
        return null;
    }
}
