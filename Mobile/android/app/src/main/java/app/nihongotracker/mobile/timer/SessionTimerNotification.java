package app.nihongotracker.mobile.timer;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import java.util.Locale;

import app.nihongotracker.mobile.MainActivity;
import app.nihongotracker.mobile.R;

/**
 * The ongoing notification of the immersion session or of the STEM problem timer.
 * The system draws the live chronometer, so no service has to run.
 */
final class SessionTimerNotification {
    static final String CHANNEL = "session_timer";
    private static final int NOTIFICATION_ID = 4100;

    /**
     * The web app reads ACTION_VIEW links to this host as in-app routes. The app never opens the site.
     * See appLinkRoute in Frontend/src/native/NativeNavigation.tsx.
     */
    private static final String APP_LINK = "https://nihongotracker.app";

    private static final int REQUEST_OPEN = 4101;
    private static final int REQUEST_LOG = 4102;
    private static final int REQUEST_PRESS = 4103;

    private SessionTimerNotification() {}

    /** Show the notification for the stored session, or remove it when no session is active. */
    static void sync(Context context) {
        SessionTimerState state = SessionTimerState.load(context);
        if (state == null) {
            cancel(context);
        } else {
            show(context, state);
        }
    }

    static void show(Context context, SessionTimerState state) {
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        ensureChannel(context);
        if (!manager.areNotificationsEnabled()) return;

        long now = System.currentTimeMillis();
        long shown = state.shownMs(now);
        boolean running = state.running(now);
        ProblemTimer problem = state.isProblemTimer() ? state.problemTimer(now) : null;
        String route = problem == null ? "/session" : "/stem/session";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setColor(ContextCompat.getColor(context, R.color.widget_accent))
                .setContentTitle(problem == null ? state.title() : state.problemName(problem))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(open(context, route, REQUEST_OPEN));

        if (running) {
            String text = problem != null && !state.title().isEmpty() ? state.title() : "Session in progress";
            builder.setUsesChronometer(true)
                    .setShowWhen(true)
                    .setWhen(now - shown)
                    .setContentText(text);
        } else {
            builder.setUsesChronometer(false)
                    .setShowWhen(false)
                    .setContentText("Paused: " + format(shown));
        }

        // Android shows at most three buttons.
        if (running && problem != null) {
            if (problem.reading) {
                builder.addAction(0, "Start problem", press(context, "problem"));
            } else {
                builder.addAction(0, "Wrong", press(context, "wrong"));
                builder.addAction(0, "Right", press(context, "right"));
            }
        }
        builder.addAction(0, running ? "Pause" : "Resume", press(context, running ? "pause" : "resume"));
        if (problem == null || !running) {
            builder.addAction(0, problem == null ? "Log" : "Stop", open(context, route + "?log=1", REQUEST_LOG));
        }

        try {
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // The user can revoke the permission between the check and the call.
        }
    }

    static void cancel(Context context) {
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL,
                "Timers", NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        channel.setSound(null, null);
        channel.enableVibration(false);
        manager.createNotificationChannel(channel);
    }

    private static PendingIntent press(Context context, String type) {
        Intent intent = new Intent(context, SessionTimerReceiver.class)
                .setAction(SessionTimerReceiver.ACTION_PREFIX + type);
        return PendingIntent.getBroadcast(context, REQUEST_PRESS, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Use an activity intent. Android 12 and later block activity starts from a receiver. */
    private static PendingIntent open(Context context, String route, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse(APP_LINK + route));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String format(long elapsedMs) {
        long total = elapsedMs / 1000;
        long hours = total / 3600;
        long minutes = (total % 3600) / 60;
        long seconds = total % 60;
        if (hours > 0) return String.format(Locale.ROOT, "%d:%02d:%02d", hours, minutes, seconds);
        return String.format(Locale.ROOT, "%d:%02d", minutes, seconds);
    }
}
