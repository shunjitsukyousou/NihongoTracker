# series_sum | 级数的和与发散

## 要点

- **级数的和是部分和 $S_n=a_1+\cdots+a_n$ 的极限**。例：$S_n=\dfrac{4n}{n+1}$，和为 $4$。
- **由部分和求项**：$a_n=S_n-S_{n-1}$，$n\ge2$。例：上面的 $S_n$，$a_3=3-\dfrac{8}{3}=\dfrac{1}{3}$。
- **裂项相消**：$\dfrac{1}{n(n+k)}=\dfrac{1}{k}\left(\dfrac{1}{n}-\dfrac{1}{n+k}\right)$，中间的项消去，只剩**前 $k$ 项**。例：
  $\displaystyle\sum_{n=1}^{\infty}\dfrac{1}{(n+1)(n+3)}=\dfrac{1}{2}\left(\dfrac{1}{2}+\dfrac{1}{3}\right)=\dfrac{5}{12}$。
- **一般项不趋于 $0$，级数一定发散**。有理式看次数：分子的次数不低于分母时，不趋于 $0$。
- **一般项趋于 $0$ 时没有结论**：调和级数 $\displaystyle\sum\dfrac{1}{n}$ 就发散。
- **性质**：收敛加收敛为收敛；收敛加发散为发散；发散加发散没有结论。改变有限项不影响是否收敛，只改变和。

## 易错

- $a_n\to0$ 就说收敛。
- 裂项时忘了 $\dfrac{1}{k}$，或剩下的项数不对：相差 $k$，剩 $k$ 项。
- 求 $a_n$ 时直接写了 $S_n$。

# integral_test | p 级数与积分判别法

## 要点

- **$p$ 级数** $\displaystyle\sum_{n=1}^{\infty}\dfrac{1}{n^p}$：**$p>1$ 时收敛，$p\le1$ 时发散**。例：$\dfrac{1}{\sqrt{n}}$，$p=\dfrac{1}{2}$，发散；$p=1.01$ 就收敛。
- **积分判别法**：$f$ 为**正**且**递减**时，$\displaystyle\sum f(n)$ 与 $\displaystyle\int_1^{\infty}f(x)\,\mathrm{d}x$ 同时收敛或同时发散。但和**不等于**积分。
- 例：$\displaystyle\sum_{n\ge2}\dfrac{1}{n\ln n}$ 发散，因为积分为 $\ln(\ln x)$；$\displaystyle\sum_{n\ge2}\dfrac{1}{n(\ln n)^2}$ 收敛；$\displaystyle\sum ne^{-n^2}$ 收敛。
- **余项的估计**：用前 $N$ 项的和代替，误差小于 $\displaystyle\int_N^{\infty}f(x)\,\mathrm{d}x$。$f=\dfrac{1}{x^p}$ 时，为 $\dfrac{1}{(p-1)N^{p-1}}$。例：$p=3$，$N=5$：$\dfrac{1}{2\cdot25}=\dfrac{1}{50}$。
- $1+\dfrac{1}{2}+\cdots+\dfrac{1}{n}$ 与 $\ln n$ 一起趋于无穷，它们的**差**趋于欧拉常数，约 $0.577$。

## 易错

- $p=1$ 当成收敛。
- 余项的积分从 $N+1$ 开始，或忘了系数 $\dfrac{1}{p-1}$。

# comparison_test | 比较判别法

## 要点

- **只看 $n$ 很大时的主要部分**：分子、分母各留次数最高（或增长最快）的一项，再与 $p$ 级数或等比级数比较。
  - $\dfrac{2n+1}{n^3+4}$ 约为 $\dfrac{2}{n^2}$：收敛。
  - $\dfrac{1}{\sqrt{n^2+3}}$ 约为 $\dfrac{1}{n}$：发散。
  - $\dfrac{2^n}{5^n+3^n}$ 小于 $\left(\dfrac{2}{5}\right)^n$：收敛。
- **比较**：$0\le a_n\le b_n$，$\sum b_n$ 收敛则 $\sum a_n$ 收敛；$\sum a_n$ 发散则 $\sum b_n$ 发散。
- **极限形式**：$a_n,b_n>0$，$\dfrac{a_n}{b_n}$ 趋于**正的有限数**时，两者同时收敛或发散。
- **小的 $u=\dfrac{1}{n}$**：$\sin u\approx u$，所以 $\displaystyle\sum\sin\dfrac{1}{n}$ 发散；$1-\cos u\approx\dfrac{u^2}{2}$，所以 $\displaystyle\sum\left(1-\cos\dfrac{1}{n}\right)$ 收敛；$\ln(1+u)\approx u$。

## 易错

