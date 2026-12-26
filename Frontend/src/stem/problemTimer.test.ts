import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adoptTopic, changeRow, checkForm, emptyForm, followTime, mergeTimed, readRows } from './logForm';
import {
  canUndo, cutAtLastPress, formOfTimer, isForgotten, nextNumber, pauseAt, press, readTimer, resumeAt, setNumber, setSection, timesOfTimer, undoPress,
  type ProblemTimer, type TimerEvent, type TimerPress,
} from './problemTimer';
import { buildTopicTree } from './topicTree';
import type { StemResourceDetail, StemTopic } from './types';

const START = 1_000_000;
const at = (seconds: number) => START + seconds * 1000;
const timer = (events: TimerEvent[] = [], more: Partial<ProblemTimer> = {}): ProblemTimer => ({
  kind: 'stem', userId: 'u', title: 'Book', resourceId: 'book', sectionId: 's1', sectionName: 'One', topicId: null,
  number: 5, startedAt: START, events, ...more,
});
const presses = (text: string) =>
  text.split(' ').filter(Boolean).reduce((state, item) => {
    const [second, type] = item.split(':');
    return press(state, type as TimerPress, at(Number(second)));
  }, timer());
const types = ({ events }: ProblemTimer) => events.map((event) => event.type).join(' ');

it('gives the first and the last moment of the study', () => {
  const text = (seconds: number) => new Date(at(seconds)).toISOString();
  expect(timesOfTimer(presses('90:right'), at(200))).toEqual({ startedAt: text(0), endedAt: text(200) });
  expect(timesOfTimer(presses('90:right 100:pause'), at(5000))).toEqual({ startedAt: text(0), endedAt: text(100) });
  expect(timesOfTimer(presses('90:pause 300:resume 400:pause'), at(5000)).endedAt).toBe(text(400));
  expect(timesOfTimer(cutAtLastPress(presses('90:right')), at(90_000)).endedAt).toBe(text(90));
});

describe('a break', () => {
  const total = (state: ProblemTimer, second: number) => readTimer(state, at(second)).totalMs / 1000;

  it('pauses the timer until the user continues', () => {
    const paused = pauseAt(presses('90:right'), at(100));
    expect(total(paused, 5000)).toBe(100);
    expect(pauseAt(paused, at(100))).toBe(paused);
    expect(total(resumeAt(paused, at(100), at(400)), 450)).toBe(150);
  });

  it('starts at a press that came before the window knew the break', () => {
    const paused = pauseAt(presses('90:right 103:wrong'), at(100));
    expect(total(paused, 5000)).toBe(103);
    expect(types(resumeAt(paused, at(100), at(400)))).toBe('right wrong pause resume');
  });

  it('changes no pause and no run of the user', () => {
    const own = presses('90:pause');
    expect(resumeAt(pauseAt(own, at(100)), at(100), at(400))).toBe(own);
    const later = presses('90:pause 200:resume');
    expect(pauseAt(later, at(100))).toBe(later);
  });
});

function eventOf(text: string): TimerEvent {
  const [second, type, number] = text.split(':');
  const event = { type, at: at(Number(second)) };
  if (type === 'section') return { ...event, number: Number(number), sectionId: 's2', sectionName: 'Two' } as TimerEvent;
  return (number ? { ...event, number: Number(number) } : event) as TimerEvent;
}

const cases = readFileSync(new URL('./problemTimer.cases.txt', import.meta.url), 'utf8').split(/\r?\n/)
  .filter((line) => line.trim() && !line.startsWith('#'));

it.each(cases)('reads %s', (line) => {
  const [events, now, ...expected] = line.split('|').map((part) => part.trim());
  const view = readTimer(timer(events.split(' ').filter(Boolean).map(eventOf)), at(Number(now)));
  const problems = view.problems.map(({ number, result, ms }) => `${number} ${result} ${ms / 1000}`).join(', ');
  expect([
    String(view.number), view.isReading ? 'reading' : 'problem', view.isPaused ? 'yes' : 'no',
    String(view.shownMs / 1000), String(view.totalMs / 1000), problems,
  ]).toEqual(expected);
  expect(view.totalMs).toBe(view.problems.reduce((sum, { ms }) => sum + ms, 0) + view.problemMs + view.readingMs + view.skippedMs);
});

