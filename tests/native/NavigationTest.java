package dev.kucino.recipes.demo;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;

public final class NavigationTest {
    public static void main(String[] args) throws Exception {
        Navigation policy = new Navigation(new HashSet<>(Files.readAllLines(Path.of(args[0]))));
        for (String source : Files.readAllLines(Path.of(args[0]))) {
            if (!URI.create(source).toASCIIString().equals(source)) throw new AssertionError(source);
        }
        List<String> rows = Files.readAllLines(Path.of(args[1]));
        for (String row : rows) {
            String[] entry = row.split(" ", 2);
            String outcome = entry[0];
            String url = entry[1];
            boolean page = outcome.equals("page");
            boolean source = outcome.equals("source");
            boolean resource = page || outcome.equals("local");
            boolean player = outcome.equals("player");
            boolean video = player || outcome.equals("video");
            Navigation.Action inner = player ? Navigation.Action.PLAYER : Navigation.Action.BLOCK;

            if (Navigation.isPage(url) != page || Navigation.isResource(url) != resource
                    || Navigation.isVideo(url) != video
                    || policy.decide(url, false, true, true) != inner
                    || policy.decide(url, false, true, false) != inner
                    || policy.decide(url, false, false, true) != Navigation.Action.BLOCK
                    || policy.decide(url, true, false, true) != Navigation.Action.BLOCK
                    || policy.decide(url, true, true, false) !=
                        (page ? Navigation.Action.PAGE : Navigation.Action.BLOCK)
                    || policy.decide(url, true, true, true) !=
                        (page ? Navigation.Action.PAGE :
                            source ? Navigation.Action.SOURCE : Navigation.Action.BLOCK)) {
                throw new AssertionError(row);
            }
        }
        System.out.println("Android navigation policy passed for " + rows.size() + " URLs");
    }
}
