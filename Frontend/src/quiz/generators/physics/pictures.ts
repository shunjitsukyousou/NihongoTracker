import { figureMark } from '../../figures';
import { group, quiz, YES_NO, yes } from '../quiz';
import type { Dice } from '../tools';
import { calc, CHANGE, qty, text, WORDS } from './tools';

/** Problems with a picture. The mark in the question has the numbers, so the picture fits the answer. */

const pairs = (points: [number, number][]) => points.map((point) => point.map((value) => Number(value.toFixed(4))).join(',')).join(';');
const WAY = '输入“正”“负”或“零”（也可输入 + / - / 0）。';
const wayOf = (value: number) => (value > 0 ? ['正', '正方向', '+'] : value < 0 ? ['负', '负方向', '-'] : ['零', '0', '静止']);
const COMPARE = '输入 >、< 或 =。';

/** Corners of an x–t graph of three pieces from the origin. The numbers on the axes are far enough apart to read. */
function trip(d: Dice) {
  for (;;) {
    const speeds = [d.pick([1, 2, 3, 4]), d.pick([0, 0, 1, -1]), d.pick([1, 2, -1, -2, -3])];
    const corners: [number, number][] = [[0, 0]];
    for (const speed of speeds) {
      const [t, x] = corners[corners.length - 1];
      const time = d.pick([2, 3, 4, 5]);
      corners.push([t + time, x + speed * time]);
    }
    const heights = [...new Set(corners.map(([, x]) => x))].sort((a, b) => a - b);
    const most = heights[heights.length - 1];
    if (heights[0] < 0 || heights.some((height, place) => place && height - heights[place - 1] < most / 8)) continue;
    if (speeds[0] === speeds[1] || speeds[1] === speeds[2]) continue;
    const path = speeds.reduce((all, speed, place) => all + Math.abs(speed) * (corners[place + 1][0] - corners[place][0]), 0);
    return { corners, speeds, path, end: corners[3], most, figure: figureMark('plot', 't/s', 'x/m', pairs(corners)) };
  }
}
const during = (from: number, to: number) => `$${from}$–$${to}\\,\\mathrm{s}$ 内`;
const xt = '物体沿直线运动，$x$–$t$ 图像如图，';

export const positionGraphs = group('position-graphs', '读位移–时间图像', [
  calc('xt-speed', '某一段的速度大小', 'm/s', (d) => {
    const { corners, speeds, figure } = trip(d);
    const part = d.pick([0, 1, 2].filter((place) => speeds[place]));
    const [[t, x], [u, y]] = [corners[part], corners[part + 1]];
    return [`${figure}${xt}求 ${during(t, u)}的速度大小`, Math.abs(speeds[part]), `斜率表示速度：$\\frac{|${y}-${x}|}{${u}-${t}}$`];
  }, 40),
  quiz('xt-direction', '某一段的运动方向', WAY, 'word', (d) => {
    const { corners, speeds, figure } = trip(d);
    const part = d.int(0, 2);
    return { q: `${figure}${xt}${during(corners[part][0], corners[part + 1][0])}的速度是正、负还是零？`, a: wayOf(speeds[part]), note: '图线上升为正，下降为负，水平为零' };
  }, 20),
  calc('xt-displacement', '全程的位移', 'm', (d) => {
    const { end, figure } = trip(d);
    return [`${figure}${xt}求 ${during(0, end[0])}的位移`, end[1], '位移等于末位置减初位置，不看中间'];
  }, 25),
  calc('xt-path', '全程的路程', 'm', (d) => {
    const { corners, path, figure, end } = trip(d);
    const parts = corners.slice(1).map(([, x], place) => Math.abs(x - corners[place][1]));
    return [`${figure}${xt}求 ${during(0, end[0])}的路程`, path, `各段的长度相加：$${parts.join('+')}$`];
  }, 40),
  calc('xt-average-velocity', '全程的平均速度', 'm/s', (d) => {
    const { end, figure } = trip(d);
    return [`${figure}${xt}求 ${during(0, end[0])}的平均速度`, end[1] / end[0], `位移除以时间：$\\frac{${end[1]}}{${end[0]}}$`];
  }, 40),
  calc('xt-average-speed', '全程的平均速率', 'm/s', (d) => {
    const { end, path, figure } = trip(d);
    return [`${figure}${xt}求 ${during(0, end[0])}的平均速率`, path / end[0], `路程除以时间：$\\frac{${path}}{${end[0]}}$`];
  }, 60),
  quiz('xt-compare', '两条图线的比较', COMPARE, 'word', (d) => {
    const [t, x, straight, isFast] = [d.pick([5, 10, 20]), d.pick([10, 20, 40]), d.pick(['A', 'B']), d.is()];
    const curved = straight === 'A' ? 'B' : 'A';
    const figure = figureMark('plot', 't/s', 'x/m', `${straight}=0,0;${t},${x}`, `${curved}=${isFast ? '^' : '~'}0,0;${t},${x}`);
    // With `isFast`, the curve is steep at first and flat at the end.
    const [what, order, note] = d.pick<[string, string, string]>([
      ['平均速度', '=', '位移和时间都相同'], ['路程', '=', '两者都一直向前运动，位移相同'], ['$t=0$ 时的速度', (curved === 'A') === isFast ? '>' : '<', '看 $t=0$ 处的斜率'], [`$t=${t}\\,\\mathrm{s}$ 时的速度`, (curved === 'A') === isFast ? '<' : '>', '看末端的斜率'],
    ]);
    return { q: `${figure}两物体的 $x$–$t$ 图像如图，比较${what}：$A\\;\\square\\;B$`, a: [order], note };
  }, 25),
]);