describe('a press', () => {
  it('changes nothing when it does not fit', () => {
    expect(types(presses('5:problem 6:resume 10:reading 12:right 13:skip 14:reading 20:problem'))).toBe('reading problem');
    expect(types(presses('5:pause 6:pause 7:resume 8:resume'))).toBe('pause resume');
  });

  it('ignores a second result within one second', () => {
    expect(types(presses('10:right 10.5:right 10.9:wrong 11.5:wrong'))).toBe('right wrong');
  });
});

describe('undo', () => {
  it('gives the time back to the problem before', () => {
    const back = undoPress(presses('60:right 80:pause 100:resume'));
    expect(types(back)).toBe('pause resume');
    expect(readTimer(back, at(110))).toMatchObject({ number: 5, problemMs: 90_000, problems: [] });
  });

  it('goes back one press after another', () => {
    let state = presses('10:right 20:reading 30:problem 40:skip');
    const seen = [];
    while (canUndo(state)) {
      state = undoPress(state);
      seen.push(types(state));
    }
    expect(seen).toEqual(['right reading problem', 'right reading', 'right', '']);
    expect(undoPress(state)).toBe(state);
  });

  it('drops a number that belongs to the problem that goes', () => {
    const state = setNumber(presses('10:right'), 20, at(12));
    expect(readTimer(undoPress(state), at(12)).number).toBe(5);
  });
});

it('asks about a timer without a press for six hours, and cuts it', () => {
  const state = presses('600:right');
  const later = at(600 + 6 * 3600 + 1);
  expect(isForgotten(readTimer(state, later), later)).toBe(true);
  const cut = readTimer(cutAtLastPress(state), later);
  expect(cut).toMatchObject({ isPaused: true, totalMs: 600_000 });
  expect(isForgotten(cut, later)).toBe(false);
});

const tree = buildTopicTree([{ _id: 'math', name: 'Math', parents: [], order: 1 } as unknown as StemTopic]);
const resource = {
  _id: 'book', topics: ['math'], lastSections: [], exercises: { lastNumber: null },
  sections: [
    { _id: 's1', parent: null, topics: [], name: 'One', status: 'in-progress', exercises: { lastNumber: 4 } },
    { _id: 's2', parent: null, topics: [], name: 'Two', status: 'not-started', exercises: { lastNumber: null } },
  ],
} as unknown as StemResourceDetail;

it('continues after the last number of a section', () => {
  const state = setSection(presses('10:right 20:right'), { sectionId: 's2', sectionName: 'Two', number: 1 }, at(21));
  expect([nextNumber(resource, 's1'), nextNumber(resource, 's1', state), nextNumber(resource, 's2', state)]).toEqual([5, 7, 1]);
});

