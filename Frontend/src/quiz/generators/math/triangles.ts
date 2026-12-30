import { facts, group, NUMBER, quiz, VALUE } from '../quiz';
import { fr, root, sumOfRoots, surd, type Dice } from '../tools';
import { degrees } from './geometry';
import { radians, sineParts } from './trigEquations';

const DEGREES = '输入角度（度）。';
const IN = '在 $\\triangle ABC$ 中，';
const squareOf = (angle: number) => sineParts(angle)[1];
/** Two sides and the third one, with 60 or 120 degrees between the first two. */
const SIXTY = [[3, 8, 7], [5, 8, 7], [7, 15, 13], [8, 15, 13], [5, 21, 19], [16, 21, 19]];
const ONE_TWENTY = [[3, 5, 7], [7, 8, 13], [5, 16, 19], [6, 10, 14], [9, 15, 21]];
/** Some angles in degrees. An answer without the mark is right too. */
const angles = (values: number[]) => [values.map((value) => `${value}^\\circ`).join(',\\,'), values.join(',\\,')];

/** The names of the sides and the angles in a free order. */
function names(d: Dice) {
  const [A, B, C] = d.shuffled(['A', 'B', 'C']);
  return { A, B, C, a: A.toLowerCase(), b: B.toLowerCase(), c: C.toLowerCase() };
}
/** Three sides of a triangle, from whole numbers. */
function sides(d: Dice, most = 12): [number, number, number] {
  const [a, b] = [d.int(2, most), d.int(2, most)];
  return [a, b, d.int(Math.abs(a - b) + 1, a + b - 1)];
}
const sixteen = ([a, b, c]: number[]) => (a + b + c) * (a + b - c) * (a - b + c) * (b + c - a);
const HERON = [[3, 4, 5], [5, 5, 6], [5, 5, 8], [13, 14, 15], [10, 13, 13], [7, 15, 20], [4, 13, 15], [9, 10, 17], [5, 12, 13], [10, 17, 21], [6, 8, 10], [11, 13, 20], [12, 17, 25]];