/** A v–t graph with a start, a steady part, and an end. */
function drive(d: Dice) {
  const [a, b, c] = [d.pick([2, 3, 4, 5]), d.pick([2, 3, 4, 5, 6]), d.pick([2, 3, 4, 5])];
  const v = d.pick([1, 2, 3, 4]) * a;
  const corners: [number, number][] = [[0, 0], [a, v], [a + b, v], [a + b + c, 0]];
  return { a, b, c, v, end: a + b + c, corners, figure: figureMark('plot', 't/s', 'v/(m/s)', pairs(corners)) };
}
/** A v–t graph of one straight line. */
function ramp(d: Dice) {
  const t = d.pick([2, 4, 5]);
  const [low, a] = [d.int(0, 6), d.int(1, 4)];
  const high = low + a * t;
  const isUp = d.is();
  const [u, v] = isUp ? [low, high] : [high, low];
  return { t, u, v, a: isUp ? a : -a, figure: figureMark('plot', 't/s', 'v/(m/s)', pairs([[0, u], [t, v]])) };
}
const readable = (d: Dice) => {
  for (;;) {
    const made = ramp(d);
    const [low, high] = [Math.min(made.u, made.v), Math.max(made.u, made.v)];
    if (!low || low >= high / 8) return made;
  }
};
const vt = '物体沿直线运动，$v$–$t$ 图像如图，';

