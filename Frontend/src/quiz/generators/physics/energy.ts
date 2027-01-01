import { facts, group, quiz } from '../quiz';
import { fr, gcd, rootOf, term } from '../tools';
import { calc, calcBoth, CHANGE, formula, G, qty, ratio, scale, situations, SLOPES, text, WORDS } from './tools';

/** A multiple of pi as a decimal or a whole number before it: "0.04\pi". */
const piTimes = (value: number) => (value === 1 ? '\\pi' : `${text(value)}\\pi`);
const COMPARE = '输入 >、< 或 =。';
const TURNING = [['转盘绕中心轴匀速转动，盘上'], ['吊扇匀速转动，扇叶上'], ['地球自转，地面上'], ['风车匀速转动，叶片上']];
const BELTS = ['用皮带连接的两个轮子，皮带不打滑', '用链条连接的两个齿轮', '互相咬合的两个齿轮'];

export const circular = group('circular-motion', '曲线运动与圆周运动', [
  group('curve-motion', '曲线运动', [
    facts('curve-facts', '曲线运动的说法', [
      ['做曲线运动的物体，速度一定变化', true, '方向时刻改变'], ['做曲线运动的物体，加速度一定变化', false, '平抛运动的加速度不变'], ['速度方向沿轨迹的切线方向', true, '这是瞬时速度的方向'], ['做曲线运动的物体，所受合力指向轨迹弯曲的内侧', true, '合力指向凹侧'],
      ['做曲线运动的物体，速度方向总指向轨迹的圆心', false, '沿切线方向'], ['物体受恒力作用时，不可能做曲线运动', false, '例如平抛运动'], ['合力与速度不在同一直线上时，物体做曲线运动', true, '这是曲线运动的条件'], ['曲线运动可能是匀速运动', false, '速度的方向在变，不是匀速'],
    ]),
    situations('curve-or-line', '直线还是曲线', '输入“直线”或“曲线”（也可输入 l / c）。', [
      ['合力与速度同向', ['直线', 'l'], '加速直线运动'], ['合力与速度反向', ['直线', 'l'], '减速直线运动'], ['合力与速度垂直', ['曲线', 'c'], '只改变速度的方向'], ['合力与速度成 $60^\\circ$ 角', ['曲线', 'c'], '不在同一直线上'], ['物体不受力，以一定的速度运动', ['直线', 'l'], '匀速直线运动'], ['物体被水平抛出，只受重力', ['曲线', 'c'], '重力与速度不在同一直线上'],
    ], 12),
    situations('speed-by-angle', '速率增大还是减小', '速率怎样变化？输入“增大”“减小”或“不变”（也可输入 u / d / s）。', [
      ['合力与速度的夹角为锐角', WORDS.more, '合力做正功'], ['合力与速度的夹角为钝角', WORDS.less, '合力做负功'], ['合力始终与速度垂直', WORDS.same, '合力不做功'], ['合力与速度同向', WORDS.more, '合力做正功'], ['合力与速度反向', WORDS.less, '合力做负功'], ['合力为零', WORDS.same, '匀速直线运动'],
    ], 12),
  ]),
  group('circular-basics', '线速度、角速度与周期', [
    calc('angular-from-linear', '由线速度求角速度', 'rad/s', (d) => {
      const [w, r] = [d.int(1, 12), d.pick([0.1, 0.2, 0.5, 1, 2, 3, 5])];
      return [`物体做匀速圆周运动，线速度为 ${qty(w * r, 'm/s')}，半径为 ${qty(r, 'm')}，求角速度`, w, '$\\omega=\\frac{v}{r}$'];
    }, 16),
    calc('linear-from-angular', '由角速度求线速度', 'm/s', (d) => {
      const [w, r] = [d.int(1, 12), d.pick([0.1, 0.2, 0.5, 1, 2, 3, 5])];
      return [`物体做匀速圆周运动，角速度为 ${qty(w, 'rad/s')}，半径为 ${qty(r, 'm')}，求线速度`, w * r, '$v=\\omega r$'];
    }, 16),
    calc('linear-from-period', '由周期求线速度', 'm/s', (d) => {
      const [t, r] = [d.pick([0.5, 1, 2, 4, 5, 10]), d.pick([0.1, 0.2, 0.5, 1, 2, 5])];
      return [`物体沿半径为 ${qty(r, 'm')} 的圆周做匀速圆周运动，周期为 ${qty(t, 's')}，求线速度（用 $\\pi$ 表示）`, piTimes((2 * r) / t), '$v=\\frac{2\\pi r}{T}$'];
    }, 30),
    calc('angular-from-period', '由周期求角速度', 'rad/s', (d) => {
      const t = d.pick([0.1, 0.2, 0.4, 0.5, 1, 2, 4, 5, 8, 10, 20]);
      return [`物体做匀速圆周运动，周期为 ${qty(t, 's')}，求角速度（用 $\\pi$ 表示）`, piTimes(2 / t), '$\\omega=\\frac{2\\pi}{T}$'];
    }, 20),
    calc('period-from-angular', '由角速度求周期', 's', (d) => {
      const t = d.pick([0.1, 0.2, 0.4, 0.5, 1, 2, 4, 5, 10]);
      return [`物体做匀速圆周运动，角速度为 $${piTimes(2 / t)}\\,\\mathrm{rad/s}$，求周期`, t, '$T=\\frac{2\\pi}{\\omega}$'];
    }, 20),
    calc('circular-path', '一段时间的路程', 'm', (d) => {
      const [t, r, n] = [d.pick([2, 4, 8]), d.int(1, 6), d.int(1, 10)];
      return [`物体沿半径为 ${qty(r, 'm')} 的圆周做匀速圆周运动，周期为 ${qty(t, 's')}，求 ${qty(n, 's')} 内通过的路程（用 $\\pi$ 表示）`, piTimes((2 * r * n) / t), '$s=\\frac{t}{T}\\cdot2\\pi r$'];
    }, 40),
    formula('circular-symbols', 'v、ω、T 的关系式', '题中的字母与 pi', (d) => d.pick<[string, string, string]>([
      ['半径为 $R$，周期为 $T$，求线速度', '\\frac{2\\pi R}{T}', '一周的弧长除以周期'], ['周期为 $T$，求角速度', '\\frac{2\\pi}{T}', '一周的角度除以周期'], ['半径为 $R$，线速度为 $v$，求周期', '\\frac{2\\pi R}{v}', '$T=\\frac{2\\pi R}{v}$'],
      ['半径为 $R$，线速度为 $v$，求向心加速度', '\\frac{v^2}{R}', '$a=\\frac{v^2}{R}$'], ['半径为 $R$，周期为 $T$，求向心加速度', '\\frac{4\\pi^2R}{T^2}', '$a=\\omega^2R$，$\\omega=\\frac{2\\pi}{T}$'], ['质量为 $m$，半径为 $R$，线速度为 $v$，求向心力', '\\frac{mv^2}{R}', '$F=ma$'], ['线速度为 $v$，周期为 $T$，求向心加速度', '\\frac{2\\pi v}{T}', '$a=\\omega v$'],
    ]), 30),
  ]),
  group('shared-rotation', '同轴与皮带传动', [
    calc('same-axis-speed', '同轴转动的线速度', 'm/s', (d) => {
      const [a, b] = d.shuffled([10, 20, 30, 40, 50, 60]);
      const w = d.pick([1, 2, 5, 10]);
      return [`转盘绕中心轴匀速转动，$A$ 点离轴 ${qty(a, 'cm')}，$B$ 点离轴 ${qty(b, 'cm')}，$A$ 点的线速度为 ${qty((w * a) / 100, 'm/s')}，求 $B$ 点的线速度`, (w * b) / 100, '同轴转动角速度相等，$v$ 与 $r$ 成正比'];
    }, 25),
    calc('belt-angular', '皮带传动的角速度', 'rad/s', (d) => {
      const [r, k, w, isSmall] = [d.pick([5, 10, 15]), d.int(2, 5), d.int(1, 8), d.is()];
      return [`两个轮子用皮带连接，皮带不打滑，小轮半径 ${qty(r, 'cm')}，大轮半径 ${qty(r * k, 'cm')}，${isSmall ? '小' : '大'}轮的角速度为 ${qty(isSmall ? w * k : w, 'rad/s')}，求${isSmall ? '大' : '小'}轮的角速度`, isSmall ? w : w * k, '轮缘的线速度相等，$\\omega$ 与 $r$ 成反比'];
    }, 30),
    quiz('same-axis-compare', '同轴两点的比较', COMPARE, 'word', (d) => {
      const [[where], isNear, isLinear] = [d.pick(TURNING), d.is(), d.is(0.6)];
      return { q: `${where}的 $A$ 点比 $B$ 点${isNear ? '近' : '远'}转轴，$${isLinear ? 'v_A\\;\\square\\;v_B' : '\\omega_A\\;\\square\\;\\omega_B'}$`, a: isLinear ? [isNear ? '<' : '>'] : ['='], note: '同轴转动：$\\omega$ 相等，$v=\\omega r$' };
    }, 14),
    quiz('belt-compare', '皮带传动两点的比较', COMPARE, 'word', (d) => {
      const [isSmall, kind] = [d.is(), d.pick(['v', 'w', 'a'] as const)];
      const symbol = { v: 'v', w: '\\omega', a: 'a' }[kind];
      return { q: `${d.pick(BELTS)}，$A$ 点在${isSmall ? '小' : '大'}轮边缘，$B$ 点在${isSmall ? '大' : '小'}轮边缘，$${symbol}_A\\;\\square\\;${symbol}_B$${kind === 'a' ? '（向心加速度）' : ''}`, a: kind === 'v' ? ['='] : [isSmall ? '>' : '<'], note: '轮缘的 $v$ 相等，$\\omega=\\frac{v}{r}$，$a=\\frac{v^2}{r}$' };
    }, 16),
  ]),
  group('centripetal', '向心加速度与向心力', [
    calc('centripetal-by-speed', '由线速度求向心加速度', 'm/s²', (d) => {
      const [v, r] = [d.int(1, 10), d.pick([0.2, 0.5, 1, 2, 4, 5])];
      return [`物体以 ${qty(v, 'm/s')} 的速率在半径为 ${qty(r, 'm')} 的圆周上做匀速圆周运动，求向心加速度`, (v * v) / r, '$a=\\frac{v^2}{r}$'];
    }, 20),
    calc('centripetal-by-angular', '由角速度求向心加速度', 'm/s²', (d) => {
      const [w, r] = [d.int(1, 10), d.pick([0.2, 0.5, 1, 2, 4, 5])];
      return [`物体以 ${qty(w, 'rad/s')} 的角速度在半径为 ${qty(r, 'm')} 的圆周上做匀速圆周运动，求向心加速度`, w * w * r, '$a=\\omega^2r$'];
    }, 20),
    calc('force-by-speed', '由线速度求向心力', 'N', (d) => {
      const [m, v, r] = [d.pick([0.5, 1, 2, 3]), d.int(1, 10), d.pick([0.5, 1, 2, 5])];
      return [`质量为 ${qty(m, 'kg')} 的小球以 ${qty(v, 'm/s')} 的速率在半径为 ${qty(r, 'm')} 的圆周上做匀速圆周运动，求向心力`, (m * v * v) / r, '$F=\\frac{mv^2}{r}$'];
    }, 30),
    calc('force-by-angular', '由角速度求向心力', 'N', (d) => {
      const [m, w, r] = [d.pick([0.5, 1, 2, 3]), d.int(1, 6), d.pick([0.2, 0.5, 1, 2])];
      return [`质量为 ${qty(m, 'kg')} 的物体以 ${qty(w, 'rad/s')} 的角速度在半径为 ${qty(r, 'm')} 的圆周上做匀速圆周运动，求向心力`, m * w * w * r, '$F=m\\omega^2r$'];
    }, 30),
    scale('centripetal-scale', '向心力的变化', (d) => {
      const n = d.pick([2, 3, 4]);
      const [q, a, note] = d.pick<[string, number, string]>([
        [`半径不变，线速度变为原来的 $${n}$ 倍`, n * n, '$F=\\frac{mv^2}{r}$'], [`半径不变，角速度变为原来的 $${n}$ 倍`, n * n, '$F=m\\omega^2r$'], [`线速度不变，半径变为原来的 $${n}$ 倍`, 1 / n, '线速度不变时 $F=\\frac{mv^2}{r}$ 与 $r$ 成反比'], [`角速度不变，半径变为原来的 $${n}$ 倍`, n, '角速度不变时 $F=m\\omega^2r$ 与 $r$ 成正比'],
      ]);
      return [`物体做匀速圆周运动，${q}，向心力变为原来的多少倍？`, a, note];
    }, 25),
    calc('vertical-top', '竖直圆周最高点的最小速度', 'm/s', (d) => {
      const v = d.pick([1, 2, 3, 4, 5, 6, 10]);
      return [`用细绳拴住小球，在竖直平面内做半径为 ${qty((v * v) / 10, 'm')} 的圆周运动，${G}，求恰好能通过最高点的速度`, v, '重力恰好提供向心力：$v=\\sqrt{gr}$'];
    }, 40),
    facts('centripetal-facts', '向心力的说法', [
      ['向心力是按效果命名的力', true, '由合力或某个力提供'], ['向心力是物体受到的一种新的力', false, '受力分析时不能另加向心力'], ['向心力只改变速度的方向', true, '它始终与速度垂直'], ['匀速圆周运动的向心力是恒力', false, '方向时刻改变'], ['匀速圆周运动的加速度不变', false, '方向时刻指向圆心，不断改变'],
      ['匀速圆周运动中，合力提供向心力', true, '合力指向圆心'], ['汽车在水平路面转弯时，向心力由静摩擦力提供', true, '静摩擦力指向弯道内侧'], ['向心力对物体做正功', false, '与速度垂直，不做功'],
    ]),
  ]),
]);