export const moreTriangles = group('triangles-more', '解三角形（二）', [
  quiz('sine-law-angles', '正弦定理求角', '输入 B 的所有可能值（度）。', 'list', (d) => {
    for (;;) {
      const [A, B, k] = [d.pick([30, 45, 60, 120, 135, 150]), d.pick([30, 45, 60, 90, 120, 135, 150]), d.int(1, 5)];
      if (A + B >= 180) continue;
      const all = [B, 180 - B].filter((angle, place, list) => A + angle < 180 && list.indexOf(angle) === place).sort((x, y) => x - y);
      const [a, b] = [surd(k, squareOf(A)), surd(k, squareOf(B))];
      return { q: `${IN}$a=${a}$，$b=${b}$，$A=${A}^\\circ$，求 $B$`, a: angles(all), note: `$\\sin B=\\frac{b\\sin A}{a}$。${all.length > 1 ? '$b>a$，锐角与钝角都可以' : '另一个角使 $A+B\\ge180^\\circ$，或者不存在'}` };
    }
  }, 75),
  quiz('triangle-count', '三角形的个数', '输入 0、1 或 2。', 'number', (d) => {
    const A = d.pick([30, 30, 45, 60, 120, 150]);
    const b = d.int(2, 12);
    const a = d.is(0.3) && A === 30 && b % 2 === 0 ? b / 2 : d.int(1, 14);
    // The height squared, without a rounding error.
    const height = Math.sign(4 * a * a - b * b * squareOf(A));
    const count = A > 90 ? Number(a > b) : a >= b ? 1 : height + 1;
    return { q: `${IN}$a=${a}$，$b=${b}$，$A=${A}^\\circ$，这样的三角形有几个？`, a: count, note: A > 90 ? '$A$ 为钝角时，$a>b$ 才有一个' : `高 $h=b\\sin A=${surd(fr(b, 2), squareOf(A))}$：$a<h$ 时 0 个，$a=h$ 时 1 个，$h<a<b$ 时 2 个，$a\\ge b$ 时 1 个` };
  }, 60),
  quiz('circumradius', '外接圆半径', VALUE, 'value', (d) => {
    const [a, A, { A: angle, a: side }] = [d.int(1, 12), d.pick([30, 45, 60, 90, 120, 135, 150]), names(d)];
    return { q: `${IN}$${side}=${a}$，$${angle}=${A}^\\circ$，求外接圆的半径 $R$`, a: surd(fr(a, squareOf(A)), squareOf(A)), note: '$\\frac{a}{\\sin A}=2R$' };
  }, 40),
  quiz('side-from-circumradius', '由外接圆半径求边', VALUE, 'value', (d) => {
    const [R, A, { A: angle, a: side }] = [d.int(1, 12), d.pick([30, 45, 60, 90, 120, 135, 150]), names(d)];
    return { q: `${IN}外接圆的半径 $R=${R}$，$${angle}=${A}^\\circ$，求 $${side}$`, a: surd(R, squareOf(A)), note: '$a=2R\\sin A$' };
  }, 30),
  quiz('cosine-from-sine-ratio', '由正弦之比求余弦', NUMBER, 'number', (d) => {
    const [a, b, c] = sides(d, 7);
    return { q: `${IN}$\\sin A:\\sin B:\\sin C=${a}:${b}:${c}$，求 $\\cos C$`, a: fr(a * a + b * b - c * c, 2 * a * b), note: '$a:b:c=\\sin A:\\sin B:\\sin C$，再用余弦定理' };
  }, 60),
  quiz('angle-from-sides', '由三边求特殊角', DEGREES, 'number', (d) => {
    const [is60, k, { A, a, b, c }] = [d.is(), d.int(1, 3), names(d)];
    const [p, q, r] = d.pick(is60 ? SIXTY : ONE_TWENTY).map((side) => side * k);
    return { q: `${IN}$${a}=${r}$，$${b}=${p}$，$${c}=${q}$，求 $${A}$`, a: degrees(is60 ? 60 : 120), note: `$\\cos ${A}=\\frac{${b}^2+${c}^2-${a}^2}{2${b}${c}}=${is60 ? '' : '-'}\\frac{1}{2}$` };
  }, 60),
  quiz('cosine-law-third-side', '两边与对角，求第三边', '输入 c 的所有可能值。', 'list', (d) => {
    const [is60, k] = [d.is(0.7), d.int(1, 3)];
    const [p, q, r] = d.pick(is60 ? SIXTY : ONE_TWENTY).map((side) => side * k);
    const [b, c] = d.is() ? [p, q] : [q, p];
    const other = (is60 ? b : -b) - c;
    const all = other > 0 && other !== c ? [c, other].sort((x, y) => x - y) : [c];
    return { q: `${IN}$a=${r}$，$b=${b}$，$A=${is60 ? 60 : 120}^\\circ$，求 $c$`, a: all.join(',\\,'), note: `$a^2=b^2+c^2-2bc\\cos A$，得 $c^2${is60 ? '-' : '+'}${b}c${b * b - r * r < 0 ? '-' : '+'}${Math.abs(b * b - r * r)}=0$，只取正根` };
  }, 90),
  quiz('heron', '由三边求面积', VALUE, 'value', (d) => {
    const three = d.is(0.6) ? d.pick(HERON) : sides(d, 7);
    const [a, b, c] = d.shuffled(three);
    return { q: `${IN}$a=${a}$，$b=${b}$，$c=${c}$，求面积`, a: surd(fr(1, 4), sixteen(three)), note: `$S=\\sqrt{p(p-a)(p-b)(p-c)}$，$p=\\frac{a+b+c}{2}=${fr(a + b + c, 2)}$` };
  }, 90),
  quiz('inradius', '内切圆半径', VALUE, 'value', (d) => {
    const three = d.pick(HERON);
    const [a, b, c] = d.shuffled(three);
    return { q: `${IN}$a=${a}$，$b=${b}$，$c=${c}$，求内切圆的半径 $r$`, a: surd(fr(1, 2 * (a + b + c)), sixteen(three)), note: `$S=\\frac{1}{2}(a+b+c)r$，$S=${surd(fr(1, 4), sixteen(three))}$` };
  }, 100),
  quiz('angle-from-area', '由面积求角', '输入 C 的所有可能值（度）。', 'list', (d) => {
    const [a, b, C] = [d.int(1, 10), d.int(1, 10), d.pick([30, 45, 60, 90])];
    return { q: `${IN}$a=${a}$，$b=${b}$，面积为 $${surd(fr(a * b, 4), squareOf(C))}$，求 $C$`, a: angles(C === 90 ? [90] : [C, 180 - C]), note: '$\\sin C=\\frac{2S}{ab}$，锐角与钝角都可以' };
  }, 50),
  quiz('side-from-area', '由面积求边', VALUE, 'value', (d) => {
    const [b, c, A] = [d.int(1, 10), d.int(1, 10), d.pick([30, 45, 60, 120, 135, 150])];
    return { q: `${IN}$b=${b}$，$A=${A}^\\circ$，面积为 $${surd(fr(b * c, 4), squareOf(A))}$，求 $c$`, a: c, note: '$S=\\frac{1}{2}bc\\sin A$' };
  }, 45),
  quiz('median-from-sides', '由三边求中线', VALUE, 'value', (d) => {
    const [a, b, c] = sides(d, 10);
    return { q: `${IN}$a=${a}$，$b=${b}$，$c=${c}$，求边 $BC$ 上的中线长`, a: surd(fr(1, 2), 2 * b * b + 2 * c * c - a * a), note: '$m_a^2=\\frac{2b^2+2c^2-a^2}{4}$' };
  }, 75),
  quiz('median-from-angle', '由两边及夹角求中线', VALUE, 'value', (d) => {
    const [b, c, A] = [d.int(1, 9), d.int(1, 9), d.pick([60, 90, 120])];
    return { q: `${IN}$b=${b}$，$c=${c}$，$A=${A}^\\circ$，求边 $BC$ 上的中线长`, a: surd(fr(1, 2), b * b + c * c + { 60: 1, 90: 0, 120: -1 }[A]! * b * c), note: '$\\overrightarrow{AD}=\\frac{1}{2}(\\overrightarrow{AB}+\\overrightarrow{AC})$，两边平方' };
  }, 75),
  quiz('bisector-length', '角平分线的长', VALUE, 'value', (d) => {
    const [b, c, A] = [d.int(1, 9), d.int(1, 9), d.pick([60, 90, 120])];
    return { q: `${IN}$b=${b}$，$c=${c}$，$A=${A}^\\circ$，$AD$ 平分 $A$，交 $BC$ 于 $D$，求 $AD$`, a: surd(fr(b * c, b + c), { 60: 3, 90: 2, 120: 1 }[A]!), note: '面积相加：$\\frac{1}{2}bc\\sin A=\\frac{1}{2}(b+c)\\cdot AD\\cdot\\sin\\frac{A}{2}$' };
  }, 90),
]);

