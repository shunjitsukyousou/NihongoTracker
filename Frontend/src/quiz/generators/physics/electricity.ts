import { facts, group, quiz } from '../quiz';
import { fr, gcd, signed } from '../tools';
import { calc, calcBoth, CHANGE, formula, G, qty, ratio, scale, situations, WORDS } from './tools';

const K = '$k=9.0\\times10^9\\,\\mathrm{N\\cdot m^2/C^2}$';
const SPHERES = '两个完全相同的金属小球 $A$、$B$ ';
/** A charge with its sign: "+2q" or "-6\,\mathrm{\mu C}". */
const charge = (value: number, isLetter: boolean) => (isLetter ? `$${signed(value).replace(/(?<=[+-])1$/, '')}q$` : `$${signed(value)}\\,\\mathrm{\\mu C}$`);
const simple = (...all: number[]) => {
  const most = all.reduce((a, b) => gcd(a, b));
  return all.map((value) => value / most).join(':');
};
const E19 = 1.6e-19;

export const electrostatics = group('electrostatics', '静电场', [
  group('charges', '电荷', [
    calc('share-charge', '两球接触后的电荷量', 'μC', (d) => {
      const each = d.int(-8, 8);
      const a = each + d.other(-8, 8, -each, each);
      const b = 2 * each - a;
      return [`${SPHERES}分别带电荷量 ${charge(a, false)} 和 ${b ? charge(b, false) : '$0$'}，接触后分开，求每个球的电荷量`, each, '总电荷量平分：$\\frac{Q_A+Q_B}{2}$，注意正负'];
    }, 20),
    calc('share-charge-twice', '先后与两球接触', 'μC', (d) => {
      const q = d.other(-6, 6);
      return [`三个完全相同的金属小球，$A$ 带电荷量 ${charge(4 * q, false)}，$B$、$C$ 不带电。$A$ 先与 $B$ 接触后分开，再与 $C$ 接触后分开，求 $A$ 最后的电荷量`, q, '每次减半，两次后为 $\\frac{1}{4}$'];
    }, 25),
    calc('count-electrons', '电荷量与电子数', '', (d) => {
      const [n, power] = [d.int(1, 9), d.pick([10, 11, 12, 13])];
      return [`物体带电荷量 ${qty(-n * 10 ** power * E19, 'C')}，$e=1.6\\times10^{-19}\\,\\mathrm{C}$，求它多了多少个电子`, n * 10 ** power, '$n=\\frac{q}{e}$'];
    }, 40),
    situations('rubbed-charge', '摩擦起电的电性', '输入“正”或“负”（也可输入 + / -）。', [
      ['用丝绸摩擦玻璃棒，玻璃棒带什么电？', ['正', '正电', '+'], '玻璃棒失去电子'], ['用丝绸摩擦玻璃棒，丝绸带什么电？', ['负', '负电', '-'], '丝绸得到电子'], ['用毛皮摩擦橡胶棒，橡胶棒带什么电？', ['负', '负电', '-'], '橡胶棒得到电子'], ['用毛皮摩擦橡胶棒，毛皮带什么电？', ['正', '正电', '+'], '毛皮失去电子'], ['物体失去电子后带什么电？', ['正', '正电', '+'], '电子带负电'], ['物体得到电子后带什么电？', ['负', '负电', '-'], '电子带负电'],
    ], 12),
    facts('charge-facts', '电荷的说法', [
      ['摩擦起电的实质是电子的转移', true, '电子从一个物体转移到另一个物体'], ['摩擦起电创造了电荷', false, '电荷守恒，只是转移'], ['摩擦后两个物体带等量的异种电荷', true, '一个失去多少电子，另一个就得到多少'], ['带正电的物体得到了质子', false, '是失去了电子'], ['物体的电荷量是元电荷的整数倍', true, '$q=ne$'], ['感应起电时，电荷从导体的一部分转移到另一部分', true, '总电荷量不变'],
    ]),
  ]),
  group('coulomb', '库仑定律', [
    calc('coulomb-force', '求库仑力', 'N', (d) => {
      const [a, b, r] = [d.int(1, 6), d.int(1, 6), d.pick([0.1, 0.3, 0.03, 1])];
      return [`真空中两个点电荷的电荷量为 ${qty(a * 1e-6, 'C')} 和 ${qty(b * 1e-6, 'C')}，相距 ${qty(r, 'm')}，${K}，求库仑力的大小`, (9e9 * a * b * 1e-12) / (r * r), '$F=\\frac{kQ_1Q_2}{r^2}$'];
    }, 60),
    scale('coulomb-distance', '距离改变', (d) => {
      const n = d.pick([fr(1, 4), fr(1, 3), fr(1, 2), fr(2), fr(3), fr(4), fr(5)]);
      return [`两个点电荷的距离变为原来的 $${n}$ 倍，电荷量不变，库仑力变为原来的多少倍？`, fr(1).over(n.times(n)), '$F$ 与 $r^2$ 成反比'];
    }, 14),
    scale('coulomb-charges', '电荷量改变', (d) => {
      const list = [fr(1, 2), fr(2), fr(3), fr(4), fr(1, 3)];
      const [a, b] = [d.pick(list), d.pick(list)];
      return [`两个点电荷的电荷量分别变为原来的 $${a}$ 倍和 $${b}$ 倍，距离不变，库仑力变为原来的多少倍？`, a.times(b), '$F$ 与 $Q_1Q_2$ 成正比'];
    }, 16),
    scale('coulomb-both', '电荷量与距离都改变', (d) => {
      const [a, b, r] = [d.pick([fr(1, 2), fr(2), fr(3), fr(4)]), d.pick([fr(1, 2), fr(2), fr(3)]), d.pick([fr(1, 3), fr(1, 2), fr(2), fr(3)])];
      return [`两个点电荷的电荷量分别变为原来的 $${a}$ 倍和 $${b}$ 倍，距离变为原来的 $${r}$ 倍，库仑力变为原来的多少倍？`, a.times(b).over(r.times(r)), '$F=\\frac{kQ_1Q_2}{r^2}$'];
    }, 25),
    scale('touch-and-return', '接触后放回原处', (d) => {
      for (;;) {
        const [a, b, r] = [d.int(1, 9), d.other(-9, 9), d.pick([fr(1), fr(1), fr(2), fr(1, 2)])];
        if (a + b === 0 || (a + b) % 2) continue;
        const each = (a + b) / 2;
        return [`两个完全相同的金属小球（可看作点电荷）分别带电 ${charge(a, true)} 和 ${charge(b, true)}。接触后分开，${r.d === 1 && r.n === 1 ? '放回原处' : `距离变为原来的 $${r}$ 倍`}，库仑力变为原来的多少倍？`, fr(each * each, a * Math.abs(b)).over(r.times(r)), `① 接触后每球 $${each}q$；② $\\frac{F'}{F}=\\frac{Q'^2}{|Q_1Q_2|}\\cdot\\frac{r^2}{r'^2}$`.replace(/\$(-?)1q\$/, '$$$1q$$')];
      }
    }, 75),
    quiz('attract-or-repel', '引力还是斥力', '输入“引力”或“斥力”（也可输入 a / r）。', 'word', (d) => {
      const [a, b] = [d.other(-9, 9), d.other(-9, 9)];
      const isTouched = d.is() && a + b !== 0;
      return { q: `两个完全相同的金属小球分别带电 ${charge(a, true)} 和 ${charge(b, true)}，${isTouched ? '接触后分开' : '没有接触'}，它们之间是引力还是斥力？`, a: isTouched || a * b > 0 ? WORDS.push : WORDS.pull, note: isTouched ? '接触后带同种电荷' : '同种电荷相斥，异种电荷相吸' };
    }, 14),
  ]),
  group('electric-field', '电场强度', [
    calc('field-from-force', '由电场力求场强', 'N/C', (d) => {
      const [q, e] = [d.int(1, 8), d.int(1, 9) * 100];
      return [`电荷量为 ${qty(q * 1e-6, 'C')} 的试探电荷受到的电场力为 ${qty(q * e * 1e-6, 'N')}，求该点的场强`, e, '$E=\\frac{F}{q}$'];
    }, 30),
    calc('force-from-field', '由场强求电场力', 'N', (d) => {
      const [q, e, p] = [d.int(1, 8), d.int(1, 9), d.pick([-6, -8])];
      return [`电荷量为 ${qty(q * 10 ** p, 'C')} 的点电荷放在场强为 ${qty(e * 1e3, 'N/C')} 的电场中，求电场力`, q * e * 10 ** (p + 3), '$F=qE$'];
    }, 30),
    calc('point-field', '点电荷的场强', 'N/C', (d) => {
      const [q, p, r] = [d.int(1, 8), d.pick([-6, -7, -8]), d.pick([0.1, 0.3, 0.03, 1])];
      return [`真空中电荷量为 ${qty(q * 10 ** p, 'C')} 的点电荷，${K}，求距离它 ${qty(r, 'm')} 处的场强`, (9e9 * q * 10 ** p) / (r * r), '$E=\\frac{kQ}{r^2}$'];
    }, 60),
    ratio('point-field-ratio', '两点的场强之比', (d) => {
      const [m, n] = d.shuffled([1, 2, 3, 4, 5]);
      return [`点电荷的电场中，$A$、$B$ 两点到它的距离为 $${m === 1 ? '' : m}r$ 和 $${n === 1 ? '' : n}r$，求场强之比 $E_A:E_B$`, simple(n * n, m * m), '$E$ 与 $r^2$ 成反比'];
    }, 16),
    scale('point-field-scale', '距离与电荷量改变时的场强', (d) => {
      const [q, r] = [d.pick([fr(2), fr(3), fr(4), fr(1, 2)]), d.pick([fr(1, 3), fr(1, 2), fr(2), fr(3)])];
      return [`点电荷的电荷量变为原来的 $${q}$ 倍，某点到它的距离变为原来的 $${r}$ 倍，该点的场强变为原来的多少倍？`, q.over(r.times(r)), '$E=\\frac{kQ}{r^2}$'];
    }, 20),
    calc('midpoint-unlike', '等量异种电荷中点的场强', 'N/C', (d) => {
      const [q, r] = [d.int(1, 8), d.pick([0.03, 0.05, 0.1, 0.3])];
      return [`两个点电荷 ${qty(q * 1e-8, 'C')} 和 ${qty(-q * 1e-8, 'C')} 相距 ${qty(200 * r, 'cm')}，${K}，求连线中点的场强大小`, (2 * 9e9 * q * 1e-8) / (r * r), '中点到每个电荷的距离为一半，两个场强同向相加：$E=\\frac{2kQ}{r^2}$'];
    }, 75),
    formula('field-symbols', '叠加的场强', 'k、Q、r', (d) => d.pick<[string, string, string]>([
      ['两个等量异种点电荷 $+Q$、$-Q$ 相距 $2r$，求连线中点的场强大小', '\\frac{2kQ}{r^2}', '两个场强同向'], ['两个等量同种点电荷 $Q$ 相距 $2r$，求连线中点的场强大小', '0', '两个场强等大反向'], ['等边三角形的三个顶点各放 $+Q$，中心到顶点的距离为 $r$，求中心的场强大小', '0', '三个场强互成 $120^\\circ$，和为零'],
      ['等边三角形的两个顶点各放 $-Q$，中心到顶点的距离为 $r$，求中心的场强大小', '\\frac{kQ}{r^2}', '两个互成 $120^\\circ$ 的等大矢量，和的大小与每个相等'], ['等边三角形的两个顶点各放 $+Q$，第三个顶点放 $+2Q$，中心到顶点的距离为 $r$，求中心的场强大小', '\\frac{kQ}{r^2}', '去掉三个相同的 $Q$，只剩一个 $Q$'],
      ['等边三角形的两个顶点各放 $+Q$，第三个顶点放 $-Q$，中心到顶点的距离为 $r$，求中心的场强大小', '\\frac{2kQ}{r^2}', '三个 $+Q$ 抵消后，相当于第三个顶点放 $-2Q$'], ['正方形的四个顶点各放 $+Q$，中心到顶点的距离为 $r$，求中心的场强大小', '0', '相对的两个互相抵消'], ['真空中点电荷 $Q$，求距离它 $r$ 处的场强大小', '\\frac{kQ}{r^2}', '点电荷的场强'],
    ]), 60),
    facts('field-facts', '电场与电场线的说法', [
      ['电场中某点的场强与试探电荷的电荷量有关', false, '$E=\\frac{F}{q}$ 是比值定义，场强由电场本身决定'], ['取走试探电荷，该点的场强变为零', false, '场强与试探电荷无关'], ['正电荷受到的电场力与场强方向相同', true, '负电荷则相反'], ['电场线越密的地方，场强越大', true, '疏密表示强弱'], ['电场线是真实存在的线', false, '它是为了形象描述电场而画的'],
      ['两条电场线可以相交', false, '一点的场强只有一个方向'], ['沿着电场线的方向，场强一定减小', false, '看疏密，与方向无关'], ['沿着电场线的方向，电势降低', true, '这是电势最快降低的方向'], ['电场线从正电荷出发，终止于负电荷或无穷远', true, '静电场的电场线不闭合'],
    ]),
  ]),
  group('potential', '电势与电势能', [
    calc('voltage-from-work', '由电场力的功求电势差', 'V', (d) => {
      const [q, u] = [d.other(-8, 8), d.other(-9, 9) * 100];
      return [`把电荷量为 ${qty(q * 1e-6, 'C')} 的点电荷从 $A$ 移到 $B$，电场力做功 ${qty(q * u * 1e-6, 'J')}，求电势差 $U_{AB}$`, u, '$U_{AB}=\\frac{W_{AB}}{q}$，两者都带正负号'];
    }, 40),
    calc('work-from-voltage', '由电势差求电场力的功', 'J', (d) => {
      const [q, u] = [d.other(-8, 8), d.other(-9, 9) * 100];
      return [`$A$、$B$ 两点的电势差 $U_{AB}=${u}\\,\\mathrm{V}$，把电荷量为 ${qty(q * 1e-6, 'C')} 的点电荷从 $A$ 移到 $B$，求电场力做的功`, q * u * 1e-6, '$W_{AB}=qU_{AB}$，代入正负号'];
    }, 40),
    calc('voltage-from-potentials', '由电势求电势差', 'V', (d) => {
      const [a, b] = [d.int(-10, 10) * 5, d.int(-10, 10) * 5];
      return [`$A$ 点的电势为 ${qty(a, 'V')}，$B$ 点的电势为 ${qty(b, 'V')}，求 $U_{AB}$`, a - b, '$U_{AB}=\\varphi_A-\\varphi_B$'];
    }, 14),
    calc('potential-energy-at', '求电势能', 'J', (d) => {
      const [q, v] = [d.other(-8, 8), d.other(-9, 9) * 100];
      return [`电荷量为 ${qty(q * 1e-6, 'C')} 的点电荷放在电势为 ${qty(v, 'V')} 的 $P$ 点，求它的电势能`, q * v * 1e-6, '$E_p=q\\varphi$，代入正负号'];
    }, 30),
    calc('potential-energy-change', '电势能的变化量', 'J', (d) => {
      const [q, a, b] = [d.other(-8, 8), ...d.shuffled([-300, -100, 0, 100, 200, 500])];
      return [`把电荷量为 ${qty(q * 1e-6, 'C')} 的点电荷从电势为 ${qty(a, 'V')} 的 $A$ 点移到电势为 ${qty(b, 'V')} 的 $B$ 点，求电势能的变化量`, q * (b - a) * 1e-6, '$\\Delta E_p=q(\\varphi_B-\\varphi_A)$'];
    }, 40),
    quiz('potential-energy-trend', '电势能增大还是减小', '输入“增大”或“减小”（也可输入 u / d）。', 'word', (d) => {
      const [isPlus, isAlong] = [d.is(), d.is()];
      const way = d.pick(isAlong ? ['沿电场线方向移动', '从高电势处移到低电势处'] : ['逆着电场线方向移动', '从低电势处移到高电势处']);
      return { q: `${isPlus ? '正' : '负'}电荷${way}，它的电势能怎样变化？`, a: isPlus === isAlong ? WORDS.less : WORDS.more, note: '电场力做正功时，电势能减小' };
    }, 14),
  ]),
  group('uniform-field', '匀强电场', [
    calc('plate-field', '平行板间的场强', 'V/m', (d) => {
      const [e, r] = [d.int(1, 10) * 500, d.pick([1, 2, 4, 5, 10])];
      return [`两块平行金属板间的电压为 ${qty((e * r) / 100, 'V')}，相距 ${qty(r, 'cm')}，求板间的场强`, e, '$E=\\frac{U}{d}$，$d$ 以 $\\mathrm{m}$ 为单位'];
    }, 25),
    calc('plate-voltage', '沿电场方向的电势差', 'V', (d) => {
      const [e, r] = [d.int(1, 10) * 100, d.pick([0.1, 0.2, 0.5, 1, 2])];
      return [`场强为 ${qty(e, 'V/m')} 的匀强电场中，沿电场方向相距 ${qty(r, 'm')} 的两点，求电势差的大小`, e * r, '$U=Ed$'];
    }, 16),
    calc('angled-voltage', '与电场成角度的电势差', 'V', (d) => {
      const [e, r, [angle, cos]] = [d.int(1, 10) * 100, d.pick([0.1, 0.2, 0.5, 1, 2]), d.pick([[60, 0.5], [37, 0.8], [53, 0.6], [90, 0]])];
      const hint = angle === 37 || angle === 53 ? `（$\\cos${angle}^\\circ=${cos}$）` : '';
      return [`场强为 ${qty(e, 'V/m')} 的匀强电场中，长 ${qty(r, 'm')} 的细杆与电场方向成 $${angle}^\\circ$ 角${hint}，求两端的电势差`, e * r * cos, '$U=Ed$，$d$ 是沿电场方向的距离 $L\\cos\\theta$'];
    }, 30),
    facts('plate-facts', '平行板电场的说法', [
      ['两块带等量异种电荷的平行板之间，靠近正极板的点电势较高', true, '沿电场线方向电势降低'], ['两块带等量异种电荷的平行板之间（远离边缘），各点的场强相同', true, '这是匀强电场'], ['两块带等量异种电荷的平行板之间，靠近正极板的点场强较大', false, '匀强电场中场强处处相同'], ['匀强电场的电场线是平行、等间距的直线', true, '疏密相同，方向相同'],
      ['匀强电场中，沿任意方向移动相同的距离，电势差都相同', false, '$U=Ed$，$d$ 是沿电场方向的距离'], ['沿与电场垂直的方向移动电荷，电场力不做功', true, '电势不变'], ['同一电荷在平行板之间的任何位置受到的电场力相同', true, '$F=qE$，$E$ 处处相同'],
    ]),
    calc('hanging-charge-field', '悬挂小球：求场强', 'N/C', (d) => {
      const [[angle, tan, hint], m, q] = [d.pick<[number, number, string]>([[45, 1, ''], [37, 0.75, '（$\\tan37^\\circ=0.75$）']]), d.pick([0.2, 0.4, 0.8, 1, 2]), d.pick([1, 2, 5])];
      return [`质量为 ${qty(m, 'g')} 的带电小球用绝缘细线悬挂在水平匀强电场中，静止时细线与竖直方向成 $${angle}^\\circ$${hint}，电荷量为 ${qty(q * 1e-7, 'C')}，${G}，求场强`, (m * 1e-2 * tan) / (q * 1e-7), '$qE=mg\\tan\\theta$，质量化为 $\\mathrm{kg}$'];
    }, 90),
    calc('hanging-charge', '悬挂小球：求电荷量', 'C', (d) => {
      const [[angle, tan, hint], m, q] = [d.pick<[number, number, string]>([[45, 1, ''], [37, 0.75, '（$\\tan37^\\circ=0.75$）']]), d.pick([0.2, 0.4, 0.8, 1, 2]), d.pick([1, 2, 5])];
      return [`质量为 ${qty(m, 'g')} 的带电小球用绝缘细线悬挂在水平匀强电场中，静止时细线与竖直方向成 $${angle}^\\circ$${hint}，场强为 ${qty((m * 1e-2 * tan) / (q * 1e-7), 'N/C')}，${G}，求电荷量的大小`, q * 1e-7, '$q=\\frac{mg\\tan\\theta}{E}$'];
    }, 90),
    formula('hanging-tension', '悬挂小球：细线的拉力', '题中的字母与 sin(theta)、cos(theta)、tan(theta)', (d) => {
      const start = '带电小球 $B$ 用绝缘细线悬挂，与固定的带电小球 $A$ 在同一水平线上静止，细线与竖直方向的夹角为 $\\theta$，';
      return d.pick<[string, string, string]>([
        [`${start}$B$ 的质量为 $m$，重力加速度为 $g$，求细线的拉力`, '\\frac{mg}{\\cos\\theta}', '竖直方向：$T\\cos\\theta=mg$'], [`${start}$B$ 的质量为 $m$，重力加速度为 $g$，求库仑力`, 'mg\\tan\\theta', '水平方向的力等于 $mg\\tan\\theta$'], [`${start}两球的电荷量都为 $Q$，相距 $r$，静电力常量为 $k$，求细线的拉力`, '\\frac{kQ^2}{r^2\\sin\\theta}', '水平方向：$T\\sin\\theta=\\frac{kQ^2}{r^2}$'],
        [`${start}两球的电荷量都为 $Q$，相距 $r$，静电力常量为 $k$，求 $B$ 的重力`, '\\frac{kQ^2}{r^2\\tan\\theta}', '$F=G\\tan\\theta$'], [`${start}库仑力为 $F$，求细线的拉力`, '\\frac{F}{\\sin\\theta}', '$T\\sin\\theta=F$'], [`${start}库仑力为 $F$，求 $B$ 的重力`, '\\frac{F}{\\tan\\theta}', '$F=G\\tan\\theta$'],
      ]);
    }, 60),
  ]),
  group('charged-motion', '带电粒子的运动', [
    formula('accelerated-charge', '经电压加速', 'q、U、m', (d) => d.pick<[string, string, string]>([
      ['质量为 $m$、电荷量为 $q$ 的粒子由静止经电压 $U$ 加速（不计重力），求速度', '\\sqrt{\\frac{2qU}{m}}', '$qU=\\frac{1}{2}mv^2$'], ['质量为 $m$、电荷量为 $q$ 的粒子由静止经电压 $U$ 加速（不计重力），求动能', 'qU', '电场力做的功全部变为动能'], ['质量为 $m$、电荷量为 $q$ 的粒子由静止经电压 $U$ 加速（不计重力），求动量', '\\sqrt{2mqU}', '$p=\\sqrt{2mE_k}$'],
      ['质量为 $m$、电荷量为 $2q$ 的粒子由静止经电压 $U$ 加速（不计重力），求速度', '\\sqrt{\\frac{4qU}{m}}', '$2qU=\\frac{1}{2}mv^2$'], ['质量为 $2m$、电荷量为 $q$ 的粒子由静止经电压 $U$ 加速（不计重力），求速度', '\\sqrt{\\frac{qU}{m}}', '$qU=\\frac{1}{2}(2m)v^2$'], ['质量为 $m$、电荷量为 $q$ 的粒子由静止加速到速度 $v$（不计重力），求加速电压', '\\frac{mv^2}{2q}', '$qU=\\frac{1}{2}mv^2$'],
    ]), 45),
    calc('block-acceleration', '粗糙面上的带电物块：加速度', 'm/s²', (d) => {
      const [m, a, f] = [d.pick([0.1, 0.2, 0.5]), d.int(1, 9), d.pick([0.1, 0.2, 0.5, 1])];
      return [`质量为 ${qty(m, 'kg')} 的带电物块在绝缘水平面上由静止释放，电场力水平，为 ${qty(m * a + f, 'N')}，滑动摩擦力为 ${qty(f, 'N')}，求加速度`, a, '$a=\\frac{qE-f}{m}$'];
    }, 25),
    calc('block-distance', '粗糙面上的带电物块：位移', 'm', (d) => {
      const [m, a, f, t] = [d.pick([0.1, 0.2, 0.5]), d.int(1, 9), d.pick([0.1, 0.2, 0.5, 1]), d.int(1, 4)];
      return [`质量为 ${qty(m, 'kg')} 的带电物块在绝缘水平面上由静止释放，电场力水平，为 ${qty(m * a + f, 'N')}，滑动摩擦力为 ${qty(f, 'N')}，求 ${qty(t, 's')} 内的位移`, (a * t * t) / 2, '① 求加速度；② $x=\\frac{1}{2}at^2$'];
    }, 45),
    calc('block-net-work', '粗糙面上的带电物块：合力的功', 'J', (d) => {
      const [m, a, f, t] = [d.pick([0.1, 0.2, 0.5]), d.int(1, 9), d.pick([0.1, 0.2, 0.5, 1]), d.int(1, 4)];
      return [`质量为 ${qty(m, 'kg')} 的带电物块在绝缘水平面上由静止释放，电场力水平，为 ${qty(m * a + f, 'N')}，滑动摩擦力为 ${qty(f, 'N')}，求 ${qty(t, 's')} 内合外力做的功`, (m * (a * t) ** 2) / 2, '① 求加速度与末速度；② $W=\\frac{1}{2}mv^2$'];
    }, 60),
    formula('charge-on-slope', '落回 45° 斜面的粒子', 'm、v、q、E', (d) => d.pick<[string, string, string]>([
      ['求落回斜面时竖直方向的分速度', '2v', '$\\frac{y}{x}=1$，$y=\\frac{v_y}{2}t$，$x=vt$'], ['求落回斜面时速度的大小', '\\sqrt{5}v', '$\\sqrt{v^2+(2v)^2}$'], ['求运动的时间', '\\frac{2mv}{qE}', '$v_y=\\frac{qE}{m}t=2v$'], ['求水平方向的位移', '\\frac{2mv^2}{qE}', '$x=vt$'], ['求落回点到射出点的距离', '\\frac{2\\sqrt{2}mv^2}{qE}', '$\\sqrt{2}x$'], ['求落回斜面时的动能', '\\frac{5}{2}mv^2', '$\\frac{1}{2}m\\cdot5v^2$'],
    ].map(([ask, a, note]) => [`质量为 $m$、电荷量为 $+q$ 的粒子从倾角为 $45^\\circ$ 的斜面上以速度 $v$ 水平射出，匀强电场 $E$ 竖直向下，不计重力，${ask}`, a, note] as [string, string, string])), 100),
    formula('oil-drop', '水平电场中竖直上抛的油滴', 'm、g、v', (d) => d.pick<[string, string, string]>([
      ['求上升的时间', '\\frac{v}{g}', '竖直方向减速到零'], ['求上升的高度', '\\frac{v^2}{2g}', '$h=\\frac{v^2}{2g}$'], ['求水平方向的位移', '\\frac{v^2}{2g}', '水平方向也由 $0$ 加速到 $v$，时间相同'], ['求电场力的大小', 'mg', '两个方向的加速度大小相等'], ['求电场力做的功', '\\frac{1}{2}mv^2', '水平方向的动能'], ['求重力做的功', '-\\frac{1}{2}mv^2', '$W=-mgh$'],
    ].map(([ask, a, note]) => [`质量为 $m$ 的带电油滴在水平匀强电场中以速度 $v$ 竖直向上运动，到最高点时速度大小仍为 $v$、方向水平，重力加速度为 $g$，${ask}`, a, note] as [string, string, string])), 75),
  ]),
]);

