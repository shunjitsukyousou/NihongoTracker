import { facts, group, quiz, YES_NO, yes } from '../quiz';
import { calc, formula, qty, scale, situations } from './tools';

const wire = (l: number, i: number, b: number) => `长 ${qty(l, 'm')} 的直导线通有 ${qty(i, 'A')} 的电流，放在磁感应强度为 ${qty(b, 'T')} 的匀强磁场中`;
const LENGTHS = [0.1, 0.2, 0.5, 1];
const FIELDS = [0.1, 0.2, 0.4, 0.5, 0.8, 1];
const RAILS = '光滑的水平平行导轨处在竖直方向的匀强磁场中，一端接有电阻，导线 $ab$ 垂直跨在导轨上';
const BRAKE = '质量为 $m$ 的车体底部固定一个电阻为 $R$ 的矩形线框，$ab$ 边长 $L$，以速度 $v$ 进入磁感应强度为 $B$ 的匀强磁场，还受到恒定阻力 $f$，';

export const magnetism = group('magnetic-field', '磁场', [
  group('ampere-force', '安培力', [
    calc('ampere-force-full', '垂直时的安培力', 'N', (d) => {
      const [l, i, b] = [d.pick(LENGTHS), d.int(1, 10), d.pick(FIELDS)];
      return [`${wire(l, i, b)}，与磁场垂直，求安培力`, b * i * l, '$F=BIL$'];
    }, 16),
    calc('ampere-force-angle', '成角度时的安培力', 'N', (d) => {
      const [l, i, b, [angle, sin]] = [d.pick(LENGTHS), d.int(1, 10), d.pick(FIELDS), d.pick([[30, 0.5], [37, 0.6], [53, 0.8], [0, 0]])];
      const hint = angle === 37 || angle === 53 ? `（$\\sin${angle}^\\circ=${sin}$）` : '';
      return [`${wire(l, i, b)}，${angle ? `与磁场方向的夹角为 $${angle}^\\circ$${hint}` : '与磁场方向平行'}，求安培力`, b * i * l * sin, '$F=BIL\\sin\\theta$，$\\theta$ 是导线与磁场的夹角'];
    }, 25),
    calc('field-from-ampere', '由安培力求磁感应强度', 'T', (d) => {
      const [l, i, b] = [d.pick(LENGTHS), d.int(1, 10), d.pick(FIELDS)];
      return [`长 ${qty(l, 'm')} 的直导线通有 ${qty(i, 'A')} 的电流，垂直磁场放置时受到的安培力为 ${qty(b * i * l, 'N')}，求磁感应强度`, b, '$B=\\frac{F}{IL}$'];
    }, 20),
    calc('current-from-ampere', '由最大安培力求电流', 'A', (d) => {
      const [l, i, b] = [d.pick(LENGTHS), d.int(1, 10), d.pick(FIELDS)];
      return [`长 ${qty(l, 'm')} 的直导线放在磁感应强度为 ${qty(b, 'T')} 的匀强磁场中，受到的最大安培力为 ${qty(b * i * l, 'N')}，求电流`, i, '垂直时最大：$F_m=BIL$'];
    }, 20),
    quiz('ampere-possible', '安培力能否为某值', YES_NO, 'word', (d) => {
      const [l, i, b, isIn] = [d.pick(LENGTHS), d.int(1, 10), d.pick(FIELDS), d.is()];
      const most = b * i * l;
      const f = most * (isIn ? d.pick([0, 0.25, 0.5, 0.75, 1]) : d.pick([1.25, 1.5, 2]));
      return { q: `${wire(l, i, b)}，方向可以改变。安培力能是 ${qty(f, 'N')} 吗？`, a: yes(isIn), note: `$0\\le F\\le BIL$，最大值为 ${qty(most, 'N')}` };
    }, 25),
    facts('magnetic-field-facts', '磁场的说法', [
      ['通电导线在磁场中一定受安培力', false, '导线与磁场平行时不受力'], ['安培力的方向总与磁场方向垂直', true, '也与电流方向垂直'], ['某处的通电导线不受安培力，该处就没有磁场', false, '可能是导线与磁场平行'], ['磁感线是闭合曲线', true, '磁体外部从 N 极到 S 极，内部从 S 极到 N 极'], ['两条磁感线可以相交', false, '一点的磁场只有一个方向'], ['同向的平行电流互相吸引', true, '反向的互相排斥'], ['磁感应强度由 $F$ 和 $IL$ 决定', false, '$B=\\frac{F}{IL}$ 是比值定义，$B$ 由磁场本身决定'],
    ]),
  ]),
  group('magnetic-flux', '磁通量', [
    calc('flux-perpendicular', '平面与磁场垂直', 'Wb', (d) => {
      const [s, b] = [d.pick([0.1, 0.2, 0.5, 1, 2]), d.pick(FIELDS)];
      return [`面积为 ${qty(s, 'm²')} 的线圈放在磁感应强度为 ${qty(b, 'T')} 的匀强磁场中，线圈平面与磁感线垂直，求磁通量`, b * s, '$\\Phi=BS$'];
    }, 14),
    calc('flux-normal-angle', '由法线的夹角求磁通量', 'Wb', (d) => {
      const [s, b, [angle, cos]] = [d.pick([0.1, 0.2, 0.5, 1, 2]), d.pick(FIELDS), d.pick([[60, 0.5], [37, 0.8], [53, 0.6], [90, 0]])];
      const hint = angle === 37 || angle === 53 ? `（$\\cos${angle}^\\circ=${cos}$）` : '';
      return [`面积为 ${qty(s, 'm²')} 的线圈放在磁感应强度为 ${qty(b, 'T')} 的匀强磁场中，线圈平面的法线与磁场的夹角为 $${angle}^\\circ$${hint}，求磁通量`, b * s * cos, '$\\Phi=BS\\cos\\theta$，$\\theta$ 是法线与磁场的夹角'];
    }, 25),
    calc('flux-plane-angle', '由平面的夹角求磁通量', 'Wb', (d) => {
      const [s, b, [angle, sin]] = [d.pick([0.1, 0.2, 0.5, 1, 2]), d.pick(FIELDS), d.pick([[30, 0.5], [37, 0.6], [53, 0.8], [0, 0]])];
      const hint = angle === 37 || angle === 53 ? `（$\\sin${angle}^\\circ=${sin}$）` : '';
      return [`面积为 ${qty(s, 'm²')} 的线圈放在磁感应强度为 ${qty(b, 'T')} 的匀强磁场中，线圈平面与磁场${angle ? `的夹角为 $${angle}^\\circ$${hint}` : '平行'}，求磁通量`, b * s * sin, '平面与磁场的夹角为 $\\alpha$ 时，$\\Phi=BS\\sin\\alpha$'];
    }, 25),
    calc('flux-flipped', '翻转时磁通量的变化', 'Wb', (d) => {
      const [s, b, isHalf] = [d.pick([0.1, 0.2, 0.5, 1, 2]), d.pick(FIELDS), d.is()];
      return [`面积为 ${qty(s, 'm²')} 的线圈与磁感应强度为 ${qty(b, 'T')} 的匀强磁场垂直，把它翻转 $${isHalf ? 180 : 90}^\\circ$，求磁通量变化量的大小`, b * s * (isHalf ? 2 : 1), isHalf ? '磁感线从另一面穿过，磁通量由 $BS$ 变为 $-BS$' : '翻转后平面与磁场平行，磁通量为零'];
    }, 30),
  ]),
]);