describe('the log form', () => {
  const state = setSection(presses('90:right 150:wrong 200:reading 500:problem'), { sectionId: 's2', sectionName: 'Two', number: 1 }, at(500));
  const form = formOfTimer(press(state, 'pause', at(630)), emptyForm('2026-12-22'), resource);
  const data = { resource, exercises: [], tree, log: null };

  it('gets one row for each problem, also for the one that ran at the end', () => {
    expect(form).toMatchObject({ hours: '', minutes: '11', sections: ['s2', 's1'], extraSeconds: 300 });
    const views = readRows(form, data);
    expect(views.map(({ number, group, row, topics }) => [number, group.sectionId, row.result, row.timeMinutes, row.timeSeconds, topics]))
      .toEqual([[5, 's1', 'right', '1', '30', ['math']], [6, 's1', 'wrong', '1', '0', ['math']], [1, 's2', null, '3', '0', ['math']]]);
    expect(Object.values(checkForm(form, views, data).rows)).toContain('Mark it as right or wrong.');
    // A problem of some seconds is only the start after the last answer.
    expect(formOfTimer(presses('90:right 95:pause'), emptyForm('2026-12-22'), resource).rows).toHaveLength(1);
  });

  it('gives the topic of the form to the problems of a timer without one', () => {
    const plain = formOfTimer(
      { ...presses('90:right 95:pause'), resourceId: null, sectionId: null }, emptyForm('2026-12-22'), null,
    );
    const topicsOf = (topics: string[]) => {
      const own = adoptTopic({ ...plain, topics }, null);
      return readRows(own, { ...data, resource: null }).map((view) => view.topics);
    };
    expect([topicsOf([]), topicsOf(['math'])]).toEqual([[[]], [['math']]]);
  });

  it('writes the places as texts after the resource was deleted', () => {
    const gone = formOfTimer(press(state, 'pause', at(630)), emptyForm('2026-12-22'), null);
    expect(gone).toMatchObject({ resourceId: null, sections: [], minutes: '11' });
    expect(gone.rows.map((row) => row.text)).toEqual(['Book, One, exercise 5', 'Book, One, exercise 6', 'Book, Two, exercise 1']);
    expect(gone.groups).toHaveLength(1);
  });

  it('follows a change of a row until the user sets the time', () => {
    const longer = followTime(form, changeRow(form, form.rows[0].key, { timeMinutes: '61' }));
    expect([longer.hours, longer.minutes]).toEqual(['1', '11']);
    const own = followTime(longer, { ...longer, minutes: '30' });
    expect(own.extraSeconds).toBeNull();
    expect(followTime(own, changeRow(own, own.rows[0].key, { timeMinutes: '1' })).minutes).toBe('30');
  });

  it('takes the same exercise twice as two tries of it', () => {
    const twice = setNumber(presses('90:right 150:wrong'), 5, at(151));
    const again = formOfTimer(press(press(twice, 'right', at(200)), 'pause', at(201)), emptyForm('2026-12-22'), resource);
    let own = changeRow(again, 'timer-2', { difficulty: 4, note: 'Hard' });
    own = changeRow(own, 'timer-1', { difficulty: 2 });
    const views = readRows(own, data);
    expect(views.map((view) => [view.number, view.difficulty, view.note, view.isRepeat])).toEqual([
      [5, 4, 'Hard', false], [6, 2, '', false], [5, 4, 'Hard', true],
    ]);
    expect(checkForm(own, views, data).rows).toEqual({});
    // A number that the user types is a mistake, as in a log without the timer.
    const typed = changeRow(own, 'timer-1', { number: '5' });
    expect(Object.keys(checkForm(typed, readRows(typed, data), data).rows)).toEqual(['timer-0', 'timer-1', 'timer-2']);
  });

  it('adds the presses of another window, and keeps the changes of the user', () => {
    const at630 = press(state, 'pause', at(630));
    const open = changeRow({ ...form, note: 'Mine' }, 'timer-0', { difficulty: 5, result: 'wrong' });
    const later = press(at630, 'right', at(640));
    const merged = mergeTimed(open, form, formOfTimer(later, emptyForm('2026-12-22'), resource));
    expect(merged).toMatchObject({ note: 'Mine', minutes: '11', extraSeconds: 300 });
    expect(merged.rows.map((row) => [row.result, row.difficulty])).toEqual([['wrong', 5], ['wrong', null], ['right', null]]);

    const more = press(press(later, 'resume', at(700)), 'right', at(820));
    const longer = mergeTimed(merged, formOfTimer(later, emptyForm('2026-12-22'), resource), formOfTimer(more, emptyForm('2026-12-22'), resource));
    expect([longer.rows.length, longer.minutes]).toEqual([4, '13']);
    // An undo in the other window takes the row away, and an own time stays.
    const less = mergeTimed({ ...longer, minutes: '30', extraSeconds: null }, formOfTimer(more, emptyForm('2026-12-22'), resource), formOfTimer(later, emptyForm('2026-12-22'), resource));
    expect([less.rows.length, less.minutes, less.note]).toEqual([3, '30', 'Mine']);
  });
});
