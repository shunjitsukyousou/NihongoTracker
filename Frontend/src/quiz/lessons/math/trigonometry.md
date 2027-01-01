# trig_right_triangle | 直角三角形中的正弦、余弦、正切

## 要点

- 直角三角形中，对锐角 $A$：**对边**是 $A$ 对面的直角边，**邻边**是 $A$ 旁边的直角边，**斜边**是直角所对的边。
- $\sin A=\dfrac{\text{对边}}{\text{斜边}}$，$\cos A=\dfrac{\text{邻边}}{\text{斜边}}$，$\tan A=\dfrac{\text{对边}}{\text{邻边}}$。
- $C$ 为直角时，$AB$ 是斜边，$BC$ 是 $A$ 的对边，$AC$ 是 $A$ 的邻边。
- 例：$BC=8$，$AC=15$，$AB=17$：$\sin A=\dfrac{8}{17}$，$\cos A=\dfrac{15}{17}$，$\tan A=\dfrac{8}{15}$。

## 易错

- 对边和邻边弄反：先找角 $A$，再看哪条边不经过 $A$，那就是对边。
- $\tan$ 写成邻边比对边。
- 锐角的正弦、余弦都小于 $1$：算出大于 $1$，就是把斜边放在了上面。

# radian_measure | 角度与弧度

## 要点

- $180^\circ=\pi$ 弧度。
- **角度化弧度**：乘以 $\dfrac{\pi}{180}$，再约分。例：$315^\circ=\dfrac{315\pi}{180}=\dfrac{7\pi}{4}$。
- **弧度化角度**：乘以 $\dfrac{180}{\pi}$，即把 $\pi$ 换成 $180^\circ$。例：$\dfrac{5\pi}{4}=\dfrac{5\times180^\circ}{4}=225^\circ$。
- **没有 $\pi$ 的弧度**：$1$ 弧度约为 $57.3^\circ$。判断象限时，与 $\dfrac{\pi}{2}\approx1.57$、$\pi\approx3.14$、$\dfrac{3\pi}{2}\approx4.71$、$2\pi\approx6.28$ 比较。
  - $2$ 弧度：$1.57<2<3.14$，第二象限。
  - $-3$ 弧度：约 $-172^\circ$，加 $360^\circ$ 得 $188^\circ$，第三象限。

## 易错

- 乘数颠倒：化弧度时 $\pi$ 在上面。
- 把“$3$ 弧度”当成 $3^\circ$ 或 $3\pi$。
- 负角去掉负号再判断象限：$-3$ 与 $3$ 弧度不在同一象限。

# arc_sector | 弧长与扇形面积

## 要点

- 圆心角 $\alpha$ 用**弧度**，半径 $r$：
  - **弧长** $l=\alpha r$；
  - **扇形面积** $S=\dfrac{1}{2}\alpha r^2=\dfrac{1}{2}lr$；
  - **圆心角** $\alpha=\dfrac{l}{r}$。
- 圆心角是角度时，先化成弧度。例：$r=12$，$135^\circ=\dfrac{3\pi}{4}$：$S=\dfrac{1}{2}\cdot\dfrac{3\pi}{4}\cdot144=54\pi$。
- 例：$r=8$，$l=3$：$\alpha=\dfrac{3}{8}$ 弧度。
- 理解：整圆的圆心角是 $2\pi$，周长 $2\pi r$，面积 $\pi r^2$，扇形按比例取一部分。

## 易错

- 角度没有化成弧度就代入公式。
- 面积忘了 $\dfrac{1}{2}$，或半径没有平方。
- 求圆心角时写成 $\dfrac{r}{l}$；结果就是弧度，不用再乘 $\pi$。

# trig_to_quadratic | 化为二次函数求最值

## 要点

- **同一个函数的二次式**：用 $\sin^2x+\cos^2x=1$ 化成只含 $\sin x$ 或只含 $\cos x$，设 $t$，在 $-1\le t\le1$ 上求二次函数的最值。
  - 例：$y=\sin^2x+3\cos x-3$：设 $t=\cos x$，$y=-t^2+3t-2$，对称轴 $t=\dfrac{3}{2}$ 在区间外，$y$ 在 $[-1,1]$ 上递增，$t=1$ 时最大，为 $0$。
- **含 $\sin x+\cos x$ 与 $\sin x\cos x$**：设 $t=\sin x+\cos x$，则 $2\sin x\cos x=t^2-1$，$-\sqrt{2}\le t\le\sqrt{2}$。
  - 例：$y=2\sin x\cos x+(\sin x+\cos x)-1=t^2+t-2$，对称轴 $t=-\dfrac{1}{2}$ 在区间内，最小值 $-\dfrac{9}{4}$。
- 求最值：对称轴在区间内时，顶点取一个最值；区间两端也要算，再比较。

## 易错

- 忘了 $t$ 的范围，直接取顶点：$t=\dfrac{3}{2}$ 时没有这样的 $x$。
- $t=\sin x+\cos x$ 的范围写成 $[-1,1]$ 或 $[-2,2]$。
- $\sin^2x=1-\cos^2x$ 代入时，丢了负号或常数 $1$。

# reciprocal_trig | 正割、余割与余切

## 要点

- 定义：$\sec x=\dfrac{1}{\cos x}$，$\csc x=\dfrac{1}{\sin x}$，$\cot x=\dfrac{\cos x}{\sin x}=\dfrac{1}{\tan x}$。
- 求值：先求 $\cos$ 或 $\sin$，再取倒数。例：$\sec120^\circ=\dfrac{1}{-\frac{1}{2}}=-2$；$\csc\dfrac{4\pi}{3}=\dfrac{1}{-\frac{\sqrt{3}}{2}}=-\dfrac{2\sqrt{3}}{3}$。
- **平方关系**：$1+\tan^2x=\sec^2x$，$1+\cot^2x=\csc^2x$。
- 已知正切求正割：$\sec\alpha=\pm\sqrt{1+\tan^2\alpha}$，符号与 $\cos\alpha$ 相同，由象限决定。例：$\tan\alpha=\dfrac{24}{7}$，第三象限，$\sec\alpha=-\dfrac{25}{7}$。余割的符号与 $\sin\alpha$ 相同。
- 性质：$\sec$ 是偶函数，$\csc$、$\cot$ 是奇函数；$|\sec x|\ge1$，$|\csc x|\ge1$；$\cot$ 的最小正周期是 $\pi$。

## 易错

- $\sec$ 与 $\csc$ 弄反：$\sec$ 是**余弦**的倒数。
- 平方关系配错：$\tan$ 配 $\sec$，$\cot$ 配 $\csc$。
- 开方后没有看象限，符号错。
- $\cos x=0$ 时 $\sec x$ 无意义；$\sin x=0$ 时 $\csc x$、$\cot x$ 无意义。

