import { facts, group, quiz, YES_NO, yes } from '../quiz';
import { fr, gcd, TRIPLES } from '../tools';
import { calc, G, qty, ratio, scale, situations, SLOPES, text } from './tools';

const ON_GROUND = '最大静摩擦力等于滑动摩擦力';
const simple = (a: number, b: number) => `${a / gcd(a, b)}:${b / gcd(a, b)}`;
const slopeOf = (angle: number) => `倾角为 $${angle}^\\circ$ 的斜面`;
/** Slopes with an exact sine. The one of 30 degrees has no exact cosine, so only smooth slopes use it. */
const SMOOTH = [{ angle: 30, sin: 0.5, hint: '' }, ...SLOPES];

const UNITS: [name: string, unit: string, words: string[]][] = [
  ['力', 'N', ['n', '牛', '牛顿']], ['功', 'J', ['j', '焦', '焦耳']], ['能量', 'J', ['j', '焦', '焦耳']], ['功率', 'W', ['w', '瓦', '瓦特']], ['压强', 'Pa', ['pa', '帕', '帕斯卡']], ['质量', 'kg', ['kg', '千克']],
  ['长度', 'm', ['m', '米']], ['时间', 's', ['s', '秒']], ['速度', 'm/s', ['m/s', '米每秒']], ['加速度', 'm/s^2', ['m/s^2', 'm/s2']], ['频率', 'Hz', ['hz', '赫', '赫兹']],
  ['电荷量', 'C', ['c', '库', '库仑']], ['电流', 'A', ['a', '安', '安培']], ['电压', 'V', ['v', '伏', '伏特']], ['电阻', 'Ω', ['ω', 'ohm', 'omega', '欧', '欧姆']], ['电场强度', 'N/C', ['n/c', 'v/m']],
  ['磁感应强度', 'T', ['t', '特', '特斯拉']], ['磁通量', 'Wb', ['wb', '韦伯', '韦']], ['动量', 'kg·m/s', ['kg*m/s', 'kgm/s', 'n*s', 'ns']], ['劲度系数', 'N/m', ['n/m']], ['角速度', 'rad/s', ['rad/s']], ['热力学温度', 'K', ['k', '开', '开尔文']],
];

