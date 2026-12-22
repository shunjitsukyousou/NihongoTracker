package app.nihongotracker.mobile.timer;

/**
 * Reads the presses of the STEM problem timer, one after another.
 * Keep the rules aligned with Frontend/src/stem/problemTimer.ts. The file problemTimer.cases.txt
 * beside it tests both.
 */
final class ProblemTimer {
    /** A second press within this time is a mistake. */
    private static final long DOUBLE_MS = 1000;

    long number;
    boolean reading;
    boolean paused;
    long problemMs;
    long readingMs;
    long totalMs;

    private long last;
    private long readingBefore;
    private String lastType = "";
    private long lastAt;

    ProblemTimer(long number, long startedAt) {
        this.number = number;
        this.last = startedAt;
    }

    /** Count the time until this moment. The clock of the device can go back. */
    void passTo(long at) {
        long ms = paused ? 0 : Math.max(0, at - last);
        last = Math.max(last, at);
        totalMs += ms;
        if (reading) {
            readingMs += ms;
        } else {
            problemMs += ms;
        }
    }

    /** Read one event. Only the events "number" and "section" use the new number. */
    void read(String type, long at, long newNumber) {
        passTo(at);
        lastType = type;
        lastAt = at;
        switch (type) {
            case "right":
            case "wrong":
            case "skip":
                number += 1;
                problemMs = 0;
                break;
            case "reading":
                reading = true;
                readingBefore = readingMs;
                break;
            case "problem":
                reading = false;
                break;
            case "pause":
                paused = true;
                break;
            case "resume":
                paused = false;
                break;
            case "number":
            case "section":
                number = newNumber;
                break;
            default:
                break;
        }
    }

    /** The time on the screen: of the problem, or of the reading that runs now. */
    long shownMs() {
        return reading ? readingMs - readingBefore : problemMs;
    }

    /** Return false for a press that does not fit the state, and for a double press. */
    boolean accepts(String type, long at) {
        switch (type) {
            case "right":
            case "wrong":
                boolean twice = (lastType.equals("right") || lastType.equals("wrong")) && at - lastAt < DOUBLE_MS;
                return !reading && !twice;
            case "problem":
                return reading;
            case "pause":
                return !paused;
            case "resume":
                return paused;
            default:
                return false;
        }
    }
}
