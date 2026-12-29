package androidx.window.extensions.layout;

import java.util.List;

public record WindowLayoutInfo(List<DisplayFeature> features) {
    public List<DisplayFeature> getDisplayFeatures() { return features; }
}
