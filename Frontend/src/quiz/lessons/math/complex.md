# complex_polar | 复数的三角形式与旋转

## 要点

- **三角形式**：$z=r(\cos\theta+i\sin\theta)$，$r=|z|$ 是模，$\theta$ 是辐角。
- **化为代数形式**：$a=r\cos\theta$，$b=r\sin\theta$。例：$r=7$，$\theta=\dfrac{\pi}{3}$：$\dfrac{7}{2}+\dfrac{7\sqrt{3}}{2}i$。
- **相乘**：模相乘，辐角相加。**相除**：模相除，辐角相减。
  - 辐角超出 $(-\pi,\pi]$ 时，加或减 $2\pi$。例：$\dfrac{2\pi}{3}-\left(-\dfrac{2\pi}{3}\right)=\dfrac{4\pi}{3}$，减 $2\pi$ 得 $-\dfrac{2\pi}{3}$。
- **旋转**：乘以 $\cos\theta+i\sin\theta$ 就是绕原点逆时针旋转 $\theta$。
  - 逆时针 $90^\circ$：乘以 $i$，$(a+bi)i=-b+ai$；顺时针 $90^\circ$：乘以 $-i$，$(a+bi)(-i)=b-ai$。
  - 例：$4+2i$ 逆时针旋转 $90^\circ$ 是 $-2+4i$。

## 易错

- 辐角相乘、模相加：反了。
- 结果的辐角没有化到 $(-\pi,\pi]$ 内。
- 顺时针乘了 $i$：顺时针是负方向，乘 $-i$。
- $i^2=-1$ 漏了负号。

# euler_formula | 欧拉公式与指数形式

## 要点

- **欧拉公式**：$e^{i\theta}=\cos\theta+i\sin\theta$（$\theta$ 用弧度）。所以 $z=re^{i\theta}$。
- 例：$4e^{i\frac{\pi}{4}}=4\left(\dfrac{\sqrt{2}}{2}+\dfrac{\sqrt{2}}{2}i\right)=2\sqrt{2}+2\sqrt{2}i$。
- **化为指数形式**：$r=\sqrt{a^2+b^2}$；由 $(a,b)$ 的**象限**定 $\theta$。例：$-3-3\sqrt{3}i$：$r=6$，第三象限，$\theta=-\dfrac{2\pi}{3}$。
- **正弦与余弦**：$\cos\theta=\dfrac{e^{i\theta}+e^{-i\theta}}{2}$，$\sin\theta=\dfrac{e^{i\theta}-e^{-i\theta}}{2i}$。
- **性质**（$x$、$y$、$\theta$ 为实数）：$|e^{i\theta}|=1$；$|e^{x+iy}|=e^x$，所以 $e^z$ 永不为 $0$；$e^z$ 的周期是 $2\pi i$；$\overline{e^{i\theta}}=e^{-i\theta}$；$e^{i\pi}+1=0$。

## 易错

- $\sin\theta$ 的分母是 $2i$，不是 $2$。
- 周期写成 $2\pi$：是 $2\pi i$。
- 只用 $\tan\theta=\dfrac{b}{a}$ 定辐角，没有看象限，差了 $\pi$。
- 把 $|e^{x+iy}|$ 写成 $e^{x+y}$。

# de_moivre | 棣莫弗公式

## 要点

- **棣莫弗公式**：$(\cos\theta+i\sin\theta)^n=\cos n\theta+i\sin n\theta$，$(re^{i\theta})^n=r^ne^{in\theta}$。
- **求乘方**：① 化为三角形式；② 模取 $n$ 次方，辐角乘 $n$；③ 辐角减去 $2\pi$ 的整数倍；④ 化回 $a+bi$。
  - 例：$(1-i)^{10}$：$r=\sqrt{2}$，$\theta=-\dfrac{\pi}{4}$，$r^{10}=32$，$10\theta=-\dfrac{5\pi}{2}$，与 $-\dfrac{\pi}{2}$ 相同，结果 $-32i$。
  - 例：$\left(-\dfrac{1}{2}-\dfrac{\sqrt{3}}{2}i\right)^{21}$：$\theta=-\dfrac{2\pi}{3}$，$21\theta=-14\pi$，结果 $1$。
- **倍角公式**：把 $(c+is)^n$（$c=\cos\theta$，$s=\sin\theta$）用二项式展开，实部是 $\cos n\theta$，虚部是 $\sin n\theta$，再用 $c^2+s^2=1$ 化成一种。
  - $(c+is)^3=c^3+3ic^2s-3cs^2-is^3$，实部 $c^3-3c(1-c^2)=4c^3-3c$。

## 易错

- 模忘了取 $n$ 次方：$(\sqrt{2})^{10}=2^5=32$。
- 辐角取了 $n$ 次方，而不是乘 $n$。
- 展开时 $i^2=-1$、$i^3=-i$ 的符号错。
- 一开始的辐角象限错，后面全错。

# complex_roots | 复数的方根

## 要点