- 比较的方向没有用：比**发散**的级数小，或比**收敛**的级数大，都没有结论。这时用极限形式。
- 根号内的次数忘了除以 $2$：$\sqrt{n^3}=n^{\frac{3}{2}}$。

# alternating_series | 交错级数

## 要点

- **莱布尼茨判别法**：$b_n$ **递减且趋于 $0$**，则 $\displaystyle\sum(-1)^nb_n$ 收敛。两个条件都要。$b_n$ 不趋于 $0$ 时一定发散。
- **误差**：用前 $N$ 项的和代替，误差**不大于第一个略去的项** $b_{N+1}$。例：$b_n=\dfrac{1}{n^2}$，取 $4$ 项：误差不大于 $\dfrac{1}{25}$。
- **需要多少项**：解 $b_{N+1}\le\varepsilon$。例：$b_n=\dfrac{1}{n}$，$\varepsilon=\dfrac{1}{50}$：$N+1\ge50$，$N=49$。$b_n=\dfrac{1}{n^2}$，$\varepsilon=\dfrac{1}{100}$：$N+1\ge10$，$N=9$。
- 部分和在和的两边交替，所以**和在相邻的两个部分和之间**。
- **常用的和**：$1-\dfrac{1}{2}+\dfrac{1}{3}-\cdots=\ln2$；$1-\dfrac{1}{3}+\dfrac{1}{5}-\cdots=\dfrac{\pi}{4}$。

## 易错

- 误差用了最后**取到**的项 $b_N$：应为下一项。
- 求项数时忘了减 $1$。
- 由 $\displaystyle\sum\dfrac{1}{n}$ 发散，就说 $\displaystyle\sum\dfrac{(-1)^n}{n}$ 也发散：它条件收敛。

# absolute_convergence | 绝对收敛与条件收敛

## 要点

- **绝对收敛**：$\displaystyle\sum|a_n|$ 收敛。这时 $\displaystyle\sum a_n$ 一定收敛。
- **条件收敛**：$\displaystyle\sum a_n$ 收敛，但 $\displaystyle\sum|a_n|$ 发散。
- **判断的次序**：
  ① 一般项不趋于 $0$ → 发散；
  ② 去掉符号，看 $\displaystyle\sum|a_n|$：收敛 → 绝对收敛；
  ③ 否则看交错级数的判别法：$b_n$ 递减趋于 $0$ → 条件收敛。
- 例：$\dfrac{(-1)^n}{n^p}$：$p>1$ 绝对收敛，$0<p\le1$ 条件收敛，$p\le0$ 发散。
- 例：$\dfrac{(-1)^n}{3^n}$ 绝对收敛（等比级数）；$\dfrac{\cos n}{n^2}$ 绝对收敛，因为 $|\cos n|\le1$；$(-1)^n\dfrac{n}{n+1}$ 发散。

## 易错

- 有 $(-1)^n$ 就说条件收敛：先看 $\displaystyle\sum|a_n|$。
- $(-1)^n$ 本身：一般项不趋于 $0$，发散。

# ratio_root_test | 比值与根值判别法

## 要点

- 求 $L=\lim\left|\dfrac{a_{n+1}}{a_n}\right|$ 或 $L=\lim\sqrt[n]{|a_n|}$：**$L<1$ 绝对收敛，$L>1$ 发散，$L=1$ 没有结论**。
- **各部分的比**：
  - $c^n$ 的比为 $c$；$n^p$ 的比趋于 $1$。
  - $n!$ 的比为 $n+1$，所以 $\dfrac{c^n}{n!}$ 的比趋于 $0$。
  - $\dfrac{(n!)^2}{(2n)!}$ 的比为 $\dfrac{(n+1)^2}{(2n+1)(2n+2)}\to\dfrac{1}{4}$。
  - $\dfrac{n!}{n^n}$ 的比为 $\left(\dfrac{n}{n+1}\right)^n\to\dfrac{1}{e}$。
- 各部分相乘。例：$\dfrac{n^2\cdot3^n}{5^n}$：$\dfrac{3}{5}$；$\dfrac{2^nn!}{n^n}$：$\dfrac{2}{e}$；$\dfrac{(n!)^2\cdot5^n}{(2n)!}$：$\dfrac{5}{4}$。
- **有 $n$ 次方时用根值**：$\left(\dfrac{3n+1}{4n+5}\right)^n\to\dfrac{3}{4}$；$\left(1-\dfrac{2}{n}\right)^{n^2}$ 的 $n$ 次根为 $\left(1-\dfrac{2}{n}\right)^n\to e^{-2}$。

## 易错

- $L=1$ 时下了结论：$\dfrac{1}{n}$ 与 $\dfrac{1}{n^2}$ 的比都趋于 $1$，一个发散，一个收敛。
- $(2n)!$ 的下一项是 $(2n+2)!$，多了**两个**因数。

