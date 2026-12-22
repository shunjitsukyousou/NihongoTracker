import { haptic } from '../native/haptics';
import { changeStemTimer } from '../store/sessionTimer';
import { press, type TimerPress } from './problemTimer';

/** Saves a press of the problem timer with its moment. */
export function pressTimer(type: TimerPress) {
  const at = Date.now();
  haptic('medium');
  return changeStemTimer((timer) => press(timer, type, at));
}