export const velocityGraphs = group('velocity-graphs', '读速度–时间图像', [
  calc('vt-acceleration', '由斜率求加速度', 'm/s²', (d) => {
    const { t, u, v, a, figure } = readable(d);
    return [`${figure}${vt}求加速度`, a, `斜率表示加速度：$\\frac{${v}-${u}}{${t}}$，下降时为负`];
  }, 30),
  calc('vt-distance', '由面积求位移', 'm', (d) => {
    const { t, u, v, figure } = readable(d);
    return [`${figure}${vt}求 ${during(0, t)}的位移`, ((u + v) * t) / 2, `图线与 $t$ 轴围成的面积：$\\frac{${u}+${v}}{2}\\times${t}$`];
  }, 40),
  calc('vt-three-parts', '加速、匀速、减速的总位移', 'm', (d) => {
    const { b, v, end, figure } = drive(d);
    return [`${figure}${vt}求 ${during(0, end)}的位移`, ((b + end) * v) / 2, `梯形的面积：$\\frac{${b}+${end}}{2}\\times${v}$`];
  }, 50),
  calc('vt-part-acceleration', '某一段的加速度', 'm/s²', (d) => {
    const { a, b, c, v, end, figure } = drive(d);
    const [from, to, value, note] = d.pick<[number, number, number, string]>([[0, a, v / a, `$\\frac{${v}}{${a}}$`], [a, a + b, 0, '水平的图线：速度不变'], [a + b, end, -v / c, `$-\\frac{${v}}{${c}}$，下降时为负`]]);
    return [`${figure}${vt}求 ${during(from, to)}的加速度`, value, note];
  }, 40),
  calc('vt-average', '全程的平均速度', 'm/s', (d) => {
    const { b, v, end, figure } = drive(d);
    return [`${figure}${vt}求 ${during(0, end)}的平均速度`, ((b + end) * v) / 2 / end, '面积除以时间'];
  }, 60),
  quiz('graph-to-motion', '由图像判断运动', '输入“静止”“匀速”“匀加速”或“匀减速”（也可输入 a / b / c / d）。', 'word', (d) => {
    const high = d.int(2, 9);
    const [axis, curve, answers, note] = d.pick<[string, string, string[], string]>([
      ['x/m', `0,${high};5,${high}`, ['静止', 'a'], '位置不变'], ['x/m', `0,0;5,${high}`, ['匀速', '匀速直线运动', 'b'], '$x$–$t$ 图像的斜率不变'], ['x/m', `0,${high};5,0`, ['匀速', '匀速直线运动', 'b'], '斜率不变，沿负方向运动'], ['x/m', `~0,0;5,${high * high}`, ['匀加速', '匀加速直线运动', 'c'], '抛物线 $x=\\frac{1}{2}at^2$，斜率增大'],
      ['v/(m/s)', `0,${high};5,${high}`, ['匀速', '匀速直线运动', 'b'], '速度不变'], ['v/(m/s)', `0,0;5,${high}`, ['匀加速', '匀加速直线运动', 'c'], '速度均匀增大'], ['v/(m/s)', `0,${high};5,0`, ['匀减速', '匀减速直线运动', 'd'], '速度均匀减小'],
    ]);
    return { q: `${figureMark('plot', 't/s', axis, curve)}图像表示物体做什么运动？`, a: answers, note };
  }, 20),
]);

const massFor = (d: Dice) => d.pick([1, 2, 4, 5]);
export const energyGraphs = group('energy-graphs', '由 v–t 图像求功与动能', [
  calc('vt-energy-change', '动能的变化量', 'J', (d) => {
    const [m, { t, u, v, figure }] = [massFor(d), readable(d)];
    return [`${figure}质量为 ${qty(m, 'kg')} 的物体的 $v$–$t$ 图像如图，求 ${during(0, t)}动能的变化量`, (m * (v * v - u * u)) / 2, `$\\frac{1}{2}m(v_2^2-v_1^2)$，$v_1=${u}$，$v_2=${v}$`];
  }, 50),
  calc('vt-net-force', '合外力的大小', 'N', (d) => {
    const [m, { a, figure }] = [massFor(d), readable(d)];
    return [`${figure}质量为 ${qty(m, 'kg')} 的物体的 $v$–$t$ 图像如图，求合外力的大小`, m * Math.abs(a), '① 斜率为加速度；② $F=ma$'];
  }, 40),
  calc('vt-net-work', '合外力做的功', 'J', (d) => {
    const [m, { t, u, v, figure }] = [massFor(d), readable(d)];
    return [`${figure}质量为 ${qty(m, 'kg')} 的物体的 $v$–$t$ 图像如图，求 ${during(0, t)}合外力做的功`, (m * (v * v - u * u)) / 2, '合外力的功等于动能的变化量，减速时为负'];
  }, 50),
  calc('vt-momentum-change', '动量的变化量', 'kg·m/s', (d) => {
    const [m, { t, u, v, figure }] = [massFor(d), readable(d)];
    return [`${figure}质量为 ${qty(m, 'kg')} 的物体的 $v$–$t$ 图像如图，求 ${during(0, t)}动量的变化量`, m * (v - u), `$m(v_2-v_1)$，$v_1=${u}$，$v_2=${v}$`];
  }, 35),
]);

