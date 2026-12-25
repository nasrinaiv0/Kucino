package dev.kucino.recipes.demo;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Turns what was recognised into what the page is told. The same rules as Heard in Swift. */
final class Heard {
    static final int LONGEST = 80;
    /** How many words around the one being spoken may come back through the microphone. */
    private static final int BEHIND = 20;
    private static final int AHEAD = 2;

    private Heard() {}

    static List<String> words(String text) {
        List<String> words = new ArrayList<>();
        for (String word : text.toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{M}\\p{N}'’]+")) {
            if (!word.isEmpty()) words.add(word);
        }
        return words;
    }

    /**
     * The latest words of a phrase, without those the app is saying itself. Null when nothing is
     * left, which is when the app only heard its own voice.
     */
    static String phrase(String text, String spoken, int place) {
        List<String> heard = words(text);
        if (spoken != null) {
            int split = Math.min(Math.max(place, 0), spoken.length());
            List<String> before = words(spoken.substring(0, split));
            List<String> after = words(spoken.substring(split));
            List<String> own = new ArrayList<>(before.subList(Math.max(0, before.size() - BEHIND), before.size()));
            own.addAll(after.subList(0, Math.min(AHEAD + 1, after.size())));
            heard.removeAll(own);
        }
        String phrase = String.join(" ", heard);
        while (phrase.length() > LONGEST && heard.size() > 1) {
            heard.remove(0);
            phrase = String.join(" ", heard);
        }
        return phrase.isEmpty() || phrase.length() > LONGEST ? null : phrase;
    }
}
