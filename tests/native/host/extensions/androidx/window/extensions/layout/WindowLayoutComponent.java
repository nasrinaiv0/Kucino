package androidx.window.extensions.layout;

import android.app.Activity;
import java.util.function.Consumer;

public interface WindowLayoutComponent {
    void addWindowLayoutInfoListener(Activity activity, Consumer<WindowLayoutInfo> consumer);
    void removeWindowLayoutInfoListener(Consumer<WindowLayoutInfo> consumer);
}
