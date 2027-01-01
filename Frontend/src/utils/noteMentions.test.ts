import { describe, expect, it } from 'vitest';
import { buildNoteMention, noteTargetPath, plainMentions, readScope, readTrigger, splitMentions, startTitle } from './noteMentions';

describe('note mentions', () => {
  it('splits a text at its mentions', () => {
    expect(splitMentions('a [[note:1|凪]] b [[topic:t]][[vn:v11|X]]')).toEqual([
      'a ',
      { kind: 'note', id: '1', label: '凪' },
      ' b ',
      { kind: 'topic', id: 't', label: 't' },
      '[[vn:v11|X]]',
    ]);
    expect(splitMentions('')).toEqual([]);
  });

  it('builds a code that it can read again', () => {
    const code = buildNoteMention({ kind: 'note', id: '1' }, 'a [b]|c');
    expect(splitMentions(code)).toEqual([{ kind: 'note', id: '1', label: 'a  b c' }]);
    expect(buildNoteMention({ kind: 'topic', id: 't' }, '')).toBe('[[topic:t]]');
  });

  it('shows the words of all mentions in a plain text', () => {
    expect(plainMentions('[[note:1|凪]] in [[light-novel:5|本]] and [[tv show:7]] [[x]]')).toBe('凪 in 本 and 7 [[x]]');
  });

  it('gives the address of a page', () => {
    expect([noteTargetPath({ kind: 'note', id: 'a' }), noteTargetPath({ kind: 'topic', id: 'b' })]).toEqual(['/notes/a', '/stem/topics/b']);
  });

  it('leaves the notebook of a title only for a named place', () => {
    expect(readScope('chain')).toEqual({ isStem: false, search: 'chain' });
    expect(readScope('stem／chain')).toEqual({ isStem: true, search: 'chain' });
    expect(readScope('STEM/')).toEqual({ isStem: true, search: '' });
    expect(readTrigger('See @STEM/chain')).toEqual({ start: 4, query: 'STEM/chain' });
  });

  it('finds the name that the owner types', () => {
    expect(readTrigger('Met @なぎ')).toEqual({ start: 4, query: 'なぎ' });
    expect(readTrigger('今日は@')).toEqual({ start: 3, query: '' });
    expect(readTrigger('See [[Chain ru')).toEqual({ start: 4, query: 'Chain ru' });
    expect(readTrigger('mail me@home')).toBeNull();
    expect(readTrigger('[[note:1')).toBeNull();
    expect(readTrigger('[[Re:Zero/Sub')).toEqual({ start: 0, query: 'Re:Zero/Sub' });
    expect(readTrigger(startTitle('a [b] c'))).toEqual({ start: 0, query: 'a  b  c/' });
    expect(readTrigger('[[note:1|凪]]')).toBeNull();
  });
});
