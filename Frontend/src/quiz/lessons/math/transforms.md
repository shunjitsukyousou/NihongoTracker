# fourier_coefficients | 傅里叶级数的系数

## 要点

- 周期 $2\pi$：$f(x)=\dfrac{a_0}{2}+\displaystyle\sum(a_n\cos nx+b_n\sin nx)$，
  $a_n=\dfrac{1}{\pi}\displaystyle\int_{-\pi}^{\pi}f\cos nx\,\mathrm{d}x$，$b_n=\dfrac{1}{\pi}\displaystyle\int_{-\pi}^{\pi}f\sin nx\,\mathrm{d}x$。
- **先看奇偶**：奇函数只有正弦（$a_n=0$），偶函数只有余弦与常数（$b_n=0$）。奇加偶则两者都有。例：$x^3$ 奇，$x^2$、$|x|$、$\cos x$ 偶。
- **常数项** $\dfrac{a_0}{2}$ 是 $f$ 的**平均值**。$|x|$：$\dfrac{\pi}{2}$；$x^2$：$\dfrac{\pi^2}{3}$；一半为 $0$、一半为 $k$：$\dfrac{k}{2}$。
- **常用的结果**：
  - 方波 $\pm k$（$x>0$ 为 $k$）：$b_n=\dfrac{4k}{n\pi}$，$n$ 为奇数；偶数时为 $0$。
  - $x$：$b_n=\dfrac{2(-1)^{n+1}}{n}$。例：$5x$，$n=2$：$-5$。
  - $|x|$：$a_n=-\dfrac{4}{\pi n^2}$，$n$ 为奇数；偶数时为 $0$（$n\ge1$）。
  - $x^2$：$a_n=\dfrac{4(-1)^n}{n^2}$。例：$n=3$：$-\dfrac{4}{9}$。

## 易错

- 没有看 $n$ 的奇偶：方波与 $|x|$ 的偶数项为 $0$。
- $(-1)^{n+1}$ 与 $(-1)^n$ 弄混。
- 常数项写成 $a_0$：是 $\dfrac{a_0}{2}$。

# half_range_series | 正弦级数与余弦级数

## 要点

- 只在 $(0,\pi)$ 上给出的 $f$，可以先延拓：
  - **奇延拓** → 正弦级数，$b_n=\dfrac{2}{\pi}\displaystyle\int_0^{\pi}f\sin nx\,\mathrm{d}x$；
  - **偶延拓** → 余弦级数，$a_n=\dfrac{2}{\pi}\displaystyle\int_0^{\pi}f\cos nx\,\mathrm{d}x$。
  两个级数在 $(0,\pi)$ 内的和相同。
- **常用的结果**：
  - 常数 $k$，正弦：$b_n=\dfrac{4k}{n\pi}$，$n$ 为奇数。余弦：只有常数项 $k$。
  - $kx$，正弦：$b_n=\dfrac{2k(-1)^{n+1}}{n}$。余弦：$a_n=-\dfrac{4k}{\pi n^2}$，$n$ 为奇数。例：$3x$，$a_1=-\dfrac{12}{\pi}$。
- **端点**：正弦级数在 $0$ 与 $\pi$ 处的和总为 $0$。$f(0)\ne0$ 时，奇延拓有跳跃，系数约按 $\dfrac{1}{n}$ 减小。连续函数的偶延拓是连续的，没有跳跃。
- **用途**：两端温度为 $0$ 的热方程用正弦级数，两端绝热用余弦级数。

## 易错

- 忘了前面是 $\dfrac{2}{\pi}$，不是 $\dfrac{1}{\pi}$。
- 以为正弦级数在端点处的和为 $f(0)$。

# fourier_operations | 傅里叶级数的平移、求导与积分

## 要点

- **求导**：$(\sin nx)'=n\cos nx$，系数**乘**以 $n$。例：$b_n=\dfrac{5}{n^3}$，$f'$ 中 $\cos2x$ 的系数为 $\dfrac{5}{4}$。
- **积分**：$\displaystyle\int\sin nx\,\mathrm{d}x=-\dfrac{1}{n}\cos nx$，系数**除**以 $n$，并变号。例：同一个 $f$，原函数中 $\cos2x$ 的系数为 $-\dfrac{5}{16}$。
- **平移**：
  - $f(x+\pi)$：$\sin(nx+n\pi)=(-1)^n\sin nx$，奇数项变号，偶数项不变。
  - $f\left(x+\dfrac{\pi}{2}\right)$：$\sin2x\to-\sin2x$，$\sin4x\to\sin4x$；奇数时变为余弦。
  - 平移只改变相位，$a_n^2+b_n^2$ 不变。