# trig_intervals | 求单调区间

## 要点

- 基本区间（$k$ 为整数）：
  - $\sin$：增 $\left[-\dfrac{\pi}{2}+2k\pi,\dfrac{\pi}{2}+2k\pi\right]$，减 $\left[\dfrac{\pi}{2}+2k\pi,\dfrac{3\pi}{2}+2k\pi\right]$；
  - $\cos$：增 $[-\pi+2k\pi,2k\pi]$，减 $[2k\pi,\pi+2k\pi]$；
  - $\tan$：增 $\left(-\dfrac{\pi}{2}+k\pi,\dfrac{\pi}{2}+k\pi\right)$，开区间，没有减区间。
- 做法（$\omega>0$）：把括号里的 $\omega x+\varphi$ 看成一个整体，放进基本区间，再解出 $x$。**先移项，再除以 $\omega$，$2k\pi$ 也要除以 $\omega$**。
- 例：$y=\sin\left(2x-\dfrac{\pi}{6}\right)$ 的增区间：$-\dfrac{\pi}{2}+2k\pi\le2x-\dfrac{\pi}{6}\le\dfrac{\pi}{2}+2k\pi$，$-\dfrac{\pi}{3}+2k\pi\le2x\le\dfrac{2\pi}{3}+2k\pi$，$x\in\left[-\dfrac{\pi}{6}+k\pi,\dfrac{\pi}{3}+k\pi\right]$。
- **前面有负号**（$y=-\sin(\cdots)$）：增减互换，求增区间就用基本的减区间。

## 易错

- 前面的负号没有使增减互换。
- 周期没有除以 $\omega$：$2x$ 时是 $k\pi$，$3x$ 时是 $\dfrac{2k\pi}{3}$。
- 移项时 $\varphi$ 的符号错。
- $\sin$ 与 $\cos$ 的基本区间混淆；正切写成闭区间。

# trig_symmetry | 对称轴、对称中心与奇偶性

## 要点

- 把括号里的 $\omega x+\varphi$ 看成一个整体 $u$（$k$ 为整数）：
  - **对称轴**（取最大、最小值处）：$\sin u$ 时 $u=\dfrac{\pi}{2}+k\pi$；$\cos u$ 时 $u=k\pi$。
  - **对称中心**：$\sin u$ 时 $u=k\pi$；$\cos u$ 时 $u=\dfrac{\pi}{2}+k\pi$；$\tan u$ 时 $u=\dfrac{k\pi}{2}$。
  - $\tan u$ **无意义**：$u=\dfrac{\pi}{2}+k\pi$。
  - 例：$y=\cos\left(2x+\dfrac{\pi}{3}\right)$：$2x+\dfrac{\pi}{3}=k\pi$，$x=-\dfrac{\pi}{6}+\dfrac{k\pi}{2}$。
- **由距离求 $\omega$**：相邻两条对称轴（或两个对称中心）相距 $\dfrac{T}{2}$；相邻的轴与中心相距 $\dfrac{T}{4}$；相邻两个最高点相距 $T$。再用 $\omega=\dfrac{2\pi}{T}$。
- **奇偶性求 $\varphi$**：$\sin(\omega x+\theta)$ 是奇函数时 $\theta=k\pi$，是偶函数时 $\theta=\dfrac{\pi}{2}+k\pi$；$\cos$ 相反。$\theta$ 是括号里**所有常数之和**。

## 易错

- 轴和中心记反：想图象，$\sin x$ 在 $x=0$ 处是中心，$\cos x$ 在 $x=0$ 处是轴。
- 正切的对称中心只写 $k\pi$：$\dfrac{\pi}{2}$ 处也是对称中心。
- 把半个周期当成一个周期。
- 求 $\varphi$ 时忘了已有的常数：$\sin\left(3x+\dfrac{\pi}{3}+\varphi\right)$ 中 $\theta=\dfrac{\pi}{3}+\varphi$。

# trig_range_interval | 闭区间上的值域与比较大小

## 要点

- **闭区间上的值域**：① 由 $x$ 的范围求括号里 $u=\omega x+\varphi$ 的范围；② 看这段里有没有最高点（$\sin$ 在 $\dfrac{\pi}{2}$）、最低点（$\dfrac{3\pi}{2}$ 或 $-\dfrac{\pi}{2}$）；③ 与两端的值比较；④ 乘以前面的系数，系数为负时最大、最小互换。
  - 例：$y=3\sin\left(2x-\dfrac{\pi}{4}\right)$，$0\le x\le\dfrac{\pi}{2}$：$u$ 从 $-\dfrac{\pi}{4}$ 到 $\dfrac{3\pi}{4}$，$\sin u$ 从 $-\dfrac{\sqrt{2}}{2}$ 到 $1$，值域 $\left[-\dfrac{3\sqrt{2}}{2},3\right]$。
- **比较大小**：① 先看**符号**，一正一负就定了；② 符号相同时，用诱导公式化到**同一个单调区间**，再比较角。
  - 例：$\cos152^\circ<0<\cos70^\circ$。
  - 例：$\tan4=\tan(4-\pi)$，$4-\pi\approx0.86<1$，所以 $\tan1>\tan4$。

## 易错

- 只代入两个端点，漏了中间的最高点或最低点。
- 前面的系数为负时，没有互换最大、最小。
- 不在同一个单调区间就按角的大小比较。
- 把 $1$、$4$ 当成角度：没有度的符号就是弧度。

# trig_graph_moves | 正弦型图象的平移与伸缩

## 要点

- **所有左右变换只作用于 $x$ 本身**：
  - 向左平移 $m$：$x$ 换成 $x+m$；向右平移 $m$：$x$ 换成 $x-m$。
  - 横坐标变为 $m$ 倍：$x$ 换成 $\dfrac{x}{m}$（变为 $\dfrac{1}{3}$ 倍就换成 $3x$），$\varphi$ 不变。
- 例：$\sin2x$ 向左平移 $\dfrac{\pi}{6}$：$\sin2\left(x+\dfrac{\pi}{6}\right)=\sin\left(2x+\dfrac{\pi}{3}\right)$，**$\omega$ 要乘进去**。
- **次序不同，结果不同**：
  - 先平移后伸缩：$\sin x\to\sin\left(x+\dfrac{\pi}{6}\right)\to\sin\left(4x+\dfrac{\pi}{6}\right)$；
  - 先伸缩后平移：$\sin x\to\sin4x\to\sin4\left(x+\dfrac{\pi}{6}\right)=\sin\left(4x+\dfrac{2\pi}{3}\right)$。
- **纵坐标**变为 $A$ 倍：整个函数乘 $A$；再上下平移：加减 $b$。
- **两个图象之间的平移**：$\sin(\omega x+\varphi_1)\to\sin(\omega x+\varphi_2)$，向左平移 $\dfrac{\varphi_2-\varphi_1}{\omega}$，负数就是向右。

