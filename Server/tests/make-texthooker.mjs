// Writes the session analysis of the TypeScript server to attention.json. Run it only while
// Backend/ exists:
//   cd Backend && npm run build && cd ../Server && node tests/make-texthooker.mjs
import { writeFileSync } from 'node:fs';

const services = new URL('../../Backend/build/services/', import.meta.url);
const { computeTextSessionIntelligence } = await import(new URL('textSessionIntelligence.js', services));

let seed = 20261217;
const random = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const whole = (max) => Math.floor(random() * max);

const cases = Array.from({ length: 400 }, () => {
  const pace = 2000 + whole(60_000);
  let at = Date.UTC(2026, 0, 1) + whole(1000);
  let elapsed = whole(30);
  const lines = Array.from({ length: whole(45) }, () => {
    const gap = random() < 0.1 ? whole(900_000) : Math.floor(pace * (0.4 + random()));
    at += gap;
    // The timer stops while the user is away.
    if (gap < 300_000) elapsed += Math.floor(gap / 1000);
    const line = { charsCount: whole(80), createdAt: new Date(at).toISOString() };
    return random() < 0.05 ? line : { ...line, elapsedSeconds: elapsed };
  });
  if (random() < 0.2) lines.reverse();
  const sessionSeconds = random() < 0.1 ? whole(200) : elapsed + whole(60);
  const loggedAt = new Date(at + whole(400_000)).toISOString();
  const settings = random() < 0.1 ? undefined : {
    mode: ['automatic', 'automatic', 'manual', 'off'][whole(4)],
    ...(random() < 0.7 && { manualThresholdSeconds: whole(220) }),
    ...(random() < 0.7 && { afkThresholdSeconds: 200 + whole(500) }),
  };
  const result = computeTextSessionIntelligence({ lines, sessionSeconds, loggedAt: new Date(loggedAt), settings });
  return { lines, sessionSeconds, loggedAt, settings, result };
});
const rows = cases.map((row) => JSON.stringify(row)).join(',\n');
writeFileSync(new URL('fixtures/attention.json', import.meta.url), `[\n${rows}\n]\n`);
