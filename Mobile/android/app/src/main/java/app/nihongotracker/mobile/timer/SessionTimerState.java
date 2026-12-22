package app.nihongotracker.mobile.timer;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The session timer: an immersion session, or the STEM problem timer (kind "stem").
 * This stored state is the source of truth. The time comes from the wall clock, so it survives when
 * the system stops the app. Keep the JSON fields aligned with Frontend/src/native/sessionTimer.ts
 * and Frontend/src/stem/problemTimer.ts.
 */
final class SessionTimerState {
    static final String PREFS = "nihongo_session_timer";
    static final String KEY = "state";

    final JSONObject json;

    private SessionTimerState(JSONObject json) {
        this.json = json;
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SessionTimerState parse(String raw) throws JSONException {
        SessionTimerState state = new SessionTimerState(new JSONObject(raw));
        boolean valid = state.isProblemTimer()
                ? state.json.optJSONArray("events") != null
                : state.json.optJSONObject("media") != null;
        if (!valid) throw new JSONException("Missing media or events");
        return state;
    }

    /** Return null when no session is active or the stored data is not valid. */
    static SessionTimerState load(Context context) {
        String raw = prefs(context).getString(KEY, null);
        if (raw == null) return null;
        try {
            return parse(raw);
        } catch (JSONException error) {
            return null;
        }
    }

    /** Start a new session from the data that the web app sends. */
    static synchronized SessionTimerState start(Context context, String data, long now) throws JSONException {
        SessionTimerState state = parse(data);
        if (!state.isProblemTimer()) {
            state.json.put("accumulatedMs", 0);
            state.json.put("runningSince", now);
        }
        state.json.put("startedAt", now);
        state.save(context);
        return state;
    }

    /**
     * Save a press of the notification or of the app: "pause" or "resume", and for the problem timer
     * also "right", "wrong", or "problem". Return null when no session is active.
     */
    static synchronized SessionTimerState press(Context context, String type, long now) {
        SessionTimerState state = load(context);
        if (state == null) return null;
        try {
            if (state.isProblemTimer()) {
                if (!state.problemTimer(now).accepts(type, now)) return state;
                state.json.getJSONArray("events").put(new JSONObject().put("type", type).put("at", now));
            } else if (type.equals("pause") && state.running(now)) {
                state.json.put("accumulatedMs", state.shownMs(now));
                state.json.put("runningSince", JSONObject.NULL);
            } else if (type.equals("resume") && !state.running(now)) {
                state.json.put("runningSince", now);
            }
        } catch (JSONException ignored) {
            // Keys and values are always valid here.
        }
        state.save(context);
        return state;
    }

    /** Save the data of the web app, but only when no press changed the state after `before`. */
    static synchronized boolean replace(Context context, String before, String data) throws JSONException {
        SessionTimerState current = load(context);
        if (current == null || !current.json.toString().equals(before)) return false;
        parse(data).save(context);
        return true;
    }

    static synchronized void clear(Context context) {
        prefs(context).edit().remove(KEY).apply();
    }

    private void save(Context context) {
        prefs(context).edit().putString(KEY, json.toString()).apply();
    }

    boolean isProblemTimer() {
        return "stem".equals(json.optString("kind"));
    }

    ProblemTimer problemTimer(long now) {
        ProblemTimer timer = new ProblemTimer(json.optLong("number", 1), json.optLong("startedAt", now));
        JSONArray events = json.optJSONArray("events");
        for (int i = 0; events != null && i < events.length(); i++) {
            JSONObject event = events.optJSONObject(i);
            if (event != null) {
                timer.read(event.optString("type"), event.optLong("at"), event.optLong("number"));
            }
        }
        timer.passTo(now);
        return timer;
    }

    boolean running(long now) {
        if (isProblemTimer()) return !problemTimer(now).paused;
        return !json.isNull("runningSince") && json.optLong("runningSince", 0) > 0;
    }

    /** The time that the notification shows. */
    long shownMs(long now) {
        if (isProblemTimer()) return problemTimer(now).shownMs();
        long accumulated = Math.max(0, json.optLong("accumulatedMs", 0));
        if (!running(now)) return accumulated;
        return accumulated + Math.max(0, now - json.optLong("runningSince", now));
    }

    /** The media title of an immersion session, or the resource of the problem timer. */
    String title() {
        return json.optString("title", "");
    }

    /** The problem of the problem timer. Use the names of `problemName` in problemTimer.ts. */
    String problemName(ProblemTimer timer) {
        if (timer.reading) return "Reading";
        return (json.isNull("resourceId") ? "Problem " : "Exercise ") + timer.number;
    }
}