- **系数与光滑的程度**：有跳跃约为 $\dfrac{1}{n}$（方波），连续但有折角约为 $\dfrac{1}{n^2}$（三角波），越光滑越快。
- **逐项积分**总可以；**逐项求导**要求 $f$ 连续（周期延拓后），有跳跃时不可以。
- $f(x+\pi)=-f(x)$ 时，只有奇数次的谐波。

## 易错

- 积分时忘了负号。
- $n\pi$ 的奇偶判断错。

# fourier_convergence | 傅里叶级数的收敛与吉布斯现象

## 要点

- **分段光滑的函数**：在连续点处，级数收敛到 $f(x)$；在**跳跃点**处，收敛到左右极限的**平均值**。例：左为 $3$，右为 $-1$：$1$。
- **端点 $x=\pi$**：周期延拓后，左边是 $f(\pi^-)$，右边是 $f(-\pi^+)$，和为 $\dfrac{f(\pi^-)+f(-\pi^+)}{2}$。
  - $ax+b$：$\dfrac{(a\pi+b)+(-a\pi+b)}{2}=b$。
  - 偶函数，如 $3x^2$：两边相等，和为 $3\pi^2$。
- **吉布斯现象**：在跳跃点附近，部分和超出约为跳跃的 $9\%$。项数增加时，超出的**高度不消失**，只是位置越来越靠近跳跃点。
- **一致收敛**：$f$ 连续且分段光滑时成立；有跳跃时不可能，因为连续函数一致收敛的极限是连续的。
- 平方可积的函数，总在均方意义下收敛。

## 易错

- 端点处直接代入了 $f(\pi)$。
- 忘了周期：$x=\pi$ 也可以是跳跃点，另一边是 $(-\pi,0)$ 上的值。

# fourier_orthogonality | 三角函数系的正交性

## 要点

- 在 $[-\pi,\pi]$ 上，$1,\cos x,\sin x,\cos2x,\sin2x,\dots$ 两两正交：不同的两个相乘，积分为 $0$。
- **自己的平方**：$\displaystyle\int1^2=2\pi$，$\displaystyle\int\cos^2nx=\int\sin^2nx=\pi$。
- **能量**：平方后，交叉项都为 $0$。$\displaystyle\int_{-\pi}^{\pi}(c+a\cos mx+b\sin nx)^2\,\mathrm{d}x=2\pi c^2+\pi a^2+\pi b^2$。例：$3+2\cos x-\sin4x$：$18\pi+4\pi+\pi=23\pi$。
- **最佳的系数**是投影：$c=\dfrac{1}{\pi}\displaystyle\int f\sin nx\,\mathrm{d}x=b_n$。例：积分为 $6\pi$：$c=6$。所以傅里叶部分和是最佳的均方逼近。
- 增加项数时，原来的系数**不变**。
- **区间很重要**：$\sin x$ 与 $\cos x$ 在 $\left[0,\dfrac{\pi}{2}\right]$ 上不正交，积分为 $\dfrac{1}{2}$；$\sin x$ 与 $\sin2x$ 在 $[0,\pi]$ 上正交。

## 易错

- 常数的平方也乘了 $\pi$：是 $2\pi$。
- 系数忘了平方。

# fourier_complex | 傅里叶级数的复数形式

## 要点

- $f(x)=\displaystyle\sum_{n=-\infty}^{\infty}c_ne^{inx}$，$c_n=\dfrac{1}{2\pi}\displaystyle\int_{-\pi}^{\pi}fe^{-inx}\,\mathrm{d}x$。$c_0$ 是平均值。
- **化为复系数**，$n>0$：$c_n=\dfrac{a_n-ib_n}{2}$，$c_{-n}=\dfrac{a_n+ib_n}{2}$。例：$6\cos2x+4\sin2x$：$c_2=3-2i$，$c_{-2}=3+2i$。
- **化为实系数**：$a_n=2\,\mathrm{Re}\,c_n$，$b_n=-2\,\mathrm{Im}\,c_n$。例：$c_1=2-5i$：$a=4$，$b=10$。
- **性质**：
  - $f$ 为实函数时，$c_{-n}=\overline{c_n}$；实的偶函数，$c_n$ 为实数；实的奇函数，$c_n$ 为纯虚数。
  - $f'$ 的系数为 $inc_n$；$f(x-a)$ 的系数为 $e^{-ina}c_n$。
  - 正交要取共轭：$\displaystyle\int e^{imx}\,\overline{e^{inx}}\,\mathrm{d}x=0$，$m\ne n$。不取共轭时，$m=-n$ 的积分为 $2\pi$。