/** Conditions for the angle of A: the text in the letters of the triangle, and the angle. */
const SQUARES: [string, number][] = [['', 60], ['-', 120], ['\\sqrt{3}', 30], ['-\\sqrt{3}', 150], ['\\sqrt{2}', 45], ['-\\sqrt{2}', 135]];

export const triangleConditions = group('triangle-conditions', '由边角关系解三角形', [
  quiz('angle-from-squares', '由平方关系求角', DEGREES, 'number', (d) => {
    const [[factor, angle], { A, a, b, c }] = [d.pick(SQUARES), names(d)];
    return { q: `${IN}$${b}^2+${c}^2-${a}^2=${factor}${b}${c}$，求 $${A}$`, a: degrees(angle), note: `$\\cos ${A}=\\frac{${b}^2+${c}^2-${a}^2}{2${b}${c}}$` };
  }, 35),
  quiz('angle-from-cosines', '边与余弦的关系', DEGREES, 'number', (d) => {
    const { A, B, C, a, b, c } = names(d);
    const [text, angle, note] = d.pick<[string, number, string]>([
      [`2${b}\\cos ${A}=${a}\\cos ${C}+${c}\\cos ${A}`, 60, `化为正弦：$2\\sin ${B}\\cos ${A}=\\sin(${A}+${C})=\\sin ${B}$`], [`(2${b}-${c})\\cos ${A}=${a}\\cos ${C}`, 60, `化为正弦，$\\sin ${A}\\cos ${C}+\\cos ${A}\\sin ${C}=\\sin ${B}$，得 $\\cos ${A}=\\frac{1}{2}$`],
      [`(2${b}+${c})\\cos ${A}=-${a}\\cos ${C}`, 120, `化为正弦，得 $2\\sin ${B}\\cos ${A}=-\\sin ${B}$`], [`(\\sqrt{2}${b}-${c})\\cos ${A}=${a}\\cos ${C}`, 45, `化为正弦，得 $\\sqrt{2}\\sin ${B}\\cos ${A}=\\sin ${B}$`],
      [`(2${b}-\\sqrt{3}${c})\\cos ${A}=\\sqrt{3}${a}\\cos ${C}`, 30, `化为正弦，得 $2\\sin ${B}\\cos ${A}=\\sqrt{3}\\sin ${B}$`],
    ]);
    return { q: `${IN}$${text}$，求 $${A}$`, a: degrees(angle), note };
  }, 90),
  quiz('angle-from-sines', '边与正弦、余弦的关系', DEGREES, 'number', (d) => {
    const { A, B, a, b } = names(d);
    const [text, angle] = d.pick<[string, number]>([
      [`${a}\\sin ${B}=\\sqrt{3}${b}\\cos ${A}`, 60], [`${a}\\sin ${B}=${b}\\cos ${A}`, 45], [`\\sqrt{3}${a}\\sin ${B}=${b}\\cos ${A}`, 30], [`${a}\\sin ${B}+\\sqrt{3}${b}\\cos ${A}=0`, 120], [`${a}\\sin ${B}+${b}\\cos ${A}=0`, 135],
    ]);
    return { q: `${IN}$${text}$，求 $${A}$`, a: degrees(angle), note: `$${a}\\sin ${B}=${b}\\sin ${A}$，所以可以约去 $${b}$，得到 $\\tan ${A}$` };
  }, 60),
  quiz('angle-from-double', '含二倍角的条件', DEGREES, 'number', (d) => {
    const { A, B, C } = names(d);
    const [text, angle, note] = d.pick<[string, number, string]>([
      [`\\cos2${A}+\\cos ${A}=0`, 60, `$2\\cos^2${A}+\\cos ${A}-1=0$，且 $\\cos ${A}\\ne-1$`], [`\\cos2${A}=\\cos ${A}`, 120, `$2\\cos^2${A}-\\cos ${A}-1=0$，且 $\\cos ${A}\\ne1$`],
      [`\\cos2${A}-3\\cos(${B}+${C})=1`, 60, `$\\cos(${B}+${C})=-\\cos ${A}$，得 $2\\cos^2${A}+3\\cos ${A}-2=0$`], [`2\\cos2${A}+4\\cos ${A}+3=0`, 120, `$4\\cos^2${A}+4\\cos ${A}+1=0$`], [`\\sin2${A}=\\sin ${A}`, 60, `$\\sin ${A}\\ne0$，约去后 $\\cos ${A}=\\frac{1}{2}$`],
      [`\\sin2${A}+\\sin ${A}=0`, 120, `$\\sin ${A}\\ne0$，约去后 $\\cos ${A}=-\\frac{1}{2}$`],
    ]);
    return { q: `${IN}$${text}$，求 $${A}$`, a: degrees(angle), note };
  }, 75),
  quiz('triangle-max-area', '面积的最大值', VALUE, 'value', (d) => {
    const [k, angle, { A, a, b, c }] = [d.int(1, 10), d.pick([60, 90, 120]), names(d)];
    const [factor, square] = { 60: [fr(1, 4), 3], 90: [fr(1, 4), 1], 120: [fr(1, 12), 3] }[angle] as [ReturnType<typeof fr>, number];
    return { q: `${IN}$${a}=${k}$，$${A}=${angle}^\\circ$，求面积的最大值`, a: surd(factor.times(k * k), square), note: `$${a}^2=${b}^2+${c}^2-2${b}${c}\\cos ${A}\\ge2${b}${c}(1-\\cos ${A})$，$${b}=${c}$ 时取等号` };
  }, 90),
  quiz('triangle-max-perimeter', '周长的最大值', VALUE, 'value', (d) => {
    const [k, angle, { A, a, b, c }] = [d.int(1, 10), d.pick([60, 90, 120]), names(d)];
    const more = { 60: [fr(2 * k), 1], 90: [fr(k), 2], 120: [fr(2 * k, 3), 3] }[angle] as [ReturnType<typeof fr>, number];
    return { q: `${IN}$${a}=${k}$，$${A}=${angle}^\\circ$，求周长的最大值`, a: sumOfRoots([[fr(k), 1], more]), note: `$${b}=${c}$ 时 $${b}+${c}$ 最大，为 $\\frac{${a}}{\\sin\\frac{${A}}{2}}$` };
  }, 90),
  facts('triangle-facts', '解三角形的对错', [
    ['在三角形中，$A>B$ 时 $\\sin A>\\sin B$', true, '大角对大边，而 $a=2R\\sin A$'], ['在三角形中，$\\sin(A+B)=\\sin C$', true, '$A+B=\\pi-C$'], ['在三角形中，$\\cos(A+B)=\\cos C$', false, '$\\cos(A+B)=-\\cos C$'],
    ['$a^2+b^2<c^2$ 时，$C$ 为钝角', true, '$\\cos C<0$'], ['$a^2+b^2>c^2$ 时，三角形一定是锐角三角形', false, '只说明 $C$ 为锐角'], ['$a\\cos A=b\\cos B$ 时，三角形一定是等腰三角形', false, '$\\sin2A=\\sin2B$，也可能是直角三角形'],
    ['$a\\cos B=b\\cos A$ 时，三角形一定是等腰三角形', true, '$\\sin(A-B)=0$'], ['在三角形中，$\\sin A=\\frac{1}{2}$ 时 $A$ 一定为 $30^\\circ$', false, '也可能为 $150^\\circ$'], ['$a=b\\cos C+c\\cos B$', true, '射影定理'],
    ['在三角形中，$\\cos A$ 一定为正', false, '$A$ 为钝角时为负'], ['在三角形中，$\\sin\\frac{A+B}{2}=\\cos\\frac{C}{2}$', true, '$\\frac{A+B}{2}=\\frac{\\pi}{2}-\\frac{C}{2}$'],
  ]),
]);