## 易错

- $\omega$ 没有乘进去，写成 $\sin\left(2x+\dfrac{\pi}{6}\right)$。
- 伸缩时把 $\varphi$ 也乘了：只有 $x$ 换掉。
- 横坐标变为 $3$ 倍写成 $3x$：周期变大，$\omega$ 要变小。
- 平移距离忘了除以 $\omega$。

# trig_graph_reading | 由图象求正弦型函数

## 要点

- $y=A\sin(\omega x+\varphi)+b$（$A>0$，$\omega>0$）：
  1. **振幅** $A=\dfrac{\text{最大值}-\text{最小值}}{2}$，**中线** $b=\dfrac{\text{最大值}+\text{最小值}}{2}$。例：最大 $3$，最小 $-7$：$A=5$，$b=-2$。
  2. **周期**：最高点到相邻最低点是 $\dfrac{T}{2}$；最高（低）点到相邻的过中线的点是 $\dfrac{T}{4}$；两个最高点相距 $T$。再求 $\omega=\dfrac{2\pi}{T}$。
  3. **$\varphi$**：取一个特殊点代入括号：最高点 $\dfrac{\pi}{2}$，下降时过中线 $\pi$，最低点 $\dfrac{3\pi}{2}$，上升时过中线 $0$（或 $2\pi$）。再按 $\varphi$ 的范围取值。
- 例：$A=4$，最高点 $x=\dfrac{\pi}{18}$，相邻最低点 $x=\dfrac{7\pi}{18}$：$\dfrac{T}{2}=\dfrac{\pi}{3}$，$\omega=3$；$3\cdot\dfrac{\pi}{18}+\varphi=\dfrac{\pi}{2}$，$\varphi=\dfrac{\pi}{3}$。

## 易错

- $A$ 直接取最大值：有 $b$ 时要用最大减最小。
- 图中标的两点相距四分之一周期，却当成半个周期。
- 用过中线的点求 $\varphi$ 时，没有分清上升还是下降。
- $\omega$ 与 $T$ 颠倒：$T$ 越小，$\omega$ 越大。

# trig_equation_basic | 基本三角方程

## 要点

- 通解（$k$ 为整数）：
  - $\sin x=\sin\alpha$：$x=\alpha+2k\pi$ 或 $x=\pi-\alpha+2k\pi$；
  - $\cos x=\cos\alpha$：$x=\pm\alpha+2k\pi$；
  - $\tan x=\tan\alpha$：$x=\alpha+k\pi$。
- 做法：① 移项，化成 $\sin x=$ 一个数；② 找出一个特殊角 $\alpha$；③ 写通解；④ 题目限定 $0\le x<2\pi$ 时，取出范围内的所有解。
- 例：$\sin x=-\dfrac{\sqrt{2}}{2}$：$x=\dfrac{5\pi}{4}$ 或 $\dfrac{7\pi}{4}$（第三、四象限）。
- 例：$2\cos x+\sqrt{3}=0$：$\cos x=-\dfrac{\sqrt{3}}{2}$，$x=\dfrac{5\pi}{6}$ 或 $\dfrac{7\pi}{6}$。
- 例：$\tan x=\sqrt{3}$：$x=\dfrac{\pi}{3}$ 或 $\dfrac{4\pi}{3}$。

## 易错

- 只写一个解：一个周期内，正弦、余弦通常有两个。值为 $\pm1$ 时只有一个。
- 正弦的第二个解写成 $-\alpha$，余弦的写成 $\pi-\alpha$：弄反了。
- 正切的周期写成 $2k\pi$，漏了一半的解。
- 负值时把角放错象限：先看哪两个象限符号对。

# trig_equation_inner | 括号里是一般角的方程

## 要点

- 把 $\omega x+\varphi$ 看成一个角 $u$，**先求 $u$，再求 $x$**。
- **限定 $0\le x<2\pi$**：先写出 $u$ 的范围。$0\le2x<4\pi$，$u$ 要取两圈内的所有值；$3x$ 取三圈。
  - 例：$\sin2x=-\dfrac{1}{2}$：$2x=\dfrac{7\pi}{6},\dfrac{11\pi}{6},\dfrac{19\pi}{6},\dfrac{23\pi}{6}$，$x=\dfrac{7\pi}{12},\dfrac{11\pi}{12},\dfrac{19\pi}{12},\dfrac{23\pi}{12}$。
- **通解**：$u=\alpha+2k\pi$ 解出 $x$，周期也要除以 $\omega$。例：$\tan\left(2x+\dfrac{\pi}{4}\right)=1$：$2x+\dfrac{\pi}{4}=\dfrac{\pi}{4}+k\pi$，$x=\dfrac{k\pi}{2}$。
- **解的个数**：在同一坐标系中画 $y=\sin\omega x$（或 $\cos\omega x$）和水平线，数交点。区间长 $2\pi$ 时图象有 $\omega$ 个周期，每个周期通常 $2$ 个交点，值为 $\pm1$ 时 $1$ 个。开区间不算端点。

## 易错

- 先用 $x$ 的范围求 $u$，只取了一圈，漏了解。
- 只有 $\alpha$ 除以 $\omega$，$2k\pi$ 没有除。
- 有相位时，没有先求 $u$ 的范围，多写或漏写了解。
- 数交点时把开区间的端点也算进去：$\cos4x=1$ 在 $(0,2\pi)$ 内只有 $3$ 个解。

# trig_equation_transform | 先变形再求解的三角方程

## 要点

- **二次型**：设 $t=\sin x$（或 $\cos x$），解二次方程，**舍去 $|t|>1$ 的值**，再求 $x$。例：$2\sin^2x+7\sin x+3=0$，$t=-\dfrac{1}{2}$ 或 $-3$（舍去），$x=\dfrac{7\pi}{6}$ 或 $\dfrac{11\pi}{6}$。
- **两种函数混合**：用 $\sin^2x=1-\cos^2x$ 化成一种。
- **提取公因式**：$2\sin x\cos x-\cos x=0$，$\cos x(2\sin x-1)=0$，$\cos x=0$ 或 $\sin x=\dfrac{1}{2}$。
- **含二倍角**：$\sin2x=2\sin x\cos x$，$\cos2x=1-2\sin^2x=2\cos^2x-1$，选与另一项同名的。
- **$a\sin x=b\cos x$**：两边除以 $\cos x$，$\tan x=\dfrac{b}{a}$。
- **$a\sin x+b\cos x=c$**：用辅助角公式化成 $\sqrt{a^2+b^2}\sin(x+\varphi)=c$。例：$3\sin x+3\cos x=3\sqrt{2}$，$\sin\left(x+\dfrac{\pi}{4}\right)=1$，$x=\dfrac{\pi}{4}$。

