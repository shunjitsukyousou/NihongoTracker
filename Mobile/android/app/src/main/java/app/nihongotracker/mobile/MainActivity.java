package app.nihongotracker.mobile;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

import app.nihongotracker.mobile.timer.SessionTimerPlugin;
import app.nihongotracker.mobile.widgets.WidgetsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Register local plugins before the bridge starts.
        registerPlugin(WidgetsPlugin.class);
        registerPlugin(SessionTimerPlugin.class);
        super.onCreate(savedInstanceState);
        drawBehindSystemBars(getWindow());
    }

    /**
     * Android 15 and later always draw the app behind the system bars.
     * Do the same on older versions.
     * The SystemBars plugin gives the page the bar heights as safe areas, and the page
     * pads its header and dock with them. If Android also keeps the app below the bars,
     * the page gets this space two times.
     */
    @SuppressWarnings("deprecation")
    private static void drawBehindSystemBars(Window window) {
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // The header and the dock show their own color behind the bars.
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(attributes);
        }
    }
}
