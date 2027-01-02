import { describe, expect, it } from 'vitest';
import { buildDeckIndex } from './deckTree';
import { GENERATED_DECKS } from './generators';
import { chosenIn, flaggedIn, mockQuestions, mockReport, mockScore, mockTopics, movedTo, shownMock, startMock, typedIn } from './mock';
import { examOf, makePaper, shareOut, topicTitle } from './mockPaper';

const [MATH, PHYSICS] = ['57e000000000010000000000', '57e000000000020000000000'];
const indexOf = (channel: string) => buildDeckIndex(GENERATED_DECKS.filter((deck) => deck.channel === channel));

describe('a paper', () => {
  it.each([MATH, PHYSICS, 'zh'])('has the questions, the points, and the topics of %s', (channel) => {
    const index = indexOf(channel);
    const { topics, questions: count, minutes } = examOf(channel)!;
    const titles = new Set(Object.keys(topics));
    for (let round = 0; round < 20; round += 1) {
      const { questions } = makePaper(channel, index);
      expect(questions).toHaveLength(count);
      expect(questions.reduce((sum, { points }) => sum + points, 0)).toBe(100);
      const keys = questions.map(({ card }) => (channel === 'zh' ? `${card.deckId} ${card.variant}` : card.deckId));
      expect(new Set(keys).size).toBe(count);
      for (const { card } of questions) expect(topicTitle(index, channel, card.deckId)).not.toBe('Other');
      // The times of the quizzes must fit, with time for a second look.
      const seconds = questions.reduce((sum, { card }) => sum + (card.seconds ?? 0), 0);
      expect(seconds).toBeLessThan(minutes * 60);
    }
    expect(titles.size).toBe([...index.byId.values()].filter(({ deck }) => titles.has(deck.name)).length);
  });

  it.each([MATH, PHYSICS])('of %s can have four choices for each question', (channel) => {
    const index = indexOf(channel);
    for (let round = 0; round < 10; round += 1) {
      const { questions, hasChoices } = makePaper(channel, index, true);
      expect(hasChoices).toBe(true);
      expect(questions).toHaveLength(48);
      expect(questions.reduce((sum, { points }) => sum + points, 0)).toBe(100);
      expect(new Set(questions.map(({ card }) => card.deckId)).size).toBe(48);
      expect(questions.filter(({ card }) => card.options?.length !== 4)).toEqual([]);
      expect(questions.reduce((sum, { card }) => sum + (card.seconds ?? 0), 0)).toBeLessThan(60 * 60);
    }
  });

  it('has the longest problems at its end', () => {
    const { questions } = makePaper(MATH, indexOf(MATH));
    const seconds = questions.map(({ card }) => card.seconds!);
    expect(Math.min(...seconds.slice(40))).toBeGreaterThanOrEqual(Math.max(...seconds.slice(0, 40)));
    expect(questions.slice(40).every(({ points }) => points === 2.5)).toBe(true);
  });

  it('keeps the questions of one text together', () => {
    const { questions } = makePaper('zh', indexOf('zh'));
    const texts = questions.flatMap(({ card }) => card.passage ?? []);
    expect(texts.filter((text, place) => text !== texts[place - 1])).toHaveLength(new Set(texts).size);
  });

  it('shares the questions by the weights', () => {
    for (let round = 0; round < 20; round += 1) {
      const shares = shareOut({ a: 2.5, b: 5, c: 2.5 }, 10, Math.random);
      expect(shares.get('b')).toBe(5);
      expect([...shares.values()].reduce((sum, share) => sum + share, 0)).toBe(10);
    }
  });
});

describe('an exam', () => {
  const card = (question: string, answer: string, options?: string[]) => ({ deckId: question, question, answers: [answer], note: '', options });
  const paper = {
    minutes: 1,
    questions: [{ card: card('1+1', '2'), points: 2 }, { card: card('pick', 'up', ['down', 'up']), points: 2 }, { card: card('5', '5'), points: 2.5 }],
  };
  const start = () => startMock({ id: 'm', channel: MATH, rule: 'stem' }, paper, 0);

  it('counts the time of each question, also after a change of the answer', () => {
    let run = typedIn(start(), '3');
    run = chosenIn(movedTo(run, 1, 5000), 'up');
    run = flaggedIn(typedIn(movedTo(run, 0, 7000), '2'));
    run = shownMock(shownMock(run, false, 10_000), true, 20_000);
    const report = mockReport(run, 21_000)!;
    expect(report.answers.map(({ place, typed, right, seconds, flagged }) => [place, typed, right, seconds, flagged])).toEqual([
      [1, '2', true, 9, true],
      [2, 'B. up', true, 2, false],
    ]);
    expect(report.blanks).toMatchObject([{ place: 3, right: false, tries: 0, seconds: 0 }]);
    expect(mockScore(report)).toEqual({ points: 4, maxPoints: 6.5, right: 2, total: 3, seconds: 21 });
    expect(mockQuestions(report).map(({ place }) => place)).toEqual([1, 2, 3]);
    expect(mockTopics(report, ({ deckId }) => (deckId === '5' ? 'five' : 'other'))).toEqual([
      { title: 'five', right: 0, total: 1, lost: 2.5 },
      { title: 'other', right: 2, total: 2, lost: 0 },
    ]);
  });

  it('ends at the deadline, also when the owner comes back later', () => {
    const report = mockReport(typedIn(start(), '2'), 500_000)!;
    expect(report.endedAt).toBe(new Date(60_000).toISOString());
    expect(report.answers[0].seconds).toBe(60);
  });

  it('keeps a long time for one question', () => {
    const report = mockReport(typedIn({ ...start(), minutes: 60 }, '2'), 1_500_000)!;
    expect(report.answers[0].seconds).toBe(1500);
  });

  it('has no report without an answer, and takes a choice back', () => {
    const run = movedTo(start(), 1, 0);
    expect(mockReport(chosenIn(chosenIn(run, 'up'), 'up'), 1000)).toBeNull();
    expect(mockReport(typedIn(run, '  '), 1000)).toBeNull();
    expect(movedTo(run, 3, 0)).toBe(run);
  });
});