## 易错

- $b_n$ 的负号：$c_n$ 中是 $-ib_n$。
- 没有看清求的是 $c_n$ 还是 $c_{-n}$。
- 忘了除以 $2$。

# parseval | 帕塞瓦尔等式

## 要点

- **$\dfrac{1}{\pi}\displaystyle\int_{-\pi}^{\pi}f^2\,\mathrm{d}x=\dfrac{a_0^2}{2}+\sum(a_n^2+b_n^2)$**。
- **均方值**（平方的平均值）：常数的平方，加上每个振幅平方的**一半**。例：$2+3\cos x-4\sin5x$：$4+\dfrac{9}{2}+\dfrac{16}{2}=\dfrac{33}{2}$。
- **求级数的和**：选一个系数合适的 $f$。
  - $f=x$，$b_n^2=\dfrac{4}{n^2}$，左边为 $\dfrac{2\pi^2}{3}$：$\displaystyle\sum\dfrac{1}{n^2}=\dfrac{\pi^2}{6}$。
  - 方波 $\pm1$，$b_n^2=\dfrac{16}{n^2\pi^2}$，$n$ 为奇数，左边为 $2$：$\displaystyle\sum\dfrac{1}{(2n-1)^2}=\dfrac{\pi^2}{8}$。
  - $f=x^2$：$\displaystyle\sum\dfrac{1}{n^4}=\dfrac{\pi^4}{90}$。
- 分子有常数时，直接乘。例：$\displaystyle\sum\dfrac{3}{n^2}=\dfrac{\pi^2}{2}$。

## 易错

- 常数项也除以了 $2$。
- 只有奇数项时，用了 $\dfrac{\pi^2}{6}$。

# fourier_response | 周期外力的响应

## 要点

- $x''+\omega_0^2x=\displaystyle\sum b_n\sin nt$：每个谐波**分别**求响应，再相加。
- **第 $n$ 项**：设 $A\sin nt$，$(\omega_0^2-n^2)A=b_n$，**$A=\dfrac{b_n}{\omega_0^2-n^2}$**。例：$x''+10x$，$b_2=3$：$\dfrac{3}{10-4}=\dfrac{1}{2}$。$n>\omega_0$ 时，符号相反。
- **共振**：$n=\omega_0$，而且外力**含有**这个谐波。
  - $\omega_0^2$ 不是完全平方：没有共振。
  - 方波只有奇数次的谐波：$x''+16x$，$n=4$ 是偶数，没有共振；$x''+49x$，$n=7$，有共振。
  - 锯齿波含所有的谐波。

## 易错

- 写成 $n^2-\omega_0^2$，符号反了。
- 方程的系数已经是 $\omega_0^2$，不要再平方。
- 没有检查外力是否含有这个谐波。

# laplace_basic | 基本的拉普拉斯变换

## 要点

- **定义** $F(s)=\displaystyle\int_0^{+\infty}e^{-st}f(t)\,\mathrm{d}t$。
- **表**：
  - $1\to\dfrac{1}{s}$；$t^n\to\dfrac{n!}{s^{n+1}}$；
  - $e^{at}\to\dfrac{1}{s-a}$；
  - $\sin at\to\dfrac{a}{s^2+a^2}$；$\cos at\to\dfrac{s}{s^2+a^2}$。
- **线性**：常数可以提出，和可以分开。例：$4-5e^{-3t}$：$\dfrac{4}{s}-\dfrac{5}{s+3}$。$2t^3$：$\dfrac{12}{s^4}$。$3\sin2t$：$\dfrac{6}{s^2+4}$。

## 易错

- $e^{-3t}$ 的变换是 $\dfrac{1}{s+3}$：符号相反。
- $t^n$ 忘了 $n!$，或分母的次数少了 $1$。
- $\sin$ 与 $\cos$ 的分子弄反：$t=0$ 时 $\cos$ 不为 $0$，分子含 $s$。