## 易错

- 两边同除以 $\sin x$ 或 $\cos x$，丢掉它为 $0$ 的解。（$a\sin x=b\cos x$ 中可以除，因为 $\cos x=0$ 不是解。）
- 没有舍去 $|t|>1$ 的值。
- 两边平方会多出解，平方后必须检验。
- 求出 $t$ 后，每个 $t$ 都要写出范围内的全部 $x$。

# trig_inequality | 三角不等式

## 要点

- 做法：① 先解对应的方程，找出分界的角；② 画 $y=\sin x$ 的图象，或用单位圆（$\sin$ 看纵坐标，$\cos$ 看横坐标），取满足条件的一段；③ 写出一个周期内的**连续的一段**，再加 $2k\pi$（正切加 $k\pi$）。
- 例：$\sin x>-\dfrac{\sqrt{3}}{2}$：在图象上从 $-\dfrac{\pi}{3}$ 到 $\dfrac{4\pi}{3}$，所以 $\left(-\dfrac{\pi}{3}+2k\pi,\dfrac{4\pi}{3}+2k\pi\right)$。
- 只求 $0\le x<2\pi$ 内的解时，这一段可能被分成两段：$\cos x\ge\dfrac{1}{2}$ 是 $\left[0,\dfrac{\pi}{3}\right]\cup\left[\dfrac{5\pi}{3},2\pi\right)$。
- **正切**：在 $\left(-\dfrac{\pi}{2},\dfrac{\pi}{2}\right)$ 内递增，靠 $\pm\dfrac{\pi}{2}$ 的一端总是开的。例：$\tan x\ge-\sqrt{3}$ 是 $\left[-\dfrac{\pi}{3}+k\pi,\dfrac{\pi}{2}+k\pi\right)$。
- **一般角**：把括号看成一个角，解出后再求 $x$，周期除以 $\omega$。
- **含根号的定义域**：根号内 $\ge0$，化成上面的不等式。

## 易错

- 区间左端写得比右端大：用负角或加 $2\pi$，写成连续的一段。
- $2\pi$ 一端写成闭的：$x<2\pi$。
- 系数为负时，除以负数没有变向：$-\sqrt{2}-2\cos x\ge0$ 得 $\cos x\le-\dfrac{\sqrt{2}}{2}$。
- 正切的周期写成 $2k\pi$。

# product_sum_formulas | 积化和差与和差化积

## 要点

- **积化和差**：
  - $\sin\alpha\cos\beta=\dfrac{1}{2}[\sin(\alpha+\beta)+\sin(\alpha-\beta)]$；
  - $\cos\alpha\cos\beta=\dfrac{1}{2}[\cos(\alpha+\beta)+\cos(\alpha-\beta)]$；
  - $\sin\alpha\sin\beta=-\dfrac{1}{2}[\cos(\alpha+\beta)-\cos(\alpha-\beta)]$。
- **和差化积**：
  - $\sin\alpha+\sin\beta=2\sin\dfrac{\alpha+\beta}{2}\cos\dfrac{\alpha-\beta}{2}$；
  - $\sin\alpha-\sin\beta=2\cos\dfrac{\alpha+\beta}{2}\sin\dfrac{\alpha-\beta}{2}$；
  - $\cos\alpha+\cos\beta=2\cos\dfrac{\alpha+\beta}{2}\cos\dfrac{\alpha-\beta}{2}$；
  - $\cos\alpha-\cos\beta=-2\sin\dfrac{\alpha+\beta}{2}\sin\dfrac{\alpha-\beta}{2}$。
- 来历：把 $\sin(\alpha+\beta)$ 与 $\sin(\alpha-\beta)$ 的公式相加或相减。忘了可以现推。
- 例：$\cos75^\circ\cos15^\circ=\dfrac{1}{2}(\cos90^\circ+\cos60^\circ)=\dfrac{1}{4}$。

## 易错

- 两个正弦的积、两个余弦的差，前面有**负号**。
- 积化和差漏了 $\dfrac{1}{2}$，和差化积漏了 $2$。
- 和差化积时角没有除以 $2$。
- 名称配错：正弦之差是 $\cos\cdot\sin$，正弦之和是 $\sin\cdot\cos$。

# tan_sum_variants | 正切和公式的变形与求角

## 要点

- $\tan(\alpha+\beta)=\dfrac{\tan\alpha+\tan\beta}{1-\tan\alpha\tan\beta}$。
- **变形**：$\tan\alpha+\tan\beta=\tan(\alpha+\beta)(1-\tan\alpha\tan\beta)$。
  - $\alpha+\beta=45^\circ$ 时，$\tan\alpha+\tan\beta+\tan\alpha\tan\beta=1$。例：$11^\circ$ 与 $34^\circ$。
- **由两个正切求两角之和**：① 求 $\tan(\alpha+\beta)$；② **由角的范围定角**。两个锐角之和在 $(0,\pi)$ 内：正切为正是锐角，为负是钝角。
  - 例：$\tan\alpha=5$，$\tan\beta=\dfrac{3}{2}$：$\dfrac{\frac{13}{2}}{1-\frac{15}{2}}=-1$，$\alpha+\beta=\dfrac{3\pi}{4}$。
- **正切是方程的两根**：用韦达定理直接得到和与积。例：$2x^2-13x+15=0$：和 $\dfrac{13}{2}$，积 $\dfrac{15}{2}$，$\tan(\alpha+\beta)=-1$。

## 易错

- $\tan=-1$ 就答 $-\dfrac{\pi}{4}$：两个锐角之和为正，应是 $\dfrac{3\pi}{4}$。
- 分母写成 $1+\tan\alpha\tan\beta$：那是差的公式。
- 韦达定理的和漏了负号。

# angle_splitting | 拆角：用已知的角表示所求的角

## 要点

- 先看所求的角能否由已知的角加减得到，再用和差公式：
  - $\beta=(\alpha+\beta)-\alpha$；$\alpha=(\alpha+\beta)-\beta$；
  - $2\alpha=(\alpha+\beta)+(\alpha-\beta)$；$2\beta=(\alpha+\beta)-(\alpha-\beta)$。
- 例：$\alpha$、$\beta$ 是锐角，$\sin\alpha=\dfrac{3}{5}$，$\cos(\alpha+\beta)=\dfrac{7}{25}$：先求 $\cos\alpha=\dfrac{4}{5}$，$\sin(\alpha+\beta)=\dfrac{24}{25}$，$\sin\beta=\dfrac{24}{25}\cdot\dfrac{4}{5}-\dfrac{7}{25}\cdot\dfrac{3}{5}=\dfrac{75}{125}=\dfrac{3}{5}$。
- 例：$\tan(\alpha+\beta)=3$，$\tan(\alpha-\beta)=2$：$\tan2\beta=\dfrac{3-2}{1+3\cdot2}=\dfrac{1}{7}$。
- **相差 $\dfrac{\pi}{4}$**：$\sin2\alpha=-\cos2\left(\alpha+\dfrac{\pi}{4}\right)=2\sin^2\left(\alpha+\dfrac{\pi}{4}\right)-1$。例：$\sin\left(\alpha+\dfrac{\pi}{4}\right)=-\dfrac{2}{3}$，$\sin2\alpha=\dfrac{8}{9}-1=-\dfrac{1}{9}$。