/** Two forces one after the other, with a step between them. */
function push(d: Dice) {
  const [t, u, m] = [d.int(1, 3), d.int(1, 3), d.pick([1, 2, 5])];
  const [a, b] = d.shuffled([2, 4, 6, 8, 10]);
  const all = a * t + b * u;
  return { m, all, end: t + u, note: `面积表示冲量：$${a}\\times${t}+${b}\\times${u}=${all}\\,\\mathrm{N\\cdot s}$`, figure: figureMark('plot', 't/s', 'F/N', pairs([[0, a], [t, a], [t, b], [t + u, b], [t + u, 0]])) };
}
const ON_ICE = '的物体静止在光滑水平面上，受到方向不变的水平力，$F$–$t$ 图像如图，';

export const forceGraphs = group('force-graphs', '读力–时间图像', [
  calc('ft-impulse', '由面积求冲量', 'N·s', (d) => {
    const { all, end, note, figure } = push(d);
    return [`${figure}力 $F$ 随时间变化的图像如图，求 ${during(0, end)}力 $F$ 的冲量`, all, note];
  }, 30),
  calc('ft-speed', '由 F–t 图像求末速度', 'm/s', (d) => {
    const { m, all, end, note, figure } = push(d);
    return [`${figure}质量为 ${qty(m, 'kg')} ${ON_ICE}求 ${qty(end, 's')} 末的速度`, all / m, `① ${note}；② $v=\\frac{I}{m}$`];
  }, 45),
  calc('ft-energy', '由 F–t 图像求动能', 'J', (d) => {
    const { m, all, end, note, figure } = push(d);
    return [`${figure}质量为 ${qty(m, 'kg')} ${ON_ICE}求 ${qty(end, 's')} 末的动能`, (all * all) / 2 / m, `① ${note}；② $E_k=\\frac{I^2}{2m}$`];
  }, 60),
]);

const rising = (start: number, quarters: number) => Math.cos(((quarters + start) * Math.PI) / 2);
const heightAt = (start: number, quarters: number) => Math.sin(((quarters + start) * Math.PI) / 2);
const crossings = (start: number) => [1, 2, 3, 4, 5].filter((place) => (place + start) % 2 === 0);

/** A wave at t = 0 with its speed. */
function shownWave(d: Dice, ...names: string[]) {
  const [length, amplitude, speed, start, isRight] = [d.pick([2, 4, 8, 12, 20]), d.pick([2, 3, 5, 6, 10]), d.pick([1, 2, 4, 5, 10]), d.int(0, 3), d.is()];
  return { length, amplitude, speed, start, isRight, figure: (marks: string[] = names) => figureMark('wave', 'x/m', 'y/cm', length, amplitude, start, ...marks) };
}
const moving = (isRight: boolean) => `沿 $x$ 轴${isRight ? '正' : '负'}方向传播`;

