import { facts, group, quiz } from '../quiz';
import { fr } from '../tools';
import { calc, CHANGE, qty, scale, situations, WORDS } from './tools';

const VIBRATING = ['弹簧振子', '单摆', '做简谐运动的物体'];
const WAVES: [name: string, speeds: number[]][] = [['声波在空气中', [340]], ['声波在水中', [1500]], ['水波', [2, 4, 5, 10]], ['绳波', [2, 4, 8, 10]], ['某机械波', [20, 40, 100, 200]]];
/** Media with exact refraction at these two angles, from air. */
const REFRACTIONS: [incidence: number, refraction: number, index: string, hint: string][] = [
  [45, 30, '\\sqrt{2}', ''], [60, 30, '\\sqrt{3}', ''], [60, 45, '\\frac{\\sqrt{6}}{2}', ''], [53, 37, '\\frac{4}{3}', '（$\\sin53^\\circ=0.8$，$\\sin37^\\circ=0.6$）'], [37, 30, '\\frac{6}{5}', '（$\\sin37^\\circ=0.6$）'], [53, 30, '\\frac{8}{5}', '（$\\sin53^\\circ=0.8$）'],
];
const MEDIA = ['某种透明介质', '玻璃', '某种液体'];
const CRITICAL: [index: string, angle: number][] = [['\\sqrt{2}', 45], ['2', 30], ['\\frac{2\\sqrt{3}}{3}', 60]];