## 易错

- 把 $\cos(\alpha+\beta)$ 展开再解方程：能做，但很长，先想拆角。
- 求 $\sin(\alpha+\beta)$ 时符号错：两个锐角之和在 $(0,\pi)$ 内，正弦为正。
- 正切的差公式分母是加号。

# power_reduction | 降幂、三倍角与连乘

## 要点

- **降幂公式**：$\sin^2\alpha=\dfrac{1-\cos2\alpha}{2}$，$\cos^2\alpha=\dfrac{1+\cos2\alpha}{2}$。角加倍，次数减半。例：$\sin^22x=\dfrac{1}{2}-\dfrac{1}{2}\cos4x$。
- **三倍角公式**：$\sin3\alpha=3\sin\alpha-4\sin^3\alpha$，$\cos3\alpha=4\cos^3\alpha-3\cos\alpha$。例：$\sin\alpha=\dfrac{2}{3}$：$2-4\cdot\dfrac{8}{27}=\dfrac{22}{27}$。
- **余弦连乘**（角依次加倍）：乘以并除以 $2\sin$ 最小的角，连用 $2\sin\alpha\cos\alpha=\sin2\alpha$。
  - $\cos20^\circ\cos40^\circ\cos80^\circ=\dfrac{\sin160^\circ}{8\sin20^\circ}=\dfrac{1}{8}$。
  - 正弦连乘先化成余弦：$\sin10^\circ=\cos80^\circ$。
- 含 $\sqrt{3}$ 与分式的：通分或切化弦，再用辅助角公式。例：$\dfrac{1}{\sin10^\circ}-\dfrac{\sqrt{3}}{\cos10^\circ}=\dfrac{\cos10^\circ-\sqrt{3}\sin10^\circ}{\sin10^\circ\cos10^\circ}=\dfrac{2\sin20^\circ}{\frac{1}{2}\sin20^\circ}=4$。

## 易错

- 降幂的符号弄反：$\sin^2$ 是减，$\cos^2$ 是加。
- 角没有加倍：$\sin^22x$ 对应 $\cos4x$。
- 三倍角：正弦是“$3$ 倍减 $4$ 倍立方”，余弦是“$4$ 倍立方减 $3$ 倍”，次序相反。
- 连乘时，三个余弦要用三次公式，分母是 $2^3=8$。

# half_tangent | 用 tan(α/2) 表示三角函数

## 要点

- 设 $t=\tan\dfrac{\alpha}{2}$，则（**万能公式**）：
  - $\sin\alpha=\dfrac{2t}{1+t^2}$；
  - $\cos\alpha=\dfrac{1-t^2}{1+t^2}$；
  - $\tan\alpha=\dfrac{2t}{1-t^2}$（$t\neq\pm1$）。
- 好处：不用讨论象限，代入就得到带符号的值。
- 例：$t=-\dfrac{4}{3}$：$1+t^2=\dfrac{25}{9}$，$\sin\alpha=\dfrac{-\frac{8}{3}}{\frac{25}{9}}=-\dfrac{24}{25}$，$\cos\alpha=\dfrac{-\frac{7}{9}}{\frac{25}{9}}=-\dfrac{7}{25}$。
- 检验：$\sin^2\alpha+\cos^2\alpha=1$，$\tan\alpha=\dfrac{\sin\alpha}{\cos\alpha}$。

## 易错

- 分母混淆：正弦、余弦是 $1+t^2$，正切是 $1-t^2$。
- 余弦的分子写成 $t^2-1$。
- $t$ 为负时，$t^2$ 仍为正，只有 $2t$ 是负的。
- 把 $\tan\alpha$ 直接当成 $t$。

# trig_simplify | 三角式的化简

## 要点

- 常用的办法：
  - **切化弦**：$\tan x=\dfrac{\sin x}{\cos x}$。例：$\cos a\tan a=\sin a$。
  - **用 $1$ 代换**：$1=\sin^2x+\cos^2x$，所以 $1\pm\sin2x=(\sin x\pm\cos x)^2$。
  - **二倍角**：$1+\cos2x=2\cos^2x$，$1-\cos2x=2\sin^2x$，$\sin2x=2\sin x\cos x$，$\cos2x=\cos^2x-\sin^2x$。
  - 分子、分母同乘 $\cos^2x$：$\dfrac{1-\tan^2x}{1+\tan^2x}=\cos^2x-\sin^2x=\cos2x$。
- 半角的正切：$\tan\dfrac{\alpha}{2}=\dfrac{\sin\alpha}{1+\cos\alpha}=\dfrac{1-\cos\alpha}{\sin\alpha}$。
- 判断等式对错时，代入一个特殊角（如 $30^\circ$、$45^\circ$）就能排除错的。

## 易错

- $\sin(\alpha+\beta)\neq\sin\alpha+\sin\beta$；$\cos2\alpha\neq2\cos\alpha$。
- $\cos(\alpha-\beta)$ 展开后是**加号**：$\cos\alpha\cos\beta+\sin\alpha\sin\beta$。
- $\tan2\alpha$ 的分母是 $1-\tan^2\alpha$，不是 $1+\tan^2\alpha$。
- 代入一个特殊角成立，不能说明等式总成立。

# auxiliary_angle | 辅助角公式的应用

## 要点

- $a\sin x+b\cos x=\sqrt{a^2+b^2}\sin(x+\varphi)$，其中 $\cos\varphi=\dfrac{a}{\sqrt{a^2+b^2}}$，$\sin\varphi=\dfrac{b}{\sqrt{a^2+b^2}}$。**点 $(a,b)$ 在哪个象限，$\varphi$ 就在哪个象限**。
  - 例：$-\sqrt{3}\sin x+\cos x$：点 $(-\sqrt{3},1)$，$\varphi=\dfrac{5\pi}{6}$，等于 $2\sin\left(x+\dfrac{5\pi}{6}\right)$。
- **化为余弦**：$a\sin x+b\cos x=\sqrt{a^2+b^2}\cos(x-\varphi)$，其中 $\cos\varphi=\dfrac{b}{\sqrt{a^2+b^2}}$，$\sin\varphi=\dfrac{a}{\sqrt{a^2+b^2}}$。$a$、$b$ 的位置换了。
- 化成一个正弦后：
  - 最大值 $\sqrt{a^2+b^2}$，在括号内 $=\dfrac{\pi}{2}+2k\pi$ 时取得；最小值在 $-\dfrac{\pi}{2}+2k\pi$ 时取得；
  - 增区间：括号内在 $-\dfrac{\pi}{2}+2k\pi$ 与 $\dfrac{\pi}{2}+2k\pi$ 之间。
