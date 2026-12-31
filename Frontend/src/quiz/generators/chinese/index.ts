import { bank, group, type Group, type Question } from '../quiz';
import passages from './passages.json';
import questions from './questions.json';

/** A question of the file has the name of its text and not the text. */
type SavedQuestion = Omit<Question, 'passage'> & { passage?: keyof typeof passages };

const SAVED = questions as Record<keyof typeof questions, SavedQuestion[]>;

const cards = (name: keyof typeof questions, title: string, ask: string, seconds: number) =>
  bank(name, title, ask, seconds, SAVED[name].map(({ passage, ...question }) => ({
    ...question,
    ...(passage && { passage: passages[passage] }),
  })));

const characters = group('characters', '识解汉字', [
  cards('pinyin-to-char', '拼音选字', '根据拼音选出正确的汉字。', 30),
  cards('char-reading', '句中多音字读音', '选出这个字在句中的读音。', 30),
  cards('odd-reading', '读音不同的一项', '选出读音不同的一项。', 30),
  cards('word-meaning', '词义选择', '选出合适的词语或意思。', 30),
  cards('radicals', '偏旁与字义', '根据偏旁选出汉字。', 30),
  cards('char-sense', '一字多义辨析', '选出意义不同的一项。', 30),
]);

const wordChoice = group('word-choice', '选词填空', [
  cards('science-verbs', '动词：实验与科研动作', '选词填空。', 35),
  cards('science-nouns', '名词：科学术语', '选词填空。', 35),
  cards('science-adjectives', '形容词：性质与方式', '选词填空。', 35),
]);

const similarWords = group('similar-words', '辨析词语', [
  cards('synonyms', '近义词', '选出意思相近的词。', 30),
  cards('antonyms', '反义词', '选出意思相反的词。', 30),
  cards('meaning-in-sentence', '句中词义解释', '选出词语在句中的意思。', 30),
]);

const passageWords = cards('passage-words', '选词成段', '从词库中选词填空。', 50);

const sentences = group('sentences', '补全语句', [
  cards('verb-frames', '理科固定动词框架', '选出正确的动词框架。', 55),
  cards('connecting-phrases', '插入语与衔接语', '选出合适的衔接语。', 55),
  cards('preposition-frames', '理科介词框架', '选出合适的介词。', 55),
  cards('context-logic', '语境常识判断', '选出最符合理科语境的词语。', 55),
  cards('collocations', '语境搭配', '选出搭配正确的词语。', 55),
  cards('complements', '补语与动态助词', '选出合适的补语或助词。', 55),
  cards('paired-connectives', '关联词搭配', '选出合适的关联词。', 55),
  cards('adverbial-order', '状语与副词语序', '选出语序正确的一项。', 55),
  cards('adverbs-modals', '副词与能愿动词', '选出合适的副词或能愿动词。', 55),
  cards('comparisons', '比较句', '选出正确的比较说法。', 55),
  cards('ba-sentences', '把字句', '选出语序正确的把字句。', 55),
  cards('fractions-multiples', '分数与倍数表达', '选出正确的分数或倍数说法。', 55),
  cards('separable-verbs', '离合词', '选出离合词的正确用法。', 55),
  cards('attributive-order', '多重定语语序', '选出语序正确的一项。', 55),
]);

const reading = group('reading', '阅读理解', [
  cards('reading-details', '细节题', '根据短文回答。', 150),
  cards('reading-main-idea', '主旨题', '选出短文的主要内容。', 150),
  cards('reading-true-false', '正误判断', '根据短文判断。', 150),
  cards('reading-insert', '文中填词与词语放置', '选出合适的词语或位置。', 150),
  cards('reading-words', '文中词义', '选出词语在短文中的意思。', 150),
]);

/** The practice questions of `pack-csca` for its subject 理科中文. The ones of real exams are private, so they are not here. */
export const chinese: Group[] = [
  group('csca', 'CSCA 理科中文', [characters, wordChoice, similarWords, passageWords, sentences, reading]),
];