# laplace_rules | 拉普拉斯变换的性质

## 要点

- **乘以 $e^{at}$**：$F(s)\to F(s-a)$，每个 $s$ 都换成 $s-a$，**分子也要换**。例：
  - $t^2e^{3t}$：$\dfrac{2}{(s-3)^3}$；
  - $e^{-t}\cos2t$：$\dfrac{s+1}{(s+1)^2+4}$。
- **导数**：$\mathcal{L}\{y'\}=sY-y(0)$，$\mathcal{L}\{y''\}=s^2Y-sy(0)-y'(0)$。例：$y(0)=2$，$y'(0)=-5$：$s^2Y-2s+5$。
- **乘以 $t$**：$\mathcal{L}\{tf\}=-F'(s)$。
  - $t\cos at$：$\dfrac{s^2-a^2}{(s^2+a^2)^2}$；
  - $t\sin at$：$\dfrac{2as}{(s^2+a^2)^2}$。

## 易错

- 平移时只换了分母。
- $y'(0)$ 为负时，$-y'(0)$ 变为加。
- 乘以 $t$ 时忘了负号。

# inverse_laplace | 拉普拉斯逆变换

## 要点

- **查表，先配好系数**：
  - $\dfrac{k}{s^{n+1}}\to\dfrac{k}{n!}t^n$。例：$\dfrac{12}{s^3}\to6t^2$。
  - $\dfrac{k}{s^2+a^2}\to\dfrac{k}{a}\sin at$。例：$\dfrac{10}{s^2+25}\to2\sin5t$。
  - $\dfrac{ks}{s^2+a^2}\to k\cos at$。
- **分母能分解**：用部分分式，$\dfrac{A}{s-a}+\dfrac{B}{s-b}\to Ae^{at}+Be^{bt}$。求 $A$：去掉因式 $s-a$，其余代入 $s=a$。例：$\dfrac{5s-4}{s(s-2)}$：$A=\dfrac{-4}{-2}=2$，$B=\dfrac{6}{2}=3$，$2+3e^{2t}$。
- **分母不能分解**：配方为 $(s-a)^2+b^2$，再用平移。例：$\dfrac{6}{s^2+2s+10}=\dfrac{6}{(s+1)^2+9}\to2e^{-t}\sin3t$。
  分子含 $s$ 时，也写成 $s-a$ 的式子：$\dfrac{s-a}{(s-a)^2+b^2}\to e^{at}\cos bt$。

## 易错

- $\sin$ 忘了除以 $a$。
- $(s+1)$ 对应 $e^{-t}$。

# laplace_initial_values | 用拉普拉斯变换解方程

## 要点

- **步骤**：① 两边变换，代入初值；② 解出 $Y(s)$；③ 逆变换。
- **$y''+py'+qy=0$**：$Y=\dfrac{sy(0)+y'(0)+py(0)}{s^2+ps+q}$。例：$y''+3y'+y=0$，$y(0)=2$，$y'(0)=1$：$\dfrac{2s+7}{s^2+3s+1}$。
- **$y'+ay=b$**：$Y=\dfrac{y(0)}{s+a}+\dfrac{b}{s(s+a)}$，$y=\dfrac{b}{a}+\left(y(0)-\dfrac{b}{a}\right)e^{-at}$。例：$y'+2y=6$，$y(0)=5$：$3+2e^{-2t}$。
- **初值定理** $f(0^+)=\lim\limits_{s\to\infty}sF(s)$。**终值定理** $f(+\infty)=\lim\limits_{s\to0}sF(s)$，要求极限存在。例：$F=\dfrac{3s+8}{s(s+2)}$，$sF=\dfrac{3s+8}{s+2}$：初值为 $3$，终值为 $4$。

## 易错

- 分子中漏了 $py(0)$。
- 初值与终值弄反：$s\to\infty$ 对应 $t\to0$。
- 忘了先乘 $s$。

# step_functions | 阶跃函数与延迟

## 要点

- **单位阶跃函数** $u(t-a)$：$t<a$ 时为 $0$，$t>a$ 时为 $1$。
- **延迟** $\mathcal{L}\{f(t-a)u(t-a)\}=e^{-as}F(s)$。
  - $u(t-a)\to\dfrac{e^{-as}}{s}$。例：$5u(t-3)\to\dfrac{5e^{-3s}}{s}$。
  - $(t-2)^2u(t-2)\to\dfrac{2e^{-2s}}{s^3}$。
