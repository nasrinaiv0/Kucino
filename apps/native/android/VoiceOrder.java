package dev.kucino.recipes.demo;

import java.util.Locale;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/** What the page may ask of the app's voice and ears. Everything else is refused. */
final class VoiceOrder {
    enum Kind { SPEAK, PAUSE, RESUME, STOP, LISTEN, DEAFEN }

    static final int LONGEST = 2000;
    /** Room for the longest text with every character escaped. */
    private static final int MESSAGE = 6 * LONGEST + 200;
    private static final Pattern TAG = Pattern.compile("[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}");

    final Kind kind;
    final String text;
    final Locale language;
    final float rate;

    private VoiceOrder(Kind kind, String text, Locale language, float rate) {
        this.kind = kind;
        this.text = text;
        this.language = language;
        this.rate = rate;
    }

    static VoiceOrder of(String message) {
        if (message == null || message.length() > MESSAGE) return null;
        try {
            JSONObject body = new JSONObject(message);
            Object ask = body.get("do");
            for (Kind kind : Kind.values()) {
                if (kind.name().toLowerCase(Locale.ROOT).equals(ask)) return read(kind, body);
            }
        } catch (JSONException refused) {
            return null;
        }
        return null;
    }

    private static VoiceOrder read(Kind kind, JSONObject body) throws JSONException {
        switch (kind) {
            case SPEAK:
                if (body.length() != 4 || !(body.get("text") instanceof String text) || text.isBlank()
                        || text.length() > LONGEST || !(body.get("rate") instanceof Number rate)
                        || !(rate.doubleValue() >= 0.5 && rate.doubleValue() <= 2)) return null;
                Locale tongue = language(body);
                return tongue == null ? null : new VoiceOrder(kind, text, tongue, rate.floatValue());
            case LISTEN:
                Locale heard = body.length() == 2 ? language(body) : null;
                return heard == null ? null : new VoiceOrder(kind, null, heard, 1);
            default:
                return body.length() == 1 ? new VoiceOrder(kind, null, null, 1) : null;
        }
    }

    private static Locale language(JSONObject body) throws JSONException {
        return body.get("language") instanceof String tag && TAG.matcher(tag).matches()
                ? Locale.forLanguageTag(tag) : null;
    }
}