- $w=re^{i\theta}\ne0$ 恰有 **$n$ 个** $n$ 次方根：模都是 $\sqrt[n]{r}$，辐角为 $\dfrac{\theta+2k\pi}{n}$，$k=0,1,\ldots,n-1$。
- 做法：① 求 $w$ 的模与辐角；② 第一个方根的辐角是 $\dfrac{\theta}{n}$；③ 每次加 $\dfrac{2\pi}{n}$。
- 例：$z^3=-8$：模为 $2$，辐角为 $\dfrac{\pi}{3},\pi,\dfrac{5\pi}{3}$，解为 $1+\sqrt{3}i$、$-2$、$1-\sqrt{3}i$。
- 例：$z^3=1+i$ 的解的辐角：$\dfrac{\pi}{12}$、$\dfrac{3\pi}{4}$、$\dfrac{17\pi}{12}$。
- **平方根**也可以用实部与虚部：$(a+bi)^2=3+4i$，$a^2-b^2=3$，$2ab=4$，再加模 $a^2+b^2=5$：$a^2=4$，$b^2=1$，同号，得 $\pm(2+i)$。
- **已知一个，求其余**：乘以 $n$ 次单位根。四次方根每次乘以 $i$：$2+i$、$-1+2i$、$-2-i$、$1-2i$。
- **几何意义**：方根是圆上的正 $n$ 边形的顶点，半径 $R=\sqrt[n]{r}$。边长：三角形 $\sqrt{3}R$，正方形 $\sqrt{2}R$，六边形 $R$。

## 易错

- 只写了实数解：$z^3=8$ 有三个复数解。
- 模没有开 $n$ 次方，或每次加了 $2\pi$，没有除以 $n$。
- $2ab$ 为负时，$a$ 与 $b$ 要异号。

# roots_of_unity | 单位根

## 要点

- $z^n=1$ 的 $n$ 个解是 $1,\omega,\omega^2,\ldots,\omega^{n-1}$，其中 $\omega=e^{\frac{2\pi i}{n}}$。它们的模都是 $1$。
- $n\ge2$ 时，**所有 $n$ 次单位根之和为 $0$**：$1+\omega+\cdots+\omega^{n-1}=\dfrac{\omega^n-1}{\omega-1}=0$。
- **幂之和**：$1+\omega^k+\omega^{2k}+\cdots+\omega^{(n-1)k}$ 在 $k$ 是 $n$ 的倍数时为 $n$，否则为 $0$。例：$n=6$，$k=4$ 时为 $0$；$k=12$ 时每项都是 $1$，和为 $6$。
- **最小次数**：$(\omega^k)^m=1$ 就是 $km$ 为 $n$ 的倍数，最小的 $m=\dfrac{n}{d}$，$d$ 为 $n$ 与 $k$ 的最大公约数。例：$n=12$，$k=8$：$d=4$，$m=3$。
- $n=3$：$1+\omega+\omega^2=0$，$\omega^2=\bar{\omega}$，两个虚根为 $-\dfrac{1}{2}\pm\dfrac{\sqrt{3}}{2}i$。

## 易错

- 求幂之和时没有先看 $k$ 是不是 $n$ 的倍数：那时公比为 $1$，求和公式不能用。
- 认为 $-1$ 总是单位根：只有 $n$ 为偶数时才是。
- 两个单位根的积仍是单位根，但它们的和一般不是。

# complex_trig | 复变量的三角函数与双曲函数

## 要点

- 由指数定义，对任何复数 $z$：$\cos z=\dfrac{e^{iz}+e^{-iz}}{2}$，$\sin z=\dfrac{e^{iz}-e^{-iz}}{2i}$，$\cosh z=\dfrac{e^z+e^{-z}}{2}$，$\sinh z=\dfrac{e^z-e^{-z}}{2}$。
- **虚数处的值**（$y$ 为实数）：
  - $\cos(iy)=\cosh y$，$\sin(iy)=i\sinh y$；
  - $\cosh(iy)=\cos y$，$\sinh(iy)=i\sin y$。
  - 记法：带 $i$ 的总是 $\sin$、$\sinh$（奇函数）。
- 例：$\sin(i\ln4)=i\sinh(\ln4)=i\cdot\dfrac{4-\frac{1}{4}}{2}=\dfrac{15}{8}i$。
- **和角公式**：$\sin(x+iy)=\sin x\cosh y+i\cos x\sinh y$，$\cos(x+iy)=\cos x\cosh y-i\sin x\sinh y$。
- 性质：$\cos^2z+\sin^2z=1$ 仍成立；$|\sin z|$、$|\cos z|$ **可以大于 $1$**，所以 $\cos z=2$ 有解；$\sin z=0$ 只有实数解 $k\pi$；$\sinh z$、$\cosh z$ 的周期是 $2\pi i$。

## 易错

- 仍以为 $|\sin z|\le1$：这只对实数成立。
- $\cos(x+iy)$ 中间是**减号**。
- $\sin(iy)$ 漏了 $i$，或给 $\cos(iy)$ 多加了 $i$。
- $\cosh z=0$ 说没有解：$z=\dfrac{i\pi}{2}$ 就是一个。