- **$f$ 不是 $t-a$ 的函数时，先改写**：$t\,u(t-4)=(t-4)u(t-4)+4u(t-4)\to e^{-4s}\left(\dfrac{1}{s^2}+\dfrac{4}{s}\right)$。
- **逆变换**：先不看 $e^{-as}$，求出 $f(t)$，再把 $t$ 换成 $t-a$，并乘 $u(t-a)$。例：$\dfrac{6e^{-s}}{s^4}\to(t-1)^3u(t-1)$，$t=3$ 时为 $8$，$t<1$ 时为 $0$。
- **求分段函数的值**：把已经“打开”的阶跃相加。例：$3u(t-1)+2u(t-4)$：$t=2$ 时为 $3$，$t=5$ 时为 $5$。

## 易错

- $t\,u(t-4)$ 直接写成 $\dfrac{e^{-4s}}{s^2}$。
- 求值时用了 $t$，没有减去 $a$。

# delta_function | 狄拉克函数与冲激响应

## 要点

- **筛选性质** $\displaystyle\int\delta(t-a)f(t)\,\mathrm{d}t=f(a)$，$a$ 在区间内；$a$ 在区间外时为 $0$。例：$\displaystyle\int_0^5\delta(t-2)t^3\,\mathrm{d}t=8$。
- **变换** $\mathcal{L}\{\delta(t)\}=1$，$\mathcal{L}\{\delta(t-a)\}=e^{-as}$。
- **冲激响应**，$t<0$ 时 $y=0$：$Y=\dfrac{1}{\text{特征多项式}}$。
  - $y'+ay=\delta$：$e^{-at}$。
  - $y''+\omega^2y=\delta$：$\dfrac{1}{\omega}\sin\omega t$。
  - $y''+(a+b)y'+aby=\delta$：$\dfrac{1}{(s+a)(s+b)}\to\dfrac{e^{-at}-e^{-bt}}{b-a}$。例：$y''+5y'+4y$，$a=1$，$b=4$：$\dfrac{e^{-t}-e^{-4t}}{3}$。
- **性质**：$\delta$ 不是普通的函数，而是广义函数；$\delta=u'$；$\delta(kt)=\dfrac{1}{|k|}\delta(t)$；$mx''=\delta$ 使速度突然改变 $\dfrac{1}{m}$；阶跃响应是冲激响应的积分。

## 易错

- 没有检查 $a$ 是否在积分的区间内。
- $\sin\omega t$ 前忘了 $\dfrac{1}{\omega}$。

# convolution | 卷积

## 要点

- **$(f*g)(t)=\displaystyle\int_0^tf(r)g(t-r)\,\mathrm{d}r$**。
- **常用的结果**：
  - $t^m*t^n=\dfrac{m!\,n!}{(m+n+1)!}t^{m+n+1}$。例：$t*t^2=\dfrac{2}{24}t^4=\dfrac{1}{12}t^4$。
  - $1*e^{at}=\dfrac{e^{at}-1}{a}$。
  - $e^{at}*e^{at}=te^{at}$；$e^{at}*e^{bt}=\dfrac{e^{at}-e^{bt}}{a-b}$，$a\ne b$。
- **变换** $\mathcal{L}\{f*g\}=F(s)G(s)$。例：$\sin3t*\cos3t$：$\dfrac{3}{s^2+9}\cdot\dfrac{s}{s^2+9}=\dfrac{3s}{(s^2+9)^2}$。普通的乘积 $fg$ **没有**这个公式。
- **性质**：交换律、结合律、分配律都成立。$f*\delta=f$，但 $f*1=\displaystyle\int_0^tf\,\mathrm{d}r\ne f$。例：$1*1=t$。
- **零初值时，响应 $=$ 冲激响应 $*$ 输入**。

## 易错

- 把卷积当成乘积：$t*t$ 不是 $t^2$，而是 $\dfrac{t^3}{6}$。
- 阶乘的分母是 $(m+n+1)!$。

# transfer_functions | 传递函数与极点

## 要点

