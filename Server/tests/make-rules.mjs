// Writes the results of the TypeScript server to rules.json. Run it only while Backend/ exists:
//   cd Backend && npm run build && cd ../Server && node tests/make-rules.mjs
import { writeFileSync } from 'node:fs';

const services = new URL('../../Backend/build/services/', import.meta.url);
const xp = await import(new URL('xp.js', services));
const level = await import(new URL('calculateLevel.js', services));
const day = await import(new URL('streaks.js', services));

let seed = 20261217;
const random = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const maybe = (chance, make) => (random() < chance ? make() : null);
const whole = (max) => Math.floor(random() * max);
const types = [...xp.READING_TYPES, ...xp.LISTENING_TYPES, 'other'];
const zones = ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo', 'Europe/Madrid', 'America/New_York', 'Asia/Kolkata', 'Australia/Lord_Howe', 'Pacific/Apia', 'America/St_Johns'];

const xpCases = Array.from({ length: 1200 }, () => {
  const input = {
    type: pick(types),
    time: maybe(0.6, () => (random() < 0.2 ? random() * 300 : whole(600))),
    chars: maybe(0.5, () => whole(60000)),
    pages: maybe(0.4, () => whole(400)),
    episodes: maybe(0.4, () => whole(13)),
  };
  const context = {
    personalSpeedCph: maybe(0.7, () => random() * 40000),
    difficulty: maybe(0.7, () => random() * 100),
    categoryLevel: random() * 120,
    consumedDifficulty: maybe(0.5, () => random() * 100),
    comfortAt: maybe(0.3, () => random() * 100),
  };
  return { input, context, ...xp.computeXp(input, context), minutes: xp.roughLogMinutes(input) };
});

const start = Date.UTC(2005, 0, 1);
const dayCases = Array.from({ length: 1200 }, () => {
  const date = new Date(start + Math.floor(random() * 25 * 365 * 86400e3));
  const zone = pick(zones);
  const hour = whole(13);
  const key = day.getUserDayKey(date, zone, hour);
  return [date.toISOString(), zone, hour, key, day.getDayKeyStartUtc(key, zone, hour).toISOString()];
});

const levels = Array.from({ length: 400 }, (_, index) => [index, level.calculateXp(index)]);
const xpValues = [
  ...levels.flatMap(([, value]) => [value - 1, value, value + 1]).filter((value) => value >= 0),
  ...Array.from({ length: 1000 }, () => whole(5_000_000)),
].map((value) => [value, level.calculateLevel(value)]);
const medians = Array.from({ length: 300 }, () => {
  const samples = Array.from({ length: whole(9) }, () => ({ value: whole(100), weight: whole(6) / 2 }));
  return [samples.map((s) => [s.value, s.weight]), xp.weightedPercentile(samples, 0.5), xp.medianOf(samples.map((s) => s.value))];
});

const rows = { xp: xpCases, days: dayCases, levels, xpValues, medians };
const text = Object.entries(rows).map(([name, cases]) => `${JSON.stringify(name)}:[\n${cases.map((row) => JSON.stringify(row)).join(',\n')}\n]`);
writeFileSync(new URL('fixtures/rules.json', import.meta.url), `{${text.join(',\n')}}\n`);
process.exit(0);