const LIFT = ['建材', '货物', '重物'];

export const energy = group('work-energy', '功与能', [
  group('work', '功', [
    calc('work-straight', '力与位移同向的功', 'J', (d) => {
      const [f, s, m] = [d.int(1, 10) * 5, d.int(1, 12), d.int(1, 9)];
      return [`用 ${qty(f, 'N')} 的水平拉力拉着质量为 ${qty(m, 'kg')} 的物体在水平面上前进 ${qty(s, 'm')}，求拉力做的功`, f * s, '$W=Fs$，与质量无关'];
    }, 14),
    calc('work-angled', '斜向上拉力的功', 'J', (d) => {
      const [[angle, cos], f, s] = [d.pick([[37, 0.8], [53, 0.6], [60, 0.5]]), d.int(1, 10) * 5, d.int(1, 10)];
      return [`用与水平方向成 $${angle}^\\circ$ 斜向上的 ${qty(f, 'N')} 拉力使物体沿水平面移动 ${qty(s, 'm')}${angle === 60 ? '' : `（$\\cos${angle}^\\circ=${cos}$）`}，求拉力做的功`, f * s * cos, '$W=Fs\\cos\\theta$'];
    }, 25),
    calc('work-friction', '摩擦力做的功', 'J', (d) => {
      const [f, s] = [d.int(1, 20), d.int(1, 12)];
      return [`物体在水平面上滑行 ${qty(s, 'm')}，受到的摩擦力为 ${qty(f, 'N')}，求摩擦力做的功`, -f * s, '力与位移反向，做负功'];
    }, 16),
    calc('work-gravity', '重力做的功', 'J', (d) => {
      const [m, h, isDown] = [d.pick([0.5, 1, 2, 3, 5]), d.int(1, 12), d.is()];
      return [`质量为 ${qty(m, 'kg')} 的物体${isDown ? '下降' : '上升'} ${qty(h, 'm')}，${G}，求重力做的功`, (isDown ? 10 : -10) * m * h, '下降时重力做正功，上升时做负功，与路径无关'];
    }, 16),
    calc('work-along-slope', '沿斜面下滑时重力的功', 'J', (d) => {
      const [{ angle, sin, hint }, m, s] = [d.pick([{ angle: 30, sin: 0.5, hint: '' }, ...SLOPES]), d.int(1, 5), d.int(1, 10)];
      return [`质量为 ${qty(m, 'kg')} 的物体沿倾角为 $${angle}^\\circ$ 的斜面下滑 ${qty(s, 'm')}${hint}，${G}，求重力做的功`, 10 * m * s * sin, '$W=mgs\\sin\\theta$，只看下降的高度'];
    }, 30),
    situations('work-sign', '判断正功、负功或不做功', '输入“正”“负”或“零”（也可输入 + / - / 0）。', [
      ['物体沿水平面滑行时，支持力做的功', ['零', '0', '不做功'], '力与位移垂直'], ['竖直上抛的物体上升时，重力做的功', ['负', '-', '负功'], '重力与位移反向'], ['匀速圆周运动中，向心力做的功', ['零', '0', '不做功'], '力始终与速度垂直'], ['人站在加速上升的电梯里，地板支持力做的功', ['正', '+', '正功'], '力与位移同向'],
      ['物体随传送带一起向上匀速运动，静摩擦力做的功', ['正', '+', '正功'], '静摩擦力沿斜面向上，与位移同向'], ['子弹穿过木块时，阻力对子弹做的功', ['负', '-', '负功'], '阻力与位移反向'], ['小球下落时，空气阻力做的功', ['负', '-', '负功'], '阻力与位移反向'],
    ]),
    formula('work-symbols', '用字母表示的功', '题中的字母与 cos(theta)', (d) => {
      const [far, name] = [d.pick(['s', 'x', 'R']), d.pick(['F', 'T'])];
      return d.pick<[string, string, string]>([
        [`与水平方向成 $\\theta$ 角的恒力 $${name}$ 使物体沿水平面移动 $${far}$，求力做的功`, `${name}${far}\\cos\\theta`, '$W=Fs\\cos\\theta$'], [`大小为 $f$ 的摩擦力作用下，物体滑行 $${far}$，求摩擦力做的功`, `-f${far}`, '做负功'],
      ]);
    }, 25),
  ]),
  group('power', '功率', [
    calc('power-work-time', '由功与时间求功率', 'W', (d) => {
      const [p, t] = [d.int(1, 20) * 10, d.int(2, 20)];
      return [`机器在 ${qty(t, 's')} 内做功 ${qty(p * t, 'J')}，求功率`, p, '$P=\\frac{W}{t}$'];
    }, 14),
    calc('power-lifting', '匀速提升的功率', 'W', (d) => {
      const [m, v, t] = [d.int(1, 10) * 10, d.pick([0.5, 1, 2, 3]), d.int(2, 8)];
      return [`起重机在 ${qty(t, 's')} 内把质量为 ${qty(m, 'kg')} 的货物匀速提升 ${qty(v * t, 'm')}，${G}，求做功的功率`, 10 * m * v, '$P=\\frac{mgh}{t}$'];
    }, 40),
    calc('power-drag', '匀速行驶时的阻力', 'N', (d) => {
      const [f, v] = [d.int(2, 12) * 500, d.pick([10, 15, 20, 25, 30])];
      return [`汽车以 ${qty((f * v) / 1000, 'kW')} 的功率在平直公路上以 ${qty(v * 3.6, 'km/h')} 的速度匀速行驶，求阻力`, f, '匀速时牵引力等于阻力：$f=\\frac{P}{v}$'];
    }, 45),
    calc('power-top-speed', '最大速度', 'm/s', (d) => {
      const [f, v] = [d.int(2, 12) * 500, d.pick([10, 15, 20, 25, 30, 40])];
      return [`汽车发动机的额定功率为 ${qty((f * v) / 1000, 'kW')}，阻力恒为 ${qty(f, 'N')}，求最大速度`, v, '最大速度时 $F=f$，$v_m=\\frac{P}{f}$'];
    }, 30),
    calc('power-average-fall', '下落时重力的平均功率', 'W', (d) => {
      const [m, t] = [d.pick([0.5, 1, 2, 3, 5]), d.int(1, 5)];
      return [`质量为 ${qty(m, 'kg')} 的物体自由下落，${G}，求前 ${qty(t, 's')} 内重力的平均功率`, 50 * m * t, '① $h=\\frac{1}{2}gt^2$；② $\\bar{P}=\\frac{mgh}{t}$'];
    }, 45),
    calc('power-instant-fall', '下落时重力的瞬时功率', 'W', (d) => {
      const [m, t] = [d.pick([0.5, 1, 2, 3, 5]), d.int(1, 5)];
      return [`质量为 ${qty(m, 'kg')} 的物体自由下落，${G}，求 ${qty(t, 's')} 末重力的瞬时功率`, 100 * m * t, '① $v=gt$；② $P=mgv$'];
    }, 30),
    calc('power-acceleration', '恒定功率时的加速度', 'm/s²', (d) => {
      const [m, f, a, v] = [d.pick([1000, 2000]), d.int(1, 4) * 500, d.pick([0.5, 1, 1.5, 2]), d.pick([5, 10, 20])];
      return [`质量为 ${qty(m, 'kg')} 的汽车以 ${qty(((m * a + f) * v) / 1000, 'kW')} 的恒定功率行驶，阻力为 ${qty(f, 'N')}，求速度为 ${qty(v, 'm/s')} 时的加速度`, a, '① $F=\\frac{P}{v}$；② $a=\\frac{F-f}{m}$'];
    }, 75),
    formula('power-symbols', '恒定功率的汽车', 'P、f、v、t、m', (d) => d.pick<[string, string, string]>([
      ['最大速度为 $v$，求发动机的功率', 'fv', '最大速度时牵引力等于阻力'], ['最大速度为 $v$，加速用时 $t$，求这段时间发动机做的功', 'fvt', '$W=Pt$，$P=fv$'], ['发动机的功率为 $P$，求最大速度', '\\frac{P}{f}', '$P=fv$'], ['发动机的功率为 $P$，求速度为 $v$ 时的牵引力', '\\frac{P}{v}', '$P=Fv$'],
      ['发动机的功率为 $P$，求速度为 $v$ 时的加速度', '\\frac{P-fv}{mv}', '$a=\\frac{F-f}{m}$，$F=\\frac{P}{v}$'], ['发动机的功率为 $P$，在时间 $t$ 内由静止加速到 $v$，求克服阻力做的功', 'Pt-\\frac{1}{2}mv^2', '动能定理：$Pt-W=\\frac{1}{2}mv^2$'],
    ].map(([ask, a, note]) => [`质量为 $m$ 的汽车以恒定功率行驶，阻力恒为 $f$，${ask}`, a, note] as [string, string, string])), 45),
  ]),
  group('kinetic', '动能与动能定理', [
    calc('kinetic-energy', '求动能', 'J', (d) => {
      const [m, v] = [d.pick([0.2, 0.5, 1, 2, 3, 4, 60]), d.int(2, 12)];
      return [`质量为 ${qty(m, 'kg')} 的物体以 ${qty(v, 'm/s')} 的速度运动，求动能`, (m * v * v) / 2, '$E_k=\\frac{1}{2}mv^2$'];
    }, 20),
    calc('speed-from-energy', '由动能求速度', 'm/s', (d) => {
      const [m, v] = [d.pick([0.2, 0.5, 1, 2, 3, 4]), d.int(2, 12)];
      return [`质量为 ${qty(m, 'kg')} 的物体动能为 ${qty((m * v * v) / 2, 'J')}，求速度的大小`, v, '$v=\\sqrt{\\frac{2E_k}{m}}$'];
    }, 30),
    calc('net-work', '由速度变化求合力的功', 'J', (d) => {
      const [m, a, b] = [d.int(1, 6), ...d.shuffled([0, 1, 2, 3, 4, 5, 6, 8, 10])];
      return [`质量为 ${qty(m, 'kg')} 的物体，速度由 ${qty(a, 'm/s')} 变为 ${qty(b, 'm/s')}，求合外力做的功`, (m * (b * b - a * a)) / 2, '$W=\\frac{1}{2}mv_2^2-\\frac{1}{2}mv_1^2$，减速时为负'];
    }, 30),
    calc('energy-gain-pull', '拉力与摩擦力的合功', 'J', (d) => {
      const [f, k, s] = [d.int(4, 12) * 5, d.int(1, 15), d.int(1, 10)];
      return [`用 ${qty(f, 'N')} 的水平拉力拉着物体在水平面上移动 ${qty(s, 'm')}，摩擦力为 ${qty(k, 'N')}，求动能的增加量`, (f - k) * s, '动能的增加量等于合外力的功 $(F-f)s$'];
    }, 25),
    calc('energy-gain-factor', '由动摩擦因数求动能的增加', 'J', (d) => {
      const [m, mu, s, more] = [d.int(1, 6), d.pick([0.1, 0.2, 0.3, 0.5]), d.int(1, 10), d.int(1, 20)];
      const f = Math.ceil(10 * m * mu) + more;
      return [`用 ${qty(f, 'N')} 的水平拉力拉着质量为 ${qty(m, 'kg')} 的物体在水平面上移动 ${qty(s, 'm')}，动摩擦因数为 $${mu}$，${G}，求动能的增加量`, (f - 10 * m * mu) * s, '① $f=\\mu mg$；② $\\Delta E_k=(F-f)s$'];
    }, 45),
    calc('speed-by-work', '由功求末速度', 'm/s', (d) => {
      const [m, v, s, k] = [d.pick([1, 2, 4]), d.pick([2, 4, 6, 8, 10]), d.pick([1, 2, 4]), d.int(1, 10)];
      const net = (m * v * v) / 2 / s;
      return [`质量为 ${qty(m, 'kg')} 的物体静止在水平面上，在 ${qty(net + k, 'N')} 的水平拉力作用下移动 ${qty(s, 'm')}，摩擦力为 ${qty(k, 'N')}，求末速度`, v, '$(F-f)s=\\frac{1}{2}mv^2$'];
    }, 60),
    calc('incline-end-speed', '粗糙斜面底端的速度', 'm/s', (d) => {
      const [m, v, s] = d.pick([[1, 4, 4], [2, 4, 8], [2, 6, 6], [4, 4, 8], [1, 6, 9], [5, 2, 4], [2, 8, 16], [3, 6, 12], [1, 8, 10]]);
      const f = 5 * m - (m * v * v) / 2 / s;
      return [`质量为 ${qty(m, 'kg')} 的物体从倾角为 $30^\\circ$ 的斜面顶端由静止下滑，斜面长 ${qty(s, 'm')}，摩擦力恒为 ${qty(f, 'N')}，${G}，求到底端的速度`, v, '$mgs\\sin30^\\circ-fs=\\frac{1}{2}mv^2$'];
    }, 90),
    scale('kinetic-scale', '动能的变化', (d) => {
      const [n, isMass] = [d.pick([2, 3, 4, 5, 0.5]), d.is(0.4)];
      return [`${isMass ? '速度不变，质量' : '质量不变，速度'}变为原来的 $${text(n)}$ 倍，动能变为原来的多少倍？`, isMass ? n : n * n, '$E_k=\\frac{1}{2}mv^2$'];
    }, 14),
  ]),
  group('bullets', '子弹穿木块', [
    calc('second-block', '穿过第二块木块的速度', 'm/s', (d) => {
      const [a, b, c] = d.pick([[500, 400, '100\\sqrt{7}'], [700, 500, 100], [400, 200, 0], [600, 300, 0], [500, 200, 0], [850, 650, 350], [650, 500, '50\\sqrt{31}'], [170, 130, 70], [350, 250, 50], [230, 170, 70], [310, 250, 170]]);
      return [`子弹以 ${qty(a, 'm/s')} 的速度水平射向两块完全相同的固定木块，穿过第一块后速度为 ${qty(b, 'm/s')}，阻力不变。求子弹离开第二块时的速度（停在里面则为 $0$）`, c as number, '每块损失的动能相同：$v_0^2-v_1^2=v_1^2-v_2^2$；若 $2v_1^2<v_0^2$，子弹停在第二块里'];
    }, 90),
    calc('blocks-through', '恰好穿过 n 块后的速度', 'm/s', (d) => {
      const [n, k] = d.pick([[4, 3], [9, 8], [9, 5], [4, 1], [16, 7], [3, 1], [2, 1], [16, 12], [25, 9]]);
      const v = d.pick([100, 200, 300, 400, 600]);
      // After k of n blocks, (n-k)/n of the energy is left.
      return [`子弹以 ${qty(v, 'm/s')} 的速度恰好能穿透 $${n}$ 块完全相同的固定木块，阻力不变，求它穿过 $${k}$ 块时的速度`, rootOf(fr(n - k, n).times(v * v)), '每块消耗 $\\frac{1}{n}$ 的动能：$v_k=v_0\\sqrt{\\frac{n-k}{n}}$'];
    }, 90),
    scale('bullet-depth-speed', '初速度与射入深度', (d) => {
      const n = d.pick([2, 3, 4, 5, 0.5, 1.5]);
      return [`子弹射入固定的木块，阻力恒定。初速度变为原来的 $${text(n)}$ 倍，射入深度变为原来的多少倍？`, n * n, '$fd=\\frac{1}{2}mv^2$'];
    }, 20),
    scale('bullet-depth-mass', '质量、阻力与射入深度', (d) => {
      const [n, isMass] = [d.pick([2, 3, 4, 1.5, 0.5]), d.is()];
      return [`子弹射入固定的木块，初速度不变。${isMass ? '质量' : '阻力'}变为原来的 $${text(n)}$ 倍，射入深度变为原来的多少倍？`, isMass ? n : 1 / n, '$d=\\frac{mv^2}{2f}$'];
    }, 20),
  ]),
  group('potential-energy', '重力势能', [
    calc('potential-with-reference', '以桌面为参考平面', 'J', (d) => {
      const [m, table, h, where] = [d.pick([0.1, 0.2, 0.5, 1, 2]), d.pick([0.8, 1, 1.2]), d.pick([0.5, 1, 2]), d.pick(['ground', 'above', 'table'])];
      const [text1, height] = { ground: ['放在地面上', -table], above: [`位于桌面上方 ${qty(h, 'm')} 处`, h], table: ['放在桌面上', 0] }[where] as [string, number];
      return [`桌面离地面高 ${qty(table, 'm')}，以桌面为参考平面，${G}。质量为 ${qty(m, 'kg')} 的小球${text1}，求它的重力势能`, 10 * m * height, '$E_p=mgh$，在参考平面以下为负'];
    }, 30),
    calc('potential-change', '重力势能的变化量', 'J', (d) => {
      const [m, a, b] = [d.pick([0.1, 0.5, 1, 2, 5]), ...d.shuffled([0, 1, 2, 3, 4, 5, 8, 10])];
      return [`质量为 ${qty(m, 'kg')} 的物体从离地 ${qty(a, 'm')} 处运动到离地 ${qty(b, 'm')} 处，${G}，求重力势能的变化量`, 10 * m * (b - a), '$\\Delta E_p=mg(h_2-h_1)$，下降时为负'];
    }, 25),
    calc('potential-from-work', '由重力的功求势能的变化', 'J', (d) => {
      const w = d.other(-20, 20) * 5;
      return [`物体运动过程中重力做功 ${qty(w, 'J')}，求重力势能的变化量`, -w, '$W_G=-\\Delta E_p$'];
    }, 12),
    facts('potential-facts', '重力势能的说法', [
      ['重力做正功时，重力势能减小', true, '$W_G=-\\Delta E_p$'], ['重力势能的大小与参考平面的选择有关', true, '$E_p=mgh$，$h$ 相对参考平面'], ['重力势能的变化量与参考平面的选择有关', false, '只与高度差有关'], ['重力势能为负，说明物体没有势能', false, '负值表示在参考平面以下'], ['重力做功与路径有关', false, '只与始末位置的高度差有关'],
      ['物体自由下落时，重力势能随下落高度均匀减小', true, '$E_p=mg(H-h)$'], ['物体上升再落回原处，重力势能的变化量为零', true, '始末高度相同'],
    ]),
  ]),
  group('energy-conservation', '机械能', [
    calc('thrown-landing-speed', '抛出后落地的速度', 'm/s', (d) => {
      const [u, h, v] = d.pick([[8, 1.8, 10], [3, 0.8, 5], [2, 3, 8], [6, 3.2, 10], [5, 7.2, 13], [15, 20, 25], [4, 4.2, 10], [5, 0.55, 6], [7, 1.6, 9], [1, 4, 9], [10, 15, 20]]);
      const how = d.pick(['水平', '竖直向上', '斜向上', '竖直向下']);
      return [`从离地 ${qty(h, 'm')} 高处以 ${qty(u, 'm/s')} 的速度${how}抛出小球，不计空气阻力，${G}，求落地的速度大小`, v, '机械能守恒：$v=\\sqrt{v_0^2+2gh}$，与抛出方向无关'];
    }, 50),
    calc('rise-height', '能上升的最大高度', 'm', (d) => {
      const v = d.pick([2, 4, 5, 6, 8, 10, 20]);
      return [`小球以 ${qty(v, 'm/s')} 的速度冲上光滑的曲面，${G}，求能上升的最大高度`, (v * v) / 20, '$\\frac{1}{2}mv^2=mgh$'];
    }, 25),
    calc('pendulum-speed', '摆到最低点的速度', 'm/s', (d) => {
      const v = d.pick([1, 2, 3, 4, 5, 6]);
      return [`细线拴着小球，从比最低点高 ${qty((v * v) / 20, 'm')} 处由静止释放，不计阻力，${G}，求经过最低点的速度`, v, '细线的拉力不做功：$v=\\sqrt{2gh}$'];
    }, 30),
    calc('lost-energy', '损失的机械能', 'J', (d) => {
      const [m, [h, v]] = [d.pick([0.5, 1, 2]), d.pick([[20, 18], [5, 8], [5, 9], [20, 16], [45, 28], [20, 19], [10, 12], [10, 14]])];
      return [`质量为 ${qty(m, 'kg')} 的小球从 ${qty(h, 'm')} 高处由静止下落，落地速度为 ${qty(v, 'm/s')}，${G}，求损失的机械能`, 10 * m * h - (m * v * v) / 2, '$mgh-\\frac{1}{2}mv^2$'];
    }, 45),
    formula('energy-lost-fraction', '由加速度求机械能的减少', 'm、g、h', (d) => {
      const [top, below] = d.pick([[1, 2], [2, 3], [3, 4], [4, 5], [3, 5], [1, 3], [9, 10]]);
      return [`质量为 $m$ 的物体由静止下落，因空气阻力，加速度为 $${fr(top, below)}g$。求下落 $h$ 的过程中机械能减少了多少`, term(fr(below - top, below), 'mgh'), '① 阻力 $f=mg-ma$；② 机械能的减少等于克服阻力的功 $fh$'];
    }, 60),
    formula('energy-kinetic-fraction', '由加速度求动能的增加', 'm、g、h', (d) => {
      const [top, below] = d.pick([[1, 2], [2, 3], [3, 4], [4, 5], [3, 5], [1, 3], [9, 10]]);
      return [`质量为 $m$ 的物体由静止下落，因空气阻力，加速度为 $${fr(top, below)}g$。求下落 $h$ 的过程中动能增加了多少`, term(fr(top, below), 'mgh'), '动能的增加等于合力的功 $mah$'];
    }, 40),
    formula('energy-at-height', '机械能守恒的表达式', 'm、g、h、v、H', (d) => d.pick<[string, string, string]>([
      ['在离地高 $h$ 处以速度 $v$ 抛出质量为 $m$ 的篮球，以地面为零势能面，不计空气阻力，求它到达高 $H$ 处时的机械能', '\\frac{1}{2}mv^2+mgh', '机械能不变，等于抛出时的值'], ['在离地高 $h$ 处以速度 $v$ 抛出质量为 $m$ 的篮球，不计空气阻力，求它到达高 $H$ 处时的动能', '\\frac{1}{2}mv^2+mgh-mgH', '$E_k=E-mgH$'],
      ['在离地高 $h$ 处以速度 $v$ 抛出质量为 $m$ 的篮球，不计空气阻力，求它落地时的动能', '\\frac{1}{2}mv^2+mgh', '势能全部变为动能'], ['在离地高 $h$ 处以速度 $v$ 抛出小球，不计空气阻力，求它落地时的速度大小', '\\sqrt{v^2+2gh}', '机械能守恒'], ['小球从高 $H$ 处由静止下落，不计空气阻力，求它离地 $h$ 时的速度大小', '\\sqrt{2g(H-h)}', '下落的高度为 $H-h$'], ['小球以速度 $v$ 竖直上抛，不计空气阻力，求它能到达的最大高度', '\\frac{v^2}{2g}', '动能全部变为势能'],
    ]), 45),
    formula('air-drag-return', '有阻力的竖直上抛', 'm、g、f、v', (d) => d.pick<[string, string, string]>([
      ['求上升时加速度的大小', '\\frac{mg+f}{m}', '上升时重力与阻力同向'], ['求下落时加速度的大小', '\\frac{mg-f}{m}', '下落时阻力向上'], ['求上升的最大高度', '\\frac{mv^2}{2(mg+f)}', '$(mg+f)h=\\frac{1}{2}mv^2$'], ['求落回抛出点时的速度大小', 'v\\sqrt{\\frac{mg-f}{mg+f}}', '上升与下落的高度相等'],
      ['求从抛出到落回，机械能损失了多少', '\\frac{fmv^2}{mg+f}', '损失等于 $2fh$，$h=\\frac{mv^2}{2(mg+f)}$'], ['求落回抛出点时的动能', '\\frac{mv^2(mg-f)}{2(mg+f)}', '$(mg-f)h$'],
    ].map(([ask, a, note]) => [`质量为 $m$ 的小球以速度 $v$ 竖直上抛，空气阻力大小恒为 $f$，重力加速度为 $g$，${ask}`, a, note] as [string, string, string])), 90),
    situations('is-energy-conserved', '机械能的变化', CHANGE, [
      ['物体匀速下降，它的机械能怎样变化？', WORDS.less, '动能不变，势能减小'], ['物体匀速上升，它的机械能怎样变化？', WORDS.more, '动能不变，势能增大'], ['物体沿光滑斜面下滑，它的机械能怎样变化？', WORDS.same, '只有重力做功'], ['物体沿粗糙斜面下滑，它的机械能怎样变化？', WORDS.less, '摩擦力做负功'],
      ['平抛的小球，不计空气阻力，它的机械能怎样变化？', WORDS.same, '只有重力做功'], ['起重机吊着货物加速上升，货物的机械能怎样变化？', WORDS.more, '拉力做正功'], ['物体在光滑水平面上匀速运动，它的机械能怎样变化？', WORDS.same, '动能与势能都不变'],
    ]),
  ]),
  group('crane-work', '变速提升中的功', [
    calc('crane-tension-work', '拉力做的功', 'J', (d) => {
      const [m, a, h, isUp] = [d.int(1, 10) * 20, d.pick([1, 2, 3, 5]), d.int(2, 15), d.is()];
      return [`塔吊把质量为 ${qty(m, 'kg')} 的${d.pick(LIFT)}以大小为 ${qty(a, 'm/s²')} 的加速度竖直向上${isUp ? '加' : '减'}速提升 ${qty(h, 'm')}，${G}，求拉力做的功`, m * (10 + (isUp ? a : -a)) * h, isUp ? '$T=m(g+a)$，$W=Th$' : '减速上升时加速度向下：$T=m(g-a)$'];
    }, 45),
    calc('crane-net-work', '合力做的功', 'J', (d) => {
      const [m, a, h, isUp] = [d.int(1, 10) * 20, d.pick([1, 2, 3, 5]), d.int(2, 15), d.is()];
      return [`塔吊把质量为 ${qty(m, 'kg')} 的${d.pick(LIFT)}以大小为 ${qty(a, 'm/s²')} 的加速度竖直向上${isUp ? '加' : '减'}速提升 ${qty(h, 'm')}，求合力做的功`, (isUp ? 1 : -1) * m * a * h, '合力为 $ma$，减速上升时做负功'];
    }, 30),
    formula('crane-symbols', '用字母表示提升中的能量', 'm、g、a、h', (d) => {
      const isUp = d.is();
      const start = `塔吊把质量为 $m$ 的${d.pick(LIFT)}以大小为 $a$ 的加速度竖直向上${isUp ? '加' : '减'}速提升 $h$，重力加速度为 $g$，求`;
      return d.pick<[string, string, string]>([
        [`${start}拉力做的功`, `m(g${isUp ? '+' : '-'}a)h`, '$W=Th$'], [`${start}重力势能的增加量`, 'mgh', '只与高度有关'], [`${start}动能的变化量`, `${isUp ? '' : '-'}mah`, '等于合力的功'], [`${start}机械能的增加量`, `m(g${isUp ? '+' : '-'}a)h`, '等于拉力做的功'],
      ]);
    }, 45),
  ]),
]);

