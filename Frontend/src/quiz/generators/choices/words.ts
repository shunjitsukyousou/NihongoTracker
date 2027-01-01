/** Words that go together, for the quizzes that ask for one of them. The first ones are what the quiz asks for. */
const FAMILIES: [answers: string[], more: string[]][] = [
  [['增大', '减小', '不变'], ['无法确定']],
  [['增', '减'], ['先增后减', '先减后增']],
  [['>', '<', '='], ['无法确定']],
  [['正', '负', '零'], ['无法确定']],
  [['奇', '偶', '非奇非偶'], ['既奇又偶']],
  [['平行', '垂直', '都不是'], ['重合']],
  [['圆内', '圆上', '圆外'], ['无法确定']],
  [['圆', '椭圆', '双曲线'], ['抛物线']],
  [['超重', '失重', '都不是'], ['无法确定']],
  [['压强', '体积', '温度'], ['三个量都在变']],
  [['吸引', '排斥'], ['没有作用力', '无法确定']],
  [['上', '下'], ['左', '右']],
  [['左', '右'], ['上', '下']],
  [['扩张', '收缩'], ['不变', '无法确定']],
  [['靠近', '远离'], ['不动', '无法确定']],
  [['相同', '相反'], ['互相垂直', '无法确定']],
];

/** The other words of the family that holds all answers of a quiz. */
export function familyOf(answers: string[]): string[] {
  const family = FAMILIES.find(([words]) => answers.every((answer) => words.includes(answer)));
  return family ? family.flat() : [];
}

/** The quizzes that ask if a statement is right, where the question is only the statement. */
const STATEMENTS = ['inequality-add', 'inequality-multiply', 'inequality-square', 'inequality-reciprocal', 'inequality-power', 'element-or-subset'];
const ASKS = /^正确吗？|^对任意复数是否成立？|\s*(?:正确吗|成立吗|吗)？$/;

/** The statement of a question with yes or no, or null when it has none. */
export const statementOf = (name: string, question: string) =>
  ASKS.test(question) ? question.replace(ASKS, '').trim() : STATEMENTS.includes(name) ? question : null;

/** What an answer is, when the question or the choices already show it. */
const PLAIN = /^(?:[“"RF<>1-9]|数值|精确值|方程|区间|概率|倍数|点的坐标|各元素|象限|向量|最简|两个字母|三个点|基本单位|国际单位|参考系|对应的|角度|弧度|a、b|反函数|两个解|y = )/;
/** A limit that makes the answer the only right one, so the question needs it. */
const LIMIT = /最小|最大|正|之间|所有/;

/** What a question with choices asks for: the text for a typed answer, without how to type it. */
export function askFor(ask: string, question: string): string {
  const asked = /^[^？]+？/.exec(ask)?.[0];
  if (asked) return asked;
  if (ask.startsWith('从小到大')) return '从小到大排列。';
  const place = /^(在.+中)，输入/.exec(ask)?.[1];
  if (place) return `${place}。`;
  const wanted = (/^(?:输入|依次输入|解出)\s*([^，。（]+)/.exec(ask)?.[1] ?? '').replace(/pi/g, 'π').replace(/(?<=(?:sin|cos|tan) )a/g, 'α').replace('S_n', 'Sₙ').replace(/\s+/g, ' ').trim();
  if (!wanted || PLAIN.test(wanted) || (/求|？|最大/.test(question) && !LIMIT.test(wanted))) return '';
  return /^[a-zA-Z\d]/.test(wanted) ? `求 ${wanted}。` : `求${wanted}。`;
}