export const waves = group('waves', '振动与波', [
  group('oscillation', '振动', [
    calc('period-from-count', '由次数求周期', 's', (d) => {
      const [n, t] = [d.int(1, 10) * 10, d.pick([0.2, 0.4, 0.5, 1, 2, 4])];
      return [`${d.pick(VIBRATING)}在 ${qty(n * t, 's')} 内完成了 $${n}$ 次全振动，求周期`, t, '$T=\\frac{t}{n}$'];
    }, 16),
    calc('frequency-from-count', '由次数求频率', 'Hz', (d) => {
      const [n, f] = [d.int(1, 10) * 10, d.pick([0.5, 1, 2, 2.5, 4, 5, 10])];
      return [`${d.pick(VIBRATING)}在 ${qty(n / f, 's')} 内完成了 $${n}$ 次全振动，求频率`, f, '$f=\\frac{n}{t}$'];
    }, 16),
    calc('frequency-from-period', '周期化为频率', 'Hz', (d) => {
      const t = d.pick([0.01, 0.02, 0.1, 0.2, 0.25, 0.4, 0.5, 2, 4, 5]);
      return [`${d.pick(VIBRATING)}完成一次全振动的时间为 ${qty(t, 's')}，求频率`, 1 / t, '$f=\\frac{1}{T}$'];
    }, 12),
    calc('period-from-frequency', '频率化为周期', 's', (d) => {
      const f = d.pick([0.1, 0.2, 0.25, 0.5, 2, 4, 5, 10, 20, 50]);
      return [`${d.pick(VIBRATING)}的振动频率为 ${qty(f, 'Hz')}，求周期`, 1 / f, '$T=\\frac{1}{f}$'];
    }, 12),
    calc('amplitude-from-ends', '求振幅', 'cm', (d) => {
      const a = d.int(1, 12);
      return [`弹簧振子在 $A$、$B$ 两点间做简谐运动，$A$、$B$ 相距 ${qty(2 * a, 'cm')}，求振幅`, a, '振幅是平衡位置到最大位移处的距离，为 $AB$ 的一半'];
    }, 12),
    calc('path-of-oscillation', '全振动通过的路程', 'cm', (d) => {
      const [a, n] = [d.int(1, 10), d.pick([0.5, 1, 1.5, 2, 3, 5])];
      return [`弹簧振子的振幅为 ${qty(a, 'cm')}，从平衡位置开始，求 $${n}$ 次全振动通过的路程`, 4 * a * n, '一次全振动的路程为 $4A$'];
    }, 20),
    calc('path-in-time', '一段时间的路程', 'cm', (d) => {
      const [a, t, n] = [d.int(1, 10), d.pick([0.4, 0.8, 2, 4]), d.int(1, 12)];
      return [`弹簧振子的振幅为 ${qty(a, 'cm')}，周期为 ${qty(t, 's')}，从平衡位置开始，求 ${qty((n * t) / 4, 's')} 内通过的路程`, a * n, '从平衡位置或最大位移处开始，每 $\\frac{T}{4}$ 的路程为 $A$'];
    }, 40),
    quiz('at-key-places', '平衡位置与最大位移处', '输入“最大”或“零”（也可输入 m / 0）。', 'word', (d) => {
      const [isMiddle, name] = [d.is(), d.pick(['速度', '加速度', '回复力', '动能', '弹性势能'])];
      const isMost = isMiddle === (name === '速度' || name === '动能');
      return { q: `水平弹簧振子${isMiddle ? '经过平衡位置' : '到达最大位移处'}时，${name}为${name === '速度' || name === '加速度' ? '（大小）' : ''}`, a: isMost ? ['最大', 'm'] : ['零', '0', '为零'], note: isMiddle ? '平衡位置：位移为零，速度最大' : '最大位移处：速度为零，回复力最大' };
    }, 12),
    quiz('between-key-places', '振动过程中的变化', CHANGE, 'word', (d) => {
      const [isInward, name] = [d.is(), d.pick(['速度', '加速度', '回复力', '动能', '弹性势能', '机械能', '位移'])];
      const grows = isInward === (name === '速度' || name === '动能');
      return { q: `水平弹簧振子从${isInward ? '最大位移处向平衡位置' : '平衡位置向最大位移处'}运动，${name}的大小怎样变化？`, a: name === '机械能' ? WORDS.same : grows ? WORDS.more : WORDS.less, note: name === '机械能' ? '只有弹力做功，机械能守恒' : '离平衡位置越远，回复力和加速度越大，速度越小' };
    }, 14),
    facts('oscillation-facts', '简谐运动的说法', [
      ['振子相邻两次经过同一位置，加速度相同', true, '位移相同，回复力就相同'], ['振子相邻两次经过同一位置（不是最大位移处），速度相同', false, '大小相等，方向相反'], ['振子相邻两次经过同一位置，动能相同', true, '速度的大小相等'], ['简谐运动的周期与振幅有关', false, '周期由振动系统决定'], ['回复力总是指向平衡位置', true, '$F=-kx$'], ['简谐运动是匀变速运动', false, '加速度随位移变化'],
      ['一次全振动的位移为零', true, '回到原来的位置'],
    ]),
  ]),
  group('wave-motion', '机械波', [
    calc('wave-speed-frequency', '由频率求波速', 'm/s', (d) => {
      const [wave, f] = [d.pick([0.25, 0.5, 1, 2, 4, 5]), d.pick([2, 4, 5, 10, 20, 40])];
      return [`一列机械波的波长为 ${qty(wave, 'm')}，频率为 ${qty(f, 'Hz')}，求波速`, wave * f, '$v=\\lambda f$'];
    }, 14),
    calc('wave-speed-period', '由周期求波速', 'm/s', (d) => {
      const [wave, t] = [d.pick([0.4, 1, 2, 4, 6, 8]), d.pick([0.1, 0.2, 0.4, 0.5, 2])];
      return [`一列机械波的波长为 ${qty(wave, 'm')}，周期为 ${qty(t, 's')}，求波速`, wave / t, '$v=\\frac{\\lambda}{T}$'];
    }, 16),
    calc('wavelength', '求波长', 'm', (d) => {
      const [[name, speeds], n] = [d.pick(WAVES), d.pick([0.25, 0.5, 1, 2, 4, 5])];
      const v = d.pick(speeds);
      return [`${name}传播的速度为 ${qty(v, 'm/s')}，频率为 ${qty(v / n, 'Hz')}，求波长`, n, '$\\lambda=\\frac{v}{f}$'];
    }, 20),
    calc('wave-frequency', '求频率', 'Hz', (d) => {
      const [[name, speeds], n] = [d.pick(WAVES), d.pick([0.25, 0.5, 1, 2, 4, 5])];
      const v = d.pick(speeds);
      return [`${name}传播的速度为 ${qty(v, 'm/s')}，波长为 ${qty(n, 'm')}，求频率`, v / n, '$f=\\frac{v}{\\lambda}$'];
    }, 20),
    calc('wave-crests', '由波峰的间隔求波长', 'm', (d) => {
      const [n, wave] = [d.int(3, 8), d.pick([0.5, 1, 1.5, 2, 3, 4])];
      return [`第 1 个波峰与第 $${n}$ 个波峰相距 ${qty((n - 1) * wave, 'm')}，求波长`, wave, '$n$ 个波峰之间有 $n-1$ 个波长'];
    }, 20),
    calc('wave-quarter', '相邻波峰与平衡位置', 'm', (d) => {
      const wave = d.pick([2, 4, 6, 8, 10, 12]);
      const [name, part] = d.pick<[string, number]>([['波峰与波谷', 2], ['波峰与平衡位置', 4]]);
      return [`一列横波的波长为 ${qty(wave, 'm')}，求相邻的${name}沿传播方向的距离`, wave / part, part === 2 ? '半个波长' : '四分之一个波长'];
    }, 16),
    situations('new-medium', '波进入另一种介质', CHANGE, [
      ['声波由空气进入水中，频率怎样变化？', WORDS.same, '频率由波源决定'], ['声波由空气进入水中，波速怎样变化？', WORDS.more, '声音在水中传播得更快'], ['声波由空气进入水中，波长怎样变化？', WORDS.more, '$\\lambda=\\frac{v}{f}$'], ['光由空气进入玻璃，频率怎样变化？', WORDS.same, '频率由光源决定'], ['光由空气进入玻璃，波速怎样变化？', WORDS.less, '$v=\\frac{c}{n}$'], ['光由空气进入玻璃，波长怎样变化？', WORDS.less, '$\\lambda=\\frac{v}{f}$'],
    ], 14),
    facts('wave-facts', '波的说法', [
      ['波传播时，介质中的质点随波迁移', false, '质点只在平衡位置附近振动'], ['波传播的是振动的形式和能量', true, '质点本身不迁移'], ['横波中，质点的振动方向与传播方向垂直', true, '例如绳波'], ['空气中的声波是纵波', true, '振动方向与传播方向平行'], ['波速由波源的频率决定', false, '机械波的波速由介质决定'], ['机械波可以在真空中传播', false, '需要介质'], ['波每经过一个周期向前传播一个波长', true, '$\\lambda=vT$'],
    ]),
  ]),
]);