export const waveGraphs = group('wave-graphs', '读波形图', [
  calc('wave-read-length', '由波形图读波长', 'm', (d) => {
    const { length, figure } = shownWave(d);
    return [`${figure()}一列横波的波形如图，求波长`, length, '一个完整波形的长度，不是整个图的长度'];
  }, 20),
  calc('wave-read-amplitude', '由波形图读振幅', 'cm', (d) => {
    const { amplitude, figure } = shownWave(d);
    return [`${figure()}一列横波的波形如图，求振幅`, amplitude, '平衡位置到波峰的距离，不是波峰到波谷'];
  }, 12),
  calc('wave-read-period', '由波形图与波速求周期', 's', (d) => {
    const { length, speed, figure } = shownWave(d);
    return [`${figure()}一列横波的波形如图，波速为 ${qty(speed, 'm/s')}，求周期`, length / speed, `① $\\lambda=${length}\\,\\mathrm{m}$；② $T=\\frac{\\lambda}{v}$`];
  }, 30),
  calc('wave-read-frequency', '由波形图与波速求频率', 'Hz', (d) => {
    const { length, speed, figure } = shownWave(d);
    return [`${figure()}一列横波的波形如图，波速为 ${qty(speed, 'm/s')}，求频率`, speed / length, `① $\\lambda=${length}\\,\\mathrm{m}$；② $f=\\frac{v}{\\lambda}$`];
  }, 30),
  calc('wave-point-path', '质点通过的路程', 'cm', (d) => {
    const { length, amplitude, speed, start, figure } = shownWave(d);
    const [quarters, crest] = [d.pick([2, 3, 4, 6, 8]), (5 - start) % 4 || 4];
    return [`${figure([`${crest}:P`])}一列横波在 $t=0$ 时的波形如图，波速为 ${qty(speed, 'm/s')}，求质点 $P$ 在 ${qty((quarters * length) / speed / 4, 's')} 内通过的路程`, quarters * amplitude, `① $T=\\frac{\\lambda}{v}=${text(length / speed)}\\,\\mathrm{s}$；② 时间为 $${quarters}$ 个 $\\frac{T}{4}$；③ 从波峰开始，每个 $\\frac{T}{4}$ 的路程为 $A$`];
  }, 75),
  quiz('wave-point-direction', '质点的振动方向', '输入“上”或“下”（也可输入 u / d）。', 'word', (d) => {
    const { start, isRight, figure } = shownWave(d);
    const place = d.pick(crossings(start));
    // A point repeats what the wave has on the side that it comes from.
    const isUp = rising(start, place) > 0 !== isRight;
    return { q: `${figure([`${place}:M`])}一列横波${moving(isRight)}，波形如图。质点 $M$ 此刻向上还是向下运动？`, a: isUp ? ['上', '向上', 'u'] : ['下', '向下', 'd'], note: '质点重复波传来的那一侧的点的运动：看来波一侧相邻的点在上方还是下方' };
  }, 30),
  quiz('wave-direction', '波的传播方向', '输入“左”或“右”（也可输入 l / r）。', 'word', (d) => {
    const { start, isRight, figure } = shownWave(d);
    const place = d.pick(crossings(start));
    const isUp = rising(start, place) > 0 !== isRight;
    return { q: `${figure([`${place}:M`])}一列横波的波形如图，质点 $M$ 此刻向${isUp ? '上' : '下'}运动。波向哪边传播？`, a: isRight ? ['右', '向右', 'r'] : ['左', '向左', 'l'], note: '质点向上运动时，上方的部分从来波的一侧过来' };
  }, 30),
]);

const VIBRATION = '质点做简谐运动，$x$–$t$ 图像如图，';
function vibration(d: Dice) {
  const [period, amplitude, start] = [d.pick([0.4, 0.8, 2, 4, 8]), d.pick([2, 4, 5, 8, 10]), d.int(0, 3)];
  return { period, amplitude, start, figure: (...marks: string[]) => figureMark('wave', 't/s', 'x/cm', period, amplitude, start, ...marks) };
}

