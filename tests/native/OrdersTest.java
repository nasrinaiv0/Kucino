package dev.kucino.recipes.demo;

/** Runs without Android. The JSON orders are checked in host/RecipeActivityTest. */
public final class OrdersTest {
    private static void same(Object expected, Object found) {
        if (!java.util.Objects.equals(expected, found)) throw new AssertionError(expected + " but " + found);
    }

    public static void main(String[] args) {
        same(ShellOrder.TICK, ShellOrder.of("touch:tick"));
        same(ShellOrder.TAP, ShellOrder.of("touch:tap"));
        same(ShellOrder.SYSTEM, ShellOrder.of("look:system:#9e472a"));
        same(ShellOrder.DARK, ShellOrder.of("look:dark:#FFFFFF"));
        same(ShellOrder.EDGES, ShellOrder.of("edges"));
        same(ShellOrder.ROOM, ShellOrder.of("room"));
        same(ShellOrder.DONE, ShellOrder.of("touch:done"));
        same(ShellOrder.ON, ShellOrder.of("awake:on"));
        same(ShellOrder.OFF, ShellOrder.of("awake:off"));
        for (String refused : new String[] {null, "room:", "room:1", "ROOM", "on", "awake", "awake:yes", "awake:on:off", "", "touch", "touch:buzz", "TICK", "look:dark",
                "look:dim:#9e472a", "look:dark:#9e47", "look:dark:#9e472a ", "edges:1", "touch:tick\n"}) {
            same(null, ShellOrder.of(refused));
        }

        same("pause", Heard.phrase("Pause", null, 0));
        same("go back please", Heard.phrase("Go back, please!", null, 0));
        same(null, Heard.phrase("  ", null, 0));
        String step = "Stir the onions until soft, then pause for a minute. Continue with the garlic.";
        same("pause", Heard.phrase("stir the onions pause", step, 9));
        same(null, Heard.phrase("stir the onions", step, 9));
        same(null, Heard.phrase("then pause", step, 33));
        same("pausa", Heard.phrase("pausa", step, 999));
        String tail = Heard.phrase("word ".repeat(60) + "continue", null, 0);
        if (tail.length() > 80 || !tail.endsWith(" continue")) throw new AssertionError(tail);
        same(null, Heard.phrase("a".repeat(81), null, 0));
        System.out.println("Android shell orders and heard words passed");
    }
}
