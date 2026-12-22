import { expect, it } from 'vitest';
import { applyChanges, type WaitingExercise } from './waitingExercises';

const change = (exerciseId: string, fields: WaitingExercise['change']): WaitingExercise => ({ exerciseId, change: fields, name: '' });

it('shows the waiting changes of each exercise, and the later change wins', () => {
  const exercises = [
    { _id: 'a', note: 'old', retired: false },
    { _id: 'b', note: '', retired: false },
  ];
  const changes = [change('a', { note: 'first' }), change('a', { retired: true }), change('a', { note: 'second' }), change('c', { note: 'x' })];
  expect(applyChanges(exercises, changes)).toEqual([{ _id: 'a', note: 'second', retired: true }, exercises[1]]);
});
