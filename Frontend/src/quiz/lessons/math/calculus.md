# limit_compute | 求极限：约分、有理化、单侧

## 要点

- **先代入**。分母不为 $0$ 时，代入的值就是极限。得到 $\dfrac{0}{0}$ 时，先变形再代入。
- **约去公因式**：$x\to a$ 时为 $\dfrac{0}{0}$，说明分子、分母都含因式 $x-a$。例：$\lim\limits_{x\to2}\dfrac{x^2+x-6}{x^2-4}=\lim\limits_{x\to2}\dfrac{(x-2)(x+3)}{(x-2)(x+2)}=\dfrac{5}{4}$。
- **根式有理化**：分子、分母同乘共轭的式子。例：$\dfrac{\sqrt{3x+4}-2}{x}=\dfrac{3x}{x(\sqrt{3x+4}+2)}=\dfrac{3}{\sqrt{3x+4}+2}$，$x\to0$ 时为 $\dfrac{3}{4}$。
- **单侧极限**：$x\to a^-$ 用 $x<a$ 的一段，$x\to a^+$ 用 $x>a$ 的一段，再代入 $a$。两侧极限相等时，极限才存在。

## 易错

- 看到 $\dfrac{0}{0}$ 就说极限不存在或等于 $0$。
- 因式分解的符号错：$x\to-1$ 时，公因式是 $x+1$。
- 有理化后，忘了分母也乘了共轭的式子。

# limit_facts | 极限的意义与夹逼定理

## 要点

- $\lim\limits_{x\to a}f(x)$ 只看 $a$ **附近**的值，与 $f(a)$ 是什么、有没有定义都无关。
- **极限存在**的条件：左极限与右极限都存在，**而且相等**。例：$\dfrac{|x|}{x}$ 在 $0$ 处左为 $-1$、右为 $1$，极限不存在。
- $\dfrac{0}{0}$ 是未定式：极限可以存在，也可以不存在，要变形后再看。
- $f$、$g$ 的极限都**存在**时，和、积的极限才等于极限的和、积。都不存在时，和的极限仍可能存在，如 $g=-f$。
- **夹逼定理**：$g\le f\le h$，且 $g$、$h$ 有相同的极限 $L$，则 $f$ 的极限也是 $L$。例：$|x\sin\dfrac{1}{x}|\le|x|$，所以 $x\to0$ 时 $x\sin\dfrac{1}{x}\to0$。
- $\sin\dfrac{1}{x}$ 在 $0$ 附近不断振荡，没有极限。

## 易错

- 用 $f(a)$ 代替极限：只有连续时才相等。
- 把“左右极限都存在”当成“极限存在”。

# continuity | 连续与间断点

## 要点

- **$f$ 在 $a$ 处连续**：$\lim\limits_{x\to a}f(x)=f(a)$。左极限、右极限、函数值三个都相等。
- **分段函数求 $k$**：在分界点处，令两段的值相等，解 $k$。例：$x<3$ 时为 $x^2-1$，$x\ge3$ 时为 $kx+2$：$8=3k+2$，$k=2$。
- **补充定义**：先约去公因式求极限，再令 $f(a)$ 等于它。例：$\dfrac{x^2-9}{x-3}$ 在 $3$ 处的极限为 $6$，$f(3)=k+1$：$k=5$。
- **间断点的类型**：
  - **可去**：极限存在，但不等于 $f(a)$ 或 $f(a)$ 没有定义。分子、分母有公因式 $x-a$。
  - **跳跃**：左右极限都存在，但不相等。分段函数中常见。
  - **无穷**：趋于无穷。只有分母为 $0$。

## 易错

- 求出极限就当成 $k$：还要看 $f(a)$ 的式子，如 $k+1$。
- 分母为 $0$ 就说是无穷间断点：先看能不能约分。

# special_limits | 重要极限

## 要点

- $x\to0$ 时：
  - $\dfrac{\sin x}{x}\to1$，$\dfrac{\tan x}{x}\to1$；
  - $\dfrac{1-\cos x}{x^2}\to\dfrac{1}{2}$；
  - $\dfrac{e^x-1}{x}\to1$，$\dfrac{\ln(1+x)}{x}\to1$；
  - $(1+x)^{\frac{1}{x}}\to e$。
- **把 $x$ 换成 $ax$**，实际就是用 $\sin ax\approx ax$，$1-\cos ax\approx\dfrac{a^2x^2}{2}$，$e^{ax}-1\approx ax$，$\ln(1+ax)\approx ax$。
  - 例：$\dfrac{\sin5x}{\sin3x}\to\dfrac{5}{3}$。
  - 例：$\dfrac{1-\cos4x}{3x^2}\to\dfrac{16}{2\cdot3}=\dfrac{8}{3}$。
  - 例：$\dfrac{e^{-2x}-1}{8x}\to-\dfrac{1}{4}$。
- **$1$ 的无穷次幂**：$(1+ax)^{\frac{b}{x}}\to e^{ab}$。例：$(1+2x)^{\frac{5}{x}}\to e^{10}$。

## 易错

- $1-\cos ax$ 中忘了把 $a$ 平方，或忘了 $\dfrac{1}{2}$。
- 把 $(1+ax)^{\frac{b}{x}}$ 的极限写成 $1$：底趋于 $1$，但指数趋于无穷。
- 这些近似只在 $x\to0$ 时成立。

# derivative_concept | 导数的定义

## 要点

- **平均变化率** $\dfrac{f(b)-f(a)}{b-a}$，是割线的斜率。例：$f(x)=x^2+3x$ 在 $[1,4]$ 上：$\dfrac{28-4}{3}=8$。
- **导数** $f'(a)=\lim\limits_{h\to0}\dfrac{f(a+h)-f(a)}{h}$，是切线的斜率，也是瞬时变化率。位移的导数是速度。
- **由定义求极限**：$\lim\limits_{h\to0}\dfrac{f(a+kh)-f(a)}{mh}=\dfrac{k}{m}f'(a)$，因为 $\dfrac{f(a+kh)-f(a)}{kh}\to f'(a)$。例：$f'(1)=6$：$\dfrac{f(1-2h)-f(1)}{3h}\to-\dfrac{2}{3}\cdot6=-4$。
- **可导一定连续，连续不一定可导**。例：$|x|$ 在 $0$ 处连续，左导数为 $-1$，右导数为 $1$，不可导。$\sqrt[3]{x}$ 在 $0$ 处切线竖直，也不可导。
- 但 $x|x|$ 在 $0$ 处可导：差商为 $|h|$，趋于 $0$。
- $f'(a)=0$ 不一定是极值，如 $x^3$ 在 $0$ 处。

## 易错

- 由定义求极限时，$k$ 的负号丢了，或把 $k$、$m$ 弄反。
- 看到绝对值就说不可导：要算左右两边的差商。

# limit_epsilon_delta | 极限的精确定义

## 要点

- **$\lim\limits_{x\to a}f(x)=L$ 的意思**：对**每个** $\varepsilon>0$，都**存在** $\delta>0$，使 $0<|x-a|<\delta$ 时 $|f(x)-L|<\varepsilon$。
- 先给出 $\varepsilon$（要多近），再找 $\delta$（$x$ 要多近）。$\delta$ 可以依赖于 $\varepsilon$。
- **一次函数** $f(x)=ax+b$：$|f(x)-L|=|a||x-x_0|<\varepsilon$，所以最大的 $\delta=\dfrac{\varepsilon}{|a|}$。例：$f(x)=-4x+1$，$\varepsilon=2$：$\delta=\dfrac{2}{4}=\dfrac{1}{2}$。
- 一个 $\delta$ 合适时，**更小**的 $\delta$ 也合适。但 $\varepsilon$ 变小时，要求变高，原来的 $\delta$ 可能不够。
- $0<|x-a|$ 排除了 $x=a$，所以极限与 $f(a)$ 无关。
- **$L$ 不是极限**：只要有**一个** $\varepsilon$ 找不到 $\delta$。
- $x\to+\infty$ 时，用“存在 $M$，当 $x>M$ 时”代替 $\delta$。

## 易错

- 只对一个 $\varepsilon$ 验证，就说证明了极限。
- 乘以 $|a|$ 而不是除以 $|a|$。
- $a$ 为负时，$\delta$ 写成负数。

# derivative_rules | 求导的基本法则

## 要点

- **幂函数** $(x^n)'=nx^{n-1}$，$n$ 可以是负数或分数；常数的导数为 $0$；和与常数倍逐项求导。
- 例：$f(x)=4x^3-x^2+6x-9$，$f'(x)=12x^2-2x+6$。
- **先写成幂**：$\dfrac{k}{x^n}=kx^{-n}$，$\sqrt{x}=x^{\frac{1}{2}}$。
  - 例：$\dfrac{5}{x^2}=5x^{-2}$，导数为 $-10x^{-3}=-\dfrac{10}{x^3}$。
  - 例：$2x\sqrt{x}=2x^{\frac{3}{2}}$，导数为 $3x^{\frac{1}{2}}=3\sqrt{x}$。