export const oscillationGraphs = group('oscillation-graphs', '读振动图像', [
  calc('osc-read-period', '由振动图像读周期', 's', (d) => {
    const { period, figure } = vibration(d);
    return [`${figure()}${VIBRATION}求周期`, period, '一个完整波形所用的时间，不是整个图的时间'];
  }, 16),
  calc('osc-read-frequency', '由振动图像求频率', 'Hz', (d) => {
    const { period, figure } = vibration(d);
    return [`${figure()}${VIBRATION}求频率`, 1 / period, `① $T=${period}\\,\\mathrm{s}$；② $f=\\frac{1}{T}$`];
  }, 25),
  calc('osc-path', '由振动图像求路程', 'cm', (d) => {
    const { period, amplitude, figure } = vibration(d);
    const quarters = d.int(1, 6);
    return [`${figure()}${VIBRATION}求 ${qty((quarters * period) / 4, 's')} 内通过的路程`, quarters * amplitude, `$${quarters}$ 个 $\\frac{T}{4}$，每个的路程为 $A=${amplitude}\\,\\mathrm{cm}$`];
  }, 40),
  quiz('osc-direction', '某点的速度方向', WAY, 'word', (d) => {
    const { start, figure } = vibration(d);
    const place = d.int(1, 5);
    const slope = Math.round(rising(start, place));
    return { q: `${figure(`${place}:P`)}${VIBRATION}在 $P$ 点的时刻，速度是正、负还是零？`, a: wayOf(slope), note: '图线的斜率表示速度：上升为正，下降为负，最高点和最低点为零' };
  }, 20),
  quiz('osc-acceleration', '某点的加速度方向', WAY, 'word', (d) => {
    const { start, figure } = vibration(d);
    const place = d.int(1, 5);
    const height = Math.round(heightAt(start, place));
    return { q: `${figure(`${place}:P`)}${VIBRATION}在 $P$ 点的时刻，加速度是正、负还是零？`, a: wayOf(-height), note: '$a=-\\frac{kx}{m}$：与位移方向相反，平衡位置为零' };
  }, 20),
  quiz('osc-pair', '位移相同的两点', '输入“相同”或“相反”（也可输入 s / o）。', 'word', (d) => {
    const { start, figure } = vibration(d);
    const turn = d.pick([1, 2, 3, 4, 5].filter((place) => Math.abs(heightAt(start, place)) > 0.5));
    const isSpeed = d.is();
    return { q: `${figure(`${turn - 0.5}:A`, `${turn + 0.5}:B`)}${VIBRATION}$A$、$B$ 两点的位移相同，两个时刻的${isSpeed ? '速度' : '加速度'}方向相同还是相反？`, a: isSpeed ? ['相反', 'o'] : ['相同', 's'], note: isSpeed ? '一处上升，一处下降：速度的大小相等，方向相反' : '加速度只由位移决定：大小和方向都相同' };
  }, 25),
  quiz('osc-pick', '找出满足条件的点', '输入 a、b、c 或 d。', 'word', (d) => {
    const { start, figure } = vibration(d);
    const first = d.int(1, 2);
    const wanted = d.int(0, 3);
    const place = first + wanted;
    const phase = (((place + start) % 4) + 4) % 4;
    // The phase in quarters: 0 rises through the middle, 1 is the top, 2 falls through the middle, and 3 is the bottom.
    const what = [['速度沿正方向且最大', '上升时经过平衡位置'], ['加速度沿负方向且最大', '正的最大位移处'], ['速度沿负方向且最大', '下降时经过平衡位置'], ['加速度沿正方向且最大', '负的最大位移处']][phase];
    return { q: `${figure(...[0, 1, 2, 3].map((step) => `${first + step}:${'abcd'[step]}`))}${VIBRATION}在 $a$、$b$、$c$、$d$ 中，哪一点的${what[0]}？`, a: ['abcd'[wanted]], note: what[1] };
  }, 30),
]);

/** The pressure, the volume, and the temperature of a gas from a to b. The number of each one is its change: 1, -1, or 0. */
function gasLine(d: Dice) {
  const isBack = d.is();
  const order = (from: [number, number], to: [number, number]) => (isBack ? [to, from] : [from, to]);
  const sign = isBack ? -1 : 1;
  const [far, near] = [d.pick([0.8, 0.9]), d.pick([0.3, 0.4])];
  const [x, y, points, kind, changes, fixed, note] = d.pick<[string, string, [number, number][], string, { p: number; V: number; T: number }, 'p' | 'V' | 'T', string]>([
    ['T', 'p', order([near, near], [far, far]), 'origin', { p: sign, V: 0, T: sign }, 'V', '过原点的 $p$–$T$ 直线是等容线'],
    ['T', 'V', order([near, near], [far, far]), 'origin', { p: 0, V: sign, T: sign }, 'p', '过原点的 $V$–$T$ 直线是等压线'],
    ['V', 'p', order([near, far], [far, near]), 'curve', { p: -sign, V: sign, T: 0 }, 'T', '$p$–$V$ 双曲线是等温线'],
    ['V', 'p', order([near, 0.6], [far, 0.6]), '', { p: 0, V: sign, T: sign }, 'p', '水平的 $p$–$V$ 图线：压强不变，$T\\propto V$'],
    ['V', 'p', order([0.6, near], [0.6, far]), '', { p: sign, V: 0, T: sign }, 'V', '竖直的 $p$–$V$ 图线：体积不变，$T\\propto p$'],
    ['T', 'p', order([near, 0.6], [far, 0.6]), '', { p: 0, V: sign, T: sign }, 'p', '水平的 $p$–$T$ 图线：压强不变，$V\\propto T$'],
    ['T', 'p', order([0.6, near], [0.6, far]), '', { p: sign, V: -sign, T: 0 }, 'T', '竖直的 $p$–$T$ 图线：温度不变，$V\\propto\\frac{1}{p}$'],
  ]);
  const isCurve = kind === 'curve';
  return { changes, fixed, note, isCurve, axes: `$${y}$–$${x}$`, figure: figureMark('gas', x, y, pairs(points), ...(kind ? [kind] : [])) };
}
const STATES = { p: '压强', V: '体积', T: '温度' };