export const induction = group('induction', '电磁感应', [
  group('faraday', '法拉第电磁感应定律', [
    calc('emf-from-flux', '由磁通量的变化求电动势', 'V', (d) => {
      const [n, a, b, t] = [d.pick([1, 10, 50, 100, 200]), ...d.shuffled([0.1, 0.2, 0.3, 0.4, 0.5, 0.6]).slice(0, 2), d.pick([0.1, 0.2, 0.5])] as [number, number, number, number];
      return [`${n === 1 ? '单' : `$${n}$ `}匝线圈在 ${qty(t, 's')} 内，磁通量从 ${qty(a, 'Wb')} 均匀变为 ${qty(b, 'Wb')}，求感应电动势的大小`, (n * Math.abs(b - a)) / t, '$E=n\\frac{\\Delta\\Phi}{\\Delta t}$'];
    }, 30),
    calc('emf-from-rate', '由磁通量的变化率求电动势', 'V', (d) => {
      const [n, rate] = [d.pick([1, 10, 20, 50, 100, 200]), d.pick([0.1, 0.2, 0.5, 1, 2, 5])];
      return [`${n === 1 ? '单' : `$${n}$ `}匝线圈中磁通量的变化率为 ${qty(rate, 'Wb/s')}，求感应电动势的大小`, n * rate, '$E=n\\frac{\\Delta\\Phi}{\\Delta t}$'];
    }, 14),
    calc('emf-from-field-change', '由磁场的变化求电动势', 'V', (d) => {
      const [n, s, a, more, t] = [d.pick([10, 50, 100]), d.pick([0.1, 0.2, 0.5]), d.pick([0.1, 0.2]), d.pick([0.1, 0.2, 0.4]), d.pick([0.1, 0.2])];
      return [`$${n}$ 匝、面积为 ${qty(s, 'm²')} 的线圈与磁场垂直，磁感应强度在 ${qty(t, 's')} 内从 ${qty(a, 'T')} 均匀增大到 ${qty(a + more, 'T')}，求感应电动势`, (n * s * more) / t, '$E=nS\\frac{\\Delta B}{\\Delta t}$'];
    }, 45),
    calc('motional-emf', '切割磁感线的电动势', 'V', (d) => {
      const [b, l, v] = [d.pick(FIELDS), d.pick(LENGTHS), d.int(1, 20)];
      return [`长 ${qty(l, 'm')} 的导体棒在磁感应强度为 ${qty(b, 'T')} 的匀强磁场中以 ${qty(v, 'm/s')} 的速度垂直切割磁感线，求感应电动势`, b * l * v, '$E=BLv$'];
    }, 16),
    calc('motional-current', '切割磁感线的电流', 'A', (d) => {
      const [b, l, v, r] = [d.pick([0.2, 0.5, 1]), d.pick([0.2, 0.5, 1]), d.int(1, 10) * 2, d.pick([0.5, 1, 2, 4])];
      return [`导轨间距为 ${qty(l, 'm')}，磁感应强度为 ${qty(b, 'T')}，导体棒以 ${qty(v, 'm/s')} 的速度垂直切割磁感线，回路的总电阻为 ${qty(r, 'Ω')}，求感应电流`, (b * l * v) / r, '① $E=BLv$；② $I=\\frac{E}{R}$'];
    }, 30),
    calc('rail-pull', '匀速拉动导体棒的拉力', 'N', (d) => {
      const [b, l, v, r] = [d.pick([0.5, 1, 2]), d.pick([0.5, 1]), d.int(1, 10) * 2, d.pick([0.5, 1, 2])];
      return [`导轨光滑，间距为 ${qty(l, 'm')}，磁感应强度为 ${qty(b, 'T')}，导体棒以 ${qty(v, 'm/s')} 的速度匀速运动，回路的总电阻为 ${qty(r, 'Ω')}，求拉力`, (b * b * l * l * v) / r, '拉力等于安培力：$F=\\frac{B^2L^2v}{R}$'];
    }, 45),
    formula('rail-symbols', '导轨上的导体棒', 'B、L、v、R', (d) => d.pick<[string, string, string]>([
      ['求感应电动势', 'BLv', '$E=BLv$'], ['求感应电流', '\\frac{BLv}{R}', '$I=\\frac{E}{R}$'], ['求拉力的大小', '\\frac{B^2L^2v}{R}', '匀速时拉力等于安培力 $BIL$'], ['求拉力的功率', '\\frac{B^2L^2v^2}{R}', '$P=Fv$'], ['求电阻的热功率', '\\frac{B^2L^2v^2}{R}', '$P=I^2R$，等于拉力的功率'], ['求前进距离 $L$ 的过程中通过电阻的电荷量', '\\frac{BL^2}{R}', '$q=\\frac{\\Delta\\Phi}{R}$，$\\Delta\\Phi=BL\\cdot L$'],
    ].map(([ask, a, note]) => [`磁感应强度为 $B$，光滑导轨的间距为 $L$，导体棒以速度 $v$ 匀速运动，电阻为 $R$，其余电阻不计，${ask}`, a, note] as [string, string, string])), 45),
    formula('brake-symbols', '电磁制动', 'B、L、v、R、m、f', (d) => d.pick<[string, string, string]>([
      ['$ab$ 边刚进入磁场时，求感应电动势', 'BLv', '$E=BLv$'], ['$ab$ 边刚进入磁场时，求感应电流', '\\frac{BLv}{R}', '$I=\\frac{E}{R}$'], ['$ab$ 边刚进入磁场时，求安培力', '\\frac{B^2L^2v}{R}', '$F=BIL$'], ['$ab$ 边刚进入磁场时，求加速度的大小', '\\frac{B^2L^2v+fR}{mR}', '安培力与阻力同向：$a=\\frac{F+f}{m}$'], ['速度减为 $\\frac{v}{2}$（仍在进入磁场）时，求安培力', '\\frac{B^2L^2v}{2R}', '安培力与速度成正比'], ['线框完全在磁场中时，求加速度的大小', '\\frac{f}{m}', '磁通量不变，没有感应电流'],
    ].map(([ask, a, note]) => [`${BRAKE}${ask}`, a, note] as [string, string, string])), 60),
    calc('induced-charge', '通过线框的电荷量', 'C', (d) => {
      const [n, flux, r] = [d.pick([1, 10, 100]), d.pick([0.01, 0.02, 0.05, 0.1]), d.pick([0.5, 1, 2, 5])];
      return [`${n === 1 ? '单' : `$${n}$ `}匝线圈的总电阻为 ${qty(r, 'Ω')}，磁通量改变了 ${qty(flux, 'Wb')}，求通过线圈的电荷量`, (n * flux) / r, '$q=\\frac{n\\Delta\\Phi}{R}$，与时间无关'];
    }, 25),
    scale('emf-scale', '电动势与安培力的倍数', (d) => {
      const n = d.pick([2, 3, 4]);
      const [q, a, note] = d.pick<[string, number, string]>([
        [`导体棒切割磁感线，速度变为原来的 $${n}$ 倍，感应电动势变为原来的多少倍？`, n, '$E=BLv$'], [`导体棒切割磁感线，速度变为原来的 $${n}$ 倍，安培力变为原来的多少倍？`, n, '$F=\\frac{B^2L^2v}{R}$'], [`导体棒切割磁感线，磁感应强度变为原来的 $${n}$ 倍，安培力变为原来的多少倍？`, n * n, '$F=\\frac{B^2L^2v}{R}$'], [`导体棒切割磁感线，速度变为原来的 $${n}$ 倍，拉力的功率变为原来的多少倍？`, n * n, '$P=\\frac{B^2L^2v^2}{R}$'],
      ]);
      return [q, a, note];
    }, 25),
  ]),
  group('induction-conditions', '感应电流的产生', [
    situations('has-current', '有没有感应电流', '输入“有”或“没有”（也可输入 y / n）。', ([
      ['闭合线圈在匀强磁场中平行于磁感线移动', false, '磁通量不变'], ['闭合线圈在匀强磁场中垂直于磁感线平移，始终在磁场内', false, '磁通量不变'], ['闭合线圈在匀强磁场中绕垂直于磁场的轴转动', true, '磁通量随角度变化'], ['闭合线圈正在进入匀强磁场', true, '磁通量增大'], ['线圈 $A$ 通有恒定电流，静止放在线圈 $B$ 中不动', false, '磁通量不变'], ['线圈 $A$ 通有电流，正从线圈 $B$ 中拔出', true, '磁通量减小'],
      ['接通线圈 $A$ 的开关的瞬间，闭合线圈 $B$ 中', true, '磁通量增大'], ['断开线圈 $A$ 的开关的瞬间，闭合线圈 $B$ 中', true, '磁通量减小'], ['线圈 $A$ 的开关断开，移动它的滑动变阻器，闭合线圈 $B$ 中', false, '$A$ 中没有电流'], ['线圈 $A$ 的开关闭合，移动它的滑动变阻器，闭合线圈 $B$ 中', true, '$A$ 中的电流改变'], ['不闭合的线圈中，磁通量正在变化', false, '有感应电动势，但没有感应电流'],
    ] as [string, boolean, string][]).map(([q, has, note]) => [q, has ? ['有', 'y', 'yes'] : ['没有', '无', 'n', 'no'], note]), 25),
    facts('induction-facts', '电磁感应的说法', [
      ['闭合回路的磁通量变化时，回路中就有感应电流', true, '这是产生感应电流的条件'], ['磁通量越大，感应电动势越大', false, '取决于磁通量的变化率'], ['磁通量变化越快，感应电动势越大', true, '$E=n\\frac{\\Delta\\Phi}{\\Delta t}$'], ['磁通量为零时，感应电动势一定为零', false, '此时变化率可能最大'], ['只要导体在磁场中运动，就有感应电流', false, '还要闭合，并且磁通量改变'], ['感应电流的磁场总是阻碍磁通量的变化', true, '楞次定律'], ['感应电流的磁场总与原磁场方向相反', false, '磁通量减小时，两者同向'],
    ]),
    facts('rail-facts', '导轨与导体棒的说法', ([
      ['导线匀速运动时，拉力等于安培力', true, '合力为零'], ['安培力的方向与导线的运动方向相反', true, '阻碍相对运动'], ['导线的速度越大，所需的拉力越小', false, '$F=\\frac{B^2L^2v}{R}$'], ['撤去拉力后，导线做匀减速直线运动', false, '安培力随速度减小，加速度也减小'], ['撤去拉力后，导线做减速运动直到停止', true, '动能变为电热'], ['导线匀速运动时，拉力做的功全部变为电热', true, '动能不变'], ['导轨上不在闭合回路内的部分也有感应电流', false, '电流只在闭合回路中'], ['导线匀速运动时，回路中没有感应电流', false, '回路的面积在改变'],
    ] as [string, boolean, string][]).map(([text, isTrue, note]) => [`${RAILS}，在水平拉力作用下运动。${text}`, isTrue, note])),
  ]),
  group('lenz-law', '楞次定律', [
    quiz('magnet-and-coil', '磁铁与线圈的作用', '输入“吸引”或“排斥”（也可输入 a / r）。', 'word', (d) => {
      const isNear = d.is();
      return { q: `条形磁铁的 ${d.pick(['N', 'S'])} 极${d.pick(isNear ? ['靠近', '插入'] : ['远离', '拔出'])}闭合线圈，线圈与磁铁互相吸引还是排斥？`, a: isNear ? ['排斥', '相互排斥', 'r'] : ['吸引', '相互吸引', 'a'], note: '来拒去留' };
    }, 12),
    quiz('ring-area', '圆环的面积趋势', '输入“扩张”或“收缩”（也可输入 e / c）。', 'word', (d) => {
      const [isMore, way] = [d.is(), d.pick(['磁感应强度', '穿过它的磁通量', '产生磁场的电流'])];
      return { q: `闭合金属圆环放在垂直于环面的磁场中，${way}${isMore ? '增大' : '减小'}，圆环的面积有什么趋势？`, a: isMore ? ['收缩', '缩小', '减小', 'c'] : ['扩张', '扩大', '增大', 'e'], note: '增缩减扩，阻碍磁通量的变化' };
    }, 14),
    quiz('frame-near-wire', '通电长直导线旁的线框', '输入“靠近”或“远离”（也可输入 n / f）。', 'word', (d) => {
      const [isMore, side] = [d.is(), d.pick(['左侧', '右侧', '上方', '下方'])];
      return { q: `闭合线框放在通电长直导线的${side}，与导线在同一平面内，导线中的电流均匀${isMore ? '增大' : '减小'}，线框会靠近还是远离导线？`, a: isMore ? ['远离', 'f'] : ['靠近', 'n'], note: '电流增大时磁通量增大，线框向磁场弱的地方移动，反之则靠近' };
    }, 20),
    quiz('induced-field-direction', '感应电流的磁场方向', '输入“相同”或“相反”（也可输入 s / o）。', 'word', (d) => {
      const isMore = d.is();
      const how = d.pick(isMore ? ['磁感应强度增大', '线圈正在进入磁场', '磁铁靠近线圈', '穿过线圈的磁通量增大'] : ['磁感应强度减小', '线圈正在离开磁场', '磁铁远离线圈', '穿过线圈的磁通量减小']);
      return { q: `${how}，感应电流的磁场与原磁场方向相同还是相反？`, a: isMore ? ['相反', 'o'] : ['相同', 's'], note: '增反减同' };
    }, 12),
  ]),
]);