- **乘积** $(fg)'=f'g+fg'$。例：$f=2$，$g=5$，$f'=3$，$g'=-1$：$15-2=13$。
- **商** $\left(\dfrac{u}{v}\right)'=\dfrac{u'v-uv'}{v^2}$。例：$\dfrac{2x+1}{x-3}$：$\dfrac{2(x-3)-(2x+1)}{(x-3)^2}=\dfrac{-7}{(x-3)^2}$。

## 易错

- 乘积的导数写成 $f'g'$。
- 商的分子顺序弄反：先是 $u'v$，再减 $uv'$。
- 负指数减 $1$：$-2-1=-3$，不是 $-1$。

# definite_integral | 定积分的意义

## 要点

- $\displaystyle\int_a^bf(x)\,\mathrm{d}x$ 是曲线与 $x$ 轴之间的**有向面积**：上方为正，下方为负。
- **用图形求**：
  - 一次函数：梯形或三角形。例：$\displaystyle\int_0^2(3x+1)\,\mathrm{d}x$：两底为 $1$ 与 $7$，高为 $2$，面积为 $\dfrac{(1+7)\cdot2}{2}=8$。
  - $|x-c|$：两个三角形。例：$\displaystyle\int_0^5|x-3|\,\mathrm{d}x=\dfrac{9}{2}+\dfrac{4}{2}=\dfrac{13}{2}$。
  - $\sqrt{r^2-x^2}$ 在 $[-r,r]$ 上：半圆，$\dfrac{\pi r^2}{2}$。
- **黎曼和** $\sum f(x_i)\Delta x$：$\Delta x=\dfrac{b-a}{n}$，取每一份的左端点或右端点。例：$[0,6]$ 分 $3$ 份，$f=x^2$，左端点为 $0,2,4$：$(0+4+16)\cdot2=40$。
- **性质**：区间可以相加；常数可以提出；交换上下限变号，$\displaystyle\int_b^a=-\int_a^b$；$\displaystyle\int_a^b(kf+c)\,\mathrm{d}x=k\int_a^bf\,\mathrm{d}x+c(b-a)$。

## 易错

- 黎曼和忘了乘 $\Delta x$。
- 左端点的和包含了 $b$，右端点的和包含了 $a$。
- 上下限反了，却没有变号。

# intermediate_value | 介值定理与最值定理

## 要点

- **介值定理**：$f$ 在 $[a,b]$ 上**连续**，$f(a)$ 与 $f(b)$ **异号**，则 $(a,b)$ 内至少有一个零点。
- 用法：把方程移到一边，设为 $f(x)=0$，再看两端的符号。例：$x^3+x-3=0$：$f(1)=-1<0$，$f(2)=7>0$，所以 $(1,2)$ 内有解。
- **没有连续就不成立**。例：$\dfrac{1}{x}$ 在 $-1$ 与 $1$ 处异号，但没有零点。
- **同号时不能判断**。例：$x^2-1$ 在 $\pm2$ 处都为正，却有两个零点。
- **最值定理**：**闭**区间上的**连续**函数一定有最大值与最小值。开区间上不一定，如 $y=x$ 在 $(0,1)$ 上没有最大值。
- **奇数次**的实系数多项式至少有一个实根，因为两端趋于相反的无穷。

## 易错

- 题目没有说连续，就用了定理。
- 由两端同号说没有零点。

# tangent_line | 切线与法线

## 要点

- **切线** $y-f(a)=f'(a)(x-a)$：点是 $(a,f(a))$，斜率是 $f'(a)$。
- 例：$y=x^3-2x$，$x=2$：$f(2)=4$，$f'(x)=3x^2-2$，$f'(2)=10$。切线为 $y-4=10(x-2)$，即 $y=10x-16$。
- **法线**与切线垂直，斜率为 $-\dfrac{1}{f'(a)}$。上例为 $-\dfrac{1}{10}$。
- **已知斜率求切点**：解 $f'(x)=k$，再代入**原来的函数**求 $y$。例：$y=x^2-3x$，斜率为 $5$：$2x-3=5$，$x=4$，$y=16-12=4$，切点为 $(4,4)$。

## 易错

- 把 $x=a$ 代入 $f'$ 求 $y$ 坐标：$y$ 坐标用 $f$，斜率用 $f'$。
- 法线的斜率忘了负号，或忘了取倒数。
- $a$ 为负数时，$x-a$ 的符号写错。

# chain_rule | 链式法则

## 要点

- **$(f(g(x)))'=f'(g(x))\cdot g'(x)$**：先对外层求导，里面不变；再乘以里层的导数。
- **幂** $(u^n)'=nu^{n-1}u'$。例：$(4x-1)^5$：$5(4x-1)^4\cdot4=20(4x-1)^4$。
- **根式** $(\sqrt{u})'=\dfrac{u'}{2\sqrt{u}}$。例：$\sqrt{3x^2+1}$：$\dfrac{6x}{2\sqrt{3x^2+1}}=\dfrac{3x}{\sqrt{3x^2+1}}$。
- **由函数值求**：$h(x)=f(g(x))$，$h'(a)=f'(g(a))\cdot g'(a)$。例：$g(1)=2$，$g'(1)=5$，$f'(1)=7$，$f'(2)=-3$：$h'(1)=f'(2)\cdot5=-15$。

## 易错

- 忘了乘里层的导数。
- $f'$ 代入了 $a$，而不是 $g(a)$：上例中不用 $f'(1)$。
- 里层也一起求导，写成 $f'(g'(x))$。

# derivative_monotonicity | 用导数求单调区间

## 要点

- $f'(x)>0$ 时递增，$f'(x)<0$ 时递减。步骤：求导 → 因式分解 → 解不等式。
- **三次函数**：$f'$ 是二次函数，设两根为 $x_1<x_2$。首项系数为正时，两根**之外** $f'>0$，两根**之间** $f'<0$；首项系数为负时相反。
- 例：$f(x)=2x^3-3x^2-12x$，$f'(x)=6x^2-6x-12=6(x+1)(x-2)$。递增：$(-\infty,-1)$ 与 $(2,+\infty)$；递减：$(-1,2)$。
- **含 $e^x$**：$((x+a)e^x)'=(x+a+1)e^x$。$e^x>0$，所以只看 $x+a+1$ 的符号。例：$(x-3)e^x$：$f'(x)=(x-2)e^x$，在 $(2,+\infty)$ 递增，在 $(-\infty,2)$ 递减。

## 易错

- 首项系数为负时，仍按“两根之外递增”写。
- $(x+a)e^x$ 求导时，漏了 $x+a$ 的导数产生的一项 $e^x$。
- 看错问的是递增还是递减。

# mean_value_theorem | 中值定理

## 要点

- **拉格朗日中值定理**：$f$ 在 $[a,b]$ 上连续，在 $(a,b)$ 内可导，则存在 $c\in(a,b)$，使 $f'(c)=\dfrac{f(b)-f(a)}{b-a}$。
- **求 $c$**：解这个方程，只留 $(a,b)$ 内的解。
  - 二次函数的 $c$ 总是区间的**中点** $\dfrac{a+b}{2}$。
  - 例：$x^3$ 在 $[0,6]$ 上：$3c^2=\dfrac{216}{6}=36$，$c=\sqrt{12}=2\sqrt{3}$。
- **由导数估计**：$f'(x)\le M$ 时，$f(b)\le f(a)+M(b-a)$。例：$f(1)=2$，$f'\le3$：$f(5)$ 最大为 $2+3\cdot4=14$。
- **罗尔定理**：再加上 $f(a)=f(b)$，则某处 $f'(c)=0$。所以可导函数的相邻两个零点之间，$f'$ 至少有一个零点。
- **推论**：$f'=0$ 则 $f$ 为常数；$f'=g'$ 则 $f$ 与 $g$ 相差一个**常数**。
- $|\sin a-\sin b|\le|a-b|$，因为 $|\cos c|\le1$。

## 易错

- 条件不满足也用定理：$|x|$ 在 $[-1,1]$ 上不可导。
- 以为 $c$ 是唯一的，或者是端点。

# limits_at_infinity | 趋于无穷时的极限

## 要点

- **有理函数**：分子、分母同除以 $x$ 的最高次幂，低次项趋于 $0$。次数相同时，极限为首项系数之比。例：$\dfrac{6x^2-1}{-4x^2+5}\to-\dfrac{3}{2}$。分子的次数低时极限为 $0$。
- **$x\to-\infty$ 与根式**：$\sqrt{x^2}=|x|=-x$。例：$\dfrac{\sqrt{25x^2+x}}{3x}$：$x\to-\infty$ 时，分子约为 $-5x$，极限为 $-\dfrac{5}{3}$。
- **根式之差** $\infty-\infty$：有理化。$\sqrt{x^2+ax}-\sqrt{x^2+bx}=\dfrac{(a-b)x}{\sqrt{x^2+ax}+\sqrt{x^2+bx}}$，$x\to+\infty$ 时分母约为 $2x$，极限为 $\dfrac{a-b}{2}$。例：$a=8$，$b=2$：$3$。

## 易错

- $x\to-\infty$ 时忘了负号：$\sqrt{x^2}$ 总是正的，$x$ 是负的。
- $\infty-\infty$ 直接写成 $0$。
- 有理函数中把常数项的比当成极限。

# derivative_functions | 三角、指数与对数函数的导数

