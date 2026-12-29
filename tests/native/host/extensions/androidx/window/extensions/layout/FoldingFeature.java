package androidx.window.extensions.layout;

import android.graphics.Rect;

public record FoldingFeature(Rect bounds, int type, int state) implements DisplayFeature {
    public static final int TYPE_FOLD = 1;
    public static final int TYPE_HINGE = 2;
    public static final int STATE_FLAT = 1;
    public static final int STATE_HALF_OPENED = 2;

    @Override public Rect getBounds() { return bounds; }
    public int getType() { return type; }
    public int getState() { return state; }
}
