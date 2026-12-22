package app.nihongotracker.mobile.timer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Save a press on a button of the notification, also when the app is closed. */
public class SessionTimerReceiver extends BroadcastReceiver {
    /** The press follows the prefix, for example "pause". */
    static final String ACTION_PREFIX = "app.nihongotracker.mobile.timer.";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null || !action.startsWith(ACTION_PREFIX)) return;
        String type = action.substring(ACTION_PREFIX.length());
        SessionTimerState.press(context, type, System.currentTimeMillis());
        SessionTimerNotification.sync(context);
    }
}