## 要点

- **三角**：$(\sin x)'=\cos x$，$(\cos x)'=-\sin x$，$(\tan x)'=\dfrac{1}{\cos^2x}=\sec^2x$。
- **指数**：$(e^x)'=e^x$，$(a^x)'=a^x\ln a$。**对数**：$(\ln x)'=\dfrac{1}{x}$，$(\ln u)'=\dfrac{u'}{u}$。
- **里面是 $ax$，就乘 $a$**。例：$(4\cos3x)'=-12\sin3x$，$(-2e^{-4x})'=8e^{-4x}$。
- 例：$\ln(5x^2+3)$ 的导数为 $\dfrac{10x}{5x^2+3}$。
- **乘积** $(uv)'=u'v+uv'$。例：$(x^2\sin5x)'=2x\sin5x+5x^2\cos5x$。
- **复合**：先认出最外层的函数，再一层一层向里。例：$(\ln x)^3$ 的外层是三次方，导数为 $3(\ln x)^2\cdot\dfrac{1}{x}$；$\ln(\sin x)$ 的外层是 $\ln$，导数为 $\dfrac{\cos x}{\sin x}$；$e^{\sqrt{x}}$ 的导数为 $e^{\sqrt{x}}\cdot\dfrac{1}{2\sqrt{x}}$。

## 易错

- $(\cos x)'$ 的负号丢了。
- $(3^x)'$ 写成 $x\cdot3^{x-1}$：指数是变量，不是幂函数。
- 忘了乘里层的导数。

# implicit_differentiation | 隐函数求导

## 要点

- 把 $y$ 看成 $x$ 的函数，方程两边对 $x$ 求导，再解出 $y'$。
- 含 $y$ 的项要乘 $y'$：$(y^2)'=2yy'$，$(y^3)'=3y^2y'$，$(xy)'=y+xy'$。
- 例：$x^2+xy+y^2=7$，点 $(1,2)$：$2x+y+xy'+2yy'=0$。代入：$2+2+y'+4y'=0$，$y'=-\dfrac{4}{5}$。
- 例：$x^3+y^3-3xy=3$，点 $(1,2)$：$3x^2+3y^2y'-3(y+xy')=0$。代入：$3+12y'-6-3y'=0$，$y'=\dfrac{1}{3}$。
- **先代入点的坐标，再解 $y'$**，比先化出一般的式子快。

## 易错

- $(xy)'$ 只写了 $xy'$，漏了 $y$。
- 对 $y^2$ 求导忘了乘 $y'$。
- 右边的常数没有求导：常数的导数为 $0$。

# extrema | 极值与最值

## 要点

- **极值点**：先解 $f'(x)=0$，再看 $f'$ 的符号。**由正变负为极大，由负变正为极小**。
- **三次函数**，$f'$ 的两根为 $x_1<x_2$：首项系数为正时，$x_1$ 处极大，$x_2$ 处极小；为负时相反。例：$f'(x)=6(x+2)(x-3)$：$x=-2$ 处极大，$x=3$ 处极小。
- **闭区间上的最值**：算出**端点**的值与区间内驻点的值，再比较大小。
- 例：$f(x)=x^3-12x$ 在 $[0,3]$ 上：$f'(x)=3(x^2-4)$，区间内的驻点为 $x=2$。$f(0)=0$，$f(2)=-16$，$f(3)=-9$：最大值为 $0$，最小值为 $-16$。

## 易错

- 忘了比较端点。
- 用了区间**外**的驻点，如上例的 $x=-2$。
- 题目求极值点的 $x$，却写了函数值；求最值，却写了 $x$。

# linear_approximation | 线性近似与微分

## 要点

- **用切线代替曲线**：$f(a+h)\approx f(a)+f'(a)h$，$h$ 很小。例：$f(3)=5$，$f'(3)=-2$：$f(3.1)\approx5-2\cdot0.1=4.8$。
- **近似求根**：$\sqrt{a^2+h}\approx a+\dfrac{h}{2a}$。例：$\sqrt{38}$：$a=6$，$h=2$，$6+\dfrac{2}{12}=\dfrac{37}{6}$。
- $h$ 可以为负：$f(a-0.1)$ 中 $h=-0.1$。
- **相对误差**：$y=kx^n$ 时，$\dfrac{\mathrm{d}y}{y}=n\dfrac{\mathrm{d}x}{x}$，长度的相对误差**乘以次数**。面积 $n=2$，体积 $n=3$。例：长度的误差为 $2\%$，体积的误差约为 $6\%$，表面积约为 $4\%$。

## 易错

- $h$ 的符号错。
- $\dfrac{h}{2a}$ 中漏了 $2$，或除以了 $a^2$。
- 球的表面积是面积，乘 $2$，不是 $3$。

# related_rates | 相关变化率

## 要点

- 步骤：① 写出各个量之间的方程；② 两边对**时间** $t$ 求导；③ **最后**才代入题目的数值。
- **圆与球**：$S=\pi r^2$，$S'=2\pi rr'$；$V=\dfrac{4}{3}\pi r^3$，$V'=4\pi r^2r'$。例：球的半径每秒增加 $2$，$r=3$：$V'=4\pi\cdot9\cdot2=72\pi$。
- **滑动的梯子**：$x^2+y^2=L^2$，求导得 $xx'+yy'=0$，$|y'|=\dfrac{x}{y}x'$。例：长 $10$，$x=6$，$x'=2$：$y=8$，下降的速度为 $\dfrac{6}{8}\cdot2=\dfrac{3}{2}$。
- **注水的圆锥**：$V=\dfrac{1}{3}\pi r^2h$，先用 $r=ch$ 消去 $r$，$V=\dfrac{\pi c^2}{3}h^3$，再求导 $V'=\pi c^2h^2h'$，所以 $h'=\dfrac{V'}{\pi(ch)^2}$，就是流量除以水面的面积。例：$c=\dfrac{1}{2}$，$V'=6$，$h=4$：$h'=\dfrac{6}{4\pi}=\dfrac{3}{2\pi}$。

## 易错

- 求导之前就代入数值：变化的量会变成常数。
- 梯子的题忘了先用勾股定理求 $y$。
- 圆锥的题把 $r$ 当成常数。

# second_derivative | 二阶导数、凹凸与拐点

## 要点

- **$f''>0$**：图象向上弯（像杯子），切线在下方。**$f''<0$**：向下弯，切线在上方。
- **拐点**：$f''=0$ **且变号**的点。例：$y=x^3-3x^2+4x$：$y''=6x-6$，$x=1$，$y=1-3+4=2$，拐点为 $(1,2)$。
- **三次函数** $ax^3+bx^2+\cdots$ 的拐点在 $x=-\dfrac{b}{3a}$。$a>0$ 时，它的左边 $f''<0$，右边 $f''>0$；$a<0$ 时相反。
- **二阶导数判别**，$f'(a)=0$ 时：$f''(a)<0$ 为极大，$f''(a)>0$ 为极小，$f''(a)=0$ **不能判断**。例：$x^3$、$x^4$、$-x^4$ 在 $0$ 处都有 $f''=0$，结果却不同。

## 易错

- $f''>0$ 记成极大：向上弯的最低点，是**极小**。
- 拐点的 $y$ 坐标代入了 $y''$：要代入原来的函数。
- $a<0$ 时凹凸的方向没有反过来。

# optimization | 最优化问题

## 要点

- 步骤：① 用一个变量表示要求的量；② 求导，解 $f'(x)=0$；③ 代回，求**题目要的量**。
- **围栏**：四边都用篱笆 $L$，$S=x\left(\dfrac{L}{2}-x\right)$，正方形最大，$S=\dfrac{L^2}{16}$。一边靠墙，$S=x(L-2x)$，$x=\dfrac{L}{4}$，$S=\dfrac{L^2}{8}$。例：$L=40$：$100$ 与 $200$。
- **无盖的盒子**：边长为 $a$，剪去边长为 $x$ 的正方形，$V=x(a-2x)^2$，$V'=(a-2x)(a-6x)$，$x=\dfrac{a}{6}$，$V=\dfrac{2a^3}{27}$。例：$a=6$：$x=1$，$V=16$。
- **$ax+\dfrac{b}{x}$**，$x>0$：$x=\sqrt{\dfrac{b}{a}}$，最小值为 $2\sqrt{ab}$。例：$3x+\dfrac{12}{x}$：$2\sqrt{36}=12$。
- **点 $(0,c)$ 到 $y=x^2$ 的距离**：$D^2=x^2+(y-c)^2=y+(y-c)^2$，$y\ge0$。$c\ge\dfrac{1}{2}$ 时，$y=c-\dfrac{1}{2}$，$D^2=c-\dfrac{1}{4}$。例：$c=\dfrac{5}{2}$：$D=\sqrt{\dfrac{9}{4}}=\dfrac{3}{2}$。

## 易错

- 求出 $x$ 就停了：题目要的是面积、体积或距离。
- 靠墙时仍用四条边的式子。
- 求出 $D^2$，忘了开方。

# lhopital_rule | 洛必达法则

## 要点