export const forces = group('forces', '力与平衡', [
  group('units-concepts', '单位与力的概念', [
    quiz('si-units', '物理量的单位', '输入国际单位制中的单位，例如 N 或 m/s。', 'word', (d) => {
      const [name, unit, words] = d.pick(UNITS);
      return { q: `${name}的单位`, a: [unit, ...words], wrong: d.shuffled(UNITS.map(([, other]) => other)) };
    }, 12),
    situations('unit-in-base', '用基本单位表示', '输入基本单位的组合，例如 kg*m/s。', [
      ['力的单位 $\\mathrm{N}$', ['kg*m/s^2', 'kgm/s^2', 'kgm/s2'], '$F=ma$'], ['功的单位 $\\mathrm{J}$', ['kg*m^2/s^2', 'kgm^2/s^2', 'kgm2/s2'], '$W=Fs$'], ['功率的单位 $\\mathrm{W}$', ['kg*m^2/s^3', 'kgm^2/s^3', 'kgm2/s3'], '$P=\\frac{W}{t}$'],
      ['压强的单位 $\\mathrm{Pa}$', ['kg/(m*s^2)', 'kg/(ms^2)', 'kg/m/s^2'], '$p=\\frac{F}{S}$'], ['冲量的单位 $\\mathrm{N\\cdot s}$', ['kg*m/s', 'kgm/s'], '$I=Ft=\\Delta p$'], ['电荷量的单位 $\\mathrm{C}$', ['A*s', 'as'], '$q=It$'], ['劲度系数的单位 $\\mathrm{N/m}$', ['kg/s^2', 'kg/s2'], '$k=\\frac{F}{x}$'],
    ], 40),
    facts('unit-facts', '单位制的说法', [
      ['$\\mathrm{N}$ 是国际单位制的基本单位', false, '它是导出单位：$1\\,\\mathrm{N}=1\\,\\mathrm{kg\\cdot m/s^2}$'], ['$\\mathrm{kg}$ 是国际单位制的基本单位', true, '质量的基本单位'], ['$\\mathrm{A}$ 是国际单位制的基本单位', true, '电流的基本单位'],
      ['$\\mathrm{C}$ 是国际单位制的基本单位', false, '$1\\,\\mathrm{C}=1\\,\\mathrm{A\\cdot s}$'], ['$\\mathrm{K}$ 是国际单位制的基本单位', true, '热力学温度的基本单位'], ['$\\mathrm{J}$ 是国际单位制的基本单位', false, '它是导出单位'], ['$\\mathrm{m}$ 是国际单位制的基本单位', true, '长度的基本单位'],
    ]),
    facts('force-facts', '力的说法', [
      ['力是物体对物体的作用', true, '有受力物体就一定有施力物体'], ['物体的运动需要力来维持', false, '力是改变运动状态的原因'], ['不接触的物体之间也可以有力的作用', true, '例如磁铁吸引铁钉'], ['力可以使物体发生形变', true, '力也可以改变运动状态'],
      ['力的三要素是大小、方向和作用点', true, '它们决定力的作用效果'], ['作用力与反作用力可以互相抵消', false, '它们作用在不同的物体上'], ['作用力总是先于反作用力产生', false, '它们同时产生'], ['作用力与反作用力是同一种性质的力', true, '大小相等、方向相反、性质相同'],
      ['一个物体可以没有施力物体而受到力', false, '力总有施力物体'],
    ]),
    facts('inertia-facts', '惯性的说法', [
      ['惯性只与质量有关', true, '质量越大，惯性越大'], ['速度越大，惯性越大', false, '惯性与速度无关'], ['静止的物体没有惯性', false, '一切物体都有惯性'], ['在太空中，物体没有惯性', false, '惯性与位置无关'],
      ['从匀速上升的气球上掉下的物体，刚离开时先向上运动', true, '保持原来向上的速度'], ['匀速水平飞行的飞机先后释放的物体，在空中排成一条竖直线', true, '水平速度都与飞机相同，不计空气阻力'], ['光滑斜面上的光滑楔形木块由静止释放，木块水平上表面的小球先沿竖直方向下落', true, '小球在水平方向不受力'],
      ['篮球离手后继续前进，是因为具有惯性', true, '离手后手不再施力'], ['惯性是一种力', false, '惯性是物体的性质'], ['受到的力越大，惯性越小', false, '惯性与受力无关'],
    ]),
    situations('inertia-situations', '惯性现象', '输入“前”“后”“左”“右”“原处”或“静止”。', [
      ['公交车突然刹车，站立的乘客会向哪边倾倒？', ['前', '向前'], '身体保持原来的速度'], ['公交车突然向前起动，站立的乘客会向哪边倾倒？', ['后', '向后'], '身体保持静止'], ['汽车向左急转弯，乘客会向哪边倾倒？', ['右', '向右'], '身体保持原来的方向'], ['汽车向右急转弯，乘客会向哪边倾倒？', ['左', '向左'], '身体保持原来的方向'],
      ['在匀速直线行驶的车厢里竖直向上跳起，会落在哪里？', ['原处', '原起跳点', '原地'], '人在水平方向保持与车相同的速度'], ['光滑的小车上放一个光滑小球，小车突然向右加速，小球相对地面怎样？', ['静止', '保持静止'], '小球在水平方向不受力'],
    ]),
  ]),
  group('gravity', '重力', [
    calc('weight', '由质量求重力', 'N', (d) => {
      const m = d.pick([0.2, 0.5, 1.5, 2, 3, 4, 6, 8, 12, 25, 45, 60]);
      return [`物体的质量为 ${qty(m, 'kg')}，$g$ 取 $10\\,\\mathrm{N/kg}$，求它受到的重力`, 10 * m, '$G=mg$'];
    }, 12),
    calc('mass-from-weight', '由重力求质量', 'kg', (d) => {
      const m = d.pick([0.2, 0.5, 1.5, 2, 3, 4, 6, 8, 12, 25, 45, 60]);
      return [`物体受到的重力为 ${qty(10 * m, 'N')}，$g$ 取 $10\\,\\mathrm{N/kg}$，求它的质量`, m, '$m=\\frac{G}{g}$'];
    }, 12),
    calc('weight-elsewhere', '月球与火星上的重力', 'N', (d) => {
      const [[place, n], k, isMass] = [d.pick<[string, number]>([['月球', 6], ['火星', 3]]), d.int(1, 12), d.is()];
      const m = k * n;
      return [`${place}表面的重力加速度约为地球的 $\\frac{1}{${n}}$。物体在地球上${isMass ? `的质量为 ${qty(m, 'kg')}（$g$ 取 $10\\,\\mathrm{N/kg}$）` : `重 ${qty(10 * m, 'N')}`}，求它在${place}上受到的重力`, 10 * k, `$G'=\\frac{G}{${n}}$`];
    }, 30),
    calc('mass-elsewhere', '月球与火星上的质量', 'kg', (d) => {
      const [[place, n], k] = [d.pick<[string, number]>([['月球', 6], ['火星', 3]]), d.int(1, 12)];
      return [`${place}表面的重力加速度约为地球的 $\\frac{1}{${n}}$。物体在地球上重 ${qty(10 * k * n, 'N')}（$g$ 取 $10\\,\\mathrm{N/kg}$），求它在${place}上的质量`, k * n, '质量不随位置改变'];
    }, 30),
  ]),
  group('springs', '弹力与胡克定律', [
    calc('spring-force', '由伸长量求弹力', 'N', (d) => {
      const [k, x, from] = [d.int(1, 10) * 50, d.int(1, 10), d.int(8, 20)];
      return [`弹簧的劲度系数为 ${qty(k, 'N/m')}，原长 ${qty(from, 'cm')}，把它拉长到 ${qty(from + x, 'cm')}，求弹力大小`, (k * x) / 100, '$F=kx$，$x$ 是伸长量，以 $\\mathrm{m}$ 为单位'];
    }, 40),
    calc('spring-constant', '求劲度系数', 'N/m', (d) => {
      const [k, x] = [d.int(1, 10) * 50, d.pick([2, 4, 5, 6, 8, 10])];
      return [`弹簧${d.pick(['伸长', '压缩'])} ${qty(x, 'cm')} 时弹力为 ${qty((k * x) / 100, 'N')}，求劲度系数`, k, '$k=\\frac{F}{x}$，$x$ 以 $\\mathrm{m}$ 为单位'];
    }, 30),
    calc('spring-length', '受力时的长度', 'cm', (d) => {
      const [k, x, from, isPull] = [d.pick([50, 100, 200, 400, 500]), d.int(1, 6), d.int(8, 30), d.is(0.6)];
      return [`弹簧原长 ${qty(from, 'cm')}，劲度系数为 ${qty(k, 'N/m')}，受到 ${qty((k * x) / 100, 'N')} 的${isPull ? '拉力' : '压力'}，求弹簧的长度`, from + (isPull ? x : -x), `① $x=\\frac{F}{k}$；② 原长${isPull ? '加上伸长量' : '减去压缩量'}`];
    }, 45),
    calc('spring-proportion', '弹力与形变量成正比', 'N', (d) => {
      const [a, b] = d.shuffled([1, 2, 3, 4, 5, 6]);
      const f = d.int(1, 5);
      return [`弹簧伸长 ${qty(a, 'cm')} 时弹力为 ${qty(f * a, 'N')}，求它压缩 ${qty(b, 'cm')} 时的弹力大小`, f * b, '$\\frac{F_1}{x_1}=\\frac{F_2}{x_2}$'];
    }, 25),
    calc('spring-natural-length', '由两次测量求原长', 'cm', (d) => {
      const [from, step, f, a] = [d.int(5, 15), d.int(1, 4), d.int(1, 5) * 5, d.int(1, 3)];
      return [`弹簧受 ${qty(f * a, 'N')} 拉力时长 ${qty(from + step * a, 'cm')}，受 ${qty(f * (a + 1), 'N')} 拉力时长 ${qty(from + step * (a + 1), 'cm')}，求原长`, from, `① 每增加 $${f}\\,\\mathrm{N}$ 伸长 $${step}\\,\\mathrm{cm}$；② 减去第一次的伸长量`];
    }, 75),
    facts('spring-facts', '弹簧与弹簧测力计', [
      ['弹簧测力计两端各受 $3\\,\\mathrm{N}$ 拉力，静止时示数为 $6\\,\\mathrm{N}$', false, '示数等于一端的拉力 $3\\,\\mathrm{N}$'], ['弹簧测力计两端各受 $5\\,\\mathrm{N}$ 拉力，静止时示数为 $5\\,\\mathrm{N}$', true, '示数等于一端的拉力'], ['劲度系数与弹力成正比', false, '劲度系数只由弹簧决定'],
      ['在弹性限度内，弹力与弹簧的长度成正比', false, '与形变量成正比'], ['在弹性限度内，弹力与形变量成正比', true, '$F=kx$'], ['弹力总是垂直于接触面', true, '支持力和压力都垂直于接触面'], ['相互接触的物体之间一定有弹力', false, '还要有弹性形变'],
    ]),
  ]),
  group('friction', '摩擦力', [
    calc('sliding-friction', '滑动摩擦力', 'N', (d) => {
      const [m, mu] = [d.int(1, 20), d.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5])];
      return [`质量为 ${qty(m, 'kg')} 的物体在水平面上滑动，动摩擦因数为 $${mu}$，${G}，求滑动摩擦力`, 10 * m * mu, '$f=\\mu N$，水平面上 $N=mg$'];
    }, 20),
    calc('friction-factor', '求动摩擦因数', '', (d) => {
      const [m, mu] = [d.int(1, 20), d.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5])];
      return [`质量为 ${qty(m, 'kg')} 的物体在水平面上滑动，滑动摩擦力为 ${qty(10 * m * mu, 'N')}，${G}，求动摩擦因数`, mu, '$\\mu=\\frac{f}{N}$，没有单位'];
    }, 25),
    calc('greatest-static', '最大静摩擦力', 'N', (d) => {
      const [m, mu] = [d.int(1, 20), d.pick([0.1, 0.2, 0.3, 0.4, 0.5])];
      return [`质量为 ${qty(m, 'kg')} 的物体静止在水平地面上，动摩擦因数为 $${mu}$，${ON_GROUND}，${G}，求最大静摩擦力`, 10 * m * mu, '$f_{m}=\\mu mg$'];
    }, 20),
    calc('static-or-sliding', '先判断动还是静', 'N', (d) => {
      const [m, mu] = [d.int(2, 10), d.pick([0.1, 0.2, 0.3, 0.4, 0.5])];
      const most = 10 * m * mu;
      const f = d.is() ? d.int(1, Math.max(1, Math.ceil(most) - 1)) : Math.ceil(most) + d.int(1, 10);
      return [`质量为 ${qty(m, 'kg')} 的物体静止在水平地面上，动摩擦因数为 $${mu}$，${ON_GROUND}，${G}。用 ${qty(f, 'N')} 的水平力拉它，求摩擦力的大小`, Math.min(f, most), `① 最大静摩擦力为 $${text(most)}\\,\\mathrm{N}$；② ${f <= most ? '拉不动，静摩擦力等于拉力' : '拉得动，是滑动摩擦力'}`];
    }, 50),
    calc('wall-friction', '压在墙上的物体', 'N', (d) => {
      const [m, f] = [d.pick([0.5, 1, 2, 3, 4]), d.int(8, 20) * 10];
      return [`用 ${qty(f, 'N')} 的水平力把质量为 ${qty(m, 'kg')} 的物体压在竖直墙上，物体静止，${G}，求摩擦力的大小`, 10 * m, '竖直方向平衡：$f=mg$，与压力的大小无关'];
    }, 25),
    calc('two-forces-friction', '两个水平力与摩擦力', 'N', (d) => {
      const [a, b] = d.shuffled(Array.from({ length: 20 }, (_, at) => at + 1));
      return [`桌面上的木块同时受到向右的力 ${qty(a, 'N')} 和向左的力 ${qty(b, 'N')}，保持静止，求摩擦力的大小`, Math.abs(a - b), '摩擦力平衡两个力的差'];
    }, 20),
    quiz('two-forces-direction', '两个水平力与摩擦力的方向', '输入“左”或“右”（也可输入 l / r）。', 'word', (d) => {
      const [a, b] = d.shuffled(Array.from({ length: 20 }, (_, at) => at + 1));
      return { q: `桌面上的木块同时受到向右的力 ${qty(a, 'N')} 和向左的力 ${qty(b, 'N')}，保持静止。摩擦力向哪边？`, a: a > b ? ['左', '向左', 'l'] : ['右', '向右', 'r'], note: '摩擦力与两个力的合力方向相反' };
    }, 16),
    facts('friction-facts', '摩擦力的说法', [
      ['人走路时，地面对脚的摩擦力向前', true, '脚有向后滑的趋势'], ['滑动摩擦力的方向总与物体的运动方向相反', false, '与相对运动的方向相反'], ['静止的物体也可能受到滑动摩擦力', true, '例如物体从静止的木板上滑过，木板受滑动摩擦力'], ['摩擦力总是与压力成正比', false, '静摩擦力与压力没有正比关系'],
      ['摩擦力总是阻碍物体的运动', false, '传送带上的物体由摩擦力带动'], ['静摩擦力可以是动力', true, '例如人走路'], ['运动的物体不可能受到静摩擦力', false, '随传送带一起上升的物体受静摩擦力'], ['滑动摩擦力与接触面积的大小无关', true, '$f=\\mu N$'],
    ]),
  ]),
  group('resultants', '力的合成', [
    calc('resultant-largest', '两力合力的最大值', 'N', (d) => {
      const [a, b] = [d.int(1, 20), d.int(1, 20)];
      return [`两个共点力的大小为 ${qty(a, 'N')} 和 ${qty(b, 'N')}，求合力的最大值`, a + b, '同向时最大：$F_1+F_2$'];
    }, 10),
    calc('resultant-smallest', '两力合力的最小值', 'N', (d) => {
      const [a, b] = [d.int(1, 20), d.int(1, 20)];
      return [`两个共点力的大小为 ${qty(a, 'N')} 和 ${qty(b, 'N')}，求合力的最小值`, Math.abs(a - b), '反向时最小：$|F_1-F_2|$'];
    }, 10),
    calc('resultant-right-angle', '互相垂直的两个力', 'N', (d) => {
      const [[a, b, c], k] = [d.pick(TRIPLES), d.pick([1, 1, 2, 3])];
      const [x, y] = d.shuffled([a * k, b * k]);
      return [`两个互相垂直的共点力，大小为 ${qty(x, 'N')} 和 ${qty(y, 'N')}，求合力的大小`, c * k, '$F=\\sqrt{F_1^2+F_2^2}$'];
    }, 25),
    calc('resultant-equal-angle', '大小相等、成一角度的两个力', 'N', (d) => {
      const [f, angle] = [d.int(1, 20), d.pick([60, 90, 120])];
      return [`两个大小都为 ${qty(f, 'N')} 的共点力，夹角为 $${angle}^\\circ$，求合力的大小`, angle === 120 ? f : `${f === 1 ? '' : f}\\sqrt{${angle === 60 ? 3 : 2}}`, '$F=2F_1\\cos\\frac{\\theta}{2}$'];
    }, 30),
    quiz('resultant-possible', '合力能否为某值', YES_NO, 'word', (d) => {
      const [a, b] = [d.int(1, 15), d.int(1, 15)];
      const isIn = d.is();
      const [low, high] = [Math.abs(a - b), a + b];
      const f = isIn ? d.int(low, high) : low > 0 && d.is() ? d.int(0, low - 1) : high + d.int(1, 6);
      return { q: `大小为 ${qty(a, 'N')} 和 ${qty(b, 'N')} 的两个共点力，合力能是 ${qty(f, 'N')} 吗？`, a: yes(isIn), note: `$|F_1-F_2|\\le F\\le F_1+F_2$，即 $${low}\\le F\\le${high}$` };
    }, 16),
    calc('three-largest', '三力合力的最大值', 'N', (d) => {
      const all = [d.int(1, 15), d.int(1, 15), d.int(1, 15)];
      return [`三个共点力的大小为 ${all.map((f) => qty(f, 'N')).join('、')}，求合力的最大值`, all[0] + all[1] + all[2], '三力同向时最大'];
    }, 12),
    calc('three-smallest', '三力合力的最小值', 'N', (d) => {
      const all = [d.int(1, 15), d.int(1, 15), d.int(1, 15)];
      const most = Math.max(...all);
      return [`三个共点力的大小为 ${all.map((f) => qty(f, 'N')).join('、')}，求合力的最小值`, Math.max(0, 2 * most - all[0] - all[1] - all[2]), '最大的力不大于另两个力之和时，最小值为 $0$；否则为它减去另两个力'];
    }, 25),
  ]),
  group('equilibrium', '物体的平衡', [
    situations('count-forces', '受力的个数', '输入力的个数。', [
      ['书静止放在水平桌面上', ['2'], '重力、支持力'], ['小球沿光滑斜面下滑', ['2'], '重力、支持力'], ['木块沿粗糙斜面下滑', ['3'], '重力、支持力、摩擦力'], ['木块静止在斜面上', ['3'], '重力、支持力、静摩擦力'], ['用水平力把木块压在竖直墙上，木块静止', ['4'], '重力、压力、弹力、静摩擦力'],
      ['用斜向上的力拉木块，在粗糙水平面上加速运动', ['4'], '重力、支持力、拉力、摩擦力'], ['抛出的铅球在空中飞行，不计空气阻力', ['1'], '只受重力'], ['用细线悬挂的小球静止不动', ['2'], '重力、拉力'], ['木块在光滑水平面上做匀速直线运动', ['2'], '重力、支持力，没有“前进的力”'],
    ], 25),
    calc('steady-pull', '匀速运动时的拉力', 'N', (d) => {
      const [m, f] = [d.int(2, 20), d.int(5, 40)];
      return [`质量为 ${qty(m, 'kg')} 的木箱在水平拉力作用下匀速直线运动，摩擦力为 ${qty(f, 'N')}，求拉力`, f, '匀速直线运动是平衡状态，合力为零'];
    }, 12),
    facts('equilibrium-facts', '平衡的说法', [
      ['物体处于平衡状态时，合力为零', true, '这是平衡的条件'], ['竖直上抛的小球在最高点处于平衡状态', false, '仍受重力，合力不为零'], ['速度为零的物体一定处于平衡状态', false, '要看合力是否为零'], ['匀速直线运动的物体处于平衡状态', true, '加速度为零'],
      ['匀速圆周运动的物体处于平衡状态', false, '需要向心力，合力不为零'], ['桌子对书的支持力与书的重力是一对平衡力', true, '作用在同一物体上'], ['桌子对书的支持力与书对桌子的压力是一对平衡力', false, '它们是作用力与反作用力'],
    ]),
    calc('hanging-angle', '水平力拉住的悬挂小球', 'N', (d) => {
      const [{ angle, sin, cos }, k, isTension] = [d.pick(SLOPES), d.int(1, 8), d.is()];
      const weight = 10 * k * (cos === 0.8 ? 0.8 : 0.6);
      return [`用细线悬挂重 ${qty(weight, 'N')} 的小球，再用水平力拉它，静止时细线与竖直方向成 $${angle}^\\circ$（$\\sin${angle}^\\circ=${sin}$，$\\cos${angle}^\\circ=${cos}$），求${isTension ? '细线的拉力' : '水平力'}`, isTension ? weight / cos : (weight * sin) / cos, isTension ? '$T=\\frac{G}{\\cos\\theta}$' : '$F=G\\tan\\theta$'];
    }, 60),
  ]),
  group('inclines-balance', '斜面上的平衡', [
    calc('weight-along-slope', '重力沿斜面的分力', 'N', (d) => {
      const [{ angle, sin, hint }, m] = [d.pick(SMOOTH), d.int(1, 10)];
      return [`质量为 ${qty(m, 'kg')} 的物体放在${slopeOf(angle)}上${hint}，${G}，求重力沿斜面方向的分力`, 10 * m * sin, '$mg\\sin\\theta$'];
    }, 25),
    calc('slope-normal-force', '斜面的支持力', 'N', (d) => {
      const [{ angle, cos, hint }, m] = [d.pick(SLOPES), d.int(1, 10)];
      return [`质量为 ${qty(m, 'kg')} 的物体放在${slopeOf(angle)}上${hint}，${G}，求斜面对物体的支持力`, 10 * m * cos, '$N=mg\\cos\\theta$'];
    }, 25),
    calc('slope-static-friction', '静止在斜面上的摩擦力', 'N', (d) => {
      const [{ angle, sin, hint }, m] = [d.pick(SMOOTH), d.int(1, 10)];
      return [`质量为 ${qty(m, 'kg')} 的物体静止在${slopeOf(angle)}上${hint}，${G}，求摩擦力的大小`, 10 * m * sin, '沿斜面方向平衡：$f=mg\\sin\\theta$'];
    }, 25),
    calc('slope-friction', '斜面上的滑动摩擦力', 'N', (d) => {
      const [{ angle, cos, hint }, m, mu] = [d.pick(SLOPES), d.int(1, 10), d.pick([0.1, 0.2, 0.25, 0.5])];
      return [`质量为 ${qty(m, 'kg')} 的物体沿${slopeOf(angle)}下滑${hint}，动摩擦因数为 $${mu}$，${G}，求滑动摩擦力`, 10 * m * cos * mu, '$f=\\mu mg\\cos\\theta$'];
    }, 40),
    calc('slope-steady-pull', '沿斜面匀速拉上去', 'N', (d) => {
      const [{ angle, sin, cos, hint }, m, mu] = [d.pick(SLOPES), d.int(1, 10), d.pick([0.25, 0.5])];
      return [`${slopeOf(angle)}${hint}与物体间的动摩擦因数为 $${mu}$，${G}。用平行于斜面的力拉质量为 ${qty(m, 'kg')} 的物体匀速向上运动，求拉力`, 10 * m * (sin + mu * cos), '$F=mg\\sin\\theta+\\mu mg\\cos\\theta$'];
    }, 75),
    calc('slope-largest-mass', '绳子能拉动的最大质量', 'kg', (d) => {
      const [{ angle, sin, cos, hint }, m, mu] = [d.pick(SLOPES), d.int(1, 20), d.pick([0.25, 0.5])];
      return [`${slopeOf(angle)}${hint}与物体间的动摩擦因数为 $${mu}$，${G}。用平行于斜面的绳子拉物体匀速向上运动，绳子能承受的最大拉力为 ${qty(10 * m * (sin + mu * cos), 'N')}，求能拉动的最大质量`, m, '$m=\\frac{F}{g(\\sin\\theta+\\mu\\cos\\theta)}$'];
    }, 90),
    calc('slope-steady-factor', '匀速下滑时的动摩擦因数', '', (d) => {
      const [angle, a, hint] = d.pick<[number, string, string]>([[30, '\\frac{\\sqrt{3}}{3}', ''], [45, '1', ''], [37, '0.75', '（$\\tan37^\\circ=0.75$）']]);
      return [`质量为 ${qty(d.int(1, 9), 'kg')} 的物体恰好沿${slopeOf(angle)}匀速下滑${hint}，求动摩擦因数`, a, '$mg\\sin\\theta=\\mu mg\\cos\\theta$，所以 $\\mu=\\tan\\theta$', angle === 37 ? [0.6, 0.8, 0.5] : [0.5, '\\frac{\\sqrt{3}}{2}', '\\frac{\\sqrt{3}}{3}', '\\sqrt{3}', '\\frac{\\sqrt{2}}{2}']];
    }, 30),
  ]),
]);