# complex_log | 复数的对数与幂

## 要点

- **对数的主值**：$\ln z=\ln|z|+i\arg z$，$-\pi<\arg z\le\pi$，$z\neq0$。
  - 例：$-3i$：$|z|=3$，$\arg z=-\dfrac{\pi}{2}$，$\ln z=\ln3-\dfrac{\pi}{2}i$。
  - 例：$-4-4i$：$|z|=\sqrt{32}$，$\arg z=-\dfrac{3\pi}{4}$，$\ln z=\dfrac{1}{2}\ln32-\dfrac{3\pi}{4}i$。
  - 负实数也有对数：$\ln(-1)=\pi i$。
- 所有的对数是主值加 $2k\pi i$。
- **幂**：$z^w=e^{w\ln z}$，用主值。
  - 例：$i^{3i}$：$\ln i=\dfrac{i\pi}{2}$，$3i\cdot\dfrac{i\pi}{2}=-\dfrac{3\pi}{2}$，所以 $i^{3i}=e^{-\frac{3\pi}{2}}$，是实数。
  - 例：$(-i)^i$：$\ln(-i)=-\dfrac{i\pi}{2}$，$i\cdot\left(-\dfrac{i\pi}{2}\right)=\dfrac{\pi}{2}$，得 $e^{\frac{\pi}{2}}$。

## 易错

- 辐角取在 $(-\pi,\pi]$ 之外，如把 $-\dfrac{\pi}{2}$ 写成 $\dfrac{3\pi}{2}$。
- $\ln|z|$ 忘了开方：$\ln\sqrt{32}=\dfrac{1}{2}\ln32$。
- $i\cdot i=-1$ 的符号错。
- 直接用实数的法则：主值下 $\ln(zw)=\ln z+\ln w$ 可能差 $2\pi i$。

# phasor | 复振幅与振动的叠加

## 要点

- 把振动写成 $\Re\left(Ae^{i\omega t}\right)$，复数 $A$ 叫**复振幅**：$|A|$ 是振幅，$\arg A$ 是初相。
- **求 $A$**：$a\cos\omega t+b\sin\omega t=\Re\left((a-bi)e^{i\omega t}\right)$，所以 $A=a-bi$。理由：$(a-bi)(\cos\omega t+i\sin\omega t)$ 的实部是 $a\cos\omega t+b\sin\omega t$。
  - 例：$4\cos9t+\sin9t$：$A=4-i$。
- **振幅**：$|A|=\sqrt{a^2+b^2}$。例：$-3\cos2t-9\sin2t$：$\sqrt{90}=3\sqrt{10}$。
- **同频率的叠加**：复振幅相加。$a\cos\omega t+b\cos(\omega t+\varphi)$ 的复振幅是 $a+be^{i\varphi}$，振幅 $\sqrt{a^2+b^2+2ab\cos\varphi}$。
  - 例：$6$、$9$，$\varphi=\dfrac{\pi}{3}$：$\sqrt{36+81+54}=\sqrt{171}=3\sqrt{19}$。
  - $\varphi=\pi$ 时反相，振幅是 $|a-b|$。

## 易错

- $A$ 写成 $a+bi$：正弦的系数要变号。
- 振幅直接相加：只有同相（$\varphi=0$）时才是 $a+b$。
- 频率不同的振动不能这样合成一个。

# complex_mapping | 复变函数与平面的映射

## 要点

- **点的像**：代入计算。$(x+iy)^2=x^2-y^2+2xyi$；$\dfrac{1}{z}=\dfrac{\bar{z}}{|z|^2}$。例：$z=4+4i$：$\dfrac{1}{z}=\dfrac{4-4i}{32}=\dfrac{1}{8}-\dfrac{1}{8}i$。
- **线性映射** $w=az+b$：放大到 $|a|$ 倍，旋转 $\arg a$，再平移 $b$。$w=iz$ 是旋转 $90^\circ$；$w=2iz$ 是旋转 $90^\circ$ 并放大到 $2$ 倍。
- **$w=z^2$**：模平方，辐角加倍。圆 $|z|=r$ 变为 $|w|=r^2$；第一象限变为上半平面。
- **$w=\dfrac{1}{z}$**：$|w|=\dfrac{1}{|z|}$，圆 $|z|=r$ 变为 $|w|=\dfrac{1}{r}$。它把圆与直线变为圆或直线：**过原点**的圆变为直线，不过原点的圆变为圆。
- **$w=e^z$**：$|w|=e^x$，$\arg w=y$。竖直线 $x=c$ 变为圆，水平线 $y=c$ 变为从原点出发的射线。
- $w=\bar{z}$ 是关于实轴的对称。
- 导数不为 $0$ 处，解析函数保持角度（保角）；$z^2$ 在 $0$ 处不保角，角度加倍。

## 易错

- $\dfrac{1}{z}$ 忘了共轭：虚部要变号。
- $e^z$ 的水平线与竖直线弄反。
- $w=\dfrac{1}{z}$ 把所有的圆都当成变为圆。