# power_series | 幂级数的收敛域

## 要点

- $\displaystyle\sum c_n(x-c)^n$ 的**中心**为 $c$，收敛半径为 $R$：$|x-c|<R$ 时绝对收敛，$|x-c|>R$ 时发散，**端点要分别检验**。
- **求 $R$**：$R=\lim\left|\dfrac{c_n}{c_{n+1}}\right|$。$n^p$ 不影响半径。例：$\dfrac{n^2\cdot3^n}{12^n}(x+1)^n$：$R=\dfrac{12}{3}=4$。
- **端点**，$c_n=\dfrac{1}{n^pR^n}$ 时：右端点得 $\displaystyle\sum\dfrac{1}{n^p}$，左端点得 $\displaystyle\sum\dfrac{(-1)^n}{n^p}$。
  - $p=0$：两端都发散，$(c-R,c+R)$。
  - $p=1$：右端发散，左端收敛，$[c-R,c+R)$。
  - $p=2$：两端都收敛，$[c-R,c+R]$。
  - 例：$\displaystyle\sum\dfrac{(x-1)^n}{n\cdot4^n}$：$[-3,5)$。
- 在 $x_0$ 处收敛，则离中心**更近**的点都收敛；在 $x_0$ 处发散，则**更远**的点都发散。同样远的另一端没有结论。
- $\displaystyle\sum\dfrac{x^n}{n!}$ 的 $R=\infty$，$\displaystyle\sum n!\,x^n$ 的 $R=0$。逐项求导、积分不改变 $R$。
- $\dfrac{1}{1+x^2}$ 的 $R=1$：半径是中心到最近的奇点 $\pm i$ 的距离。

## 易错

- $(x+1)^n$ 的中心是 $-1$，不是 $1$。
- $R$ 取了倒数。
- 忘了检验端点。

# power_series_calculus | 幂级数的逐项求导与积分

## 要点

- 从等比级数 $\displaystyle\sum_{n=0}^{\infty}x^n=\dfrac{1}{1-x}$，$|x|<1$ 出发。
- **求导**，得到含 $n$ 的级数：
  - $\displaystyle\sum_{n=1}^{\infty}nx^{n-1}=\dfrac{1}{(1-x)^2}$，$\displaystyle\sum_{n=1}^{\infty}nx^n=\dfrac{x}{(1-x)^2}$。
  - $\displaystyle\sum_{n=1}^{\infty}n^2x^n=\dfrac{x(1+x)}{(1-x)^3}$。
  - 例：$\displaystyle\sum_{n=1}^{\infty}\dfrac{n}{4^n}$，$x=\dfrac{1}{4}$：$\dfrac{1}{4}\cdot\dfrac{16}{9}=\dfrac{4}{9}$。
- **积分**，得到除以 $n$ 的级数：
  - $\displaystyle\sum_{n=1}^{\infty}\dfrac{x^n}{n}=-\ln(1-x)$，$\displaystyle\sum_{n=1}^{\infty}\dfrac{(-1)^{n+1}x^n}{n}=\ln(1+x)$。
  - 例：$\displaystyle\sum_{n=1}^{\infty}\dfrac{1}{n\cdot5^n}=-\ln\dfrac{4}{5}=\ln\dfrac{5}{4}$；$\displaystyle\sum_{n=1}^{\infty}\dfrac{(-1)^{n+1}}{n\cdot5^n}=\ln\dfrac{6}{5}$。
- **次数不合时，提出 $x$ 的幂**。例：$\displaystyle\sum_{n=1}^{\infty}nx^{n+3}=x^4\sum nx^{n-1}=\dfrac{x^4}{(1-x)^2}$。
- **替换**：$\displaystyle\sum(-1)^nx^{3n}=\dfrac{1}{1+x^3}$，公比为 $-x^3$。

## 易错

- $\dfrac{n}{4^{n-1}}$ 与 $\dfrac{n}{4^n}$ 相差 $4$ 倍：先看指数。
- $-\ln(1-x)$ 的负号丢了。

# taylor_series | 常见的泰勒级数

## 要点

- **记住**：
  - $e^x=\displaystyle\sum_{n=0}^{\infty}\dfrac{x^n}{n!}$
  - $\sin x=\displaystyle\sum_{n=0}^{\infty}\dfrac{(-1)^nx^{2n+1}}{(2n+1)!}$
  - $\cos x=\displaystyle\sum_{n=0}^{\infty}\dfrac{(-1)^nx^{2n}}{(2n)!}$
  - $\dfrac{1}{1-x}=\displaystyle\sum_{n=0}^{\infty}x^n$