export const optics = group('optics', '光学', [
  group('reflection', '光的反射', [
    calc('incidence-from-mirror', '由光与镜面的夹角求入射角', '°', (d) => {
      const angle = d.int(2, 16) * 5;
      return [`一束光与平面镜的夹角为 $${angle}^\\circ$，射到镜面上，求${d.pick(['入射角', '反射角'])}`, 90 - angle, '入射角是光线与法线的夹角'];
    }, 12),
    calc('incidence-from-between', '由两光线的夹角求入射角', '°', (d) => {
      const angle = d.int(2, 16) * 5;
      return [`反射光线与入射光线的夹角为 $${2 * angle}^\\circ$，求入射角`, angle, '夹角为入射角的 2 倍'];
    }, 12),
    calc('between-from-incidence', '由入射角求两光线的夹角', '°', (d) => {
      const angle = d.int(2, 16) * 5;
      return [`光以 $${angle}^\\circ$ 的入射角射到平面镜上，求反射光线与入射光线的夹角`, 2 * angle, '入射角与反射角相等，夹角为 $2\\theta$'];
    }, 12),
    calc('mirror-turned', '转动平面镜', '°', (d) => {
      const [angle, turn, isMore] = [d.int(4, 9) * 5, d.int(1, 3) * 5, d.is()];
      return [`光以 $${angle}^\\circ$ 的入射角射到平面镜上。入射光不动，把平面镜转过 $${turn}^\\circ$，使入射角${isMore ? '增大' : '减小'}，求反射光线与入射光线的夹角`, 2 * (angle + (isMore ? turn : -turn)), `① 入射角变为 $${angle + (isMore ? turn : -turn)}^\\circ$；② 夹角为它的 2 倍`];
    }, 30),
  ]),
  group('refraction', '光的折射', [
    calc('index-from-angles', '由两个角求折射率', '', (d) => {
      const [i, r, n, hint] = d.pick(REFRACTIONS);
      return [`光从空气射入${d.pick(MEDIA)}，入射角为 $${i}^\\circ$，折射角为 $${r}^\\circ$${hint}，求折射率`, n, '$n=\\frac{\\sin i}{\\sin r}$'];
    }, 30),
    calc('index-from-surface', '由光与界面的夹角求折射率', '', (d) => {
      const [i, r, n, hint] = d.pick(REFRACTIONS);
      return [`光从空气射入${d.pick(MEDIA)}，光线与界面的夹角为 $${90 - i}^\\circ$，折射角为 $${r}^\\circ$${hint}，求折射率`, n, `① 入射角为 $90^\\circ-${90 - i}^\\circ=${i}^\\circ$；② $n=\\frac{\\sin i}{\\sin r}$`];
    }, 45),
    calc('index-from-between', '由入射与反射光线的夹角求折射率', '', (d) => {
      const [i, r, n, hint] = d.pick(REFRACTIONS);
      return [`光从空气射到${d.pick(MEDIA)}表面，入射光线与反射光线的夹角为 $${2 * i}^\\circ$，折射角为 $${r}^\\circ$${hint}，求折射率`, n, `① 入射角为夹角的一半，$${i}^\\circ$；② $n=\\frac{\\sin i}{\\sin r}$`];
    }, 45),
    calc('index-right-angle', '反射光线与折射光线垂直', '', (d) => {
      const [i, n, hint] = d.pick<[number, string, string]>([[60, '\\sqrt{3}', ''], [53, '\\frac{4}{3}', '（$\\sin53^\\circ=0.8$，$\\cos53^\\circ=0.6$）']]);
      return [`光从空气射到${d.pick([...MEDIA, '水', '某种晶体'])}表面，入射角为 $${i}^\\circ$，反射光线恰好与折射光线垂直${hint}，求折射率`, n, '① 折射角为 $90^\\circ-i$；② $n=\\frac{\\sin i}{\\cos i}=\\tan i$'];
    }, 45),
    calc('refraction-angle', '求折射角', '°', (d) => {
      const [i, r, n] = d.pick(REFRACTIONS.filter(([, , , hint]) => !hint));
      const isOut = d.is();
      return [`光从${isOut ? '介质射向空气' : '空气射入介质'}，介质的折射率为 $${n}$，入射角为 $${isOut ? r : i}^\\circ$，求折射角`, isOut ? i : r, isOut ? '从介质射出：$\\sin r=n\\sin i$' : '$\\sin r=\\frac{\\sin i}{n}$'];
    }, 40),
    calc('light-speed-medium', '光在介质中的速度', 'm/s', (d) => {
      const [n, v] = d.pick<[string, number]>([['1.5', 2e8], ['2', 1.5e8], ['1.2', 2.5e8], ['1.25', 2.4e8], ['2.5', 1.2e8], ['1.6', 1.875e8], ['\\frac{4}{3}', 2.25e8]]);
      return [`介质的折射率为 $${n}$，真空中的光速为 $3\\times10^8\\,\\mathrm{m/s}$，求光在介质中的速度`, v, '$v=\\frac{c}{n}$'];
    }, 30),
    calc('index-from-speed', '由光速求折射率', '', (d) => {
      const [n, v] = d.pick<[number, number]>([[1.5, 2e8], [2, 1.5e8], [1.2, 2.5e8], [1.25, 2.4e8], [2.5, 1.2e8], [1.6, 1.875e8], [4 / 3, 2.25e8]]);
      return [`光在介质中的速度为 ${qty(v, 'm/s')}，真空中的光速为 $3\\times10^8\\,\\mathrm{m/s}$，求折射率`, n, '$n=\\frac{c}{v}$'];
    }, 30),
  ]),
  group('total-reflection', '全反射', [
    calc('critical-angle', '求临界角', '°', (d) => {
      const [n, angle] = d.pick(CRITICAL);
      return [`光从${d.pick(MEDIA)}射向空气，折射率为 $${n}$，求全反射的临界角`, angle, '$\\sin C=\\frac{1}{n}$'];
    }, 20),
    calc('index-from-critical', '由临界角求折射率', '', (d) => {
      const [n, angle] = d.pick(CRITICAL);
      return [`${d.pick(MEDIA)}对空气的临界角为 $${angle}^\\circ$，求折射率`, n, '$n=\\frac{1}{\\sin C}$'];
    }, 20),
    quiz('is-total-reflection', '会不会发生全反射', '输入“会”或“不会”（也可输入 y / n）。', 'word', (d) => {
      const [[n, critical], angle, isOut] = [d.pick(CRITICAL), d.pick([20, 25, 35, 40, 50, 55, 65, 70]), d.is(0.7)];
      const isTotal = isOut && angle >= critical;
      return { q: `玻璃的折射率为 $${n}$，光从${isOut ? '玻璃射向空气' : '空气射向玻璃'}，入射角为 $${angle}^\\circ$`, a: isTotal ? ['会', 'y', 'yes'] : ['不会', 'n', 'no'], note: isOut ? `临界角为 $${critical}^\\circ$` : '从光疏介质射向光密介质，不会发生全反射' };
    }, 30),
    facts('total-reflection-facts', '全反射的说法', [
      ['光从光密介质射向光疏介质时，才可能发生全反射', true, '这是条件之一'], ['入射角大于或等于临界角时，才可能发生全反射', true, '这是另一个条件'], ['光从空气射入水中，入射角足够大时会发生全反射', false, '空气是光疏介质'], ['发生全反射时没有折射光', true, '光全部返回原介质'], ['折射率越大，临界角越大', false, '$\\sin C=\\frac{1}{n}$，折射率越大，临界角越小'], ['光导纤维利用了全反射', true, '光在内芯与外套的界面上发生全反射'], ['发生全反射时，反射定律不再成立', false, '反射角仍等于入射角'],
    ]),
  ]),
]);