export const gasGraphs = group('gas-graphs', '读气体状态图像', [
  quiz('gas-graph-fixed', '哪个量不变', '输入“压强”“体积”或“温度”（也可输入 p / V / T）。', 'word', (d) => {
    const { fixed, note, axes, isCurve, figure } = gasLine(d);
    return { q: `${figure}一定质量的理想气体由 $a$ 变化到 $b$，${axes} 图像如图${isCurve ? '（双曲线的一段）' : ''}，哪个量不变？`, a: [STATES[fixed], fixed], note };
  }, 20),
  quiz('gas-graph-trend', '由 a 到 b 的变化', CHANGE, 'word', (d) => {
    const { changes, note, axes, isCurve, figure } = gasLine(d);
    const asked = d.pick(['p', 'V', 'T', 'U'] as const);
    const change = changes[asked === 'U' ? 'T' : asked];
    return { q: `${figure}一定质量的理想气体由 $a$ 变化到 $b$，${axes} 图像如图${isCurve ? '（双曲线的一段）' : ''}，${asked === 'U' ? '内能' : STATES[asked]}怎样变化？`, a: change > 0 ? [...WORDS.more, '升高'] : change < 0 ? [...WORDS.less, '降低'] : WORDS.same, note: asked === 'U' ? `${note}；内能只由温度决定` : note };
  }, 25),
  quiz('gas-graph-two-steps', '由 a 经 b 到 c', CHANGE, 'word', (d) => {
    // On a p–T graph: one step along a line through the origin, and one level or upright step.
    const [low, high, isFirst, isLevel] = [0.4, 0.8, d.is(), d.is()];
    const [a, b]: [number, number][] = [[low, low], [high, high]];
    const c: [number, number] = isLevel ? [low, high] : [high, low];
    const isAskedFirst = d.is();
    // The volume only changes in the second step: level means a lower temperature, and upright a lower pressure.
    const asked = d.pick(['V', 'T'] as const);
    const change = asked === 'V' ? (isAskedFirst ? 0 : isLevel ? -1 : 1) : isAskedFirst ? 1 : isLevel ? -1 : 0;
    const points = isFirst ? [a, b, c] : [c, b, a];
    const sign = isFirst ? 1 : -1;
    const [from, to] = isAskedFirst === isFirst ? ['a', 'b'] : ['b', 'c'];
    const value = change * sign;
    return {
      q: `${figureMark('gas', 'T', 'p', pairs(points))}一定质量的理想气体由 $a$ 经 $b$ 变化到 $c$，$p$–$T$ 图像如图，其中 ${isFirst ? '$ab$' : '$bc$'} 的延长线过原点。由 $${from}$ 到 $${to}$，${STATES[asked]}怎样变化？`,
      a: value > 0 ? [...WORDS.more, '升高'] : value < 0 ? [...WORDS.less, '降低'] : WORDS.same,
      note: '过原点的一段体积不变；水平的一段 $V\\propto T$；竖直的一段 $V\\propto\\frac{1}{p}$',
    };
  }, 40),
]);

const LINES = '某电场的电场线如图，';
/** Two places in field lines. The first one is where the lines are dense. */
function fieldPlaces(d: Dice) {
  const [dense, thin] = d.shuffled(['a', 'b']);
  const isOut = d.is();
  const figure = d.is(0.6)
    ? figureMark('bundle', d.pick(['left', 'right']), isOut ? 'out' : 'in', d.int(-1, 1), dense, thin)
    : figureMark('rays', isOut ? '+' : '-', `${d.int(0, 11)}:${dense}`, `${d.int(0, 11)}:${thin}`);
  return { dense, thin, isOut, figure };
}