- **方程 $a\sin x+b\cos x=m$ 有解**：$|m|\le\sqrt{a^2+b^2}$。

## 易错

- 只用 $\tan\varphi=\dfrac{b}{a}$ 求 $\varphi$，没有看象限。
- $a$ 是 $\sin$ 的系数，$b$ 是 $\cos$ 的系数：题目先写余弦时要分清。
- 化成 $\cos(x-\varphi)$ 时，减号没有注意。
- 括号里是 $2x$ 时，周期要除以 $2$。

# reduce_then_wave | 先降幂再化为一个正弦

## 要点

- 含 $\sin x\cos x$、$\sin^2x$、$\cos^2x$ 的式子，三步：
  1. **降幂**：$2\sin x\cos x=\sin2x$，$2\cos^2x=1+\cos2x$，$2\sin^2x=1-\cos2x$，$\cos^2x-\sin^2x=\cos2x$；
  2. **辅助角公式**，化成 $A\sin(2x+\varphi)+b$；
  3. 求最值 $b\pm A$（$A>0$），或求单调区间。
- 例：$y=2\sin x\cos x+2\sqrt{3}\sin^2x-3$
  $=\sin2x+\sqrt{3}(1-\cos2x)-3$
  $=2\sin\left(2x-\dfrac{\pi}{3}\right)+\sqrt{3}-3$，最大值 $\sqrt{3}-1$。
- 增区间：$-\dfrac{\pi}{2}+2k\pi\le2x-\dfrac{\pi}{3}\le\dfrac{\pi}{2}+2k\pi$，$x\in\left[-\dfrac{\pi}{12}+k\pi,\dfrac{5\pi}{12}+k\pi\right]$。

## 易错

- 降幂后忘了多出来的常数（上例中的 $\sqrt{3}$）。
- $2\sin^2x=1-\cos2x$，写成了加号。
- 系数没有对上：$2\sqrt{3}\sin x\cos x=\sqrt{3}\sin2x$。
- 角是 $2x$，周期是 $\pi$，不是 $2\pi$。

# inverse_trig_values | 反三角函数的值、定义域与值域

## 要点

- 定义域与值域：
  - $\arcsin x$：定义域 $[-1,1]$，值域 $\left[-\dfrac{\pi}{2},\dfrac{\pi}{2}\right]$，增，奇函数；
  - $\arccos x$：定义域 $[-1,1]$，值域 $[0,\pi]$，减，$\arccos(-x)=\pi-\arccos x$；
  - $\arctan x$：定义域 $\mathbb{R}$，值域 $\left(-\dfrac{\pi}{2},\dfrac{\pi}{2}\right)$，增，奇函数。
- **求值**：在值域里找那个角。例：$\arccos(-1)=\pi$，$\arcsin\left(-\dfrac{1}{2}\right)=-\dfrac{\pi}{6}$。
- **$\arcsin(\sin x)$ 等**：不一定等于 $x$。先算出里面的值，再在值域里找角。例：$\arccos\left(\cos\dfrac{13\pi}{4}\right)=\arccos\left(-\dfrac{\sqrt{2}}{2}\right)=\dfrac{3\pi}{4}$。
- **定义域**：括号里的整体在 $[-1,1]$ 内。例：$-1\le3x-5\le1$，$\dfrac{4}{3}\le x\le2$。
- **方程**：两边取三角函数。例：$\arccos(2-x)=\pi$，$2-x=-1$，$x=3$。

## 易错

- $\arccos$ 的负值写成负角：它的值域是 $[0,\pi]$，没有负角。
- 直接把 $\arcsin(\sin x)$ 写成 $x$，没有看 $x$ 是否在值域内。
- 把反函数当成倒数：$\arcsin x\neq\dfrac{1}{\sin x}$。
- $\arctan$ 的值取不到 $\pm\dfrac{\pi}{2}$，值域是开区间。

# inverse_trig_compose | 反三角函数的复合与和

## 要点

- **三角函数（反三角函数）**：设 $\alpha=\arctan\left(-\dfrac{15}{8}\right)$，则 $\tan\alpha=-\dfrac{15}{8}$，由值域知道 $\alpha$ 的象限，再用同角关系（或画直角三角形）。这里 $\alpha$ 在第四象限，$\sin\alpha=-\dfrac{15}{17}$，$\cos\alpha=\dfrac{8}{17}$。
- 符号：$\arcsin$、$\arctan$ 的角，余弦总不为负；$\arccos$ 的角，正弦总不为负。
- **二倍角**：先求 $\sin\alpha$、$\cos\alpha$，再用二倍角公式。例：$\sin\left(2\arctan\dfrac{8}{15}\right)=2\cdot\dfrac{8}{17}\cdot\dfrac{15}{17}=\dfrac{240}{289}$。
- **和**：求和的正切，再由范围定角。例：$\arctan2+\arctan3$：正切为 $\dfrac{5}{1-6}=-1$，和在 $\dfrac{\pi}{2}$ 与 $\pi$ 之间，所以是 $\dfrac{3\pi}{4}$。
- 恒等式：$\arcsin x+\arccos x=\dfrac{\pi}{2}$（$|x|\le1$）。

## 易错

- 由勾股数写出大小，却没有定符号。
- 和的正切为 $-1$ 就答 $-\dfrac{\pi}{4}$：两个正角之和不能为负。
- 二倍角直接写成 $2\sin(\arctan\cdots)$，漏了余弦。

# law_of_sines | 正弦定理

## 要点

- **正弦定理**：$\dfrac{a}{\sin A}=\dfrac{b}{\sin B}=\dfrac{c}{\sin C}=2R$，$R$ 是外接圆的半径。边 $a$ 对着角 $A$。
- 什么时候用：已知**一对边和对角**，再加一个角或一条边。
- **求边**：$b=\dfrac{a\sin B}{\sin A}$。例：$A=60^\circ$，$B=30^\circ$，$a=6$：$b=\dfrac{6\cdot\frac{1}{2}}{\frac{\sqrt{3}}{2}}=2\sqrt{3}$。
- **外接圆半径**：$R=\dfrac{a}{2\sin A}$。例：$b=4$，$B=150^\circ$：$R=\dfrac{4}{2\cdot\frac{1}{2}}=4$。
- **由 $R$ 求边**：$a=2R\sin A$。例：$R=9$，$A=60^\circ$：$a=9\sqrt{3}$。
- 已知两个角时，第三个角用内角和 $180^\circ$ 求。

## 易错