- **$\dfrac{0}{0}$ 或 $\dfrac{\infty}{\infty}$ 型**时，$\lim\dfrac{f}{g}=\lim\dfrac{f'}{g'}$：分子、分母**分别**求导。例：$x\to1$ 时，$\dfrac{4\ln x}{x^3-1}\to\dfrac{4/x}{3x^2}\to\dfrac{4}{3}$。
- **仍是未定式时，再用一次**。例：$x\to0$ 时，$\dfrac{2x-\sin2x}{x^3}$：$\dfrac{2-2\cos2x}{3x^2}$，$\dfrac{4\sin2x}{6x}$，极限为 $\dfrac{8}{6}=\dfrac{4}{3}$。
- **其他的未定式，先变形**：
  - $0\cdot\infty$：写成商。$x^n\ln x=\dfrac{\ln x}{x^{-n}}\to0$，$x\to0^+$，$n>0$。
  - 含 $\dfrac{1}{x}$：设 $t=\dfrac{1}{x}$。例：$x\to+\infty$ 时，$x(e^{\frac{3}{x}}-1)=\dfrac{e^{3t}-1}{t}\to3$。
  - $0^0$，$\infty^0$，$1^\infty$：取对数。$x^{nx}=e^{nx\ln x}\to e^0=1$，$x\to0^+$。
  - $\infty-\infty$：先通分，结果可以是任何值。
- **增长的快慢**，$x\to+\infty$：对数 $\ll$ 幂函数 $\ll$ 指数函数。例：$\dfrac{(\ln x)^9}{x}\to0$，$\dfrac{x^{50}}{e^x}\to0$。

## 易错

- 不是未定式也用法则，如 $\dfrac{1}{0}$ 型：结果会错。
- 当成商的导数来求。
- $\dfrac{f'}{g'}$ 没有极限时，不能说 $\dfrac{f}{g}$ 也没有：如 $\dfrac{x+\sin x}{x}\to1$，要用别的方法。

# derivative_inequalities | 用导数研究方程与不等式

## 要点

- **方程的解的个数**：求极大值与极小值，看水平线穿过图象几次。
  - $x^3-3x=m$：极大值为 $2$（$x=-1$），极小值为 $-2$（$x=1$）。$|m|<2$ 时 $3$ 个解，$|m|=2$ 时 $2$ 个，$|m|>2$ 时 $1$ 个。
  - 一般地，$x^3-3a^2x$ 的极值为 $\pm2a^3$，在 $x=\mp a$ 处。例：$x^3-12x=20$：$a=2$，极值为 $\pm16$，有 $1$ 个解。
- **$e^x=kx$**：过原点的切线为 $y=ex$。$k<0$ 时 $1$ 个解，$0\le k<e$ 时没有，$k=e$ 时 $1$ 个，$k>e$ 时 $2$ 个。
- **恒成立求 $k$**：把 $k$ 放到一边，求另一边的最小值。
  - $e^{ax}\ge kx$，$x>0$：$k\le\dfrac{e^{ax}}{x}$，最小值在 $x=\dfrac{1}{a}$ 处，为 $ae$。例：$a=3$：$k$ 最大为 $3e$。
  - $x-a\ln x\ge k$：最小值在 $x=a$ 处，为 $a-a\ln a$。
- **常用的不等式**：$e^x\ge1+x$；$\ln x\le x-1$；$x>0$ 时 $\ln(1+x)<x$，$\sin x<x$，$e^x>1+x+\dfrac{x^2}{2}$；$0<x<\dfrac{\pi}{2}$ 时 $\tan x>x$。
- $\dfrac{\ln x}{x}$ 在 $x=e$ 处最大，为 $\dfrac{1}{e}$，所以 $e^\pi>\pi^e$。

## 易错

- $|m|=2$ 时数成 $3$ 个：相切的点只算一个解。
- 恒成立时取了最大值：$\ge k$ 恒成立，$k$ 不大于**最小值**。

# taylor_polynomial | 泰勒多项式与余项

## 要点

- **$f$ 在 $a$ 处的泰勒多项式**：$f(a)+f'(a)(x-a)+\dfrac{f''(a)}{2!}(x-a)^2+\cdots$，$(x-a)^n$ 的系数为 $\dfrac{f^{(n)}(a)}{n!}$。
- 例：$f(1)=4$，$f'(1)=-2$，$f''(1)=6$：$4-2(x-1)+3(x-1)^2$。
- **在 $0$ 处的常用展开式**：
  - $e^x=1+x+\dfrac{x^2}{2!}+\dfrac{x^3}{3!}+\cdots$
  - $\sin x=x-\dfrac{x^3}{3!}+\dfrac{x^5}{5!}-\cdots$，只有奇数次
  - $\cos x=1-\dfrac{x^2}{2!}+\dfrac{x^4}{4!}-\cdots$，只有偶数次
  - $\ln(1+x)=x-\dfrac{x^2}{2}+\dfrac{x^3}{3}-\cdots$
- **把 $x$ 换成 $kx$**，$x^n$ 的系数乘以 $k^n$。例：$\sin2x$ 中 $x^3$ 的系数为 $-\dfrac{8}{6}=-\dfrac{4}{3}$；$x^2$ 的系数为 $0$。
- **拉格朗日余项**：$|R_n|\le\dfrac{M|x|^{n+1}}{(n+1)!}$，$M$ 是 $|f^{(n+1)}|$ 的上界。例：$\sin x$，$n=2$，$x=\dfrac{1}{2}$，$M=1$：$\dfrac{1}{8\cdot6}=\dfrac{1}{48}$。

## 易错

- 二阶项忘了除以 $2$。
- 余项的次数与阶乘都是 $n+1$，不是 $n$。
- $\sin$、$\cos$ 的符号是正负交替的。

# antiderivative | 原函数与不定积分

## 要点

- **幂函数** $\displaystyle\int x^n\,\mathrm{d}x=\dfrac{x^{n+1}}{n+1}+C$，$n\ne-1$；$\displaystyle\int\dfrac{\mathrm{d}x}{x}=\ln|x|+C$。
- **含 $ax$ 时，除以 $a$**：
  - $\displaystyle\int\cos ax\,\mathrm{d}x=\dfrac{1}{a}\sin ax+C$
  - $\displaystyle\int\sin ax\,\mathrm{d}x=-\dfrac{1}{a}\cos ax+C$
  - $\displaystyle\int e^{ax}\,\mathrm{d}x=\dfrac{1}{a}e^{ax}+C$
- **由条件定 $C$**：代入 $F(0)=0$。多项式时 $C=0$；但 $\cos0=1$，$e^0=1$，所以 $C$ 不一定是 $0$。
  - 例：$F'(x)=6\sin2x$，$F(0)=0$：$F(x)=-3\cos2x+C$，$C=3$，$F(x)=3-3\cos2x$。
  - 例：$F'(x)=8e^{2x}$，$F(0)=0$：$F(x)=4e^{2x}-4$。
- **由速度求位置**：$s(t)=s(0)+\displaystyle\int_0^tv\,\mathrm{d}t$。例：$v=4t+1$，$s(0)=3$：$s(2)=3+8+2=13$。
- 检查：把结果求导，应得原来的函数。

## 易错

- 乘以 $a$，而不是除以 $a$：求导时乘，积分时除。
- $\sin$ 的积分忘了负号。
- 以为 $F(0)=0$ 时 $C$ 总是 $0$。

# logarithmic_differentiation | 对数求导法

## 要点

