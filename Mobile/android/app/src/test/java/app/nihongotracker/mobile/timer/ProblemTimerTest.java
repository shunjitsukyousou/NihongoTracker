package app.nihongotracker.mobile.timer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Paths;

public class ProblemTimerTest {
    private static final long START = 1_000_000;
    /** Gradle runs the tests in Mobile/android/app. */
    private static final String CASES = "../../../Frontend/src/stem/problemTimer.cases.txt";

    private static long at(String second) {
        return START + Math.round(Double.parseDouble(second) * 1000);
    }

    private static ProblemTimer read(String events) {
        ProblemTimer timer = new ProblemTimer(5, START);
        for (String event : events.trim().split(" +")) {
            if (event.isEmpty()) continue;
            String[] parts = event.split(":");
            timer.read(parts[1], at(parts[0]), parts.length > 2 ? Long.parseLong(parts[2]) : 0);
        }
        return timer;
    }

    /** The web app reads the same cases, so both give the same times. */
    @Test
    public void readsTheCasesOfTheWebApp() throws IOException {
        int count = 0;
        for (String line : Files.readAllLines(Paths.get(CASES))) {
            if (line.trim().isEmpty() || line.startsWith("#")) continue;
            String[] parts = line.split("\\|");
            ProblemTimer timer = read(parts[0]);
            timer.passTo(at(parts[1].trim()));
            String expected = parts[2].trim() + parts[3].trim() + parts[4].trim() + parts[5].trim() + "/" + parts[6].trim();
            String found = timer.number + (timer.reading ? "reading" : "problem") + (timer.paused ? "yes" : "no")
                    + timer.shownMs() / 1000 + "/" + timer.totalMs / 1000;
            assertEquals(line, expected, found);
            count++;
        }
        assertTrue(count > 10);
    }

    @Test
    public void acceptsOnlyPressesThatFit() {
        assertFalse(read("10:right").accepts("wrong", at("10.5")));
        assertTrue(read("10:right").accepts("wrong", at("11")));
        assertFalse(read("10:reading").accepts("right", at("20")));
        assertTrue(read("10:reading").accepts("problem", at("20")));
        assertFalse(read("10:pause").accepts("pause", at("20")));
        assertTrue(read("10:pause").accepts("resume", at("20")));
        assertFalse(read("").accepts("resume", at("20")));
    }
}