export const triangleProblems = group('triangle-problems', '解三角形的应用', [
  quiz('tower-two-angles', '两次测仰角求高', '输入高（米）。', 'value', (d) => {
    const [distance, [low, high]] = [d.int(1, 20) * 10, d.pick([[30, 45], [30, 60], [45, 60]])];
    const height = low === 30 && high === 60 ? surd(fr(distance, 2), 3) : sumOfRoots(low === 30 ? [[fr(distance, 2), 1], [fr(distance, 2), 3]] : [[fr(3 * distance, 2), 1], [fr(distance, 2), 3]]);
    return { q: `在地面上一点测得塔顶的仰角为 $${low}^\\circ$，向塔走 ${distance} 米后，仰角为 $${high}^\\circ$，求塔高 $h$`, a: height, note: `$\\frac{h}{\\tan${low}^\\circ}-\\frac{h}{\\tan${high}^\\circ}=${distance}$` };
  }, 100),
  quiz('ships-distance', '两船的距离', '输入距离（海里）。', 'value', (d) => {
    const [angle, p, q, hours] = [d.pick([60, 90, 120]), d.int(1, 6) * 5, d.int(1, 6) * 5, d.int(1, 3)];
    const first = d.pick([10, 15, 20, 25, 30, 35, 40, 45, 50].filter((one) => one < angle && angle - one < 90));
    const [a, b] = [p * hours, q * hours];
    return { q: `甲、乙两船同时从港口出发，甲沿北偏东 $${first}^\\circ$ 方向，速度为每小时 ${p} 海里；乙沿北偏西 $${angle - first}^\\circ$ 方向，速度为每小时 ${q} 海里。${hours} 小时后两船相距多少？`, a: root(a * a + b * b - { 60: 1, 90: 0, 120: -1 }[angle]! * a * b), note: `① 两方向的夹角为 $${angle}^\\circ$；② 两边长为 ${a}、${b}；③ 余弦定理` };
  }, 110),
  quiz('across-river', '隔河测距离', '输入距离（米）。', 'value', (d) => {
    for (;;) {
      const [A, B, length] = [d.pick([30, 45, 60, 75, 105, 120]), d.pick([30, 45, 60]), d.int(1, 20) * 10];
      const C = 180 - A - B;
      if (![30, 45, 60, 90, 120, 135].includes(C)) continue;
      return { q: `在河的一岸取 $A$、$B$ 两点，$AB=${length}$ 米，对岸有一点 $C$，测得 $\\angle CAB=${A}^\\circ$，$\\angle CBA=${B}^\\circ$，求 $AC$`, a: surd(fr(length, squareOf(C)), squareOf(B) * squareOf(C)), note: `① $C=${C}^\\circ$（$${radians(C)}$）；② $\\frac{AC}{\\sin B}=\\frac{AB}{\\sin C}$` };
    }
  }, 90),
]);
