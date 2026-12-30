import { group, NUMBER, quiz, VALUE } from '../quiz';
import { fr, root, signed, sum, surd, term } from '../tools';
import { radians, sineParts } from './trigEquations';
import { ALL, exact, NAMES } from './trigonometry';

const CARTESIAN = '输入 x、y 的方程。';
const POLAR = '输入极坐标方程，例如 rho=2cos(theta)。';
/** The same equation with the letter that is on each keyboard. */
const withR = (equation: string) => [equation, equation.replace(/\\rho/g, 'r')];
const BASE = '$x=\\rho\\cos\\theta$，$y=\\rho\\sin\\theta$，$\\rho^2=x^2+y^2$';
/** One of the coordinates of a place with a special angle. */
const part = (size: number, isRoot: boolean, angle: number) => {
  const [sign, square] = sineParts(angle);
  return surd(fr(sign * size, 2), square * (isRoot ? 2 : 1));
};

export const polar = group('polar-coordinates', '极坐标', [
  quiz('polar-to-point', '极坐标化直角坐标', '输入点的坐标 (x, y)。', 'tuple', (d) => {
    const [angle, size] = [d.pick(ALL), d.int(1, 8)];
    const isRoot = angle % 90 === 45 && d.is();
    return { q: `点的极坐标为 $\\left(${isRoot ? surd(size, 2) : size},${radians(angle)}\\right)$，求直角坐标`, a: `(${part(size, isRoot, angle + 90)},${part(size, isRoot, angle)})`, note: '$x=\\rho\\cos\\theta$，$y=\\rho\\sin\\theta$' };
  }, 40),
  quiz('point-to-polar', '直角坐标化极坐标', '输入 (rho, theta)，其中 rho>0，0≤theta<2pi。', 'tuple', (d) => {
    const [angle, size] = [d.pick(ALL), d.int(1, 6)];
    // An angle such as 45 degrees gets a root as its distance, so the point has whole numbers.
    const isRoot = angle % 90 === 45;
    return { q: `点的直角坐标为 $\\left(${part(size * 2, isRoot, angle + 90)},${part(size * 2, isRoot, angle)}\\right)$，求极坐标`, a: `(${isRoot ? surd(size * 2, 2) : size * 2},${radians(angle)})`, note: '$\\rho=\\sqrt{x^2+y^2}$，$\\tan\\theta=\\frac{y}{x}$，由点所在的象限定 $\\theta$' };
  }, 50),
  quiz('polar-same-point', '极坐标的其他写法', '输入 theta，其中 0≤theta<2pi。', 'value', (d) => {
    const [angle, size, isMinus, turns] = [d.pick(ALL), d.int(1, 8), d.is(), d.pick([-1, 1])];
    const shown = isMinus ? angle : angle + 360 * turns;
    return { q: `点 $\\left(${isMinus ? -size : size},${radians(shown)}\\right)$ 也可以写成 $\\left(${size},\\theta\\right)$，求 $\\theta$`, a: radians(isMinus ? (angle + 180) % 360 : angle), note: isMinus ? '$(-\\rho,\\theta)$ 与 $(\\rho,\\theta+\\pi)$ 是同一点' : '$\\theta$ 加上或减去 $2\\pi$ 的整数倍，点不变' };
  }, 35),
  quiz('polar-distance', '极坐标两点间的距离', VALUE, 'value', (d) => {
    const [a, b, between, start] = [d.int(1, 8), d.int(1, 8), d.pick([60, 90, 120, 180]), d.pick([0, 15, 30, 45, 60, 90])];
    return { q: `求 $A\\left(${a},${radians(start)}\\right)$ 与 $B\\left(${b},${radians(start + between)}\\right)$ 的距离`, a: root(a * a + b * b - { 60: 1, 90: 0, 120: -1, 180: -2 }[between]! * a * b), note: `夹角为 $${radians(between)}$，用余弦定理：$d^2=\\rho_1^2+\\rho_2^2-2\\rho_1\\rho_2\\cos(\\theta_2-\\theta_1)$` };
  }, 60),
  quiz('polar-triangle-area', '极坐标求三角形面积', VALUE, 'value', (d) => {
    const [a, b, between, start] = [d.int(1, 8), d.int(1, 8), d.pick([30, 45, 60, 90, 120, 135, 150]), d.pick([0, 15, 30, 45, 60, 90])];
    return { q: `$O$ 为极点，$A\\left(${a},${radians(start)}\\right)$，$B\\left(${b},${radians(start + between)}\\right)$，求 $\\triangle OAB$ 的面积`, a: surd(fr(a * b, 4), sineParts(between)[1]), note: '$S=\\frac{1}{2}\\rho_1\\rho_2\\sin(\\theta_2-\\theta_1)$' };
  }, 50),
  quiz('polar-line-to-xy', '极坐标的直线', CARTESIAN, 'value', (d) => {
    const [name, k] = [d.pick(NAMES), d.other(-8, 8)];
    if (name !== 'tan') return { q: `$\\rho\\${name}\\theta=${k}$`, a: `${name === 'cos' ? 'x' : 'y'}=${k}`, note: BASE };
    const angle = d.pick([30, 45, 60, 120, 135, 150]);
    return { q: `$\\theta=${radians(angle)}$（$\\rho$ 可以为负）`, a: `y=${exact('tan', angle)!.replace(/^(-?)1$/, '$1')}x`, note: '过极点的直线，斜率为 $\\tan\\theta$' };
  }, 30),
  quiz('polar-slanted-line', '一般的直线', CARTESIAN, 'value', (d) => {
    const [isSine, angle, k] = [d.is(), d.pick([30, 45, 60, -30, -45, -60]), d.int(1, 6)];
    const near = Math.abs(angle);
    const [c, s] = { 30: ['\\sqrt{3}', ''], 45: ['', ''], 60: ['', '\\sqrt{3}'] }[near]!;
    const sign = angle < 0 ? -1 : 1;
    const right = near === 45 ? surd(k, 2) : 2 * k;
    const text = `\\rho\\${isSine ? 'sin' : 'cos'}\\left(\\theta${angle < 0 ? '-' : '+'}${radians(near)}\\right)=${k}`;
    // With 45 degrees, both factors are one over the root of 2.
    const left = isSine ? sum([1, `${c}y`], [sign, `${s}x`]) : sum([1, `${c}x`], [-sign, `${s}y`]);
    return { q: `$${text}$`, a: `${left}=${right}`, note: `先用两角和差公式展开，再代入 ${BASE}` };
  }, 80),
  quiz('polar-circle-to-xy', '极坐标的圆', CARTESIAN, 'value', (d) => {
    const [name, k] = [d.pick(['sin', 'cos']), d.other(-10, 10)];
    if (d.is(0.2)) return { q: `$\\rho=${Math.abs(k)}$`, a: `x^2+y^2=${k * k}`, note: '$\\rho^2=x^2+y^2$' };
    return { q: `$\\rho=${term(k, `\\${name}\\theta`)}$`, a: `x^2+y^2=${term(k, name === 'cos' ? 'x' : 'y')}`, note: '两边同乘以 $\\rho$，再用 $\\rho^2=x^2+y^2$' };
  }, 45),
  quiz('polar-circle-center', '圆心与半径', '输入圆心的直角坐标与半径，例如 (1,0), 1。', 'parts', (d) => {
    const [a, b] = [d.other(-4, 4), d.other(-4, 4)];
    const [m, n, r] = d.pick([[a, 0, `${Math.abs(a)}`], [0, b, `${Math.abs(b)}`], [a, b, root(a * a + b * b)]] as [number, number, string][]);
    return { q: `求圆 $\\rho=${sum([2 * m, '\\cos\\theta'], [2 * n, '\\sin\\theta'])}$ 的圆心与半径`, a: `(${m},${n}),\\,${r}`, note: `$x^2+y^2=${sum([2 * m, 'x'], [2 * n, 'y'])}$，再配方` };
  }, 60),
  quiz('line-to-polar', '直线化极坐标方程', POLAR, 'value', (d) => {
    const [a, b, c] = [d.int(1, 4), d.other(-4, 4), d.other(-9, 9)];
    return { q: `$${sum([a, 'x'], [b, 'y'], [c, ''])}=0$`, a: withR(`\\rho=\\frac{${-c}}{${sum([a, '\\cos\\theta'], [b, '\\sin\\theta'])}}`), note: BASE };
  }, 45),
  quiz('circle-to-polar', '圆化极坐标方程', POLAR, 'value', (d) => {
    const [name, k] = [d.pick(['x', 'y']), d.other(-10, 10)];
    return { q: `$x^2+y^2${signed(k).replace(/1$/, (one) => (Math.abs(k) === 1 ? '' : one))}${name}=0$`, a: withR(`\\rho=${term(-k, `\\${name === 'x' ? 'cos' : 'sin'}\\theta`)}`), note: `${BASE}，两边除以 $\\rho$` };
  }, 45),
  quiz('polar-chord', '射线截圆的弦长', VALUE, 'value', (d) => {
    const [name, k, angle] = [d.pick<'sin' | 'cos'>(['sin', 'cos']), d.int(1, 10), d.pick([30, 45, 60])];
    const [, square] = sineParts(name === 'sin' ? angle : angle + 90);
    return { q: `射线 $\\theta=${radians(angle)}$（$\\rho\\ge0$）与圆 $\\rho=${term(k, `\\${name}\\theta`)}$ 交于极点和点 $P$，求 $|OP|$`, a: surd(fr(k, 2), square), note: '把 $\\theta$ 代入圆的方程，$\\rho$ 就是 $|OP|$' };
  }, 40),
  quiz('rose-petals', '玫瑰线的花瓣数', NUMBER, 'number', (d) => {
    const [name, n, k] = [d.pick(['sin', 'cos']), d.int(2, 9), d.int(1, 5)];
    return { q: `曲线 $\\rho=${term(k, `\\${name} ${n}\\theta`)}$ 有几个花瓣？`, a: n % 2 ? n : 2 * n, note: '$n$ 为奇数时有 $n$ 个，为偶数时有 $2n$ 个' };
  }, 20),
]);