const OHM = [2, 3, 4, 5, 6, 8, 10, 12, 20];
const PARALLEL = [[3, 6, 2], [6, 12, 4], [10, 15, 6], [20, 30, 12], [12, 36, 9], [4, 12, 3], [6, 30, 5], [200, 300, 120], [5, 20, 4], [8, 24, 6], [60, 40, 24], [10, 40, 8]] as const;

export const circuits = group('circuits', '恒定电流', [
  group('current', '电流与电阻', [
    calc('charge-from-current', '求电荷量', 'C', (d) => {
      const [i, t] = [d.pick([0.2, 0.5, 1.5, 2, 3, 5]), d.int(1, 20)];
      return [`导体中的电流为 ${qty(i, 'A')}，求 ${qty(t, 's')} 内通过横截面的电荷量`, i * t, '$q=It$'];
    }, 12),
    calc('current-from-charge', '由电荷量求电流', 'A', (d) => {
      const [i, t] = [d.pick([0.2, 0.5, 1.5, 2, 3, 5]), d.int(2, 20)];
      return [`${qty(t, 's')} 内通过导体横截面的电荷量为 ${qty(i * t, 'C')}，求电流`, i, '$I=\\frac{q}{t}$'];
    }, 14),
    calc('time-from-charge', '由电荷量求时间', 's', (d) => {
      const [i, t] = [d.pick([0.2, 0.5, 1.5, 2, 3, 5]), d.int(2, 20)];
      return [`导体中的电流为 ${qty(i, 'A')}，求通过 ${qty(i * t, 'C')} 的电荷量所需的时间`, t, '$t=\\frac{q}{I}$'];
    }, 14),
    calc('electrons-in-current', '通过的电子数', '', (d) => {
      const [i, t] = [d.pick([0.16, 0.32, 0.8, 1.6, 3.2]), d.pick([1, 2, 5, 10])];
      return [`导体中的电流为 ${qty(i, 'A')}，$e=1.6\\times10^{-19}\\,\\mathrm{C}$，求 ${qty(t, 's')} 内通过横截面的电子数`, (i * t) / E19, '$n=\\frac{It}{e}$'];
    }, 40),
    calc('ohm-current', '欧姆定律求电流', 'A', (d) => {
      const [r, i] = [d.pick(OHM), d.pick([0.2, 0.5, 1, 1.5, 2, 3])];
      return [`${qty(r, 'Ω')} 的电阻两端的电压为 ${qty(r * i, 'V')}，求电流`, i, '$I=\\frac{U}{R}$'];
    }, 10),
    calc('ohm-resistance', '欧姆定律求电阻', 'Ω', (d) => {
      const [r, i] = [d.pick(OHM), d.pick([0.2, 0.5, 1, 1.5, 2, 3])];
      return [`电阻两端的电压为 ${qty(r * i, 'V')}，电流为 ${qty(i, 'A')}，求电阻`, r, '$R=\\frac{U}{I}$'];
    }, 10),
    situations('graph-slope', '图线的斜率', '输入对应的物理量，只写名称。', [
      ['$q$–$t$ 图像的斜率表示什么？', ['电流', 'i'], '$I=\\frac{q}{t}$'], ['$U$–$I$ 图像（$I$ 为横轴）的斜率表示什么？', ['电阻', 'r'], '$R=\\frac{U}{I}$'], ['$W$–$t$ 图像的斜率表示什么？', ['功率', 'p'], '$P=\\frac{W}{t}$'], ['$v$–$t$ 图像的斜率表示什么？', ['加速度', 'a'], '$a=\\frac{\\Delta v}{\\Delta t}$'], ['$x$–$t$ 图像的斜率表示什么？', ['速度', 'v'], '$v=\\frac{\\Delta x}{\\Delta t}$'], ['弹力 $F$–$x$ 图像的斜率表示什么？', ['劲度系数', 'k'], '$k=\\frac{F}{x}$'], ['$W$–$q$ 图像的斜率表示什么？', ['电势差', '电压', 'u'], '$U=\\frac{W}{q}$'],
    ]),
  ]),
  group('series-parallel', '串联与并联', [
    calc('series-total', '两个电阻串联', 'Ω', (d) => {
      const [a, b] = [d.int(1, 50), d.int(1, 50)];
      return [`${qty(a, 'Ω')} 与 ${qty(b, 'Ω')} 的电阻串联，求总电阻`, a + b, '$R=R_1+R_2$'];
    }, 8),
    calc('parallel-total', '两个电阻并联', 'Ω', (d) => {
      const [[a, b, all], k] = [d.pick(PARALLEL), d.pick([1, 1, 2])];
      const [x, y] = d.shuffled([a * k, b * k]);
      return [`${qty(x, 'Ω')} 与 ${qty(y, 'Ω')} 的电阻并联，求总电阻`, all * k, '$R=\\frac{R_1R_2}{R_1+R_2}$'];
    }, 25),
    calc('parallel-then-series', '先并联再串联', 'Ω', (d) => {
      const [[a, b, all], r] = [d.pick(PARALLEL), d.int(1, 30)];
      return [`$R_2=${a}\\,\\Omega$ 与 $R_3=${b}\\,\\Omega$ 并联后，再与 $R_1=${r}\\,\\Omega$ 串联，求总电阻`, all + r, '① 并联部分；② 再加上 $R_1$'];
    }, 40),
    calc('three-equal', '三个相同的电阻', 'Ω', (d) => {
      const r = d.int(1, 10) * 6;
      const [how, factor] = d.pick<[string, number]>([['全部串联', 3], ['全部并联', 1 / 3], ['其中两个并联后再与第三个串联', 1.5], ['其中两个串联后再与第三个并联', 2 / 3]]);
      return [`三个阻值都为 ${qty(r, 'Ω')} 的电阻，${how}，求总电阻`, r * factor, '$3R$、$\\frac{R}{3}$、$\\frac{3R}{2}$、$\\frac{2R}{3}$'];
    }, 25),
    calc('equal-from-extreme', '由最大或最小总电阻求每个', 'Ω', (d) => {
      const [r, isMost] = [d.int(1, 12), d.is()];
      return [`三个阻值相同的电阻，用各种方式连接，能得到的${isMost ? '最大' : '最小'}总电阻为 ${qty(isMost ? 3 * r : r, 'Ω')}，求每个电阻的阻值`, isMost ? r : 3 * r, '全部串联最大，全部并联最小'];
    }, 25),
    ratio('parallel-currents', '并联电流之比', (d) => {
      const [a, b] = d.shuffled(OHM);
      return [`$R_1=${a}\\,\\Omega$ 与 $R_2=${b}\\,\\Omega$ 并联，求电流之比 $I_1:I_2$`, simple(b, a), '并联时电流与电阻成反比'];
    }, 16),
    ratio('branch-to-main', '支路与干路电流之比', (d) => {
      const [a, b] = d.shuffled(OHM);
      return [`$R_1=${a}\\,\\Omega$ 与 $R_2=${b}\\,\\Omega$ 并联，求通过 $R_1$ 的电流与干路电流之比 $I_1:I$`, simple(b, a + b), '$I_1=\\frac{R_2}{R_1+R_2}I$'];
    }, 25),
    ratio('resistors-from-currents', '由并联电流求电阻之比', (d) => {
      const [a, b] = d.shuffled([1, 2, 3, 4, 5, 6, 8, 10]);
      return [`$R_1$、$R_2$ 并联，电流为 ${qty(a, 'A')} 和 ${qty(b, 'A')}，求 $R_1:R_2$`, simple(b, a), '电压相等，电阻与电流成反比'];
    }, 16),
    ratio('series-voltages', '串联电压之比', (d) => {
      const [a, b] = d.shuffled(OHM);
      return [`$R_1=${a}\\,\\Omega$ 与 $R_2=${b}\\,\\Omega$ 串联，求电压之比 $U_1:U_2$`, simple(a, b), '电流相等，电压与电阻成正比'];
    }, 14),
    ratio('power-ratios', '串联或并联的功率之比', (d) => {
      const [[a, b], isSeries] = [d.shuffled(OHM), d.is()];
      return [`$R_1=${a}\\,\\Omega$ 与 $R_2=${b}\\,\\Omega$ ${isSeries ? '串' : '并'}联，求功率之比 $P_1:P_2$`, isSeries ? simple(a, b) : simple(b, a), isSeries ? '电流相等：$P=I^2R$' : '电压相等：$P=\\frac{U^2}{R}$'];
    }, 20),
  ]),
  group('electric-power', '电功率', [
    calc('power-voltage-resistance', '由电压与电阻求功率', 'W', (d) => {
      const [r, i] = [d.pick(OHM), d.pick([0.5, 1, 2, 3])];
      return [`${qty(r, 'Ω')} 的灯泡（纯电阻）接在 ${qty(r * i, 'V')} 的电源上，求电功率`, r * i * i, '$P=\\frac{U^2}{R}$'];
    }, 20),
    calc('lamp-resistance', '由铭牌求电阻', 'Ω', (d) => {
      const [u, p] = d.pick([[6, 12], [6, 3], [6, 6], [12, 6], [12, 24], [220, 40], [220, 100], [110, 50], [24, 12], [36, 18], [3, 1.5]]);
      return [`标有“$${u}\\,\\mathrm{V}\\ ${p}\\,\\mathrm{W}$”的灯泡，求正常发光时的电阻`, (u * u) / p, '$R=\\frac{U^2}{P}$'];
    }, 25),
    calc('lamp-current', '由铭牌求电流', 'A', (d) => {
      const [u, p] = d.pick([[6, 12], [6, 3], [6, 6], [12, 6], [12, 24], [220, 44], [220, 110], [110, 55], [24, 12], [36, 18], [3, 1.5]]);
      return [`标有“$${u}\\,\\mathrm{V}\\ ${p}\\,\\mathrm{W}$”的灯泡，求正常发光时的电流`, p / u, '$I=\\frac{P}{U}$'];
    }, 16),
    calc('lamp-real-power', '低于额定电压的实际功率', 'W', (d) => {
      const [u, p, n] = [d.pick([12, 24, 36, 220]), d.pick([36, 40, 60, 72, 100]), d.pick([2, 2, 4])];
      return [`标有“$${u}\\,\\mathrm{V}\\ ${p}\\,\\mathrm{W}$”的灯泡接在 ${qty(u / n, 'V')} 的电压下，电阻不变，求实际功率`, p / (n * n), '电阻不变时，功率与电压的平方成正比'];
    }, 25),
    calc('motor-heat', '电动机的发热功率', 'W', (d) => {
      const [u, i, r] = [d.pick([12, 24, 36, 110, 220]), d.int(1, 5), d.pick([0.5, 1, 2])];
      return [`电动机线圈的电阻为 ${qty(r, 'Ω')}，在 ${qty(u, 'V')} 的电压下工作，电流为 ${qty(i, 'A')}，求发热功率`, i * i * r, '$P=I^2R$，电动机不能用 $\\frac{U^2}{R}$'];
    }, 20),
    calc('motor-output', '电动机的机械功率', 'W', (d) => {
      const [u, i, r] = [d.pick([12, 24, 36, 110, 220]), d.int(1, 5), d.pick([0.5, 1, 2])];
      return [`电动机线圈的电阻为 ${qty(r, 'Ω')}，在 ${qty(u, 'V')} 的电压下工作，电流为 ${qty(i, 'A')}，求输出的机械功率`, u * i - i * i * r, '$P=UI-I^2R$'];
    }, 35),
    calc('joule-heat', '焦耳热', 'J', (d) => {
      const [i, r, t] = [d.pick([0.5, 1, 2, 3]), d.pick(OHM), d.pick([10, 20, 60])];
      return [`${qty(i, 'A')} 的电流通过 ${qty(r, 'Ω')} 的电阻，求 ${qty(t, 's')} 内产生的热量`, i * i * r * t, '$Q=I^2Rt$'];
    }, 25),
  ]),
  group('emf', '电动势与内阻', [
    calc('emf-current', '闭合电路的电流', 'A', (d) => {
      const [i, r, inner] = [d.pick([0.5, 1, 1.5, 2, 3]), d.int(2, 12), d.pick([0.5, 1, 2])];
      return [`电源的电动势为 ${qty(i * (r + inner), 'V')}，内阻为 ${qty(inner, 'Ω')}，外接 ${qty(r, 'Ω')} 的电阻，求电流`, i, '$I=\\frac{E}{R+r}$'];
    }, 20),
    calc('emf-terminal-voltage', '路端电压', 'V', (d) => {
      const [i, r, inner] = [d.pick([0.5, 1, 1.5, 2, 3]), d.int(2, 12), d.pick([0.5, 1, 2])];
      return [`电源的电动势为 ${qty(i * (r + inner), 'V')}，内阻为 ${qty(inner, 'Ω')}，外接 ${qty(r, 'Ω')} 的电阻，求路端电压`, i * r, '① 求电流；② $U=E-Ir=IR$'];
    }, 35),
    calc('emf-inner-resistance', '由开关通断的示数求内阻', 'Ω', (d) => {
      const [i, r, inner] = [d.pick([0.5, 1, 1.5, 2, 3]), d.int(2, 12), d.pick([0.5, 1, 1.5, 2])];
      return [`电压表接在电源两端，外电阻为 ${qty(r, 'Ω')}。开关断开时示数为 ${qty(i * (r + inner), 'V')}，闭合后为 ${qty(i * r, 'V')}，求内阻`, inner, '① 断开时示数等于电动势；② $I=\\frac{U}{R}$；③ $r=\\frac{E-U}{I}$'];
    }, 60),
    calcBoth('emf-two-measurements', '由两次测量求电动势和内阻', '电动势和内阻', ['V', 'Ω'], (d) => {
      const [inner, a, e] = [d.pick([0.5, 1, 2]), d.pick([0.5, 1]), d.pick([6, 9, 12])];
      const b = a + d.pick([0.5, 1]);
      return [`外电路变化时，电流为 ${qty(a, 'A')} 时路端电压为 ${qty(e - a * inner, 'V')}，电流为 ${qty(b, 'A')} 时路端电压为 ${qty(e - b * inner, 'V')}，求电动势和内阻`, e, inner, '列两个方程 $E=U+Ir$：$r=\\frac{\\Delta U}{\\Delta I}$'];
    }, 90),
    calc('short-circuit', '短路电流', 'A', (d) => {
      const [e, inner] = [d.pick([1.5, 3, 6, 9, 12]), d.pick([0.1, 0.2, 0.3, 0.5, 1])];
      return [`电源的电动势为 ${qty(e, 'V')}，内阻为 ${qty(inner, 'Ω')}，求短路电流`, e / inner, '$I=\\frac{E}{r}$'];
    }, 14),
    situations('emf-trends', '外电阻改变时的变化', CHANGE, [
      ['外电阻增大，电流怎样变化？', WORDS.less, '$I=\\frac{E}{R+r}$'], ['外电阻增大，路端电压怎样变化？', WORDS.more, '$U=E-Ir$，电流减小'], ['外电阻减小，路端电压怎样变化？', WORDS.less, '电流增大，内电压增大'], ['外电阻增大，电动势怎样变化？', WORDS.same, '电动势由电源决定'], ['外电阻减小，内电压怎样变化？', WORDS.more, '$U_r=Ir$'], ['并联的用电器增多，干路电流怎样变化？', WORDS.more, '总电阻减小'], ['并联的用电器增多，路端电压怎样变化？', WORDS.less, '总电流增大，内电压增大'],
    ], 16),
  ]),
]);