- **底与指数都含 $x$**，如 $x^x$，不能用幂函数或指数函数的公式。先取对数。
- 步骤：$y=u^v$ → $\ln y=v\ln u$ → 两边求导 $\dfrac{y'}{y}=(v\ln u)'$ → $y'=u^v(v\ln u)'$。
- 例：$y=x^x$：$\ln y=x\ln x$，$\dfrac{y'}{y}=\ln x+1$，$y'=x^x(\ln x+1)$。
- 例：$y=x^{\sin x}$：$y'=x^{\sin x}\left(\cos x\ln x+\dfrac{\sin x}{x}\right)$。
- 许多因式相乘、相除时也可以用：$\ln$ 把积变为和。

## 易错

- 写成 $x\cdot x^{x-1}$：指数不是常数。
- 最后忘了乘以 $y$。
- $(v\ln u)'$ 要用乘积的法则，有两项。

# derivative_inverse | 反函数的导数

## 要点

- **$g$ 是 $f$ 的反函数**：$g'(b)=\dfrac{1}{f'(a)}$，其中 $f(a)=b$。两条切线关于 $y=x$ 对称，斜率互为倒数。
- 步骤：先找 $a$，使 $f(a)=b$（试小的整数）；再求 $f'(a)$，取倒数。
- 例：$f(x)=x^3+2x+1$，求 $g'(4)$：$f(1)=4$，$f'(1)=3+2=5$，$g'(4)=\dfrac{1}{5}$。
- **反三角函数**：$(\arcsin x)'=\dfrac{1}{\sqrt{1-x^2}}$，$(\arccos x)'=-\dfrac{1}{\sqrt{1-x^2}}$，$(\arctan x)'=\dfrac{1}{1+x^2}$。
- **里面是 $\dfrac{x}{a}$**，$a>0$：$\left(\arcsin\dfrac{x}{a}\right)'=\dfrac{1}{\sqrt{a^2-x^2}}$，$\left(\arctan\dfrac{x}{a}\right)'=\dfrac{a}{a^2+x^2}$。

## 易错

- 直接求 $\dfrac{1}{f'(b)}$：要代入 $a$，不是 $b$。
- $\arctan\dfrac{x}{a}$ 的分子漏了 $a$；$\arcsin\dfrac{x}{a}$ 没有这个 $a$。
- $\arccos$ 的负号丢了。

# hyperbolic_calculus | 双曲函数的微积分

## 要点

- $\cosh x=\dfrac{e^x+e^{-x}}{2}$，$\sinh x=\dfrac{e^x-e^{-x}}{2}$。**在 $\ln a$ 处**：$\cosh(\ln a)=\dfrac{1}{2}\left(a+\dfrac{1}{a}\right)$，$\sinh(\ln a)=\dfrac{1}{2}\left(a-\dfrac{1}{a}\right)$。
- **导数**：$(\sinh x)'=\cosh x$，$(\cosh x)'=\sinh x$，$(\tanh x)'=\dfrac{1}{\cosh^2x}=1-\tanh^2x$。
- 所以 $\sinh$ 与 $\cosh$ 都满足 $y''=y$。$\cosh x$ 在 $x=0$ 处最小，为 $1$。
- 例：$f=\cosh x$，$f'(\ln5)=\sinh(\ln5)=\dfrac{1}{2}\left(5-\dfrac{1}{5}\right)=\dfrac{12}{5}$。
- **积分**：$\displaystyle\int\cosh x\,\mathrm{d}x=\sinh x+C$，$\displaystyle\int\sinh x\,\mathrm{d}x=\cosh x+C$。例：$\displaystyle\int_0^{\ln3}\sinh x\,\mathrm{d}x=\cosh(\ln3)-1=\dfrac{5}{3}-1=\dfrac{2}{3}$。
- **反双曲函数的导数**：$(\sinh^{-1}x)'=\dfrac{1}{\sqrt{x^2+1}}$，$(\cosh^{-1}x)'=\dfrac{1}{\sqrt{x^2-1}}$，$(\tanh^{-1}x)'=\dfrac{1}{1-x^2}$。

## 易错

- 像 $\cos$ 一样，给 $(\cosh x)'$ 加负号。
- 积分的下限代入 $0$ 时，忘了 $\cosh0=1$。

# fundamental_theorem | 微积分基本定理

## 要点

- **$\displaystyle\int_a^bf(x)\,\mathrm{d}x=F(b)-F(a)$**，$F'=f$。
- 例：$\displaystyle\int_1^2(3x^2-4x)\,\mathrm{d}x$：$F=x^3-2x^2$，$F(2)-F(1)=0-(-1)=1$。
- **特殊函数**：
  - $\displaystyle\int_0^{\ln b}e^{ax}\,\mathrm{d}x=\dfrac{b^a-1}{a}$，因为 $e^{a\ln b}=b^a$。例：$a=2$，$b=3$：$\dfrac{9-1}{2}=4$。
  - $\displaystyle\int_0^{\frac{\pi}{6}}\cos3x\,\mathrm{d}x=\dfrac{1}{3}\sin\dfrac{\pi}{2}=\dfrac{1}{3}$。
  - $\displaystyle\int_1^b\dfrac{k}{x}\,\mathrm{d}x=k\ln b$。
- **变上限的积分**：$\dfrac{\mathrm{d}}{\mathrm{d}x}\displaystyle\int_a^xf(t)\,\mathrm{d}t=f(x)$，与常数 $a$ 无关。
  - $x$ 在**下**限：变号，得 $-f(x)$。
  - 上限为 $u(x)$：$f(u)\cdot u'$。例：$\displaystyle\int_0^{x^2}\cos(t^3)\,\mathrm{d}t$ 的导数为 $2x\cos(x^6)$。

## 易错

- $F(b)-F(a)$ 中，$F(a)$ 为负时减号没有变。
- 上限为 $x^2$ 时，忘了乘 $2x$，或忘了把 $x^2$ 代入 $t$。
- $\sin$ 的原函数为 $-\cos$，代入 $0$ 时不是 $0$。

# substitution | 换元积分法

## 要点

- **找出一个式子 $u$，它的导数也在被积函数中**（可以差一个常数倍）。设 $u=g(x)$，$\mathrm{d}u=g'(x)\,\mathrm{d}x$。**上下限也要换成 $u$ 的值**。
- **幂**：$\displaystyle\int_0^1x(x^2+1)^3\,\mathrm{d}x$，$u=x^2+1$，$x\,\mathrm{d}x=\dfrac{1}{2}\,\mathrm{d}u$，$u$ 从 $1$ 到 $2$：$\dfrac{1}{2}\cdot\dfrac{2^4-1}{4}=\dfrac{15}{8}$。
- **指数**：$\displaystyle\int_0^bxe^{kx^2}\,\mathrm{d}x=\dfrac{e^{kb^2}-1}{2k}$。
- **对数**：$\displaystyle\int\dfrac{u'}{u}\,\mathrm{d}x=\ln|u|+C$。
  - $\displaystyle\int_0^1\dfrac{x}{x^2+3}\,\mathrm{d}x=\dfrac{1}{2}\ln\dfrac{4}{3}$。
  - $\displaystyle\int_0^{\frac{\pi}{2}}\dfrac{\cos x}{2+\sin x}\,\mathrm{d}x=\ln\dfrac{3}{2}$。
  - 含 $\dfrac{\ln x}{x}$：设 $u=\ln x$。$\displaystyle\int_1^{e^3}\dfrac{\ln x}{x}\,\mathrm{d}x=\dfrac{9}{2}$。
- **一次式**：$\displaystyle\int_0^1\sqrt{8x+1}\,\mathrm{d}x$，$u=8x+1$ 从 $1$ 到 $9$：$\dfrac{1}{8}\cdot\dfrac{2}{3}(27-1)=\dfrac{13}{6}$。

## 易错

- 换了元，却用了原来的上下限。
- 忘了 $\mathrm{d}u$ 中的系数，如 $x\,\mathrm{d}x=\dfrac{1}{2}\,\mathrm{d}u$。
- $u$ 的下限不一定是 $0$：$x=0$ 时 $u=x^2+1=1$。

# area_between_curves | 曲线之间的面积

## 要点

- **面积 $=\displaystyle\int_a^b(\text{上}-\text{下})\,\mathrm{d}x$**。步骤：解方程求交点 → 判断哪一条在上 → 积分。
- **抛物线与直线**，$x^2$ 的系数为 $\pm1$，两交点相距 $h$：面积为 $\dfrac{h^3}{6}$。系数为 $a$ 时，再乘 $|a|$。例：$y=x^2$ 与 $y=2x+3$：$x^2-2x-3=0$，交点为 $-1$ 与 $3$，$h=4$，面积为 $\dfrac{64}{6}=\dfrac{32}{3}$。
- **两条幂函数曲线** $kx^m$ 与 $kx^n$，$0<m<n$：在 $0$ 与 $1$ 之间，次数**低**的在上方，面积为 $k\left(\dfrac{1}{m+1}-\dfrac{1}{n+1}\right)$。例：$x^2$ 与 $x^3$：$\dfrac{1}{3}-\dfrac{1}{4}=\dfrac{1}{12}$。
- **对 $y$ 积分**：曲线写成 $x=g(y)$ 时，用 $\displaystyle\int(\text{右}-\text{左})\,\mathrm{d}y$。例：$x=y^2$ 与 $x=y+2$：交点为 $y=-1$ 与 $y=2$，$h=3$，面积为 $\dfrac{27}{6}=\dfrac{9}{2}$。

## 易错

- 上下弄反：面积为负时，交换两条曲线。
- 对 $y$ 积分时，上下限用了 $x$ 的值。
- $0$ 与 $1$ 之间，以为次数高的更大。

# integral_average | 积分的平均值

## 要点

- **$f$ 在 $[a,b]$ 上的平均值**为 $\dfrac{1}{b-a}\displaystyle\int_a^bf(x)\,\mathrm{d}x$。例：$f(x)=3x^2+2x$ 在 $[1,3]$ 上：积分为 $(27+9)-(1+1)=34$，平均值为 $\dfrac{34}{2}=17$。
- 意思：高为平均值、底为 $b-a$ 的长方形，与曲线下的面积相等。
- **积分中值定理**：$f$ 连续时，存在 $c$，使 $f(c)$ 等于平均值。
- 例：$f(x)=x^2$ 在 $[0,b]$ 上：平均值为 $\dfrac{1}{b}\cdot\dfrac{b^3}{3}=\dfrac{b^2}{3}$，$c=\dfrac{b}{\sqrt{3}}=\dfrac{\sqrt{3}b}{3}$。$b=3$ 时，$c=\sqrt{3}$。

## 易错

- 忘了除以 $b-a$。
- 用 $\dfrac{f(a)+f(b)}{2}$：只有一次函数时才正确。
- 求 $c$ 时写了平均值：还要解 $f(c)=$ 平均值。

# integration_by_parts | 分部积分法

## 要点

- **$\displaystyle\int u\,\mathrm{d}v=uv-\int v\,\mathrm{d}u$**。选择 $u$，使它求导后变简单。
- **幂乘指数或三角**：$u=x$。
  - 例：$\displaystyle\int_0^1xe^x\,\mathrm{d}x=\left[xe^x\right]_0^1-\int_0^1e^x\,\mathrm{d}x=e-(e-1)=1$。
  - 一般地，$\displaystyle\int xe^{ax}\,\mathrm{d}x=\left(\dfrac{x}{a}-\dfrac{1}{a^2}\right)e^{ax}+C$。
  - 例：$\displaystyle\int_0^{\frac{\pi}{2}}x\cos x\,\mathrm{d}x=\left[x\sin x\right]_0^{\frac{\pi}{2}}-\int_0^{\frac{\pi}{2}}\sin x\,\mathrm{d}x=\dfrac{\pi}{2}-1$。
- **含对数**：$u=\ln x$，其余为 $\mathrm{d}v$。
  - $\displaystyle\int\ln x\,\mathrm{d}x=x\ln x-x+C$。例：$\displaystyle\int_1^2\ln x\,\mathrm{d}x=2\ln2-1$。
  - $\displaystyle\int_1^ex^n\ln x\,\mathrm{d}x=\dfrac{ne^{n+1}+1}{(n+1)^2}$。例：$n=1$：$\dfrac{e^2+1}{4}$。

## 易错

- 对 $x^n\ln x$ 选了 $u=x^n$：$\ln x$ 不容易积分。
- $v$ 忘了除以 $a$：$e^{ax}$ 的原函数为 $\dfrac{1}{a}e^{ax}$。
- 忘了代入 $uv$ 的下限；$\displaystyle\int_0^be^{ax}\,\mathrm{d}x$ 中 $e^0=1$，不是 $0$。

# integration_partial_fractions | 部分分式积分

## 要点

- **两个一次因式**：$\dfrac{1}{(x+a)(x+b)}=\dfrac{1}{b-a}\left(\dfrac{1}{x+a}-\dfrac{1}{x+b}\right)$，所以积分为 $\dfrac{1}{b-a}\ln\left|\dfrac{x+a}{x+b}\right|+C$。
- 例：$\displaystyle\int_0^1\dfrac{\mathrm{d}x}{(x+1)(x+3)}=\dfrac{1}{2}\left(\ln\dfrac{2}{4}-\ln\dfrac{1}{3}\right)=\dfrac{1}{2}\ln\dfrac{3}{2}$。
- **分子的次数不低于分母时，先做除法**：$\dfrac{x+c}{x+a}=1+\dfrac{c-a}{x+a}$。
- 例：$\displaystyle\int_0^1\dfrac{x+5}{x+2}\,\mathrm{d}x=\int_0^1\left(1+\dfrac{3}{x+2}\right)\mathrm{d}x=1+3\ln\dfrac{3}{2}$。
- $\displaystyle\int_p^q\dfrac{\mathrm{d}x}{x+a}=\ln\dfrac{q+a}{p+a}$，式子为正时。

## 易错

- 忘了系数 $\dfrac{1}{b-a}$。
- 直接把 $\dfrac{x+c}{x+a}$ 拆成 $\dfrac{x}{x+a}+\dfrac{c}{x+a}$ 后，把 $\dfrac{x}{x+a}$ 积成 $x$。
- 对数的差写成商时，分子、分母弄反。

# integration_repeated_quadratic | 重复因式与二次因式的积分

## 要点

- **重复的一次因式**，分子写成 $A(x+a)+B$：$\displaystyle\int\dfrac{A(x+a)+B}{(x+a)^2}\,\mathrm{d}x=A\ln|x+a|-\dfrac{B}{x+a}+C$。
  - 例：$\displaystyle\int_0^1\dfrac{2x+5}{(x+1)^2}\,\mathrm{d}x$：$2x+5=2(x+1)+3$，结果 $2\ln2+3\left(1-\dfrac{1}{2}\right)=2\ln2+\dfrac{3}{2}$。
  - 例：$\dfrac{1}{(x+2)(x+1)^2}=\dfrac{1}{x+2}-\dfrac{1}{x+1}+\dfrac{1}{(x+1)^2}$，从 $0$ 到 $1$ 积分：$\ln\dfrac{3}{2}-\ln2+\dfrac{1}{2}=\ln\dfrac{3}{4}+\dfrac{1}{2}$。
- **不能分解的二次因式** $x^2+c^2$，拆成两项：
  - $\displaystyle\int\dfrac{x\,\mathrm{d}x}{x^2+c^2}=\dfrac{1}{2}\ln(x^2+c^2)+C$，$\displaystyle\int\dfrac{\mathrm{d}x}{x^2+c^2}=\dfrac{1}{c}\arctan\dfrac{x}{c}+C$。
  - 例：$\displaystyle\int_0^2\dfrac{x+6}{x^2+4}\,\mathrm{d}x=\dfrac{1}{2}\ln2+\dfrac{6}{2}\cdot\dfrac{\pi}{4}=\dfrac{1}{2}\ln2+\dfrac{3\pi}{4}$。
  - 例：$\dfrac{5}{(x+1)(x^2+4)}=\dfrac{1}{x+1}+\dfrac{1-x}{x^2+4}$，从 $0$ 到 $2$ 积分：$\ln3-\dfrac{1}{2}\ln2+\dfrac{\pi}{8}$。
- **有一次项时先配方**：$x^2+4x+13=(x+2)^2+9$，$\displaystyle\int_{-2}^{1}\dfrac{\mathrm{d}x}{x^2+4x+13}=\dfrac{1}{3}\arctan\dfrac{3}{3}=\dfrac{\pi}{12}$。

## 易错

- 把 $\displaystyle\int\dfrac{\mathrm{d}x}{(x+a)^2}$ 积成对数：它是 $-\dfrac{1}{x+a}+C$。
- 重复因式只拆出一项，漏了 $\dfrac{A}{x+a}$。
- $\arctan$ 前忘了 $\dfrac{1}{c}$，或 $\ln$ 前忘了 $\dfrac{1}{2}$。

# volume_revolution | 旋转体与截面的体积

## 要点

- **一般的方法**：体积 $=\displaystyle\int A(x)\,\mathrm{d}x$，$A(x)$ 是截面的面积。
- **绕 $x$ 轴，圆盘**：$V=\pi\displaystyle\int y^2\,\mathrm{d}x$。例：$y=3x$，$0\le x\le1$：$\pi\displaystyle\int_0^19x^2\,\mathrm{d}x=3\pi$。
- **两条曲线之间，圆环**：$V=\pi\displaystyle\int(R^2-r^2)\,\mathrm{d}x$。例：$y=x$ 与 $y=x^2$，$0\le x\le1$：$\pi\left(\dfrac{1}{3}-\dfrac{1}{5}\right)=\dfrac{2\pi}{15}$。
- **绕 $y$ 轴，柱壳**：$V=2\pi\displaystyle\int xy\,\mathrm{d}x$。例：$y=x^2$，$0\le x\le2$：$2\pi\displaystyle\int_0^2x^3\,\mathrm{d}x=8\pi$。
- **底面是半径为 $r$ 的圆**：截面的底边长为 $s=2\sqrt{r^2-x^2}$，$s^2=4(r^2-x^2)$，$\displaystyle\int_{-r}^rs^2\,\mathrm{d}x=\dfrac{16r^3}{3}$。
  - 截面为正方形：$\dfrac{16r^3}{3}$。例：$r=2$：$\dfrac{128}{3}$。
  - 截面为直角边在底面上的等腰直角三角形，面积为 $\dfrac{s^2}{2}$：$\dfrac{8r^3}{3}$。

## 易错

- 圆环写成 $(R-r)^2$：要分别平方再相减。
- 绕 $y$ 轴仍用了 $\pi y^2$。
- 忘了 $\pi$，或柱壳忘了 $2$。

# improper_integral | 反常积分

## 要点

- **无穷的区间**：$\displaystyle\int_a^{+\infty}f\,\mathrm{d}x=\lim_{b\to+\infty}\int_a^bf\,\mathrm{d}x$。极限存在时**收敛**，否则发散。
  - $\displaystyle\int_0^{+\infty}e^{-ax}\,\mathrm{d}x=\dfrac{1}{a}$，$a>0$。
  - $\displaystyle\int_c^{+\infty}\dfrac{\mathrm{d}x}{x^p}=\dfrac{1}{(p-1)c^{p-1}}$，$p>1$。例：$\displaystyle\int_2^{+\infty}\dfrac{6}{x^3}\,\mathrm{d}x=\dfrac{6}{2\cdot4}=\dfrac{3}{4}$。
- **函数在端点无界**：从 $t$ 开始积分，再令 $t$ 趋于端点。例：$\displaystyle\int_0^9\dfrac{\mathrm{d}x}{\sqrt{x}}=2\sqrt{9}=6$。
- **$\dfrac{1}{x^p}$ 的收敛**：在 $[1,+\infty)$ 上要 **$p>1$**；在 $(0,1]$ 上要 **$p<1$**。$p=1$ 时两边都发散。
- **比较**：$0\le f\le g$，$g$ 的积分收敛，则 $f$ 的也收敛。例：$\dfrac{1}{x^2+1}<\dfrac{1}{x^2}$；$x\ge1$ 时 $e^{-x^2}\le e^{-x}$。
- **含对数**：$\displaystyle\int_2^{+\infty}\dfrac{\mathrm{d}x}{x(\ln x)^p}$，设 $u=\ln x$，也是 $p>1$ 时收敛。$\displaystyle\int_0^1\ln x\,\mathrm{d}x=-1$，收敛。

## 易错

- $f(x)\to0$ 就说收敛：$\dfrac{1}{x}$ 是反例。
- 区间内有无界的点却没有看到：$\displaystyle\int_{-1}^1\dfrac{\mathrm{d}x}{x^2}$ 发散，不是 $-2$。
- 两种情况的 $p$ 弄反。

# trig_integrals | 正弦与余弦的积分

## 要点

- **有奇数次幂**：留下一个，其余用 $\sin^2x+\cos^2x=1$ 换掉，再换元。
  - 例：$\displaystyle\int_0^{\frac{\pi}{2}}\sin^2x\cos^3x\,\mathrm{d}x$：$u=\sin x$，$\displaystyle\int_0^1u^2(1-u^2)\,\mathrm{d}u=\dfrac{1}{3}-\dfrac{1}{5}=\dfrac{2}{15}$。
  - $\sin x$ 的次数为奇数时，设 $u=\cos x$。
- **平方**：降幂 $\sin^2x=\dfrac{1-\cos2x}{2}$，$\cos^2x=\dfrac{1+\cos2x}{2}$。在 $\pi$ 的整数倍的长度上，$\cos$ 的部分积分为 $0$，所以结果是**长度的一半**。例：$\displaystyle\int_0^{2\pi}\sin^2(3x)\,\mathrm{d}x=\pi$。
- **不同频率的乘积**，$m$、$n$ 为正整数，在 $[-\pi,\pi]$ 上：
  - $\sin mx\cos nx$ 总为 $0$（奇函数）；
  - $\sin mx\sin nx$ 与 $\cos mx\cos nx$：$m\ne n$ 时为 $0$，$m=n$ 时为 $\pi$。

## 易错

- 平方直接积成 $\dfrac{\sin^3x}{3}$。
- $\sin(4x)\cos(4x)$ 频率相同，但一个正弦、一个余弦，仍为 $0$。
- 设 $u=\cos x$ 时，$\mathrm{d}u=-\sin x\,\mathrm{d}x$ 的负号丢了。

# work_integral | 用积分求功

## 要点

- **变力做功** $W=\displaystyle\int_a^bF(x)\,\mathrm{d}x$。
- **弹簧**：$F=kx$，伸长量从 $a$ 到 $b$：$W=\dfrac{k(b^2-a^2)}{2}$。例：$k=30$，从 $1$ 到 $3$：$\dfrac{30\cdot8}{2}=120$。
- **提起绳子**：长 $L$，每米重 $w$。离上端 $x$ 处的一小段要提高 $x$，$W=\displaystyle\int_0^Lwx\,\mathrm{d}x=\dfrac{wL^2}{2}$。
- **下端挂着重 $P$ 的物体**：它要提高 $L$，再加 $PL$。例：$L=10$，$w=2$，$P=5$：$\dfrac{2\cdot100}{2}+50=150$。

## 易错

- 弹簧用了 $\dfrac{k(b-a)^2}{2}$：要分别平方再相减。
- 绳子用了 $wL\cdot L$：平均只提高一半，所以除以 $2$。
- 忘了物体的功，或把它也除以 $2$。

# center_of_mass | 质心与形心

## 要点

- **细杆**，密度为 $\rho(x)$：$\bar{x}=\dfrac{\displaystyle\int x\rho\,\mathrm{d}x}{\displaystyle\int\rho\,\mathrm{d}x}$，分母是质量。
- 例：$0\le x\le1$，$\rho=2x+3$：$\displaystyle\int_0^1(2x^2+3x)\,\mathrm{d}x=\dfrac{2}{3}+\dfrac{3}{2}=\dfrac{13}{6}$，质量为 $1+3=4$，$\bar{x}=\dfrac{13}{24}$。
- **平面区域**，$y=f(x)$ 与 $x$ 轴之间，面积为 $S$：$\bar{x}=\dfrac{1}{S}\displaystyle\int xy\,\mathrm{d}x$，$\bar{y}=\dfrac{1}{S}\displaystyle\int\dfrac{y^2}{2}\,\mathrm{d}x$。
- 例：$y=x^2$，$0\le x\le1$：$S=\dfrac{1}{3}$，$\bar{x}=3\cdot\dfrac{1}{4}=\dfrac{3}{4}$，$\bar{y}=3\cdot\dfrac{1}{10}=\dfrac{3}{10}$。
- 为什么有 $\dfrac{1}{2}$：竖直的一条高为 $y$，它自己的中心在高 $\dfrac{y}{2}$ 处。
- 检查：质心在杆或区域的范围内，偏向较重的一边。

## 易错

- $\bar{y}$ 忘了 $\dfrac{1}{2}$。
- 忘了除以质量或面积。

# trig_substitution | 三角换元

## 要点

- **含 $a^2-x^2$**：$x=a\sin\theta$，$\sqrt{a^2-x^2}=a\cos\theta$，$\mathrm{d}x=a\cos\theta\,\mathrm{d}\theta$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{\sqrt{a^2-x^2}}=\arcsin\dfrac{x}{a}+C$。
  - $\displaystyle\int_0^a\sqrt{a^2-x^2}\,\mathrm{d}x=\dfrac{\pi a^2}{4}$，四分之一圆。
  - $\displaystyle\int_0^ax^2\sqrt{a^2-x^2}\,\mathrm{d}x=a^4\int_0^{\frac{\pi}{2}}\sin^2\theta\cos^2\theta\,\mathrm{d}\theta=\dfrac{\pi a^4}{16}$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{(a^2-x^2)^{\frac{3}{2}}}=\dfrac{1}{a^2}\tan\theta+C$。例：$a=2$，从 $0$ 到 $1$：$\theta$ 到 $\dfrac{\pi}{6}$，$\dfrac{1}{4}\cdot\dfrac{\sqrt{3}}{3}=\dfrac{\sqrt{3}}{12}$。
- **含 $x^2+a^2$**：$x=a\tan\theta$，$x^2+a^2=\dfrac{a^2}{\cos^2\theta}$，$\mathrm{d}x=\dfrac{a}{\cos^2\theta}\,\mathrm{d}\theta$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{x^2+a^2}=\dfrac{1}{a}\arctan\dfrac{x}{a}+C$。例：$\displaystyle\int_0^3\dfrac{\mathrm{d}x}{x^2+9}=\dfrac{1}{3}\cdot\dfrac{\pi}{4}=\dfrac{\pi}{12}$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{(x^2+a^2)^2}=\dfrac{1}{a^3}\int\cos^2\theta\,\mathrm{d}\theta$。从 $0$ 到 $a$：$\dfrac{1}{a^3}\left(\dfrac{\pi}{8}+\dfrac{1}{4}\right)$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{(x^2+a^2)^{\frac{3}{2}}}=\dfrac{1}{a^2}\sin\theta+C$。从 $0$ 到 $a$：$\dfrac{\sqrt{2}}{2a^2}$。
- 上下限换成 $\theta$：$x=a$ 时，$a\sin\theta$ 得 $\dfrac{\pi}{2}$，$a\tan\theta$ 得 $\dfrac{\pi}{4}$。

## 易错

- $\arctan$ 前面忘了 $\dfrac{1}{a}$；$\arcsin$ 前面没有这个系数。
- 忘了换 $\mathrm{d}x$。

# secant_substitution | 含 x²-a² 的换元

## 要点

- 设 $x=\dfrac{a}{\cos\theta}$（$x\ge a$）：$\sqrt{x^2-a^2}=a\tan\theta$，$\mathrm{d}x=\dfrac{a\sin\theta}{\cos^2\theta}\,\mathrm{d}\theta$。
- **上下限**：$\cos\theta=\dfrac{a}{x}$，所以 $x=a$ 时 $\theta=0$，$x=\sqrt{2}a$ 时 $\theta=\dfrac{\pi}{4}$，$x=2a$ 时 $\theta=\dfrac{\pi}{3}$。
- 常见的四种：
  - $\displaystyle\int\dfrac{\sqrt{x^2-a^2}}{x}\,\mathrm{d}x=a\int\tan^2\theta\,\mathrm{d}\theta=a(\tan\theta-\theta)+C$。例：$a=3$，从 $3$ 到 $6$：$3\sqrt{3}-\pi$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{x\sqrt{x^2-a^2}}=\dfrac{\theta}{a}+C$。例：$a=2$，从 $2\sqrt{2}$ 到 $4$：$\dfrac{1}{2}\left(\dfrac{\pi}{3}-\dfrac{\pi}{4}\right)=\dfrac{\pi}{24}$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{x^2\sqrt{x^2-a^2}}=\dfrac{\sin\theta}{a^2}+C$。例：$a=1$，从 $1$ 到 $2$：$\dfrac{\sqrt{3}}{2}$。
  - $\displaystyle\int\dfrac{\mathrm{d}x}{\sqrt{x^2-a^2}}=\ln\left(x+\sqrt{x^2-a^2}\right)+C$。例：$a=3$，从 $3$ 到 $5$：$\ln\dfrac{5+4}{3}=\ln3$。
- 三种根式：$a^2-x^2$ 用 $a\sin\theta$，$x^2+a^2$ 用 $a\tan\theta$，$x^2-a^2$ 用 $\dfrac{a}{\cos\theta}$。

## 易错

- $\displaystyle\int\tan^2\theta\,\mathrm{d}\theta=\tan\theta-\theta+C$，因为 $\tan^2\theta=\dfrac{1}{\cos^2\theta}-1$。
- 上下限没有换成 $\theta$。
- 把 $\dfrac{1}{\sqrt{x^2-a^2}}$ 积成反正弦：那是 $\dfrac{1}{\sqrt{a^2-x^2}}$。

# reduction_formulas | 递推公式

## 要点

- **$I_n=\displaystyle\int_0^{\frac{\pi}{2}}\sin^nx\,\mathrm{d}x$**，余弦也相同：$I_n=\dfrac{n-1}{n}I_{n-2}$，$I_0=\dfrac{\pi}{2}$，$I_1=1$。
  - 例：$I_4=\dfrac{3}{4}\cdot\dfrac{1}{2}\cdot\dfrac{\pi}{2}=\dfrac{3\pi}{16}$。
  - 例：$I_5=\dfrac{4}{5}\cdot\dfrac{2}{3}\cdot1=\dfrac{8}{15}$。
  - $n$ 为偶数时含 $\pi$，为奇数时不含。
- **由分部积分得递推**：
  - $\displaystyle\int_0^1x^ne^x\,\mathrm{d}x$：$I_n=e-nI_{n-1}$。
  - $\displaystyle\int_1^e(\ln x)^n\,\mathrm{d}x$：$I_n=e-nI_{n-1}$。
  - $\displaystyle\int_0^{+\infty}x^ne^{-ax}\,\mathrm{d}x$：$I_n=\dfrac{n}{a}I_{n-1}$，两端的值为 $0$。例：$a=3$，$I_6=2I_5$。

## 易错

- 偶数次的最后忘了乘 $\dfrac{\pi}{2}$，或奇数次也乘了。
- 每次减 $2$，不是减 $1$。
- $\dfrac{n}{a}$ 中的 $n$ 是**左边**的下标。

# arc_length | 弧长与旋转曲面

## 要点

- **弧长** $\displaystyle\int_a^b\sqrt{1+y'^2}\,\mathrm{d}x$。
  - 直线 $y=kx$：$\sqrt{1+k^2}$ 乘以 $x$ 的长度。
  - 例：$y=\dfrac{2}{3}x^{\frac{3}{2}}$，$y'=\sqrt{x}$，$0\le x\le3$：$\displaystyle\int_0^3\sqrt{1+x}\,\mathrm{d}x=\dfrac{2}{3}(8-1)=\dfrac{14}{3}$。
- **悬链线** $y=\cosh x$：$\sqrt{1+\sinh^2x}=\cosh x$，从 $0$ 到 $\ln a$ 的长度为 $\sinh(\ln a)=\dfrac{1}{2}\left(a-\dfrac{1}{a}\right)$。例：$a=2$：$\dfrac{3}{4}$。
- **绕 $x$ 轴的曲面** $2\pi\displaystyle\int y\sqrt{1+y'^2}\,\mathrm{d}x$。
  - 直线 $y=kx$，$0\le x\le b$：$\pi kb^2\sqrt{1+k^2}$。例：$k=3$，$b=2$：$12\sqrt{10}\pi$。
  - **球带**，$y=\sqrt{r^2-x^2}$：$y\sqrt{1+y'^2}=r$，所以面积为 $2\pi r\cdot h$，$h$ 是 $x$ 的长度。例：$r=5$，$1\le x\le4$：$30\pi$。

## 易错

- 根号内忘了 $1$，或 $y'$ 没有平方。
- 曲面的面积写成体积的 $\pi\displaystyle\int y^2\,\mathrm{d}x$。
- $\displaystyle\int_0^b\sqrt{1+x}\,\mathrm{d}x$ 代入下限 $0$ 时，值是 $\dfrac{2}{3}$，不是 $0$。

# gamma_function | 伽马函数

## 要点

- **定义** $\Gamma(x)=\displaystyle\int_0^{+\infty}t^{x-1}e^{-t}\,\mathrm{d}t$，$x>0$。
- **$\Gamma(x+1)=x\Gamma(x)$**，所以正整数 $n$ 时 **$\Gamma(n)=(n-1)!$**。例：$\Gamma(4)=3!=6$。
- **$\Gamma\left(\dfrac{1}{2}\right)=\sqrt{\pi}$**。例：$\Gamma\left(\dfrac{7}{2}\right)=\dfrac{5}{2}\cdot\dfrac{3}{2}\cdot\dfrac{1}{2}\sqrt{\pi}=\dfrac{15}{8}\sqrt{\pi}$。
- **积分** $\displaystyle\int_0^{+\infty}x^ne^{-ax}\,\mathrm{d}x=\dfrac{n!}{a^{n+1}}$。例：$n=2$，$a=3$：$\dfrac{2}{27}$。

## 易错

- $\Gamma(n)$ 写成 $n!$：要少一个，是 $(n-1)!$。
- 半整数时，从 $x-1$ 开始乘：$\Gamma\left(\dfrac{7}{2}\right)$ 的第一个因数是 $\dfrac{5}{2}$，不是 $\dfrac{7}{2}$。
- 积分中 $a$ 的次数为 $n+1$，不是 $n$。

# parametric_calculus | 参数曲线的斜率与长度

## 要点

- **斜率** $\dfrac{\mathrm{d}y}{\mathrm{d}x}=\dfrac{y'(t)}{x'(t)}$。例：$x=t^2+1$，$y=t^3-t$，$t=2$：$\dfrac{12-1}{4}=\dfrac{11}{4}$。
- **长度** $\displaystyle\int\sqrt{x'^2+y'^2}\,\mathrm{d}t$。
  - 圆 $x=a\cos t$，$y=a\sin t$：根号为 $a$，长度为 $a$ 乘以 $t$ 的长度。
  - $x=3at^2$，$y=2at^3$：$x'=6at$，$y'=6at^2$，根号为 $6at\sqrt{1+t^2}$，从 $0$ 到 $T$ 的长度为 $2a\left((1+T^2)^{\frac{3}{2}}-1\right)$。例：$a=1$，$T=\sqrt{3}$：$2(8-1)=14$。
  - **旋轮线** $x=a(t-\sin t)$，$y=a(1-\cos t)$ 的一拱：根号为 $2a\sin\dfrac{t}{2}$，长度为 $8a$。
- **面积**：
  - 椭圆 $x=a\cos t$，$y=b\sin t$：$\pi ab$。
  - 旋轮线的一拱：$\displaystyle\int_0^{2\pi}yx'\,\mathrm{d}t=a^2\int_0^{2\pi}(1-\cos t)^2\,\mathrm{d}t=3\pi a^2$。例：$a=2$：长度为 $16$，面积为 $12\pi$。

## 易错

- 斜率写成 $\dfrac{x'}{y'}$。
- 长度的公式写成了 $\sqrt{1+y'^2}$：那是 $y=f(x)$ 时的公式。
- $3\pi a^2$ 与 $8a$ 中，面积才有 $a^2$。

# polar_calculus | 极坐标的面积与长度

## 要点

- **面积** $S=\dfrac{1}{2}\displaystyle\int\rho^2\,\mathrm{d}\theta$。上下限要使曲线**正好画一次**。
  - $\rho=2a\cos\theta$：半径为 $a$ 的圆，$\pi a^2$。例：$\rho=6\cos\theta$：$9\pi$。
  - **心形线** $\rho=a(1+\cos\theta)$：$\dfrac{3\pi a^2}{2}$。
  - **玫瑰线** $\rho=a\sin n\theta$：$n$ 为奇数时有 $n$ 瓣，$0\le\theta\le\pi$ 画完，总面积为 $\dfrac{\pi a^2}{4}$；$n$ 为偶数时有 $2n$ 瓣，$0\le\theta\le2\pi$ 画完，总面积为 $\dfrac{\pi a^2}{2}$。
  - $\rho=a\theta$，$0\le\theta\le\beta$：$\dfrac{a^2\beta^3}{6}$。
- **长度** $\displaystyle\int\sqrt{\rho^2+\rho'^2}\,\mathrm{d}\theta$。
  - $\rho=ae^\theta$：根号为 $\sqrt{2}\rho$，从 $0$ 到 $\ln b$ 的长度为 $\sqrt{2}a(b-1)$。例：$a=3$，$b=5$：$12\sqrt{2}$。
  - 心形线的全长为 $8a$。

## 易错

- 忘了 $\dfrac{1}{2}$，或 $\rho$ 没有平方。
- $\rho=2a\cos\theta$ 从 $0$ 积到 $2\pi$：圆画了两次，面积变为两倍。
- 玫瑰线的 $n$ 没有看奇偶。
