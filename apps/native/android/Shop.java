package dev.kucino.recipes.demo;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.BillingResponseCode;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import org.json.JSONObject;

/**
 * Sells the two plans with Google Play's billing, and with nothing else.
 *
 * The app decides nothing about a plan. It shows Google's sheet and hands Google's token for the
 * purchase to the page. The server asks Google what the token is worth and tells Google that
 * it was honoured. A purchase nobody honoured within three days is given back by Google itself,
 * so one that gets lost between the phone and the server costs the person nothing.
 */
final class Shop implements PurchasesUpdatedListener {
    private final Activity activity;
    private final Consumer<String> page;
    /** Made when the page first asks. Until then the app does not talk to Google Play at all. */
    private BillingClient client;
    private ProductDetails product;
    private final Map<String, String> offers = new HashMap<>();
    /** The plan being bought, while Google's sheet is up. */
    private String buying;

    Shop(Activity activity, Consumer<String> page) {
        this.activity = activity;
        this.page = page;
    }

    void receive(ShopOrder order) {
        switch (order.kind) {
            case PLANS -> plans();
            case BUY -> buy(order);
            case RESTORE -> owned(true);
            case MANAGE -> manage();
            case FINISH -> { }
        }
    }

    void close() {
        if (client != null) client.endConnection();
        client = null;
    }

    private BillingClient client() {
        if (client == null) {
            client = BillingClient.newBuilder(activity).setListener(this)
                    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                    .enableAutoServiceReconnection().build();
        }
        return client;
    }

    /** Google answers on a thread of its own. Everything here happens on the app's. */
    private void tell(String news) {
        activity.runOnUiThread(() -> page.accept(news));
    }

    private static boolean ok(BillingResult result) {
        return result.getResponseCode() == BillingResponseCode.OK;
    }

    /** Asks Google Play for the two plans. Its answer carries the price as a finished text. */
    private void plans() {
        QueryProductDetailsParams.Product wanted = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(ShopOrder.PRODUCT).setProductType(BillingClient.ProductType.SUBS).build();
        client().queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(List.of(wanted)).build(),
                (result, found) -> activity.runOnUiThread(() -> {
                    if (!ok(result)) {
                        page.accept(ShopOrder.news("failed", "unavailable"));
                        return;
                    }
                    page.accept(ShopOrder.plans(offered(found.getProductDetailsList())));
                    // The page listens now: hand over what was paid while nobody did.
                    owned(false);
                }));
    }

    private List<JSONObject> offered(List<ProductDetails> found) {
        List<JSONObject> list = new ArrayList<>();
        offers.clear();
        product = null;
        for (ProductDetails details : found) {
            List<ProductDetails.SubscriptionOfferDetails> each = details.getSubscriptionOfferDetails();
            if (!ShopOrder.PRODUCT.equals(details.getProductId()) || each == null) continue;
            product = details;
            for (String plan : ShopOrder.PLANS) {
                for (ProductDetails.SubscriptionOfferDetails offer : each) {
                    List<ProductDetails.PricingPhase> phases = offer.getPricingPhases().getPricingPhaseList();
                    // The plan as it is, at its one price. Special offers of the store are not used.
                    if (!plan.equals(offer.getBasePlanId()) || offer.getOfferId() != null || phases.size() != 1) continue;
                    String period = ShopOrder.period(phases.get(0).getBillingPeriod());
                    if (period == null || offers.containsKey(plan)) continue;
                    offers.put(plan, offer.getOfferToken());
                    list.add(ShopOrder.offer(plan, phases.get(0).getFormattedPrice(), period, details.getName()));
                }
            }
        }
        return list;
    }

    private void buy(ShopOrder order) {
        if (buying != null) {
            page.accept(ShopOrder.news("failed", "busy"));
            return;
        }
        String offer = offers.get(order.plan);
        if (product == null || offer == null) {
            page.accept(ShopOrder.news("failed", "unavailable"));
            return;
        }
        BillingFlowParams.ProductDetailsParams what = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(product).setOfferToken(offer).build();
        buying = order.plan;
        BillingResult shown = client().launchBillingFlow(activity, BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(List.of(what)).setObfuscatedAccountId(order.person).build());
        if (!ok(shown)) {
            buying = null;
            page.accept(ShopOrder.news("failed", "unavailable"));
        }
    }

    /** Google's sheet closed, or a purchase came from outside the app, such as one a parent approved. */
    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        activity.runOnUiThread(() -> {
            String plan = buying;
            buying = null;
            switch (result.getResponseCode()) {
                case BillingResponseCode.OK -> {
                    for (Purchase one : purchases == null ? List.<Purchase>of() : purchases) hand(one, plan, true);
                }
                case BillingResponseCode.USER_CANCELED -> page.accept(ShopOrder.news("cancelled", true));
                // Bought before, on this phone or another: what Google has goes to the server.
                case BillingResponseCode.ITEM_ALREADY_OWNED -> owned(true);
                default -> page.accept(ShopOrder.news("failed", "refused"));
            }
        });
    }

    private static boolean ours(Purchase one) {
        for (Purchase.Product each : one.getProductsList()) {
            if (ShopOrder.PRODUCT.equals(each.getProductId())) return true;
        }
        return false;
    }

    private void hand(Purchase one, String plan, boolean all) {
        if (!ours(one)) return;
        if (one.getPurchaseState() == Purchase.PurchaseState.PENDING) {
            // The money has not come yet. Nothing is owed until it has.
            if (all) page.accept(ShopOrder.news("waiting", true));
        } else if (one.getPurchaseState() == Purchase.PurchaseState.PURCHASED && (all || !one.isAcknowledged())) {
            page.accept(ShopOrder.bought(one.getPurchaseToken(), plan));
        }
    }

    /**
     * What this Google account owns. For "Restore purchase" all of it goes to the server.
     * Otherwise only what the server has not honoured yet: Google marks a purchase once it has.
     */
    private void owned(boolean all) {
        client().queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
                (result, purchases) -> activity.runOnUiThread(() -> {
                    if (!ok(result)) {
                        if (all) page.accept(ShopOrder.news("failed", "unavailable"));
                        return;
                    }
                    boolean any = false;
                    for (Purchase one : purchases) {
                        any |= ours(one);
                        hand(one, null, all);
                    }
                    if (all && !any) page.accept(ShopOrder.news("failed", "nothing"));
                }));
    }

    /** Google Play's own page for changing or ending this subscription. */
    private void manage() {
        Uri where = Uri.parse("https://play.google.com/store/account/subscriptions").buildUpon()
                .appendQueryParameter("sku", ShopOrder.PRODUCT)
                .appendQueryParameter("package", activity.getPackageName()).build();
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, where));
        } catch (ActivityNotFoundException none) {
            page.accept(ShopOrder.news("failed", "unavailable"));
        }
    }
}