- 边和角没有对应：$a$ 只能配 $\sin A$。
- 忘了 $2$：$\dfrac{a}{\sin A}$ 是直径 $2R$，不是 $R$。
- 钝角的正弦仍为正：$\sin150^\circ=\dfrac{1}{2}$。

# triangle_ambiguous | 两边与对角：求角与三角形的个数

## 要点

- 已知 $a$、$b$、$A$（两边和其中一边的对角），$\sin B=\dfrac{b\sin A}{a}$。
- $\sin B$ 的值对应**两个角** $B$ 与 $180^\circ-B$，要检验 $A+B<180^\circ$，只留下符合的。
  - 例：$a=3\sqrt{2}$，$b=3$，$A=135^\circ$：$\sin B=\dfrac{1}{2}$，$B=30^\circ$；$150^\circ$ 使内角和超过 $180^\circ$，舍去。
- **三角形的个数**（$A$ 为锐角），比较 $a$ 与高 $h=b\sin A$：
  - $a<h$：$0$ 个；$a=h$：$1$ 个（直角三角形）；
  - $h<a<b$：$2$ 个；$a\ge b$：$1$ 个。
- $A$ 为直角或钝角时：$a>b$ 有 $1$ 个，$a\le b$ 有 $0$ 个。
- 大边对大角：$a>b$ 时 $A>B$，$B$ 一定是锐角。

## 易错

- 只写锐角的解，漏了钝角。
- 写了两个解，没有检验内角和。
- $\sin B>1$ 时没有三角形，$\sin B=1$ 时 $B=90^\circ$，只有一个。

# law_of_cosines | 余弦定理

## 要点

- **求边**（已知两边及夹角）：$c^2=a^2+b^2-2ab\cos C$。例：$a=b=7$，$C=120^\circ$：$c^2=49+49+49=147$，$c=7\sqrt{3}$。
- **求角**（已知三边）：$\cos C=\dfrac{a^2+b^2-c^2}{2ab}$。减去的是**所求角的对边**。例：$a=5$，$b=3$，$c=7$：$\cos C=\dfrac{25+9-49}{30}=-\dfrac{1}{2}$，$C=120^\circ$。
- $\cos C>0$ 是锐角，$=0$ 是直角，$<0$ 是钝角。
- **由正弦之比**：$a:b:c=\sin A:\sin B:\sin C$，设边长就是这些数，再求余弦。
- **已知两边与对角，求第三边**：把余弦定理看成 $c$ 的二次方程，只取**正根**。例：$a=39$，$b=45$，$A=60^\circ$：$c^2-45c+504=0$，$c=21$ 或 $24$，两个都可以。

## 易错

- $C$ 为钝角时 $\cos C<0$，$-2ab\cos C$ 变成**加**。
- 求边时忘了开方。
- 求角时减错了边，或分母用了对边。
- 第三边的二次方程只取了一个正根，或没有舍去负根。

# triangle_area_formulas | 三角形的面积公式

## 要点

- **两边及夹角**：$S=\dfrac{1}{2}ab\sin C=\dfrac{1}{2}bc\sin A=\dfrac{1}{2}ca\sin B$。
- **三边（海伦公式）**：$p=\dfrac{a+b+c}{2}$，$S=\sqrt{p(p-a)(p-b)(p-c)}$。例：$20,13,11$：$p=22$，$S=\sqrt{22\cdot2\cdot9\cdot11}=66$。
- **内切圆半径**：$S=\dfrac{1}{2}(a+b+c)r=pr$，$r=\dfrac{S}{p}$。例：$9,17,10$：$p=18$，$S=36$，$r=2$。
- **由面积求角**：$\sin C=\dfrac{2S}{ab}$，锐角与钝角**都可能**。例：$\sin C=\dfrac{\sqrt{3}}{2}$，$C=60^\circ$ 或 $120^\circ$。
- **由面积求边**：$c=\dfrac{2S}{b\sin A}$。

## 易错

- 角不是两边的**夹角**。
- 忘了 $\dfrac{1}{2}$，或反过来求时忘了乘 $2$。
- 海伦公式中 $p$ 是周长的**一半**。
- 由面积求角只写了锐角。$\sin C=1$ 时才只有 $90^\circ$ 一个。

# median_bisector | 中线与角平分线的长

## 要点

- **由三边求中线**：边 $BC=a$ 上的中线 $m_a^2=\dfrac{2b^2+2c^2-a^2}{4}$。例：$a=8$，$b=2$，$c=8$：$\dfrac{8+128-64}{4}=18$，$m_a=3\sqrt{2}$。
- **由两边及夹角**：$\overrightarrow{AD}=\dfrac{1}{2}(\overrightarrow{AB}+\overrightarrow{AC})$，平方得 $m_a^2=\dfrac{b^2+c^2+2bc\cos A}{4}$。例：$b=1$，$c=3$，$A=90^\circ$：$m_a=\dfrac{\sqrt{10}}{2}$。
- **角平分线**：$AD$ 平分 $A$，把三角形分成两块，面积相加：$\dfrac{1}{2}bc\sin A=\dfrac{1}{2}(b+c)\cdot AD\cdot\sin\dfrac{A}{2}$，得 $AD=\dfrac{2bc\cos\frac{A}{2}}{b+c}$。例：$b=4$，$c=9$，$A=120^\circ$：$AD=\dfrac{72\cdot\frac{1}{2}}{13}=\dfrac{36}{13}$。

## 易错

- 中线公式里 $a$ 是**被平分的那条边**，前面是减号。
- 由夹角求时是**加** $2bc\cos A$，与余弦定理的符号相反。
- 忘了开方，或忘了除以 $4$。
- 中线和角平分线混淆：只有 $b=c$ 时两者相同。

# triangle_side_angle | 边角互化求角

## 要点

- **平方关系**：与余弦定理对照。$a^2+c^2-b^2=\sqrt{3}ac$：$\cos B=\dfrac{\sqrt{3}ac}{2ac}=\dfrac{\sqrt{3}}{2}$，$B=30^\circ$。
- **边化为角**：每一项都有一次的边时，用 $a=2R\sin A$，把 $a$、$b$、$c$ 换成 $\sin A$、$\sin B$、$\sin C$。
  - $2a\cos C=c\cos B+b\cos C$：$2\sin A\cos C=\sin(B+C)=\sin A$，$\cos C=\dfrac{1}{2}$，$C=60^\circ$。
  - $b\sin C=\sqrt{3}c\cos B$：$b\sin C=c\sin B$，约去 $c$，$\tan B=\sqrt{3}$，$B=60^\circ$。
- **内角和的推论**：$\sin(A+B)=\sin C$，$\cos(A+B)=-\cos C$，$\sin\dfrac{A+B}{2}=\cos\dfrac{C}{2}$。
- 三角形中 $\sin A>0$，可以约去；$A>B$ 与 $\sin A>\sin B$ 等价。
- 射影定理：$a=b\cos C+c\cos B$。