- **认出级数**：看阶乘是 $n!$、$(2n)!$ 还是 $(2n+1)!$，再找 $x$。例：$\displaystyle\sum\dfrac{(-1)^n\cdot3^{2n}}{(2n)!}=\cos3$；$\displaystyle\sum\dfrac{(-1)^n2^n}{n!}=e^{-2}$。
- **高阶导数**：$f^{(n)}(0)=n!\cdot(x^n\text{ 的系数})$。不用一次一次求导。
  - 例：$f(x)=x^3e^x$，$x^5$ 的系数为 $\dfrac{1}{2!}$，$f^{(5)}(0)=\dfrac{120}{2}=60$。
  - 例：$f(x)=e^{x^2}$，$x^4$ 的系数为 $\dfrac{1}{2!}$，$f^{(4)}(0)=12$，$f^{(3)}(0)=0$。
- **乘积的系数**：逐项相乘，找次数之和。例：$(2+x)\cdot\dfrac{1}{1-x}$ 中 $x^3$ 的系数为 $2\cdot1+1\cdot1=3$。

## 易错

- 把 $x^n$ 的系数当成导数，忘了乘 $n!$。
- $x^3e^x$ 中 $x^5$ 的系数用了 $\dfrac{1}{5!}$：$e^x$ 只提供 $x^2$。
- $\cos$ 与 $\sin$ 弄混：$\cos$ 是偶数次。

# taylor_applications | 泰勒级数的应用

## 要点

- **求极限**：把每个函数展开到**分母的次数**，低次的项消去后，看剩下的系数。
  - $e^u=1+u+\dfrac{u^2}{2}+\dfrac{u^3}{6}+\cdots$，$\sin u=u-\dfrac{u^3}{6}+\cdots$
  - $\cos u=1-\dfrac{u^2}{2}+\dfrac{u^4}{24}-\cdots$，$\arctan u=u-\dfrac{u^3}{3}+\cdots$，$\ln(1+u)=u-\dfrac{u^2}{2}+\cdots$
- 例：$\dfrac{e^{2x}-1-\sin2x}{x^2}$，$u=2x$：分子为 $\dfrac{u^2}{2}+\cdots=2x^2+\cdots$，极限为 $2$。
- 例：$\sin u-u\cos u=-\dfrac{u^3}{6}+\dfrac{u^3}{2}+\cdots=\dfrac{u^3}{3}+\cdots$。$u=x$ 时，除以 $x^3$，极限为 $\dfrac{1}{3}$。
- **求积分**：先代入，再逐项积分，$\displaystyle\int_0^1x^m\,\mathrm{d}x=\dfrac{1}{m+1}$。
  - 例：$\displaystyle\int_0^1e^{-x^2}\,\mathrm{d}x\approx\int_0^1\left(1-x^2+\dfrac{x^4}{2}\right)\mathrm{d}x=1-\dfrac{1}{3}+\dfrac{1}{10}=\dfrac{23}{30}$。

## 易错

- $u=kx$ 时忘了把 $k$ 乘方：$u^3=k^3x^3$。
- 展开的次数不够，分子只剩 $0$。
- $(x^2)^2=x^4$，不是 $x^3$ 或 $x^2$。

# uniform_convergence | 一致收敛

## 要点

- **$f_n\to f$ 一致收敛**：$\sup|f_n(x)-f(x)|\to0$。最大的误差趋于 $0$，对所有 $x$ 一起。逐点收敛只要求每个固定的 $x$。
- **求上确界**：
  - $x^n$ 在 $[0,a]$ 上，$a<1$：在右端最大，为 $a^n\to0$，一致收敛。在 $[0,1)$ 上，上确界总是 $1$，不一致收敛。
  - $\dfrac{x}{1+n^2x^2}$：最大值在 $x=\dfrac{1}{n}$，为 $\dfrac{1}{2n}\to0$，一致收敛。
  - $\dfrac{nx}{1+n^2x^2}$：最大值也在 $x=\dfrac{1}{n}$，为 $\dfrac{1}{2}$，不趋于 $0$，不一致收敛。
- **一致收敛时**：连续函数的极限仍连续；可以交换极限与有限区间上的积分。
- **导数不一定**：$\dfrac{\sin nx}{\sqrt{n}}$ 一致收敛到 $0$，但导数 $\sqrt{n}\cos nx$ 不收敛。
- **强级数判别法**：$|f_n(x)|\le M_n$，且 $\displaystyle\sum M_n$ 收敛，则 $\displaystyle\sum f_n$ 一致收敛。所以幂级数在收敛区间内的每个闭区间上一致收敛。

## 易错

- 每个 $x$ 都收敛，就说一致收敛：$x^n$ 在 $[0,1]$ 上的极限不连续。
- 忘了区间的作用：同一列函数，在不同的区间上结果可以不同。
