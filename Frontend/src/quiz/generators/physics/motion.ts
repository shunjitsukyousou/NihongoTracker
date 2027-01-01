import { facts, group, quiz } from '../quiz';
import { fr, gcd, surd } from '../tools';
import { calc, calcBoth, formula, G, qty, ratio, scale, situations, text, WORDS } from './tools';

const CARS = ['汽车', '小车', '物体', '滑块', '火车'];
const FALLING = ['小球', '石块', '铁球', '水滴'];
const REST = '由静止开始做匀加速直线运动';
const fall = '不计空气阻力';
/** n\pi/d as a text, times a length. */
const pi = (value: number) => {
  const part = fr(Math.round(value * 120), 120);
  const top = `${part.n === 1 ? '' : part.n}\\pi`;
  return part.d === 1 ? top : `\\frac{${top}}{${part.d}}`;
};
const ARCS = [['四分之一圆弧', 0.5, 2, 1], ['半圆', 1, 2, 0], ['四分之三圆弧', 1.5, 2, 1], ['整个圆周', 2, 0, 0]] as const;
const arcMove = (part: string, r: string) => `沿半径为 ${r} 的${part}${part === '整个圆周' ? '运动一周' : '从一端运动到另一端'}`;

const SCALARS = ['质量', '时间', '路程', '速率', '温度', '功', '动能', '功率', '电势', '电流', '电荷量', '压强', '密度', '频率'];
const VECTORS = ['位移', '速度', '加速度', '力', '动量', '冲量', '电场强度', '磁感应强度', '重力', '摩擦力'];
const REASONS: Record<string, string> = { 电流: '电流有方向，但按代数法则相加', 电势: '电势的正负表示高低，不是方向', 功: '功的正负表示做功的效果，不是方向' };

