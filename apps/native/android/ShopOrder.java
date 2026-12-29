package dev.kucino.recipes.demo;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What the page may ask of the shop, and what the shop tells it. Everything else is refused. */
final class ShopOrder {
    enum Kind { PLANS, BUY, RESTORE, MANAGE, FINISH }

    /** The one subscription in Google Play. Its two base plans are the two plans. */
    static final String PRODUCT = "premium";
    static final List<String> PLANS = List.of("monthly", "yearly");
    private static final Pattern PERSON =
            Pattern.compile("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");
    private static final Pattern NUMBER = Pattern.compile("[0-9]{1,24}");

    final Kind kind;
    final String plan;
    /** The person signed in. Google keeps it with the purchase, so the server can tell whose it is. */
    final String person;

    private ShopOrder(Kind kind, String plan, String person) {
        this.kind = kind;
        this.plan = plan;
        this.person = person;
    }

    static ShopOrder of(String message) {
        if (message == null || message.length() > 200) return null;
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

    private static ShopOrder read(Kind kind, JSONObject body) throws JSONException {
        switch (kind) {
            case BUY:
                return body.length() == 3 && body.get("plan") instanceof String plan && PLANS.contains(plan)
                        && body.get("person") instanceof String person && PERSON.matcher(person).matches()
                        ? new ShopOrder(kind, plan, person.toLowerCase(Locale.ROOT)) : null;
            case FINISH:
                // Apple's number. Google needs none, so the order is known here and does nothing.
                return body.length() == 2 && body.get("id") instanceof String id && NUMBER.matcher(id).matches()
                        ? new ShopOrder(kind, null, null) : null;
            default:
                return body.length() == 1 ? new ShopOrder(kind, null, null) : null;
        }
    }

    /** "P1M" and "P1Y" are the only lengths the two plans have. Anything else is not offered. */
    static String period(String billed) {
        return "P1M".equals(billed) ? "month" : "P1Y".equals(billed) ? "year" : null;
    }

    static JSONObject offer(String plan, String price, String period, String title) {
        try {
            return new JSONObject().put("plan", plan).put("price", price).put("period", period).put("title", title);
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    static String plans(List<JSONObject> offers) {
        return news("plans", new JSONArray(offers));
    }

    /** Google's token for the purchase, as it came. Only the server, asking Google, judges it. */
    static String bought(String token, String plan) {
        try {
            JSONObject proof = new JSONObject().put("store", "google").put("proof", token);
            return news("bought", plan == null ? proof : proof.put("plan", plan));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    /** `waiting`, `cancelled`, or `failed` with one of the short words the page knows. */
    static String news(String name, Object value) {
        try {
            return new JSONObject().put(name, value).toString();
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