const GAS = '一定质量的理想气体';
const SEALED = ['一定质量的理想气体', '密闭容器中的气体', '注射器中封闭的气体'];

export const thermal = group('gases', '热学', [
  group('gas-laws', '气体实验定律', [
    calc('kelvin', '摄氏温度化为热力学温度', 'K', (d) => {
      const t = d.pick([-73, -23, 0, 7, 17, 27, 37, 57, 77, 87, 100, 127, 177, 227, 327]);
      return [`$${t}\\,^\\circ\\mathrm{C}$ 等于多少开尔文？`, t + 273, '$T=t+273$'];
    }, 12),
    calc('boyle-pressure', '等温变化求压强', 'Pa', (d) => {
      const [p, v, k] = [d.int(1, 6), d.int(1, 6), d.pick([2, 3, 4, 5])];
      const isGrowing = d.is();
      return [`${GAS}温度不变，压强为 ${qty((isGrowing ? p * k : p) * 1e5, 'Pa')} 时体积为 ${qty(isGrowing ? v : v * k, 'L')}，求体积变为 ${qty(isGrowing ? v * k : v, 'L')} 时的压强`, (isGrowing ? p : p * k) * 1e5, '$p_1V_1=p_2V_2$'];
    }, 30),
    calc('boyle-volume', '等温变化求体积', 'L', (d) => {
      const [p, v, k] = [d.int(1, 6), d.int(1, 6), d.pick([2, 3, 4, 5])];
      return [`${GAS}温度不变，压强由 ${qty(p * 1e5, 'Pa')} 变为 ${qty(p * k * 1e5, 'Pa')}，原来的体积为 ${qty(v * k, 'L')}，求后来的体积`, v, '$p_1V_1=p_2V_2$'];
    }, 30),
    calc('charles-pressure', '等容变化求压强', 'Pa', (d) => {
      const [a, b] = d.shuffled([200, 250, 300, 400, 500, 600]);
      const p = a / 100;
      return [`${GAS}体积不变，温度由 ${qty(a, 'K')} 变为 ${qty(b, 'K')}，原来的压强为 ${qty(p * 1e5, 'Pa')}，求后来的压强`, (p * 1e5 * b) / a, '$\\frac{p_1}{T_1}=\\frac{p_2}{T_2}$'];
    }, 30),
    scale('charles-celsius', '等容变化：先换成热力学温度', (d) => {
      const [a, b] = d.shuffled([200, 300, 400, 500, 600]);
      return [`${GAS}体积不变，温度由 $${a - 273}\\,^\\circ\\mathrm{C}$ 变为 $${b - 273}\\,^\\circ\\mathrm{C}$，压强变为原来的多少倍？`, fr(b, a), `① 化为 $${a}\\,\\mathrm{K}$ 与 $${b}\\,\\mathrm{K}$；② $p$ 与 $T$ 成正比`];
    }, 45),
    calc('gay-lussac', '等压变化求体积', 'L', (d) => {
      const [a, b] = d.shuffled([200, 250, 300, 400, 500, 600]);
      const v = a / d.pick([100, 50]);
      return [`${GAS}压强不变，温度由 ${qty(a, 'K')} 变为 ${qty(b, 'K')}，原来的体积为 ${qty(v, 'L')}，求后来的体积`, (v * b) / a, '$\\frac{V_1}{T_1}=\\frac{V_2}{T_2}$'];
    }, 30),
    scale('combined-gas', '体积与温度都改变', (d) => {
      const list = [fr(1, 3), fr(1, 2), fr(2), fr(3), fr(4)];
      const [v, t] = [d.pick(list), d.pick(list)];
      return [`${GAS}，体积变为原来的 $${v}$ 倍，热力学温度变为原来的 $${t}$ 倍，压强变为原来的多少倍？`, t.over(v), '$\\frac{pV}{T}$ 不变，$p\\propto\\frac{T}{V}$'];
    }, 30),
    scale('combined-gas-volume', '压强与温度都改变', (d) => {
      const list = [fr(1, 3), fr(1, 2), fr(2), fr(3), fr(4)];
      const [p, t] = [d.pick(list), d.pick(list)];
      return [`${GAS}，压强变为原来的 $${p}$ 倍，热力学温度变为原来的 $${t}$ 倍，体积变为原来的多少倍？`, t.over(p), '$\\frac{pV}{T}$ 不变，$V\\propto\\frac{T}{p}$'];
    }, 30),
  ]),
  group('gas-changes', '状态变化的判断', [
    quiz('gas-trend', '一个量不变时的变化', CHANGE, 'word', (d) => {
      const [fixed, cause, asked, isOpposite] = d.pick<[string, string, string, boolean]>([['温度', '体积', '压强', true], ['温度', '压强', '体积', true], ['体积', '温度', '压强', false], ['体积', '压强', '温度', false], ['压强', '温度', '体积', false], ['压强', '体积', '温度', false]]);
      const isUp = d.is();
      return { q: `${d.pick(SEALED)}，${fixed}不变，${cause}${isUp ? '增大' : '减小'}，${asked}怎样变化？`.replace('温度增大', '温度升高').replace('温度减小', '温度降低'), a: isUp !== isOpposite ? [...WORDS.more, '升高'] : [...WORDS.less, '降低'], note: '$\\frac{pV}{T}$ 不变' };
    }, 14),
    situations('internal-energy', '内能的变化', CHANGE, [
      ['理想气体等温膨胀，内能怎样变化？', WORDS.same, '理想气体的内能只由温度决定'], ['理想气体等温压缩，内能怎样变化？', WORDS.same, '理想气体的内能只由温度决定'], ['理想气体等容升温，内能怎样变化？', WORDS.more, '温度升高'], ['理想气体等容降压，内能怎样变化？', WORDS.less, '压强减小时温度降低'], ['理想气体等压膨胀，内能怎样变化？', WORDS.more, '$V\\propto T$，温度升高'], ['理想气体等压压缩，内能怎样变化？', WORDS.less, '$V\\propto T$，温度降低'], ['理想气体绝热压缩，内能怎样变化？', WORDS.more, '外界对气体做功，没有热传递'],
    ]),
    situations('gas-line', '由图线判断不变的量', '哪个量不变？输入“压强”“体积”或“温度”（也可输入 p / V / T）。', [
      ['$p$–$V$ 图像上的双曲线', ['温度', 't'], '$pV$ 不变，是等温线'], ['$p$–$T$ 图像上过原点的直线', ['体积', 'v'], '$\\frac{p}{T}$ 不变，是等容线'], ['$V$–$T$ 图像上过原点的直线', ['压强', 'p'], '$\\frac{V}{T}$ 不变，是等压线'], ['$p$–$V$ 图像上与 $V$ 轴平行的直线', ['压强', 'p'], '纵坐标不变'], ['$p$–$T$ 图像上与 $p$ 轴平行的直线', ['温度', 't'], '横坐标不变'], ['$V$–$T$ 图像上与 $T$ 轴平行的直线', ['体积', 'v'], '纵坐标不变'], ['$p$–$\\frac{1}{V}$ 图像上过原点的直线', ['温度', 't'], '$pV$ 不变'],
    ]),
    facts('gas-facts', '气体的说法', [
      ['温度是分子平均动能的标志', true, '温度越高，平均动能越大'], ['温度升高时，每个分子的动能都增大', false, '增大的是平均动能'], ['气体的压强是分子不断撞击器壁产生的', true, '与分子数密度和平均动能有关'], ['等容升温时，压强增大是因为分子撞击更剧烈', true, '分子的平均速率增大'], ['理想气体的内能与体积有关', false, '忽略分子势能，只与温度有关'], ['热力学温度可以是负值', false, '绝对零度不能达到'], ['温度变化 $1\\,\\mathrm{K}$ 与变化 $1\\,^\\circ\\mathrm{C}$ 相同', true, '两种温标的分度相同'],
    ]),
    calc('first-law', '热力学第一定律', 'J', (d) => {
      const [w, q, isOn, isIn] = [d.int(1, 20) * 10, d.int(1, 20) * 10, d.is(), d.is()];
      return [`${isOn ? '外界对气体' : '气体对外界'}做功 ${qty(w, 'J')}，气体${isIn ? '吸收' : '放出'}热量 ${qty(q, 'J')}，求内能的变化量`, (isOn ? w : -w) + (isIn ? q : -q), '$\\Delta U=W+Q$：外界对气体做功为正，吸热为正'];
    }, 25),
  ]),
]);