export const motion = group('kinematics', '运动的描述与直线运动', [
  group('motion-concepts', '基本概念', [
    facts('point-mass', '能否看作质点', [
      ['计算火车从北京开到上海的时间时，可以把火车看作质点', true, '火车的长度远小于路程'], ['研究火车通过一座桥的时间时，可以把火车看作质点', false, '火车的长度不能忽略'],
      ['研究乒乓球的旋转时，可以把乒乓球看作质点', false, '质点没有转动'], ['研究地球绕太阳公转时，可以把地球看作质点', true, '地球的大小远小于它到太阳的距离'],
      ['研究地球自转时，可以把地球看作质点', false, '质点没有转动'], ['研究跳水运动员的翻转动作时，可以把他看作质点', false, '各部分的运动不同'],
      ['只有体积很小的物体才能看作质点', false, '取决于大小和形状对问题有没有影响'], ['记录长跑运动员的位置时，可以把他看作质点', true, '身体的大小对位置没有影响'],
    ]),
    situations('reference-frame', '判断参考系', '输入参考系，只写一个词。', [
      ['站在地面上，看见飞机向东飞去。参考系是什么？', ['地面', '地'], '以谁为标准来看，谁就是参考系'], ['乘客坐在匀速行驶的列车上，说自己“静止不动”。参考系是什么？', ['列车', '火车', '车'], '乘客相对列车不动'],
      ['坐在行驶的火车里，看见窗外的树木向后运动。参考系是什么？', ['火车', '列车', '车'], '树木相对火车向后运动'], ['坐在行驶的汽车里，觉得路边的电线杆迎面而来。参考系是什么？', ['汽车', '车'], '电线杆相对汽车运动'],
      ['“月亮在云朵里穿行”。参考系是什么？', ['云朵', '云'], '月亮相对云朵运动'], ['“小小竹排江中游，巍巍青山两岸走”，后半句的参考系是什么？', ['竹排', '小竹排'], '青山相对竹排运动'], ['“太阳从东方升起”。参考系是什么？', ['地面', '地球', '地'], '太阳相对地面运动'],
    ], 25),
    quiz('scalar-or-vector', '标量还是矢量', '输入“标量”或“矢量”（也可输入 s / v）。', 'word', (d) => {
      const isVector = d.is();
      const name = d.pick(isVector ? VECTORS : SCALARS);
      return { q: name, a: isVector ? WORDS.vector : WORDS.scalar, note: REASONS[name] ?? (isVector ? '既有大小又有方向，按平行四边形定则相加' : '只有大小，按代数法则相加') };
    }, 12),
    quiz('count-vectors', '数一数矢量的个数', '其中有几个矢量？输入个数。', 'number', (d) => {
      const count = d.int(0, 4);
      const vectors = d.shuffled(VECTORS).slice(0, count);
      return { q: d.shuffled([...vectors, ...d.shuffled(SCALARS).slice(0, 4 - count)]).join('、'), a: count, note: `矢量：${vectors.join('、') || '没有'}` };
    }, 25),
    facts('velocity-facts', '速度与加速度的说法', [
      ['匀速直线运动的速度大小和方向都不变', true, '速度是矢量'], ['速率不变的运动一定是匀速直线运动', false, '方向可能改变，例如匀速圆周运动'], ['加速度大，速度一定大', false, '加速度是速度变化的快慢'],
      ['速度为零时，加速度一定为零', false, '竖直上抛到最高点时，加速度为 $g$'], ['加速度为负，物体一定做减速运动', false, '要看加速度与速度的方向是否相反'], ['加速度减小时，速度可能增大', true, '只要两者同向，速度就增大'],
      ['速度变化越快，加速度越大', true, '$a=\\frac{\\Delta v}{\\Delta t}$'], ['路程总是大于或等于位移的大小', true, '单向直线运动时两者相等'],
    ]),
    situations('graph-in-words', '由图像判断运动', '输入“静止”“匀速”“匀加速”或“匀减速”（也可输入 a / b / c / d）。', [
      ['$x$–$t$ 图像是一条水平直线', ['静止', 'a'], '位置不变'], ['$v$–$t$ 图像与 $t$ 轴重合', ['静止', 'a'], '速度一直为零'], ['$x$–$t$ 图像是一条倾斜直线', ['匀速', '匀速直线运动', 'b'], '$x$–$t$ 图像的斜率是速度'],
      ['$v$–$t$ 图像是一条不与 $t$ 轴重合的水平直线', ['匀速', '匀速直线运动', 'b'], '速度不变'], ['$v$–$t$ 图像是一条过原点、向上倾斜的直线', ['匀加速', '匀加速直线运动', 'c'], '$v$–$t$ 图像的斜率是加速度'],
      ['$x$–$t$ 图像是一条过原点、开口向上的抛物线', ['匀加速', '匀加速直线运动', 'c'], '$x=\\frac{1}{2}at^2$'], ['$v$–$t$ 图像从正值开始，沿直线下降到零', ['匀减速', '匀减速直线运动', 'd'], '速度均匀减小'],
    ]),
  ]),
  group('path-displacement', '路程与位移', [
    calc('arc-path', '圆弧的路程', 'm', (d) => {
      const [[part, half], r] = [d.pick(ARCS), d.int(1, 12)];
      return [`物体${arcMove(part, qty(r, 'm'))}，求路程`, pi(half * r), '路程是圆弧的长度，整圆为 $2\\pi r$'];
    }, 30),
    calc('arc-displacement', '圆弧的位移', 'm', (d) => {
      const [[part, , factor, isRoot], r] = [d.pick(ARCS), d.int(1, 12)];
      return [`物体${arcMove(part, qty(r, 'm'))}，求位移的大小`, isRoot ? surd(r, 2) : factor * r, '位移是从起点到终点的直线：四分之一或四分之三圆弧为 $\\sqrt{2}r$，半圆为 $2r$，一周为 $0$'];
    }, 30),
    calcBoth('two-half-circles', '两个相连的半圆', '路程和位移', ['m', 'm'], (d) => {
      const r = d.int(1, 12);
      return [`小车沿两个相连的、半径都为 ${qty(r, 'm')} 的半圆从 $A$ 经 $B$ 到 $C$，三点在同一直线上，求路程和位移的大小`, pi(2 * r), 4 * r, '路程为两个半圆 $2\\pi r$，位移为两条直径 $4r$'];
    }),
    calc('arc-average-velocity', '圆弧上的平均速度', 'm/s', (d) => {
      const [r, t] = [d.int(1, 10), d.pick([2, 4, 5, 8, 10])];
      return [`小车沿半径为 ${qty(r, 'm')} 的半圆从一端运动到另一端，用时 ${qty(t, 's')}，求平均速度的大小`, (2 * r) / t, '平均速度用位移计算：$\\bar{v}=\\frac{2r}{t}$'];
    }, 40),
    calc('arc-average-speed', '圆弧上的平均速率', 'm/s', (d) => {
      const [r, t] = [d.int(1, 10), d.pick([2, 4, 5])];
      return [`小车沿半径为 ${qty(r, 'm')} 的半圆从一端运动到另一端，用时 ${qty(t, 's')}，求平均速率`, pi(r / t), '平均速率用路程计算：$\\frac{\\pi r}{t}$'];
    }, 40),
    calcBoth('back-and-forth', '往返运动', '路程和位移', ['m', 'm'], (d) => {
      const b = d.int(1, 9);
      const a = b + d.int(1, 9);
      return [`物体先向东运动 ${qty(a, 'm')}，再向西运动 ${qty(b, 'm')}，求路程和位移的大小`, a + b, a - b, '路程相加，位移只看起点和终点'];
    }, 25),
  ]),
  group('average-velocity', '平均速度', [
    calc('half-distance-speed', '前后两半路程', 'm/s', (d) => {
      const [a, b] = d.pick([[30, 10], [60, 20], [40, 60], [12, 6], [20, 30], [10, 15], [60, 30], [40, 10], [24, 8], [12, 4]]);
      const [x, y] = d.shuffled([a, b]);
      return [`${d.pick(CARS)}沿直线行驶，前一半路程的速度为 ${qty(x, 'm/s')}，后一半路程的速度为 ${qty(y, 'm/s')}，求全程的平均速度`, (2 * a * b) / (a + b), '$\\bar{v}=\\frac{2v_1v_2}{v_1+v_2}$，不是两者的平均值'];
    }, 60),
    calc('half-time-speed', '前后两半时间', 'm/s', (d) => {
      const [a, b] = [d.int(1, 12) * 5, d.int(1, 12) * 5];
      return [`${d.pick(CARS)}沿直线行驶，前一半时间的速度为 ${qty(a, 'm/s')}，后一半时间的速度为 ${qty(b, 'm/s')}，求全程的平均速度`, (a + b) / 2, '$\\bar{v}=\\frac{v_1+v_2}{2}$'];
    }, 30),
    calc('two-stage-speed', '两段运动', 'm/s', (d) => {
      const [a, b, t, all] = [d.int(1, 9) * 5, d.int(1, 9) * 5, d.int(1, 9), 10];
      return [`物体先以 ${qty(a, 'm/s')} 的速度运动 ${qty(t, 's')}，接着以 ${qty(b, 'm/s')} 的速度沿同一方向运动 ${qty(all - t, 's')}，求全程的平均速度`, (a * t + b * (all - t)) / all, '$\\bar{v}=\\frac{v_1t_1+v_2t_2}{t_1+t_2}$'];
    }, 60),
    calc('uniform-average', '匀变速运动的平均速度', 'm/s', (d) => {
      const [a, b] = [d.int(0, 20), d.int(2, 30)];
      return [`做匀变速直线运动的物体，速度由 ${qty(a, 'm/s')} 变为同方向的 ${qty(b, 'm/s')}，求这段时间的平均速度`, (a + b) / 2, '匀变速直线运动：$\\bar{v}=\\frac{v_0+v}{2}$'];
    }, 20),
    calc('speed-units', 'km/h 化为 m/s', 'm/s', (d) => {
      const v = d.int(2, 20) * 5;
      return [`$${text(v * 3.6)}\\,\\mathrm{km/h}$ 等于多少？`, v, '除以 $3.6$'];
    }, 16),
  ]),
  group('uniform-acceleration', '匀变速直线运动', [
    calc('speed-from-rest', '由静止加速的速度', 'm/s', (d) => {
      const [a, t] = [d.int(1, 8), d.int(2, 12)];
      return [`${d.pick(CARS)}${REST}，加速度为 ${qty(a, 'm/s²')}，求 ${qty(t, 's')} 末的速度`, a * t, '$v=at$'];
    }, 20),
    calc('speed-with-start', '有初速度的末速度', 'm/s', (d) => {
      const [u, a, t, isUp] = [d.int(2, 20), d.int(1, 5), d.int(2, 8), d.is()];
      const start = isUp ? u : u + a * t;
      return [`${d.pick(CARS)}以 ${qty(start, 'm/s')} 的初速度做匀${isUp ? '加' : '减'}速直线运动，加速度大小为 ${qty(a, 'm/s²')}，求 ${qty(t, 's')} 末的速度`, isUp ? u + a * t : u, isUp ? '$v=v_0+at$' : '$v=v_0-at$'];
    }, 25),
    calc('time-to-stop', '减速到停下的时间', 's', (d) => {
      const [a, t] = [d.int(1, 8), d.int(2, 10)];
      return [`汽车以 ${qty(a * t, 'm/s')} 的初速度做匀减速直线运动，加速度大小为 ${qty(a, 'm/s²')}，求从开始减速到停下的时间`, t, '$t=\\frac{v_0}{a}$'];
    }, 20),
    calc('acceleration', '由速度变化求加速度', 'm/s²', (d) => {
      const [a, t, u] = [d.other(-6, 6), d.int(2, 8), d.int(0, 6)];
      const start = a > 0 ? u : u - a * t;
      return [`物体沿直线运动，${qty(t, 's')} 内速度由 ${qty(start, 'm/s')} 变为同方向的 ${qty(start + a * t, 'm/s')}，以初速度方向为正，求加速度`, a, '$a=\\frac{v-v_0}{t}$，减速时为负'];
    }, 30),
    calc('distance-from-rest', '由静止加速的位移', 'm', (d) => {
      const [a, t] = [d.int(1, 8), d.int(2, 10)];
      return [`${d.pick(CARS)}${REST}，加速度为 ${qty(a, 'm/s²')}，求前 ${qty(t, 's')} 内的位移`, (a * t * t) / 2, '$x=\\frac{1}{2}at^2$'];
    }, 30),
    calc('distance-with-start', '有初速度的位移', 'm', (d) => {
      const [u, a, t] = [d.int(2, 12), d.int(1, 5), d.int(2, 6)];
      return [`${d.pick(CARS)}以 ${qty(u, 'm/s')} 的初速度做匀加速直线运动，加速度为 ${qty(a, 'm/s²')}，求前 ${qty(t, 's')} 内的位移`, u * t + (a * t * t) / 2, '$x=v_0t+\\frac{1}{2}at^2$'];
    }),
    calc('distance-to-stop', '减速到停下的位移', 'm', (d) => {
      const [a, t] = [d.int(1, 8), d.int(2, 8)];
      return [`汽车以 ${qty(a * t, 'm/s')} 的初速度做匀减速直线运动，加速度大小为 ${qty(a, 'm/s²')}，求从开始减速到停下的位移`, (a * t * t) / 2, '$x=\\frac{v_0^2}{2a}$'];
    }, 30),
    calc('brake-trap', '刹车陷阱', 'm', (d) => {
      const [a, t, more] = [d.int(2, 8), d.int(2, 5), d.int(1, 5)];
      return [`汽车以 ${qty(a * t, 'm/s')} 的速度行驶，刹车的加速度大小为 ${qty(a, 'm/s²')}，求刹车后 ${qty(t + more, 's')} 内的位移`, (a * t * t) / 2, `① 先求停下的时间：$${t}\\,\\mathrm{s}$；② 停下后不再运动，所以位移为 $\\frac{v_0^2}{2a}$`];
    }, 60),
    calc('speed-without-time', '不含时间的末速度', 'm/s', (d) => {
      const [u, a, x, v] = d.pick([[0, 2, 9, 6], [0, 4, 8, 8], [0, 5, 10, 10], [3, 2, 4, 5], [5, 4, 18, 13], [6, 2, 16, 10], [0, 1, 50, 10], [8, 3, 6, 10], [5, 6, 12, 13], [4, 1, 10, 6], [0, 8, 9, 12], [9, 4, 18, 15]]);
      return [`物体以 ${qty(u, 'm/s')} 的初速度做匀加速直线运动，加速度为 ${qty(a, 'm/s²')}，求经过 ${qty(x, 'm')} 时的速度`, v, '$v^2-v_0^2=2ax$'];
    }, 45),
    calc('acceleration-by-distance', '由位移求加速度', 'm/s²', (d) => {
      const [a, t] = [d.int(1, 8), d.int(2, 8)];
      return [`物体${REST}，${qty(t, 's')} 内的位移为 ${qty((a * t * t) / 2, 'm')}，求加速度`, a, '$a=\\frac{2x}{t^2}$'];
    }, 40),
  ]),
  group('successive-intervals', '相等时间与相等位移', [
    calc('nth-second', '第 n 秒内的位移', 'm', (d) => {
      const [x, n] = [d.int(1, 6), d.int(2, 6)];
      return [`物体${REST}，第 $1\\,\\mathrm{s}$ 内的位移为 ${qty(x, 'm')}，求第 $${n}\\,\\mathrm{s}$ 内的位移`, x * (2 * n - 1), '第 $1,2,3,\\ldots$ 秒内的位移之比为 $1:3:5:\\cdots$'];
    }, 30),
    calc('first-n-seconds', '前 n 秒内的位移', 'm', (d) => {
      const [x, n] = [d.int(1, 6), d.int(2, 7)];
      return [`物体${REST}，第 $1\\,\\mathrm{s}$ 内的位移为 ${qty(x, 'm')}，求前 ${qty(n, 's')} 内的位移`, x * n * n, '前 $1,2,3,\\ldots$ 秒内的位移之比为 $1:4:9:\\cdots$'];
    }, 30),
    ratio('interval-ratios', '位移之比', (d) => {
      const [n, isFirst] = [d.int(3, 5), d.is()];
      const names = Array.from({ length: n }, (_, at) => `${isFirst ? '前' : '第'} $${at + 1}\\,\\mathrm{s}$`);
      return [`物体${REST}，求${names.join('、')}内的位移之比`, names.map((_, at) => (isFirst ? (at + 1) ** 2 : 2 * at + 1)).join(':'), isFirst ? '$x\\propto t^2$' : '相邻两个平方数之差'];
    }, 30),
    ratio('two-intervals-ratio', '任意两秒的位移之比', (d) => {
      const [m, n] = d.shuffled([1, 2, 3, 4, 5, 6]);
      const [a, b] = [2 * m - 1, 2 * n - 1];
      return [`物体${REST}，求第 $${m}\\,\\mathrm{s}$ 内与第 $${n}\\,\\mathrm{s}$ 内的位移之比`, `${a / gcd(a, b)}:${b / gcd(a, b)}`, '第 $n$ 秒内的位移与 $2n-1$ 成正比'];
    }, 30),
    calc('second-half-time', '后一半位移的时间', 's', (d) => {
      const t = d.int(1, 9);
      return [`${d.is() ? '自由下落的物体' : `物体${REST}，`}通过前一半位移用了 ${qty(t, 's')}，求通过后一半位移的时间`, `${t === 1 ? '\\sqrt{2}' : `${t}\\sqrt{2}`}-${t}`, '总时间为 $\\sqrt{2}t$，所以后一半用时 $(\\sqrt{2}-1)t$', [t, t === 1 ? '\\sqrt{2}' : `${t}\\sqrt{2}`, `${2 * t}-${t === 1 ? '' : t}\\sqrt{2}`, t / 2]];
    }, 60),
    calc('equal-interval-difference', '相邻相等时间的位移差', 'm/s²', (d) => {
      const [a, t, x] = [d.int(1, 6), d.pick([1, 2, 3]), d.int(5, 20)];
      return [`做匀加速直线运动的物体，在连续两个 ${qty(t, 's')} 内的位移分别为 ${qty(x, 'm')} 和 ${qty(x + a * t * t, 'm')}，求加速度`, a, '$\\Delta x=aT^2$'];
    }, 40),
    calc('middle-time-speed', '中间时刻的速度', 'm/s', (d) => {
      const [t, v] = [d.pick([2, 4, 6]), d.int(2, 20)];
      return [`做匀变速直线运动的物体，${qty(t, 's')} 内的位移为 ${qty(v * t, 'm')}，求这段时间中间时刻的速度`, v, '中间时刻的速度等于平均速度'];
    }, 25),
  ]),
  group('free-fall', '自由落体与竖直上抛', [
    calc('fall-time', '落地的时间', 's', (d) => {
      const t = d.int(1, 8);
      return [`${d.pick(FALLING)}从 ${qty(5 * t * t, 'm')} 高处由静止下落，${fall}，${G}，求落地的时间`, t, '$t=\\sqrt{\\frac{2h}{g}}$'];
    }, 30),
    calc('fall-speed', '落地的速度', 'm/s', (d) => {
      const t = d.int(1, 8);
      return [`${d.pick(FALLING)}从 ${qty(5 * t * t, 'm')} 高处由静止下落，${fall}，${G}，求落地时的速度大小`, 10 * t, '$v=\\sqrt{2gh}$'];
    }, 30),
    calc('fall-speed-at-time', '下落一段时间的速度', 'm/s', (d) => {
      const t = d.pick([0.5, 1, 1.5, 2, 2.5, 3, 4, 5]);
      return [`${d.pick(FALLING)}自由下落，${G}，求 ${qty(t, 's')} 末的速度`, 10 * t, '$v=gt$'];
    }, 16),
    calc('fall-distance', '下落的距离', 'm', (d) => {
      const t = d.pick([0.2, 0.4, 0.6, 1, 2, 3, 4, 5, 6]);
      return [`${d.pick(FALLING)}自由下落，${G}，求前 ${qty(t, 's')} 内下落的距离`, 5 * t * t, '$h=\\frac{1}{2}gt^2$'];
    }, 20),
    calc('fall-height-left', '离地面的高度', 'm', (d) => {
      const [t, h] = [d.int(1, 4), d.pick([100, 120, 150, 180, 200])];
      return [`${d.pick(FALLING)}从 ${qty(h, 'm')} 高处自由下落，${G}，求 ${qty(t, 's')} 末它离地面的高度`, h - 5 * t * t, '① 下落的距离为 $\\frac{1}{2}gt^2$；② 用总高度减去它'];
    }, 40),
    calc('fall-nth-second', '第 n 秒内下落的距离', 'm', (d) => {
      const n = d.int(1, 9);
      return [`${d.pick(FALLING)}自由下落，${G}，求第 $${n}\\,\\mathrm{s}$ 内下落的距离`, 5 * (2 * n - 1), '$\\frac{1}{2}g(2n-1)$'];
    }, 40),
    calc('fall-last-second', '最后一秒的距离', 'm', (d) => {
      const t = d.int(2, 7);
      return [`物体从 ${qty(5 * t * t, 'm')} 高处自由下落，${G}，求落地前最后 $1\\,\\mathrm{s}$ 内下落的距离`, 5 * (2 * t - 1), `① 总时间为 $${t}\\,\\mathrm{s}$；② 总高度减去前 $${t - 1}\\,\\mathrm{s}$ 的距离`];
    }, 75),
    calc('throw-up-time', '上抛到最高点的时间', 's', (d) => {
      const v = d.int(1, 10) * 5;
      return [`小球以 ${qty(v, 'm/s')} 的速度竖直上抛，${fall}，${G}，求到达最高点的时间`, v / 10, '$t=\\frac{v_0}{g}$'];
    }, 20),
    calc('throw-up-height', '上抛的最大高度', 'm', (d) => {
      const v = d.int(1, 6) * 10;
      return [`小球以 ${qty(v, 'm/s')} 的速度竖直上抛，${fall}，${G}，求上升的最大高度`, (v * v) / 20, '$h=\\frac{v_0^2}{2g}$'];
    }, 30),
    calc('throw-up-return', '上抛后回到原处的时间', 's', (d) => {
      const v = d.int(1, 10) * 5;
      return [`小球以 ${qty(v, 'm/s')} 的速度竖直上抛，${fall}，${G}，求回到抛出点的时间`, v / 5, '上升和下落的时间相等：$t=\\frac{2v_0}{g}$'];
    }, 25),
  ]),
  group('braking', '反应时间与刹车', [
    calc('reaction-distance', '反应时间内的距离', 'm', (d) => {
      const [v, t] = [d.int(2, 8) * 5, d.pick([0.4, 0.5, 0.6, 0.8, 1, 2])];
      return [`汽车以 ${qty(v * 3.6, 'km/h')} 的速度行驶，司机的反应时间为 ${qty(t, 's')}，求反应时间内汽车前进的距离`, v * t, '反应时间内做匀速运动。先把 $\\mathrm{km/h}$ 化为 $\\mathrm{m/s}$'];
    }, 40),
    calc('braking-distance', '刹车的距离', 'm', (d) => {
      const [v, a] = d.pick([[10, 5], [15, 5], [20, 5], [20, 8], [20, 10], [25, 5], [30, 5], [30, 10], [30, 6], [10, 4], [40, 8]]);
      return [`汽车以 ${qty(v * 3.6, 'km/h')} 的速度行驶，刹车的加速度大小为 ${qty(a, 'm/s²')}，求从开始刹车到停下滑行的距离`, (v * v) / (2 * a), '$x=\\frac{v^2}{2a}$，先把 $\\mathrm{km/h}$ 化为 $\\mathrm{m/s}$'];
    }, 45),
    calc('safe-distance', '最小安全距离', 'm', (d) => {
      const [[v, a], t] = [d.pick([[10, 5], [15, 5], [20, 5], [20, 8], [20, 10], [25, 5], [30, 5], [30, 10]]), d.pick([0.5, 0.6, 1, 2])];
      return [`汽车以 ${qty(v * 3.6, 'km/h')} 的速度行驶，刹车的加速度大小为 ${qty(a, 'm/s²')}，司机的反应时间为 ${qty(t, 's')}，求汽车与前方静止障碍物之间的最小安全距离`, v * t + (v * v) / (2 * a), `① 反应距离 $vt=${text(v * t)}\\,\\mathrm{m}$；② 刹车距离 $\\frac{v^2}{2a}=${text((v * v) / (2 * a))}\\,\\mathrm{m}$；③ 相加`];
    }, 90),
    scale('braking-scale', '速度变化时的刹车距离', (d) => {
      const n = d.pick([2, 3, 4, 5, 0.5, 1.5]);
      return [`刹车的加速度不变，汽车的速度变为原来的 $${text(n)}$ 倍，刹车距离变为原来的多少倍？`, n * n, '$x=\\frac{v^2}{2a}$，与 $v^2$ 成正比'];
    }, 20),
  ]),
  group('projectiles', '平抛运动', [
    calc('projectile-time', '飞行的时间', 's', (d) => {
      const [t, v] = [d.pick([0.2, 0.4, 0.6, 0.8, 1, 2, 3, 4]), d.int(2, 20)];
      return [`小球从 ${qty(5 * t * t, 'm')} 高处以 ${qty(v, 'm/s')} 的速度水平抛出，${fall}，${G}，求在空中运动的时间`, t, '时间只由高度决定：$t=\\sqrt{\\frac{2h}{g}}$'];
    }, 30),
    calc('projectile-range', '水平距离', 'm', (d) => {
      const [t, v] = [d.pick([0.2, 0.4, 0.6, 0.8, 1, 2, 3, 4]), d.int(2, 20)];
      return [`小球从 ${qty(5 * t * t, 'm')} 高处以 ${qty(v, 'm/s')} 的速度水平抛出，${fall}，${G}，求落地点与抛出点的水平距离`, v * t, '① $t=\\sqrt{\\frac{2h}{g}}$；② $x=v_0t$'];
    }, 45),
    calc('projectile-vertical-speed', '落地时的竖直速度', 'm/s', (d) => {
      const [t, v] = [d.pick([0.2, 0.4, 0.6, 0.8, 1, 2, 3]), d.int(2, 20)];
      return [`小球从 ${qty(5 * t * t, 'm')} 高处以 ${qty(v, 'm/s')} 的速度水平抛出，${fall}，${G}，求落地时竖直方向的速度大小`, 10 * t, '竖直方向是自由落体：$v_y=\\sqrt{2gh}$'];
    }, 30),
    calc('projectile-landing-speed', '落地的速度', 'm/s', (d) => {
      const [t, v, all] = d.pick([[0.3, 4, 5], [0.4, 3, 5], [0.6, 8, 10], [0.8, 6, 10], [1, 10, 0], [2, 15, 25], [1.5, 20, 25], [1.2, 5, 13], [0.5, 12, 13], [2, 20, 0], [0.8, 15, 17], [3, 30, 0], [4, 30, 50]]);
      return [`小球从 ${qty(5 * t * t, 'm')} 高处以 ${qty(v, 'm/s')} 的速度水平抛出，${fall}，${G}，求落地时的速度大小`, all || `${v}\\sqrt{2}`, '$v=\\sqrt{v_0^2+2gh}$'];
    }, 60),
    calc('projectile-start-speed', '由水平距离求初速度', 'm/s', (d) => {
      const [t, v] = [d.pick([0.4, 0.6, 1, 2, 3]), d.int(2, 20)];
      return [`小球从 ${qty(5 * t * t, 'm')} 高处水平抛出，落地点与抛出点的水平距离为 ${qty(v * t, 'm')}，${fall}，${G}，求初速度`, v, '① $t=\\sqrt{\\frac{2h}{g}}$；② $v_0=\\frac{x}{t}$'];
    }, 45),
    scale('projectile-scale', '改变高度或初速度', (d) => {
      const n = d.pick([2, 3, 4]);
      const [q, a, note] = d.pick<[string, number, string]>([
        [`平抛的初速度变为原来的 $${n}$ 倍，高度不变，运动时间变为原来的多少倍？`, 1, '时间与初速度无关'], [`平抛的初速度变为原来的 $${n}$ 倍，高度不变，水平位移变为原来的多少倍？`, n, '$x=v_0t$'],
        [`平抛的高度变为原来的 $${n * n}$ 倍，初速度不变，运动时间变为原来的多少倍？`, n, '$t=\\sqrt{\\frac{2h}{g}}$'], [`平抛的高度变为原来的 $${n * n}$ 倍，初速度不变，水平位移变为原来的多少倍？`, n, '$x=v_0\\sqrt{\\frac{2h}{g}}$'],
      ]);
      return [q, a, note];
    }),
    facts('projectile-facts', '平抛运动的说法', [
      ['平抛运动的加速度不变', true, '加速度始终为 $g$，竖直向下'], ['平抛运动的速度变化量总是竖直向下', true, '$\\Delta v=g\\Delta t$'], ['初速度越大，平抛物体在空中的时间越长', false, '时间只由高度决定'],
      ['平抛运动的水平分速度不变', true, '水平方向不受力'], ['平抛物体落地时的速度可能竖直向下', false, '水平分速度始终存在'], ['同一高度同时平抛和自由下落的两球同时落地', true, '竖直方向的运动相同'], ['平抛运动是匀变速曲线运动', true, '加速度恒定，轨迹是曲线'],
    ]),
    calc('platform-then-fall', '先滑行再平抛', 'm', (d) => {
      const [u, v, mu, x] = d.pick([[3, 2, 0.25, 1], [5, 4, 0.3, 1.5], [5, 3, 0.4, 2], [6, 4, 0.5, 2], [4, 2, 0.3, 2], [7, 5, 0.6, 2], [5, 1, 0.4, 3], [6, 2, 0.4, 4], [4, 2, 0.6, 1], [5, 3, 0.2, 4]]);
      const t = d.pick([0.4, 0.6, 1]);
      return [`滑块在高 ${qty(5 * t * t, 'm')} 的平台上以 ${qty(u, 'm/s')} 的初速度滑行 ${qty(x, 'm')} 后从边缘水平飞出，动摩擦因数为 $${mu}$，${G}，${fall}，求落地点到平台边缘的水平距离`, v * t, `① $a=\\mu g=${text(mu * 10)}\\,\\mathrm{m/s^2}$，飞出时 $v=${v}\\,\\mathrm{m/s}$；② $t=${t}\\,\\mathrm{s}$；③ $x=vt$`];
    }, 120),
    formula('projectile-angle', '由落地的角度求初速度', 'g、h', (d) => {
      const [angle, a] = d.pick<[number, string]>([[45, '\\sqrt{2gh}'], [60, '\\sqrt{\\frac{2gh}{3}}'], [30, '\\sqrt{6gh}']]);
      const letter = d.pick(['h', 'H']);
      return [`小球从高 $${letter}$ 处水平抛出，落地时速度与水平方向的夹角为 $${angle}^\\circ$，重力加速度为 $g$，${fall}，求初速度`, a.replace(/h/g, letter), '① $v_y=\\sqrt{2gh}$；② $\\tan\\theta=\\frac{v_y}{v_0}$'];
    }, 75),
  ]),
]);