export const fieldGraphs = group('field-pictures', '看电场线的图', [
  quiz('field-lines-strength', '比较两点的场强', COMPARE, 'word', (d) => {
    const { dense, figure } = fieldPlaces(d);
    return { q: `${figure}${LINES}$E_a\\;\\square\\;E_b$`, a: [dense === 'a' ? '>' : '<'], note: '电场线越密，场强越大' };
  }, 14),
  quiz('field-lines-force', '比较两点的电场力', COMPARE, 'word', (d) => {
    const { dense, figure } = fieldPlaces(d);
    return { q: `${figure}${LINES}把电荷量相同的${d.pick(['正', '负'])}电荷分别放在 $a$、$b$，比较电场力的大小：$F_a\\;\\square\\;F_b$`, a: [dense === 'a' ? '>' : '<'], note: '$F=qE$，只看疏密，与电荷的正负无关' };
  }, 16),
  quiz('field-lines-potential', '比较两点的电势', COMPARE, 'word', (d) => {
    const { dense, isOut, figure } = fieldPlaces(d);
    return { q: `${figure}${LINES}$\\varphi_a\\;\\square\\;\\varphi_b$`, a: [(dense === 'a') === isOut ? '>' : '<'], note: '沿电场线的方向电势降低，与疏密无关' };
  }, 20),
  quiz('field-source', '判断电场的来源', '输入“正电荷”“负电荷”“等量异种”“等量同种”或“匀强”（也可输入 1 至 5）。', 'word', (d) => {
    const [name, answers, note] = d.pick<[string, string[], string]>([
      ['plus', ['正电荷', '正点电荷', '1'], '电场线从正点电荷向外'], ['minus', ['负电荷', '负点电荷', '2'], '电场线指向负点电荷'], ['unlike', ['等量异种', '等量异种电荷', '3'], '电场线从正电荷到负电荷'], ['like', ['等量同种', '等量同种电荷', '4'], '两个电荷的电场线互相避开，中点附近没有电场线'], ['uniform', ['匀强', '匀强电场', '5'], '平行、等间距、同方向'],
    ]);
    return { q: `${figureMark('source', name, d.pick([0, 90, 180, 270]))}图中的电场线表示哪种电场？`, a: answers, note };
  }, 20),
]);

export const curvePictures = group('curve-pictures', '看曲线运动的图', [
  quiz('curve-velocity', '哪一点的速度方向可能正确', '输入 a、b、c 或 d。', 'word', (d) => {
    const right = d.int(0, 3);
    const kinds = Array.from({ length: 4 }, (_, place) => (place === right ? 't' : d.pick(['r', 'i', 'o'])));
    return { q: `${figureMark('path', d.pick(['up', 'down']), kinds.join(''))}物体从左向右沿曲线运动，图中画出了四点的速度方向，哪一点的可能正确？`, a: ['abcd'[right]], note: '速度沿轨迹的切线方向，并指向前进的方向' };
  }, 25),
  quiz('bend-force', '转弯时的合力方向', '输入 F1、F2、F3 或 F4。', 'word', (d) => {
    const order = d.shuffled([1, 2, 3, 4]).join('');
    return { q: `${figureMark('bend', order, d.pick(['left', 'right']), d.pick(['up', 'down']))}${d.pick(['汽车', '自行车', '滑冰运动员'])}在水平面上转弯，速度大小不变，俯视图如图。哪个箭头能表示合力的方向？`, a: [`F${order[1]}`, order[1], `F_${order[1]}`], note: '速率不变时，合力指向弯道的圆心' };
  }, 25),
  quiz('throw-arrows', '抛体的速度与加速度', YES_NO, 'word', (d) => {
    const [stage, isRight] = [d.pick(['up', 'top', 'down']), d.is()];
    const [velocity, acceleration, why] = isRight ? ['along', 'down', ''] : d.pick([
      ['along', 'along', '加速度应竖直向下'], ['along', 'inside', '加速度应竖直向下，不是垂直于速度'], ['down', 'down', '速度应沿切线方向'], ['back', 'down', '速度应指向前进的方向'], ['along', 'up', '加速度应竖直向下'],
    ].filter(([, a]) => !(stage === 'top' && a === 'inside')));
    return { q: `${figureMark('thrown', stage, velocity, acceleration)}抛出的小球从左向右运动，不计空气阻力。图中 $v$ 和 $a$ 的方向都正确吗？`, a: yes(isRight), note: why || '速度沿切线方向，加速度始终竖直向下' };
  }, 25),
]);