- **传递函数** $H(s)=\dfrac{Y(s)}{F(s)}$，零初值，它是冲激响应的变换，与初始条件无关。$y''+py'+qy=f$：$H=\dfrac{1}{s^2+ps+q}$。
- **极点**：分母的零点。例：$s^2+2s+5=0$：$-1\pm2i$。$s^2+3s=0$：$0,-3$。
- **稳定**：所有极点的**实部为负**，即在左半平面。二阶时，当且仅当 $p>0$ 且 $q>0$。
- **极点的意义**：实部给出衰减的快慢，离虚轴越近，衰减越**慢**；虚部给出振动的角频率。
- **稳态增益** $H(0)$：输入为常数 $c$，稳定系统的输出趋于 $cH(0)$。例：$H=\dfrac{1}{s^2+3s+4}$，输入 $8$：$2$。
- **频率响应**：输入 $e^{i\omega t}$，稳态输出 $H(i\omega)e^{i\omega t}$。
- **组合**：串联时相**乘**，并联时相**加**。

## 易错

- 极点为 $0$ 不算稳定：实部要小于 $0$。
- 只看了 $p>0$，没有看 $q$。

# fourier_transform | 傅里叶变换

## 要点

- **定义** $\hat{f}(w)=\displaystyle\int_{-\infty}^{\infty}f(x)e^{-iwx}\,\mathrm{d}x$。
- **表**，$a>0$：
  - $x>0$ 时 $e^{-ax}$，其余为 $0$：$\dfrac{1}{a+iw}$；
  - $e^{-a|x|}$：$\dfrac{2a}{w^2+a^2}$。例：$a=3$：$\dfrac{6}{w^2+9}$；
  - $|x|<a$ 时为 $1$，其余为 $0$：$\dfrac{2\sin aw}{w}$；
  - **高斯函数** $e^{-bx^2}$：$\sqrt{\dfrac{\pi}{b}}e^{-\frac{w^2}{4b}}$，仍是高斯函数。例：$e^{-\frac{x^2}{8}}$，$b=\dfrac{1}{8}$：$\sqrt{8\pi}e^{-2w^2}$。
- **$\hat{f}(0)=\displaystyle\int f\,\mathrm{d}x$**，就是面积。例：$|x|<4$ 时 $f=3$：$24$；$5e^{-2|x|}$：$5\cdot\dfrac{2}{2}=5$。

## 易错

- 单边与双边的指数函数弄混：单边的变换是复数。
- 矩形的宽度是 $2a$，不是 $a$。
- 高斯函数中，$b$ 与 $\dfrac{1}{b}$ 的位置弄反：$f$ 越宽，$\hat{f}$ 越窄。

# fourier_transform_rules | 傅里叶变换的性质

## 要点

- **伸缩** $f(ax)\to\dfrac{1}{|a|}\hat{f}\left(\dfrac{w}{a}\right)$。例：$\hat{f}=\dfrac{1}{w^2+2}$，$f(2x)$：$\dfrac{1}{2}\cdot\dfrac{1}{\frac{w^2}{4}+2}=\dfrac{2}{w^2+8}$。$f$ 越窄，$\hat{f}$ 越**宽**。
- **求导** $f'\to iw\hat{f}$，$f''\to-w^2\hat{f}$。求导使**高频变强**。
- **乘以 $x$**：$xf\to i\hat{f}'(w)$。例：$\hat{f}=\dfrac{1}{w^2+2}$：$-\dfrac{2iw}{(w^2+2)^2}$。
- **平移** $f(x-a)\to e^{-iaw}\hat{f}(w)$，只改变相位，$|\hat{f}|$ 不变。
- **调制** $e^{iax}f(x)\to\hat{f}(w-a)$，频谱平移。
- **对称**：$f$ 为实函数时，$\hat{f}(-w)=\overline{\hat{f}(w)}$；$f$ 为实的偶函数时，$\hat{f}$ 也是实的偶函数。

## 易错

- 伸缩时只换了 $w$，忘了 $\dfrac{1}{|a|}$。
- $f''$ 的负号丢了：$(iw)^2=-w^2$。

# fourier_inversion | 逆变换与普朗歇尔定理

## 要点

