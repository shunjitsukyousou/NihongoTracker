import { textLang } from '../utils/mediaTitle';
import type { AnswerRule } from './answers';

/** The `lang` of a text in a channel. The quizzes of the app for STEM are in Chinese. */
export const quizLang = (text: string, rule: AnswerRule) => textLang(text, rule === 'stem' ? 'zh' : rule);

/** The `lang` of a title in a list of quizzes, which can also be in another language than its channel. */
export const deckLang = ({ title, source }: { title: string; source?: 'app' }) => (source ? quizLang(title, 'stem') : undefined);