## 易错

- $\cos(A+B)$ 漏了负号。
- $\sin2A=\sin2B$ 只得到 $A=B$：还可能 $A+B=90^\circ$。
- $\sin A=\dfrac{1}{2}$ 只得到 $30^\circ$：还可能 $150^\circ$。
- $a^2+b^2>c^2$ 只说明 $C$ 是锐角，不说明是锐角三角形。

# triangle_extremes | 面积与周长的最大值

## 要点

- 已知一边 $a$ 和它的对角 $A$，当另两边**相等**（$b=c$）时，面积和周长都最大。
- **面积**：余弦定理加均值不等式，$a^2=b^2+c^2-2bc\cos A\ge2bc(1-\cos A)$，所以 $bc\le\dfrac{a^2}{2(1-\cos A)}$，再用 $S=\dfrac{1}{2}bc\sin A$。
  - 例：$a=5$，$A=120^\circ$：$bc\le\dfrac{25}{3}$，$S\le\dfrac{1}{2}\cdot\dfrac{25}{3}\cdot\dfrac{\sqrt{3}}{2}=\dfrac{25\sqrt{3}}{12}$。
- **周长**：$b=c$ 时，$b+c$ 最大为 $\dfrac{a}{\sin\frac{A}{2}}$，周长最大为 $a+\dfrac{a}{\sin\frac{A}{2}}$。
  - 例：$a=9$，$A=60^\circ$：$9+18=27$。
- 取等号的情形是等腰三角形，可以直接画出来求。

## 易错

- 答了 $b+c$ 的最大值，忘了加上 $a$。
- $A$ 为钝角时 $1-\cos A=1+|\cos A|$，符号弄错。
- 答了 $bc$ 的最大值，没有乘 $\dfrac{1}{2}\sin A$。

# triangle_applications | 测高、测距与航海

## 要点

- **两次测仰角求塔高 $h$**：塔脚到观测点的水平距离是 $\dfrac{h}{\tan\theta}$。走近 $d$ 米，仰角由 $\alpha$ 变为 $\beta$（$\alpha<\beta$）：$\dfrac{h}{\tan\alpha}-\dfrac{h}{\tan\beta}=d$。
  - 例：$30^\circ$、$60^\circ$，$d=140$：$h\left(\sqrt{3}-\dfrac{\sqrt{3}}{3}\right)=140$，$h=70\sqrt{3}$。
- **两船的距离**：① 求夹角：一个北偏东、一个北偏西，夹角相加；② 路程 $=$ 速度 $\times$ 时间；③ 余弦定理。
  - 例：$40^\circ+80^\circ=120^\circ$，路程 $15$、$45$：$\sqrt{225+2025+675}=\sqrt{2925}=15\sqrt{13}$。
- **隔河测距离**：已知 $AB$ 和两个角，先求 $C=180^\circ-A-B$，再用正弦定理 $\dfrac{AC}{\sin B}=\dfrac{AB}{\sin C}$。

## 易错

- 用速度代替路程：要先乘时间。
- 两个方向都偏东时，夹角是相减。
- $AC$ 的对角是 $B$，不是 $A$。
- 距离差写反：仰角小的点离塔更远。

# polar_points | 极坐标中的点

## 要点

- 极坐标 $(\rho,\theta)$：$\rho$ 是到极点的距离，$\theta$ 是从极轴转过的角。
- **化为直角坐标**：$x=\rho\cos\theta$，$y=\rho\sin\theta$。例：$\left(8,\dfrac{3\pi}{2}\right)$ 是 $(0,-8)$。
- **化为极坐标**：$\rho=\sqrt{x^2+y^2}$，$\tan\theta=\dfrac{y}{x}$，**由点所在的象限定 $\theta$**。在坐标轴上的点直接看方向：$(0,6)$ 是 $\left(6,\dfrac{\pi}{2}\right)$。
- **同一点的不同写法**：$(\rho,\theta)$、$(\rho,\theta+2k\pi)$、$(-\rho,\theta+\pi)$。例：$\left(-4,\dfrac{\pi}{4}\right)=\left(4,\dfrac{5\pi}{4}\right)$。
- **两点的距离**（余弦定理）：$d^2=\rho_1^2+\rho_2^2-2\rho_1\rho_2\cos(\theta_2-\theta_1)$。
- **$\triangle OAB$ 的面积**：$S=\dfrac{1}{2}\rho_1\rho_2|\sin(\theta_2-\theta_1)|$。

## 易错

- 求 $\theta$ 只用 $\arctan\dfrac{y}{x}$，第二、三象限的点差了 $\pi$。
- $\rho$ 为负时，方向相反，要加 $\pi$。
- 距离直接用 $\rho_1-\rho_2$：两点不在同一条射线上。

# polar_curves | 极坐标中的直线与圆

## 要点

- 三个代换：$x=\rho\cos\theta$，$y=\rho\sin\theta$，$\rho^2=x^2+y^2$。
- **直线**：$\rho\cos\theta=a$ 是 $x=a$；$\rho\sin\theta=b$ 是 $y=b$；$\theta=\alpha$（$\rho$ 可为负）是过极点、斜率 $\tan\alpha$ 的直线。$\rho\cos(\theta-\alpha)=d$ 先用差角公式展开。
  - 例：$\rho\cos\left(\theta-\dfrac{\pi}{6}\right)=5$：$\dfrac{\sqrt{3}}{2}x+\dfrac{1}{2}y=5$，$\sqrt{3}x+y=10$。
- **圆**：$\rho=a\cos\theta+b\sin\theta$，两边**同乘 $\rho$**：$x^2+y^2=ax+by$，再配方。圆心 $\left(\dfrac{a}{2},\dfrac{b}{2}\right)$，过极点。
  - 例：$\rho=8\cos\theta-4\sin\theta$：圆心 $(4,-2)$，半径 $\sqrt{20}=2\sqrt{5}$。
- **化为极坐标方程**：代入三个代换，解出 $\rho$。例：$x+3y=4$：$\rho=\dfrac{4}{\cos\theta+3\sin\theta}$。$x^2+y^2=7x$：$\rho=7\cos\theta$。
- **射线截圆**：把 $\theta$ 代入 $\rho=a\cos\theta$，得到的 $\rho$ 就是 $|OP|$。
- **玫瑰线** $\rho=a\cos n\theta$ 或 $a\sin n\theta$：$n$ 为奇数有 $n$ 个花瓣，为偶数有 $2n$ 个。

## 易错

- 直接把 $\rho=2\sin\theta$ 当成 $y=2$：要先乘 $\rho$。
- 配方后圆心的符号错，或半径忘了开方。
- 玫瑰线 $n$ 为偶数时忘了加倍。