- **逆变换** $f(x)=\dfrac{1}{2\pi}\displaystyle\int_{-\infty}^{\infty}\hat{f}(w)e^{iwx}\,\mathrm{d}w$。在跳跃点处，给出左右极限的平均值。
- **$f(0)=\dfrac{1}{2\pi}\displaystyle\int\hat{f}\,\mathrm{d}w$**。例：$|w|<4$ 时 $\hat{f}=\pi$：$\dfrac{1}{2\pi}\cdot8\pi=4$。
- **普朗歇尔定理** $\displaystyle\int|f|^2\,\mathrm{d}x=\dfrac{1}{2\pi}\int|\hat{f}|^2\,\mathrm{d}w$。用来求难的积分：
  - 矩形 $|x|<a$，$\hat{f}=\dfrac{2\sin aw}{w}$：$2a=\dfrac{1}{2\pi}\displaystyle\int\dfrac{4\sin^2aw}{w^2}\,\mathrm{d}w$，所以 $\displaystyle\int_{-\infty}^{\infty}\dfrac{\sin^2aw}{w^2}\,\mathrm{d}w=\pi a$。
  - $e^{-a|x|}$，$\hat{f}=\dfrac{2a}{w^2+a^2}$：$\displaystyle\int_{-\infty}^{\infty}\dfrac{\mathrm{d}w}{(w^2+a^2)^2}=\dfrac{\pi}{2a^3}$。例：$a=2$：$\dfrac{\pi}{16}$。
- **性质**：变换两次得 $2\pi f(-x)$；$\dfrac{1}{1+x^2}\to\pi e^{-|w|}$（对偶）；$|\hat{f}(w)|\le\displaystyle\int|f|\,\mathrm{d}x$；变换是一一对应的。

## 易错

- 忘了 $\dfrac{1}{2\pi}$。
- $|\hat{f}|^2$ 中的系数 $4$ 或 $4a^2$ 没有除去。

# convolution_filters | 卷积与滤波器

## 要点

- **$(f*g)(x)=\displaystyle\int_{-\infty}^{\infty}f(y)g(x-y)\,\mathrm{d}y$，$\widehat{f*g}=\hat{f}\hat{g}$**。反过来，$fg\to\dfrac{1}{2\pi}\hat{f}*\hat{g}$。
- **高斯函数的卷积**仍是高斯函数，**方差相加**。例：$5$ 与 $2$：$7$。已知和为 $10$，一个为 $6$，另一个为 $4$。
- **两个矩形函数**，$[0,a]$ 与 $[0,b]$：$(f*g)(x)$ 是区间 $[0,a]$ 与 $[x-b,x]$ **重叠的长度**。例：$a=2$，$b=3$，$x=4$：$[0,2]$ 与 $[1,4]$，重叠 $1$。
- **滤波器**：输出为 $\hat{h}\hat{f}$，只改变每个频率的振幅与相位，**不产生新的频率**。
  - **低通**：去掉高频，信号变得平滑。移动平均（与矩形函数卷积）、与高斯函数卷积，都是低通。
  - 理想低通滤波器对应与 $\dfrac{\sin cx}{\pi x}$ 卷积。

## 易错

- 标准差相加：相加的是方差。
- 重叠的区间算错：$[x-b,x]$ 随 $x$ 移动。没有重叠时为 $0$。

# spectral_lines | 狄拉克函数的变换与谱线

## 要点

- **$\delta(x)\to1$**，含所有的频率；**$\delta(x-a)\to e^{-iaw}$**。
- **$\delta(x-a)+\delta(x+a)\to2\cos aw$**。例：$3(\delta(x-1)+\delta(x+1))$，$w=\pi$：$6\cos\pi=-6$。
- **$1\to2\pi\delta(w)$**，只有频率 $0$。**$\cos ax\to\pi(\delta(w-a)+\delta(w+a))$**，在 $\pm a$ 处各有一条谱线。$\sin ax$ 的变换是纯虚的，谱线的位置相同。
- **乘积先化为和**：$\cos at\cos bt=\dfrac{1}{2}(\cos(a-b)t+\cos(a+b)t)$，谱线在 $|a-b|$ 与 $a+b$。例：$\cos3t\cos8t$：$5$ 与 $11$。
- **周期函数**的变换只在离散的频率处不为 $0$，谱线对应傅里叶系数。
- **延迟**只改变相位，谱线的位置不变。
- **脉冲串**，间隔为 $p$，变换也是脉冲串，间隔为 $\dfrac{2\pi}{p}$。

## 易错

- 题目要正负都写时，漏了 $-a$。
- 乘积直接写了 $a$ 与 $b$。

# sampling_theorem | 采样定理与混叠

