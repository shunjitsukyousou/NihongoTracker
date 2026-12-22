import { haptic } from '../native/haptics';
import { changeStemTimer } from '../store/sessionTimer';
import { confirmDialog } from '../utils/confirmDialog';
import { press, type TimerPress } from './problemTimer';

/** Saves a press of the problem timer with its moment. */
export function pressTimer(type: TimerPress) {
  const at = Date.now();
  haptic('medium');
  return changeStemTimer((timer) => press(timer, type, at));
}

export const confirmDiscard = () =>
  confirmDialog('The timer ends, and its problems are not logged.', {
    title: 'Discard this session?', destructive: true, confirmLabel: 'Discard',
  });