const MOVERS = ['小球', '滑块', '物体'];

export const momentum = group('momentum-impulse', '动量', [
  group('momentum-basics', '动量', [
    calc('momentum', '求动量', 'kg·m/s', (d) => {
      const [m, v] = [d.pick([0.1, 0.2, 0.5, 2, 3, 4, 60]), d.int(2, 12)];
      return [`质量为 ${qty(m, 'kg')} 的${d.pick(MOVERS)}以 ${qty(v, 'm/s')} 的速度运动，求动量的大小`, m * v, '$p=mv$'];
    }, 12),
    calc('momentum-bounce', '反弹时动量的变化', 'kg·m/s', (d) => {
      const [m, b] = [d.pick([0.1, 0.2, 0.5, 1, 2]), d.int(1, 8)];
      const a = b + d.int(1, 5);
      return [`质量为 ${qty(m, 'kg')} 的小球以 ${qty(a, 'm/s')} 的速度水平撞墙，以 ${qty(b, 'm/s')} 的速度反向弹回，求动量变化量的大小`, m * (a + b), '方向相反，速度的大小要相加：$m(v_1+v_2)$'];
    }, 25),
    calcBoth('momentum-and-energy', '同时求动量与动能', '动量和动能', ['kg·m/s', 'J'], (d) => {
      const [m, v] = [d.pick([0.2, 0.5, 1, 2, 3, 4]), d.int(2, 12)];
      return [`质量为 ${qty(m, 'kg')} 的${d.pick(MOVERS)}以 ${qty(v, 'm/s')} 的速度运动，求动量和动能的大小`, m * v, (m * v * v) / 2, '$p=mv$，$E_k=\\frac{1}{2}mv^2$'];
    }, 35),
    calc('momentum-from-energy', '由动能求动量', 'kg·m/s', (d) => {
      const [m, v] = [d.pick([0.5, 1, 2, 3, 4, 5]), d.int(2, 12)];
      return [`质量为 ${qty(m, 'kg')} 的${d.pick(MOVERS)}动能为 ${qty((m * v * v) / 2, 'J')}，求动量的大小`, m * v, '$p=\\sqrt{2mE_k}$'];
    }, 40),
    calc('energy-from-momentum', '由动量求动能', 'J', (d) => {
      const [m, v] = [d.pick([0.5, 1, 2, 3, 4, 5]), d.int(2, 12)];
      return [`质量为 ${qty(m, 'kg')} 的${d.pick(MOVERS)}动量为 ${qty(m * v, 'kg·m/s')}，求动能`, (m * v * v) / 2, '$E_k=\\frac{p^2}{2m}$'];
    }, 30),
    scale('momentum-scale', '动量与动能的倍数', (d) => {
      const n = d.pick([2, 3, 4, 5]);
      const [q, a, note] = d.pick<[string, number, string]>([
        [`质量不变，动量变为原来的 $${n}$ 倍，动能变为原来的多少倍？`, n * n, '$E_k=\\frac{p^2}{2m}$'], [`质量不变，动能变为原来的 $${n * n}$ 倍，动量变为原来的多少倍？`, n, '$p=\\sqrt{2mE_k}$'], [`动能不变，质量变为原来的 $${n * n}$ 倍，动量变为原来的多少倍？`, n, '$p=\\sqrt{2mE_k}$'], [`动量不变，质量变为原来的 $${n}$ 倍，动能变为原来的多少倍？`, 1 / n, '$E_k=\\frac{p^2}{2m}$'],
      ]);
      return [q, a, note];
    }, 25),
    facts('momentum-facts', '动量与动能的说法', [
      ['动量是矢量，动能是标量', true, '动量的方向与速度相同'], ['动量改变时，动能一定改变', false, '只改变方向时，动能不变'], ['动能改变时，动量一定改变', true, '速率变了，动量就变了'], ['两个物体的动量相同，它们的速度一定相同', false, '质量可能不同'], ['匀速圆周运动的物体动量不变', false, '方向时刻改变'], ['速度大的物体，动量一定大', false, '还与质量有关'],
    ]),
  ]),
  group('impulse', '冲量与动量定理', [
    calc('impulse-gravity', '重力的冲量', 'N·s', (d) => {
      const [m, t, angle] = [d.int(1, 8), d.int(1, 8), d.pick([30, 37, 45])];
      return [`质量为 ${qty(m, 'kg')} 的物体沿倾角为 $${angle}^\\circ$ 的斜面下滑，${G}，求 ${qty(t, 's')} 内重力的冲量大小`, 10 * m * t, '$I=mgt$，与倾角无关'];
    }, 20),
    calc('impulse-while-still', '静止物体受力的冲量', 'N·s', (d) => {
      const [f, t, angle] = [d.int(1, 10) * 5, d.int(1, 8), d.pick([30, 37, 60])];
      return [`用与水平方向成 $${angle}^\\circ$、大小为 ${qty(f, 'N')} 的力拉物体，物体始终静止，求 ${qty(t, 's')} 内拉力的冲量大小`, f * t, '$I=Ft$，与物体动不动无关，也不乘 $\\cos\\theta$'];
    }, 16),
    calc('impulse-normal', '支持力的冲量', 'N·s', (d) => {
      const [m, t] = [d.int(1, 9), d.int(1, 8)];
      return [`质量为 ${qty(m, 'kg')} 的物体静止在水平地面上，${G}，求 ${qty(t, 's')} 内支持力的冲量大小`, 10 * m * t, '支持力不做功，但有冲量：$I=Nt$'];
    }, 16),
    calc('impulse-friction', '斜面上静摩擦力的冲量', 'N·s', (d) => {
      const [m, t, { angle, sin, hint }] = [d.int(1, 6), d.int(1, 6), d.pick([{ angle: 30, sin: 0.5, hint: '' }, ...SLOPES])];
      return [`质量为 ${qty(m, 'kg')} 的物体静止在倾角为 $${angle}^\\circ$ 的斜面上${hint}，${G}，求 ${qty(t, 's')} 内摩擦力的冲量大小`, 10 * m * sin * t, '① $f=mg\\sin\\theta$；② $I=ft$'];
    }, 35),
    calc('speed-from-impulse', '由冲量求速度', 'm/s', (d) => {
      const [m, v, t] = [d.int(1, 6), d.int(1, 10), d.pick([1, 2, 5])];
      return [`质量为 ${qty(m, 'kg')} 的物体静止在光滑水平面上，受到 ${qty((m * v) / t, 'N')} 的水平力作用 ${qty(t, 's')}，求末速度`, v, '$Ft=mv$'];
    }, 20),
    calc('two-stage-force', '先后两个力的冲量', 'm/s', (d) => {
      const [m, a, b, t, u] = [d.pick([1, 2, 4, 5]), d.int(1, 10), d.int(0, 10), d.int(1, 3), d.int(1, 3)];
      return [`质量为 ${qty(m, 'kg')} 的物体静止在光滑水平面上，先受 ${qty(a, 'N')} 的水平力 ${qty(t, 's')}，再受同方向 ${qty(b, 'N')} 的力 ${qty(u, 's')}，求末速度`, (a * t + b * u) / m, '$F_1t_1+F_2t_2=mv$'];
    }, 40),
    calc('two-stage-energy', '先后两个力后的动能', 'J', (d) => {
      const [m, a, b, t, u] = [d.pick([1, 2, 5]), d.int(1, 8), d.int(1, 8), d.int(1, 3), d.int(1, 3)];
      const p = a * t + b * u;
      return [`质量为 ${qty(m, 'kg')} 的物体静止在光滑水平面上，先受 ${qty(a, 'N')} 的水平力 ${qty(t, 's')}，再受同方向 ${qty(b, 'N')} 的力 ${qty(u, 's')}，求末动能`, (p * p) / 2 / m, '① $p=F_1t_1+F_2t_2$；② $E_k=\\frac{p^2}{2m}$'];
    }, 60),
    calc('wall-force', '反弹时的平均作用力', 'N', (d) => {
      const [m, a, b, t] = [d.pick([0.2, 0.4, 0.5, 0.6]), d.int(3, 10), d.int(1, 8), d.pick([0.05, 0.1, 0.2])];
      return [`质量为 ${qty(m, 'kg')} 的球以 ${qty(a, 'm/s')} 的速度水平撞墙，以 ${qty(b, 'm/s')} 的速度弹回，接触 ${qty(t, 's')}，求墙对球的平均作用力`, (m * (a + b)) / t, '$F=\\frac{m(v_1+v_2)}{t}$'];
    }, 45),
    calc('landing-force', '落地的作用力（不计重力）', 'N', (d) => {
      const [m, v, t] = [d.int(4, 8) * 10, d.int(3, 8), d.pick([0.05, 0.1, 0.2])];
      return [`质量为 ${qty(m, 'kg')} 的人落地时速度为 ${qty(v, 'm/s')}，经 ${qty(t, 's')} 静止，重力的冲量忽略不计，求地面对人的平均作用力`, (m * v) / t, '$F=\\frac{mv}{t}$'];
    }, 30),
    calc('landing-force-gravity', '落地的作用力（计重力）', 'N', (d) => {
      const [m, v, t] = [d.int(4, 8) * 10, d.int(3, 8), d.pick([0.2, 0.4, 0.5, 0.8])];
      return [`质量为 ${qty(m, 'kg')} 的人落地时速度为 ${qty(v, 'm/s')}，屈膝缓冲 ${qty(t, 's')} 后静止，${G}，求地面对人的平均作用力`, (m * v) / t + 10 * m, '$(F-mg)t=mv$，不能漏掉重力'];
    }, 45),
  ]),
  group('momentum-conservation', '动量守恒', [
    calc('stick-speed', '碰后粘在一起的速度', 'm/s', (d) => {
      const [m, n, v] = d.pick([[30, 10, 6], [2, 1, 6], [1, 3, 8], [5, 20, 4], [3, 2, 5], [4, 1, 10], [1, 1, 8], [2, 3, 10], [6, 2, 8], [10, 15, 5], [40, 10, 3], [1, 4, 5]]);
      return [`光滑水平面上，质量为 ${qty(m, 'kg')} 的小车以 ${qty(v, 'm/s')} 的速度碰上静止的、质量为 ${qty(n, 'kg')} 的小车，碰后粘在一起，求共同速度`, (m * v) / (m + n), '$m_1v=(m_1+m_2)v\'$'];
    }, 30),
    calc('stick-lost-energy', '粘在一起时损失的动能', 'J', (d) => {
      const [m, n, v] = d.pick([[0.5, 0.5, 8], [1, 1, 4], [2, 2, 6], [2, 1, 6], [1, 3, 8], [3, 1, 4], [4, 1, 5], [1, 4, 5], [3, 2, 10], [2, 3, 5]]);
      return [`光滑水平面上，质量为 ${qty(m, 'kg')} 的物体以 ${qty(v, 'm/s')} 的速度碰上静止的、质量为 ${qty(n, 'kg')} 的物体，碰后粘在一起，求损失的动能`, (m * n * v * v) / (m + n) / 2, '① 求共同速度；② 碰前动能减碰后动能'];
    }, 75),
    calc('total-momentum-after', '碰后的总动量', 'kg·m/s', (d) => {
      const [m, n, v] = [d.int(1, 9), d.int(1, 9), d.int(2, 10)];
      return [`光滑水平面上，质量为 ${qty(m, 'kg')} 的小车以 ${qty(v, 'm/s')} 的速度碰上静止的、质量为 ${qty(n, 'kg')} 的小车，求碰后两车的总动量`, m * v, '总动量不变，等于碰前的动量'];
    }, 16),
    calc('head-on-stick', '相向而行后粘在一起', 'm/s', (d) => {
      const [m, n, u, v] = d.pick([[2, 1, 5, 4], [3, 2, 5, 5], [4, 1, 5, 5], [3, 1, 4, 4], [2, 2, 7, 3], [5, 3, 4, 4], [1, 1, 9, 3], [6, 2, 5, 3]]);
      return [`光滑水平面上，质量为 ${qty(m, 'kg')} 和 ${qty(n, 'kg')} 的两球分别以 ${qty(u, 'm/s')} 和 ${qty(v, 'm/s')} 的速度相向运动，碰后粘在一起，求共同速度的大小`, (m * u - n * v) / (m + n), '先规定正方向，反向的动量取负'];
    }, 50),
    calc('jump-on-cart', '跳上小车', 'm/s', (d) => {
      const [m, n, v] = d.pick([[40, 40, 5], [30, 10, 4], [50, 50, 6], [40, 60, 5], [30, 20, 5], [60, 20, 4], [45, 15, 8], [50, 30, 8]]);
      return [`质量为 ${qty(m, 'kg')} 的人以 ${qty(v, 'm/s')} 的水平速度跳上静止在光滑水平面上的、质量为 ${qty(n, 'kg')} 的小车，求共同速度`, (m * v) / (m + n), '水平方向动量守恒'];
    }, 30),
    calc('recoil-speed', '反冲速度', 'm/s', (d) => {
      const [m, n, v] = d.pick([[60, 40, 2], [2, 0.5, 8], [1000, 10, 400], [500, 5, 600], [50, 25, 3], [80, 40, 1.5], [4, 1, 12], [3, 0.6, 10]]);
      return [`静止在光滑面上的两部分被弹开，质量分别为 ${qty(m, 'kg')} 和 ${qty(n, 'kg')}，后者的速度为 ${qty(v, 'm/s')}，求前者的速度大小`, (n * v) / m, '总动量为零：$m_1v_1=m_2v_2$'];
    }, 25),
    facts('conservation-facts', '动量守恒的说法', [
      ['系统所受合外力为零时，动量守恒', true, '这是守恒的条件'], ['系统内有摩擦力时，动量一定不守恒', false, '内力不改变总动量'], ['动量守恒时，机械能也一定守恒', false, '例如完全非弹性碰撞'], ['完全非弹性碰撞损失的动能最多', true, '碰后速度相同'], ['弹性碰撞中，动量和动能都守恒', true, '这是弹性碰撞的定义'],
      ['质量相等的两球弹性正碰后交换速度', true, '由两个守恒定律得出'], ['静止的物体爆炸后，各部分动量的矢量和为零', true, '爆炸时内力远大于外力'],
    ]),
    ratio('collision-kept-energy', '粘在一起后的动能之比', (d) => {
      const [m, n] = d.shuffled([1, 2, 3, 4, 5]);
      return [`物体 $A$ 与静止的 $B$ 碰后粘在一起，质量之比 $m_A:m_B$ 为 $${m}:${n}$，求碰后总动能与碰前动能之比`, `${m / gcd(m, m + n)}:${(m + n) / gcd(m, m + n)}`, '总动量不变，$E_k=\\frac{p^2}{2m}$'];
    }, 45),
  ]),
]);