## 要点

- **采样定理**：采样频率 $f_s$ **高于最高频率的两倍**时，可以完全还原信号。例：最高 $500$ 赫兹，$f_s>1000$ 赫兹；$f_s=600$ 赫兹，信号要低于 $300$ 赫兹。
- **混叠**：采样使频谱以 $f_s$ 为间隔重复，$f$ 与 $|f-kf_s|$ 的样本相同。看起来的频率：取 $k$，使 $|f-kf_s|\le\dfrac{f_s}{2}$。例：$f_s=20$，$f=33$：$|33-40|=7$；$f=12$：$|12-20|=8$。
- **方法**：找 $f_s$ 的倍数中离 $f$ **最近**的一个，求差。
- 混叠后，不同的频率无法区分，**不能**再用滤波器还原。所以**采样之前**先用低通滤波器。
- 采样频率越高，越不容易混叠。影片中车轮倒转是混叠现象。
- 还原公式用 $\dfrac{\sin\pi x}{\pi x}$ 的平移之和，相当于理想低通滤波。

## 易错

- 乘以 $2$ 与除以 $2$ 弄反：先看给的是信号的频率还是采样频率。
- $|f-kf_s|$ 大于 $\dfrac{f_s}{2}$ 时，$k$ 取错了。

# discrete_fourier | 离散傅里叶变换

## 要点

- **$X_k=\displaystyle\sum_{j=0}^{n-1}x_je^{-\frac{2\pi ijk}{n}}$**。四点时，$e^{-\frac{2\pi i}{4}}=-i$：
  - $X_0=x_0+x_1+x_2+x_3$；
  - $X_1=(x_0-x_2)-i(x_1-x_3)$；
  - $X_2=x_0-x_1+x_2-x_3$；
  - $X_3=(x_0-x_2)+i(x_1-x_3)$。
  - 例：$x=(2,5,1,3)$：$X_0=11$，$X_1=1-2i$，$X_2=-5$，$X_3=1+2i$。
- **快速傅里叶变换**，$n=2^m$：$m=\log_2n$ 级，约 $\dfrac{n}{2}\log_2n$ 次乘法，直接计算要 $n^2$ 次。结果**相同**，只是更快。例：$n=32$：$5$ 级，$80$ 次。
- **性质**：
  - $x$ 为实数时，$X_{n-k}=\overline{X_k}$；
  - $(1,0,0,0)\to(1,1,1,1)$，$(1,1,1,1)\to(4,0,0,0)$；
  - 循环卷积变为逐点的乘积；
  - 傅里叶矩阵除以 $\sqrt{n}$ 是酉矩阵。

## 易错

- $X_1$ 与 $X_3$ 的虚部符号弄反。
- 忘了 $\dfrac{1}{2}$：$\dfrac{n}{2}\log_2n$。

# transforms_pde | 用变换解偏微分方程

## 要点

- **对 $x$ 作傅里叶变换**，对 $x$ 的导数变为乘法：$u_x\to iw\hat{u}$，$u_{xx}\to-w^2\hat{u}$。偏微分方程变为每个 $w$ 的常微分方程。
  - **热方程** $u_t=ku_{xx}$：$\hat{u}=\hat{u}(w,0)e^{-kw^2t}$。
  - **平移** $u_t+cu_x=0$：$\hat{u}=\hat{u}(w,0)e^{-icwt}$，即 $u(x,t)=f(x-ct)$。例：$u_t+2u_x=0$：$e^{-2iwt}$。
  - **波动方程**：$\hat{u}_{tt}=-c^2w^2\hat{u}$。
- **热核** $\dfrac{1}{\sqrt{4\pi kt}}e^{-\frac{x^2}{4kt}}$：方差为 **$2kt$**，面积总为 $1$，解是初始函数与热核的**卷积**。
- **初始为高斯函数**，方差相加。例：$k=2$，初始方差 $5$，$t=3$：$5+12=17$。
- **性质**：热核在 $0$ 处的高度与 $\dfrac{1}{\sqrt{t}}$ 成正比，宽度与 $\sqrt{t}$ 成正比，时间变为 $4$ 倍，宽度变为 $2$ 倍。扰动立刻传到每一点，速度无限，与波动方程不同。

## 易错

- 方差写成 $kt$，漏了 $2$。
- $u_t+cu_x=0$ 移项后，符号为负。
