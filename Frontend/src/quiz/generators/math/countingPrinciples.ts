import { group, NUMBER, quiz } from '../quiz';
import { claims } from './write';

/** The addition principle, and problems where a case needs some steps. `product-rule` in `probability.ts` has the multiplication alone. */

const SHELVES: [first: string, second: string, third: string, unit: string][] = [
  ['语文书', '数学书', '英语书', '本'], ['红球', '蓝球', '白球', '个'], ['苹果', '梨', '橙子', '个'],
];
const WAYS: [start: string, kinds: [string, string, string], end: string][] = [
  ['从甲城到乙城，一天中', ['班火车', '班汽车', '班飞机'], '从甲城直接到乙城，乘其中一班，有多少种走法？'],
  ['一个比赛要选一名主持人，可以从', ['名老师', '名男生', '名女生'], '中任选一人，有多少种选法？'],
  ['书店里有互不相同的', ['本小说', '本诗集', '本词典'], '只买一本，有多少种买法？'],
];

export const countingPrinciples = group('counting-principles', '分类加法与分步乘法', [
  quiz('sum-rule', '分类加法计数原理', NUMBER, 'number', (d) => {
    const [[start, [x, y, z], end], a, b, c] = [d.pick(WAYS), d.int(2, 9), d.int(2, 9), d.int(2, 9)];
    return { q: `${start}${start.endsWith('中') ? '有 ' : ' '}${a} ${x}、${b} ${y}、${c} ${z}${end.startsWith('中') ? '' : '。'}${end}`, a: a + b + c, note: '选了一种就完成了，所以是分类，用加法' };
  }, 20),
  quiz('one-or-each', '取一个还是各取一个', NUMBER, 'number', (d) => {
    const [[x, y, z, unit], a, b, c, isEach] = [d.pick(SHELVES), d.int(2, 7), d.int(2, 7), d.int(2, 6), d.is()];
    return { q: `有互不相同的${x} ${a} ${unit}、${y} ${b} ${unit}、${z} ${c} ${unit}。${isEach ? `每种各取一${unit}` : `从中任取一${unit}`}，有多少种取法？`, a: isEach ? a * b * c : a + b + c, note: isEach ? '每种都要取，分三步，用乘法' : '取出一个就完成了，分三类，用加法' };
  }, 25),
  quiz('two-of-different-kinds', '取两个不同种类的', NUMBER, 'number', (d) => {
    const [[x, y, z, unit], a, b, c] = [d.pick(SHELVES), d.int(2, 7), d.int(2, 7), d.int(2, 6)];
    return { q: `有互不相同的${x} ${a} ${unit}、${y} ${b} ${unit}、${z} ${c} ${unit}。从中取两${unit}，并且种类不同，有多少种取法？`, a: a * b + b * c + c * a, note: `先按是哪两种分三类，每一类分两步：$${a}\\cdot${b}+${b}\\cdot${c}+${c}\\cdot${a}$` };
  }, 45),
  quiz('routes-with-stop', '经过中间站的路线', NUMBER, 'number', (d) => {
    const [a, b, c, e, hasTwo] = [d.int(2, 6), d.int(2, 6), d.int(1, 5), d.int(2, 5), d.is()];
    const start = `从甲地到乙地有 ${a} 条路，从乙地到丙地有 ${b} 条路`;
    if (hasTwo) return { q: `${start}；从甲地到丁地有 ${c} 条路，从丁地到丙地有 ${e} 条路。从甲地经过乙地或丁地（只经过其中一个）到丙地，有多少种走法？`, a: a * b + c * e, note: `两类：经过乙地 $${a}\\cdot${b}$ 种，经过丁地 $${c}\\cdot${e}$ 种` };
    return { q: `${start}，从甲地直接到丙地有 ${c} 条路。从甲地到丙地，可以直接去，也可以经过乙地，有多少种走法？`, a: a * b + c, note: `两类：经过乙地分两步，$${a}\\cdot${b}$ 种；直接去 ${c} 种` };
  }, 40),
  quiz('letters-in-boxes', '每个元素独立选择', NUMBER, 'number', (d) => {
    const [n, m, kind] = [d.int(2, 5), d.int(2, 5), d.int(0, 2)];
    const texts = [`${n} 封不同的信投入 ${m} 个不同的信箱，每封信投入任一信箱`, `${n} 名学生报名，每人从 ${m} 个小组中选一个`, `用 ${m} 种不同的符号（可以重复）组成长度为 ${n} 的密码`];
    return { q: `${texts[kind]}，有多少种不同的结果？`, a: m ** n, note: `分 ${n} 步，每步有 ${m} 种：$${m}^${n}$${m ** n === n ** m ? '' : `，不是 $${n}^${m}$`}` };
  }, 30),
  quiz('digits-with-repeats', '可以重复的数字', NUMBER, 'number', (d) => {
    const [top, size, kind] = [d.int(3, 9), d.int(2, 4), d.int(0, 2)];
    const evens = Math.floor(top / 2) + 1;
    const ends = [top + 1, evens, top + 1 - evens][kind];
    return { q: `用数字 $0,1,\\ldots,${top}$（可以重复使用）可以组成多少个 ${size} 位${['', '偶', '奇'][kind]}数？`, a: top * (top + 1) ** (size - 2) * ends, note: `首位不能是 0，有 ${top} 种${kind ? `；末位有 ${ends} 种` : ''}；其余各位有 ${top + 1} 种` };
  }, 50),
  quiz('coloring', '涂色问题', NUMBER, 'number', (d) => {
    const [k, n, isRing] = [d.int(3, 5), d.int(3, 5), d.is(0.6)];
    if (!isRing) return { q: `一排 ${n} 个格子，每格涂 ${k} 种颜色中的一种，相邻的格子不同色（颜色不必全用），有多少种涂法？`, a: k * (k - 1) ** (n - 1), note: `第一格有 ${k} 种，以后每格有 ${k - 1} 种：$${k}\\cdot${k - 1}^${n - 1}$` };
    // The first and the last part are neighbors too, so the ones with equal ends are the colorings of a ring with one part less.
    const all = (k - 1) ** n + (-1) ** n * (k - 1);
    const note = n === 3 ? `三个扇形两两相邻：$${k}\\cdot${k - 1}\\cdot${k - 2}$` : n === 4
      ? `按第 1、3 个扇形分类：同色有 $${k}\\cdot1\\cdot${k - 1}^2$ 种，不同色有 $${k}\\cdot${k - 1}\\cdot${k - 2}^2$ 种`
      : `排成一排有 $${k}\\cdot${k - 1}^4$ 种，减去首尾同色的，那相当于 4 个扇形的圆：$${k * (k - 1) ** 4}-${(k - 1) ** 4 + (k - 1)}$`;
    return { q: `一个圆分成 ${n} 个扇形，每个扇形涂 ${k} 种颜色中的一种，相邻的扇形不同色（颜色不必全用，旋转后相同的也算不同），有多少种涂法？`, a: all, note };
  }, 90),
  claims('counting-principle-facts', '两个原理的使用', [
    ['做完一步，事情就完成了，这是分类，用加法', true, '分步时，做完一步还没有完成'],
    ['分类时，各类办法不能有重叠', true, '有重叠时，要减去重复计算的'],
    ['各类有重叠时，直接相加的结果偏小', false, '重叠的部分数了两次，结果偏大'],
    ['分步时，每一步的方法数可以与前面的选择有关，但总数相乘要求它的个数不变', true, '例如不重复地选人：第二步总是少一种'],
    ['3 件上衣与 4 条裤子各选一件，有 $3+4$ 种搭配', false, '分两步，$3\\times4$ 种'],
    ['从 3 本小说与 4 本词典中只取一本，有 $3\\times4$ 种取法', false, '分两类，$3+4$ 种'],
    ['5 人各从 3 道菜中选一道，有 $3^5$ 种结果', true, '5 步，每步 3 种'],
    ['同一个问题里可以先分类，在每一类里再分步', true, '先加后乘的式子，例如 $ab+cd$'],
  ], 25),
]);