const NO_FRICTION = '光滑水平面上';

export const newton = group('newton-laws', '牛顿运动定律', [
  group('second-law', '牛顿第二定律', [
    calc('acceleration-from-force', '由力求加速度', 'm/s²', (d) => {
      const [m, a] = [d.int(1, 20), d.pick([0.5, 1, 1.5, 2, 3, 4, 5, 6])];
      return [`质量为 ${qty(m, 'kg')} 的物体在${NO_FRICTION}受到 ${qty(m * a, 'N')} 的水平拉力，求加速度`, a, '$a=\\frac{F}{m}$'];
    }, 12),
    calc('mass-from-force', '由力求质量', 'kg', (d) => {
      const [m, a] = [d.int(1, 20), d.int(1, 8)];
      return [`在${NO_FRICTION}用 ${qty(m * a, 'N')} 的水平力推物体，加速度为 ${qty(a, 'm/s²')}，求质量`, m, '$m=\\frac{F}{a}$'];
    }, 12),
    calc('force-from-speed', '由速度变化求力', 'N', (d) => {
      const [m, a, t] = [d.int(1, 12), d.int(1, 5), d.int(2, 6)];
      return [`质量为 ${qty(m, 'kg')} 的物体在${NO_FRICTION}受水平恒力作用，${qty(t, 's')} 内速度增加了 ${qty(a * t, 'm/s')}，求这个力`, m * a, '① $a=\\frac{\\Delta v}{t}$；② $F=ma$'];
    }, 30),
    calc('force-from-distance', '由位移求力', 'N', (d) => {
      const [m, a, t] = [d.int(1, 12), d.pick([1, 2, 4, 6, 8]), d.int(1, 5)];
      return [`质量为 ${qty(m, 'kg')} 的物体静止在${NO_FRICTION}，在水平恒力作用下 ${qty(t, 's')} 内移动了 ${qty((a * t * t) / 2, 'm')}，求这个力`, m * a, '① $a=\\frac{2x}{t^2}$；② $F=ma$'];
    }, 45),
    calc('largest-acceleration', '两力作用的最大加速度', 'm/s²', (d) => {
      const [m, a, b] = [d.pick([1, 2, 4, 5]), d.int(1, 20), d.int(1, 20)];
      return [`质量为 ${qty(m, 'kg')} 的物体在${NO_FRICTION}受到 ${qty(a, 'N')} 和 ${qty(b, 'N')} 的两个水平力，方向任意，求加速度的最大值`, (a + b) / m, '两力同向时最大'];
    }, 20),
    calc('smallest-acceleration', '两力作用的最小加速度', 'm/s²', (d) => {
      const [m, a, b] = [d.pick([1, 2, 4, 5]), d.int(1, 20), d.int(1, 20)];
      return [`质量为 ${qty(m, 'kg')} 的物体在${NO_FRICTION}受到 ${qty(a, 'N')} 和 ${qty(b, 'N')} 的两个水平力，方向任意，求加速度的最小值`, Math.abs(a - b) / m, '两力反向时最小'];
    }, 20),
    quiz('acceleration-possible', '加速度能否为某值', YES_NO, 'word', (d) => {
      const [m, a, b, isIn] = [d.pick([1, 2]), d.int(2, 15), d.int(2, 15), d.is()];
      const [low, high] = [Math.abs(a - b), a + b];
      const f = isIn ? d.int(low, high) : low && d.is() ? d.int(0, low - 1) : high + d.int(1, 6);
      return { q: `质量为 ${qty(m, 'kg')} 的物体在${NO_FRICTION}受到 ${qty(a, 'N')} 和 ${qty(b, 'N')} 的两个水平力，方向任意。加速度的大小能是 ${qty(f / m, 'm/s²')} 吗？`, a: yes(isIn), note: `合力在 $${low}\\,\\mathrm{N}$ 与 $${high}\\,\\mathrm{N}$ 之间，再除以质量` };
    }, 30),
    facts('second-law-facts', '牛顿定律的说法', [
      ['加速度的方向总与合力的方向相同', true, '$F=ma$'], ['速度的方向总与合力的方向相同', false, '例如减速运动'], ['合力为零时，速度一定为零', false, '可以做匀速直线运动'], ['合力变小时，速度一定变小', false, '合力与速度同向时，速度仍增大'],
      ['力与加速度同时产生、同时消失', true, '加速度与力有瞬时关系'], ['物体的质量与合力成正比', false, '质量由物体本身决定'], ['不受力的物体可以做匀速直线运动', true, '牛顿第一定律'],
    ]),
  ]),
  group('friction-motion', '有摩擦的运动', [
    calc('friction-acceleration', '有摩擦时的加速度', 'm/s²', (d) => {
      const [m, mu, a] = [d.int(1, 10), d.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5]), d.pick([0.5, 1, 2, 3, 4])];
      return [`质量为 ${qty(m, 'kg')} 的物体放在水平地面上，动摩擦因数为 $${mu}$，${G}，在 ${qty(m * a + 10 * m * mu, 'N')} 的水平拉力作用下开始运动，求加速度`, a, '$a=\\frac{F-\\mu mg}{m}$'];
    }, 45),
    calc('friction-pull', '有摩擦时的拉力', 'N', (d) => {
      const [m, mu, a] = [d.int(1, 10), d.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5]), d.pick([0.5, 1, 2, 3, 4])];
      return [`质量为 ${qty(m, 'kg')} 的物体放在水平地面上，动摩擦因数为 $${mu}$，${G}，要使加速度为 ${qty(a, 'm/s²')}，求水平拉力`, m * a + 10 * m * mu, '$F=ma+\\mu mg$'];
    }, 45),
    calc('friction-slowdown', '只受摩擦力时的加速度', 'm/s²', (d) => {
      const mu = d.int(1, 9) / 10;
      return [`物体以 ${qty(d.int(2, 20), 'm/s')} 的初速度在水平地面上滑行，动摩擦因数为 $${mu}$，${G}，求加速度的大小`, 10 * mu, '$a=\\mu g$，与质量无关'];
    }, 16),
    calc('friction-stop-distance', '滑行到停下的距离', 'm', (d) => {
      const [mu, t] = [d.pick([0.1, 0.2, 0.4, 0.5]), d.int(1, 5)];
      return [`物体以 ${qty(10 * mu * t, 'm/s')} 的初速度在水平地面上滑行，动摩擦因数为 $${mu}$，${G}，求滑行的距离`, 5 * mu * t * t, '① $a=\\mu g$；② $x=\\frac{v_0^2}{2a}$'];
    }, 50),
  ]),
  group('incline-motion', '斜面上的运动', [
    calc('incline-acceleration', '光滑斜面的加速度', 'm/s²', (d) => {
      const { angle, sin, hint } = d.pick(SMOOTH);
      const m = d.int(1, 9);
      return [`质量为 ${qty(m, 'kg')} 的物体沿${slopeOf(angle)}下滑${hint}，斜面光滑，${G}，求加速度`, 10 * sin, '$a=g\\sin\\theta$，与质量无关'];
    }, 16),
    calc('incline-speed', '光滑斜面的末速度', 'm/s', (d) => {
      const [{ angle, sin, hint }, t] = [d.pick(SMOOTH), d.int(1, 8)];
      return [`物体从光滑的${slopeOf(angle)}上由静止下滑${hint}，${G}，求 ${qty(t, 's')} 末的速度`, 10 * sin * t, '① $a=g\\sin\\theta$；② $v=at$'];
    }, 30),
    calc('incline-distance', '光滑斜面的位移', 'm', (d) => {
      const [{ angle, sin, hint }, t] = [d.pick(SMOOTH), d.int(1, 6)];
      return [`物体从光滑的${slopeOf(angle)}上由静止下滑${hint}，${G}，求 ${qty(t, 's')} 内的位移`, 5 * sin * t * t, '① $a=g\\sin\\theta$；② $x=\\frac{1}{2}at^2$'];
    }, 40),
    calc('incline-time', '光滑斜面的时间', 's', (d) => {
      const [{ angle, sin, hint }, t] = [d.pick(SMOOTH), d.int(1, 6)];
      return [`物体从光滑的${slopeOf(angle)}上由静止下滑${hint}，${G}，求滑过 ${qty(5 * sin * t * t, 'm')} 的时间`, t, '① $a=g\\sin\\theta$；② $t=\\sqrt{\\frac{2x}{a}}$'];
    }, 45),
    calc('rough-incline', '粗糙斜面下滑的加速度', 'm/s²', (d) => {
      const [{ angle, sin, cos, hint }, mu] = [d.pick(SLOPES), d.pick([0.1, 0.2, 0.25, 0.5])];
      return [`物体沿${slopeOf(angle)}下滑${hint}，动摩擦因数为 $${mu}$，${G}，求加速度`, 10 * (sin - mu * cos), '$a=g(\\sin\\theta-\\mu\\cos\\theta)$'];
    }, 45),
    calc('rough-incline-up', '粗糙斜面上滑的加速度', 'm/s²', (d) => {
      const [{ angle, sin, cos, hint }, mu] = [d.pick(SLOPES), d.pick([0.1, 0.2, 0.25, 0.5])];
      return [`物体以一定的初速度沿${slopeOf(angle)}向上滑行${hint}，动摩擦因数为 $${mu}$，${G}，求加速度的大小`, 10 * (sin + mu * cos), '上滑时摩擦力沿斜面向下：$a=g(\\sin\\theta+\\mu\\cos\\theta)$'];
    }, 45),
  ]),
  group('elevators', '超重与失重', [
    calc('elevator-heavy', '加速度向上时的压力', 'N', (d) => {
      const [m, a, how] = [d.int(4, 8) * 10, d.pick([0.5, 1, 2, 3, 4, 5]), d.pick(['加速上升', '减速下降'])];
      return [`质量为 ${qty(m, 'kg')} 的人站在电梯里，电梯以大小为 ${qty(a, 'm/s²')} 的加速度${how}，${G}，求人对地板的压力`, m * (10 + a), '加速度向上：$N=m(g+a)$'];
    }, 25),
    calc('elevator-light', '加速度向下时的压力', 'N', (d) => {
      const [m, a, how] = [d.int(4, 8) * 10, d.pick([0.5, 1, 2, 3, 4, 5, 10]), d.pick(['加速下降', '减速上升'])];
      return [`质量为 ${qty(m, 'kg')} 的人站在电梯里，电梯以大小为 ${qty(a, 'm/s²')} 的加速度${how}，${G}，求人对地板的压力`, m * (10 - a), '加速度向下：$N=m(g-a)$'];
    }, 25),
    situations('heavy-or-light', '判断超重或失重', '输入“超重”“失重”或“都不是”（也可输入 h / l / n）。', [
      ['电梯加速上升', ['超重', 'h'], '加速度向上'], ['电梯减速下降', ['超重', 'h'], '加速度向上'], ['电梯加速下降', ['失重', 'l'], '加速度向下'], ['电梯减速上升', ['失重', 'l'], '加速度向下'], ['电梯匀速上升', ['都不是', 'n'], '加速度为零'], ['电梯匀速下降', ['都不是', 'n'], '加速度为零'],
      ['绕地球运行的飞船里的航天员', ['失重', '完全失重', 'l'], '重力全部提供向心力'], ['竖直上抛的物体在上升过程中', ['失重', '完全失重', 'l'], '加速度为 $g$，向下'], ['蹦床运动员在最低点', ['超重', 'h'], '加速度向上'],
    ], 12),
    calc('elevator-from-reading', '由示数求加速度', 'm/s²', (d) => {
      const [m, a, isUp] = [d.int(4, 7) * 10, d.int(1, 5), d.is()];
      return [`质量为 ${qty(m, 'kg')} 的人站在电梯里的体重计上，示数相当于 ${qty(m * (10 + (isUp ? a : -a)), 'N')}，${G}，求电梯加速度的大小`, a, '$a=\\frac{|N-mg|}{m}$'];
    }, 30),
    facts('elevator-facts', '超重与失重的说法', [
      ['超重时，物体受到的重力变大', false, '重力不变，变的是压力或拉力'], ['失重时，物体受到的重力不变', true, '$G=mg$ 不变'], ['完全失重时，物体不受重力', false, '重力仍在，只是对支持物没有压力'], ['电梯向上运动时，人一定超重', false, '要看加速度的方向'],
      ['超重或失重由加速度的方向决定', true, '向上超重，向下失重'], ['自由下落的物体处于完全失重状态', true, '加速度等于 $g$'],
    ]),
  ]),
  group('connected-bodies', '连接体与瞬时问题', [
    calc('pair-acceleration', '两物体一起加速', 'm/s²', (d) => {
      const [m, n, a] = [d.int(1, 6), d.int(1, 6), d.int(1, 6)];
      return [`质量为 ${qty(m, 'kg')} 和 ${qty(n, 'kg')} 的两个物体用细线相连，放在${NO_FRICTION}，用 ${qty((m + n) * a, 'N')} 的水平力拉着一起运动，求加速度`, a, '整体：$a=\\frac{F}{m_1+m_2}$'];
    }, 25),
    calc('pair-tension', '两物体之间的拉力', 'N', (d) => {
      const [m, n, a] = [d.int(1, 6), d.int(1, 6), d.int(1, 6)];
      return [`物体 $A$ 和 $B$ 用细线相连，放在${NO_FRICTION}，质量分别为 ${qty(m, 'kg')} 和 ${qty(n, 'kg')}。用 ${qty((m + n) * a, 'N')} 的水平力拉 $A$，求细线的拉力`, n * a, '① 整体求加速度；② 隔离 $B$：$T=m_Ba$'];
    }, 60),
    scale('cut-thread', '剪断细线的瞬间', (d) => {
      const [m, n, isA] = [d.int(1, 5), d.int(1, 5), d.is(0.75)];
      const mass = (k: number) => `$${k === 1 ? '' : k}m$`;
      return [`小球 $A$ 用细线挂在天花板上，小球 $B$ 用轻弹簧挂在 $A$ 下面，质量分别为 ${mass(m)} 和 ${mass(n)}。剪断细线的瞬间，$${isA ? 'A' : 'B'}$ 的加速度是 $g$ 的多少倍？`, isA ? fr(m + n, m) : 0, '弹簧的弹力来不及改变：$B$ 仍平衡，$A$ 受重力和弹力 $(m_A+m_B)g$'];
    }, 60),
    scale('cut-spring', '剪断弹簧的瞬间', (d) => {
      const [m, n, isA] = [d.int(1, 5), d.int(1, 5), d.is()];
      const mass = (k: number) => `$${k === 1 ? '' : k}m$`;
      return [`小球 $A$ 用细线挂在天花板上，小球 $B$ 用轻弹簧挂在 $A$ 下面，质量分别为 ${mass(m)} 和 ${mass(n)}。剪断弹簧的瞬间，$${isA ? 'A' : 'B'}$ 的加速度是 $g$ 的多少倍？`, isA ? 0 : 1, '细线的拉力可以突变，$A$ 仍静止；$B$ 只受重力'];
    }, 40),
    facts('falling-on-spring', '落到弹簧上的小球', [
      ['小球刚接触弹簧时，速度开始减小', false, '重力仍大于弹力，速度继续增大'], ['弹力等于重力时，小球的速度最大', true, '此时加速度为零'], ['弹簧压缩到最短时，小球的加速度为零', false, '弹力大于重力，加速度向上'], ['弹簧压缩到最短时，小球的速度为零', true, '之后被弹起'],
      ['从接触弹簧到最低点，小球的速度先增大后减小', true, '加速度先向下，后向上'], ['从接触弹簧到最低点，小球的加速度一直减小', false, '先减小到零，再反向增大'], ['在最低点，小球受到的弹力大于重力', true, '加速度竖直向上'],
    ]),
    ratio('push-speed-ratio', '互推后的速度之比', (d) => {
      const [m, n] = d.several(2, 1, 7);
      const [a, b] = d.shuffled([m, n]);
      return [`光滑冰面上静止的两人，质量之比为 $${simple(a, b)}$，互相推开后，速度大小之比 $v_1:v_2$ 是多少？`, simple(b, a), '动量大小相等，速度与质量成反比'];
    }, 16),
    ratio('push-acceleration-ratio', '互推时的加速度之比', (d) => {
      const [m, n] = d.several(2, 1, 7);
      const [a, b] = d.shuffled([m, n]);
      return [`两辆小车中间压缩一根轻弹簧，质量之比为 $${simple(a, b)}$，由静止释放，加速度大小之比 $a_1:a_2$ 是多少？`, simple(b, a), '相互作用力大小相等，加速度与质量成反比'];
    }, 16),
    ratio('push-energy-ratio', '互推后的动能之比', (d) => {
      const [m, n] = d.several(2, 1, 7);
      const [a, b] = d.shuffled([m, n]);
      return [`光滑冰面上静止的两人，质量之比为 $${simple(a, b)}$，互相推开后，动能之比 $E_1:E_2$ 是多少？`, simple(b, a), '$E_k=\\frac{p^2}{2m}$，动量大小相等'];
    }, 30),
  ]),
]);
