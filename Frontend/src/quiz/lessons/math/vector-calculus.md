# vector_fields | 向量场

## 要点

- **向量场**在每一点给出一个向量。**求值**：把点的坐标代入各分量。例：$\vec{F}=(x-2y,xy)$，点 $(3,-1)$：$(5,-3)$。
- **认图**，看几个点的箭头：
  - $(x,y)$：从原点向外；$(-x,-y)$：指向原点。平行于位置向量。
  - $(-y,x)$：绕原点**逆时针**；$(y,-x)$：顺时针。在 $(1,0)$ 处，$(-y,x)=(0,1)$ 向上，所以是逆时针。
  - $(1,0)$：常向量场，处处相同。$(x,0)$：$x>0$ 向右，$x<0$ 向左。
- **长度**：$|(x,y)|=r$，越远越长；$\dfrac{(x,y)}{x^2+y^2}$ 的长度为 $\dfrac{r}{r^2}=\dfrac{1}{r}$，越远越短。
- **梯度场** $\nabla f$ 的箭头垂直于等值线，指向增加最快的方向。

## 易错

- 顺时针与逆时针弄反：总用 $(1,0)$ 检查。
- 代入负数时符号错。

# line_integral_scalar | 函数的曲线积分

## 要点

- **$\displaystyle\int_Cf\,\mathrm{d}s=\int f(\vec{r}(t))\,|\vec{r}\,'(t)|\,\mathrm{d}t$**，与方向无关。
- **从原点到 $(a,b)$ 的线段**：$\vec{r}=(at,bt)$，$0\le t\le1$，$|\vec{r}\,'|=\sqrt{a^2+b^2}=L$。$f$ 为一次齐次式时，积分为 $L\cdot\dfrac{f(a,b)}{2}$，即中点的值乘以长度。例：到 $(3,4)$，$f=2x+y$：$5\cdot\dfrac{10}{2}=25$。
- **圆 $x^2+y^2=R^2$**：$\mathrm{d}s=R\,\mathrm{d}\theta$。
  - 常数 $c$：$c\cdot2\pi R$；
  - $x$、$y$、$xy$：由对称性为 $0$；
  - $x^2$：$\pi R^3$，因为 $x^2+y^2=R^2$，各占一半。
  - 例：$R=3$，$f=y+2$：$12\pi$。

## 易错

- 忘了乘 $|\vec{r}\,'|$，即线段的长度。
- 圆的周长是 $2\pi R$，不是 $\pi R^2$。

# work_integrals | 向量场的曲线积分与功

## 要点

- **$\displaystyle\int_C\vec{F}\cdot\mathrm{d}\vec{r}=\int_CP\,\mathrm{d}x+Q\,\mathrm{d}y=\int(Px'+Qy')\,\mathrm{d}t$**。方向相反时变号。
- **线段**，从原点到 $(a,b)$：$x=at$，$y=bt$，$\mathrm{d}x=a\,\mathrm{d}t$，$\mathrm{d}y=b\,\mathrm{d}t$。例：$\vec{F}=(x+y,2x)$，到 $(1,3)$：$\displaystyle\int_0^1(4t\cdot1+2t\cdot3)\,\mathrm{d}t=5$。
- **曲线 $y=x^n$**：代入 $y$ 与 $\mathrm{d}y=nx^{n-1}\,\mathrm{d}x$。例：$\vec{F}=(3y,x)$，$y=x^2$，从 $0$ 到 $1$：$\displaystyle\int_0^1(3x^2+x\cdot2x)\,\mathrm{d}x=\dfrac{5}{3}$。
- **圆**，逆时针，$\vec{F}=(ay,bx)$：$x=R\cos t$，$y=R\sin t$，$\displaystyle\int_0^{2\pi}(-a\sin^2t+b\cos^2t)R^2\,\mathrm{d}t=\pi R^2(b-a)$。例：$\vec{F}=(-y,3x)$，$R=1$：$4\pi$。

## 易错

- 忘了把 $\mathrm{d}x$、$\mathrm{d}y$ 也换成 $t$。
- $\mathrm{d}x=-R\sin t\,\mathrm{d}t$ 的负号丢了。
- 顺时针方向时没有变号。

# conservative_fields | 保守场与势函数

## 要点

- **保守场** $\vec{F}=\nabla f$，$f$ 为势函数，可以差一个常数。
- **检验** $P_y=Q_x$。在整个平面（或单连通的区域）上，它保证是保守场。例：$\vec{F}=(2x+5y,kx-y)$：$5=k$。
- **求势函数**：① 对 $x$ 积分 $P$，$f=\displaystyle\int P\,\mathrm{d}x+g(y)$；② 求 $f_y$，与 $Q$ 比较，定出 $g$。例：$(2xy+3,x^2-4y)$：$f=x^2y+3x+g(y)$，$g'=-4y$，$f=x^2y+3x-2y^2$。
- **积分只与端点有关**：$\displaystyle\int_C\nabla f\cdot\mathrm{d}\vec{r}=f(\text{终点})-f(\text{起点})$。沿闭曲线为 $0$。例：$f=xy^2$，从 $(1,1)$ 到 $(2,3)$：$18-1=17$。
- $(-y,x)$ 没有势函数，$(y,x)$ 有，为 $xy$。
- **定义域有洞时**，$P_y=Q_x$ 还不够：$\left(\dfrac{-y}{x^2+y^2},\dfrac{x}{x^2+y^2}\right)$ 绕原点一圈的积分为 $2\pi$。

## 易错

- 起点与终点弄反。
- 把 $P$ 对 $x$ 的积分与 $Q$ 对 $y$ 的积分直接相加，$x^2y$ 一项算了两次。

# divergence_curl | 散度与旋度

## 要点

- **散度** $\nabla\cdot\vec{F}=P_x+Q_y+R_z$，是一个**数**。正的点像源，流出多于流入。例：$\vec{F}=(x^2,xy,3yz)$，点 $(1,2,0)$：$2x+x+3y=9$。
- **旋度** $\nabla\times\vec{F}=(R_y-Q_z,\;P_z-R_x,\;Q_x-P_y)$，是一个**向量**，表示旋转。例：$\vec{F}=(yz,2xz,0)$：$(-2x,\;y,\;2z-z)=(-2x,y,z)$。
- **记忆**：写成行列式，第二个分量是 $P_z-R_x$，不是 $R_x-P_z$。
- **常见的场**：$(x,y,z)$ 的散度为 $3$，旋度为零；$(-y,x,0)$ 的散度为 $0$，旋度为 $(0,0,2)$。
- **恒等式**：$\nabla\times(\nabla f)=\vec{0}$，$\nabla\cdot(\nabla\times\vec{F})=0$。但 $\nabla\cdot(\nabla f)=\nabla^2f$，一般不为 $0$。

## 易错

- 散度写成了向量。
- 旋度第二个分量的符号错。
- 求偏导数时用错变量：$P$ 只对 $x$，$Q$ 只对 $y$（散度）。

# greens_theorem | 格林公式

## 要点

- **逆时针的闭曲线** $C$ 围成 $D$：$\displaystyle\oint_CP\,\mathrm{d}x+Q\,\mathrm{d}y=\iint_D(Q_x-P_y)\,\mathrm{d}A$。顺时针时变号。
- **$Q_x-P_y$ 为常数时**，乘以面积。例：$\displaystyle\oint(x-2y)\,\mathrm{d}x+3x\,\mathrm{d}y$，$Q_x-P_y=3+2=5$，半径为 $1$ 的圆：$5\pi$；直角边为 $2$、$3$ 的三角形：$15$。
- **$\displaystyle\oint-y\,\mathrm{d}x+x\,\mathrm{d}y$ 是面积的 $2$ 倍**。
- **不是常数时**，在矩形上用中心的值乘以面积（一次函数）。例：$0\le x\le2$，$0\le y\le1$，$\displaystyle\oint y^2\,\mathrm{d}x+3x^2\,\mathrm{d}y$：$Q_x-P_y=6x-2y$，中心 $\left(1,\dfrac{1}{2}\right)$，值为 $5$，面积为 $2$：$10$。

## 易错

- 写成 $P_y-Q_x$，或 $P_x+Q_y$（那是通量）。
- $P$ 中只含 $x$ 的项不用管：它对 $y$ 的偏导数为 $0$。
- 三角形的面积忘了 $\dfrac{1}{2}$。

# plane_flux | 平面上的通量

## 要点

- **流出闭曲线的通量** $\displaystyle\oint\vec{F}\cdot\vec{n}\,\mathrm{d}s=\iint(P_x+Q_y)\,\mathrm{d}A$，用**散度**。例：$\vec{F}=(3x-y,x+y)$，散度为 $4$，$R=2$ 的圆：$16\pi$。
- **穿过一段曲线**，法向量在前进方向的右侧：$\vec{n}\,\mathrm{d}s=(\mathrm{d}y,-\mathrm{d}x)$，通量为 $\displaystyle\int P\,\mathrm{d}y-Q\,\mathrm{d}x$。
- **常向量场与线段**，位移为 $(a,b)$：通量为 $Pb-Qa$。例：$\vec{F}=(2,5)$，$(a,b)=(1,4)$：$8-5=3$。
- 与功的区别：功用**切**向分量，$P\,\mathrm{d}x+Q\,\mathrm{d}y$；通量用**法**向分量。

## 易错

- 用了 $Q_x-P_y$：那是环流量。
- $(\mathrm{d}y,-\mathrm{d}x)$ 写成 $(\mathrm{d}x,\mathrm{d}y)$，或负号放错。

# parametric_surfaces | 参数曲面与面积

## 要点

- **法向量** $\vec{r}_u\times\vec{r}_v$，它的长度是面积的倍数，$\mathrm{d}S=|\vec{r}_u\times\vec{r}_v|\,\mathrm{d}u\,\mathrm{d}v$。例：$(1,0,2)\times(0,1,3)=(0\cdot3-2\cdot1,\;2\cdot0-1\cdot3,\;1)=(-2,-3,1)$。
- **图象 $z=f(x,y)$**：$\mathrm{d}S=\sqrt{1+f_x^2+f_y^2}\,\mathrm{d}A$。
  - **平面**：根号为常数，乘以底面的面积。例：$z=2x+2y$，底面积为 $6$：$3\cdot6=18$。
- **圆的曲面**：
  - 球面，半径 $R$：$4\pi R^2$，半球面 $2\pi R^2$；
  - 柱面的侧面：$2\pi Rh$；
  - 锥面 $z=\sqrt{x^2+y^2}$，$0\le z\le h$：$\mathrm{d}S=\sqrt{2}\,\mathrm{d}A$，底面半径为 $h$，面积为 $\sqrt{2}\pi h^2$。

## 易错

- 向量积第二个分量的符号错。
- 根号内忘了 $1$。
- 半球面把底面的圆也算了进去。

# surface_integrals | 曲面积分与通量

## 要点

- **$\vec{F}\cdot\vec{n}$ 在曲面上为常数时**，通量 $=$ 常数 $\times$ 面积。
  - $\vec{F}=k(x,y,z)$，球面：$\vec{F}\cdot\vec{n}=kR$，通量为 $4\pi kR^3$。例：$k=3$，$R=2$：$96\pi$。
  - $\vec{F}=k(x,y,0)$，柱面的侧面：通量为 $kR\cdot2\pi Rh=2\pi kR^2h$。
- **图象 $z=f(x,y)$，向上**：$\vec{n}\,\mathrm{d}S=(-f_x,-f_y,1)\,\mathrm{d}A$。例：$\vec{F}=(1,2,3)$，$z=4x-y$，单位正方形：$(1,2,3)\cdot(-4,1,1)=-4+2+3=1$。
- **球面上函数的积分**，用对称性：
  - $\displaystyle\iint z\,\mathrm{d}S=0$；
  - $\displaystyle\iint z^2\,\mathrm{d}S=\dfrac{1}{3}\iint R^2\,\mathrm{d}S=\dfrac{4\pi R^4}{3}$；
  - 常数乘以 $4\pi R^2$。例：$R=1$，$z+6$：$24\pi$。

## 易错

- $(-f_x,-f_y,1)$ 的负号丢了。
- $\vec{F}\cdot\vec{n}$ 写成 $k$，漏了 $R$。

# divergence_theorem | 散度定理

## 要点

- **$\displaystyle\iint_S\vec{F}\cdot\vec{n}\,\mathrm{d}S=\iiint_V\nabla\cdot\vec{F}\,\mathrm{d}V$**，$S$ 是**封闭**的曲面，法向量**向外**。
- **散度为常数时**，乘以体积：球 $\dfrac{4}{3}\pi R^3$，圆柱 $\pi R^2h$，正方体 $a^3$。例：$\vec{F}=(x+yz,2y,4z-x)$，散度为 $7$，$R=3$ 的球：$7\cdot36\pi=252\pi$。
- 分量中不含“自己的”变量的项，如 $P$ 中的 $yz$，对散度没有贡献。
- **不是常数时**，单位正方体上，$x$、$y$、$z$ 的平均值都为 $\dfrac{1}{2}$。例：$\vec{F}=(x^2,3y^2,z^2)$：散度为 $2x+6y+2z$，积分为 $1+3+1=5$。
- **结果**：常向量场与旋度场流出闭曲面的通量为 $0$；$(x,y,z)$ 的通量是体积的 $3$ 倍。
- **场在内部每一点都要有定义**：$\dfrac{(x,y,z)}{r^3}$ 的散度为 $0$，但流出含原点的球面的通量为 $4\pi$。
- 曲面不封闭时，先补成闭曲面，再减去补上的部分。

## 易错

- 用了表面积，而不是体积。
- 球的体积忘了 $\dfrac{4}{3}$。

# stokes_theorem | 斯托克斯公式

## 要点

- **$\displaystyle\oint_C\vec{F}\cdot\mathrm{d}\vec{r}=\iint_S(\nabla\times\vec{F})\cdot\vec{n}\,\mathrm{d}S$**，$S$ 以 $C$ 为边界，方向用右手法则：四指沿 $C$，拇指指向 $\vec{n}$。
- **水平面上的圆**，从上面看为逆时针：$\vec{n}=(0,0,1)$，只用旋度的第三个分量 $Q_x-P_y$。例：$\vec{F}=(-2y,5x,xy)$，$R=1$：$(5+2)\pi=7\pi$。这就是格林公式。
- **常旋度**：旋度点乘**单位**法向量，再乘以面积。例：旋度 $(1,4,2)$，法向量 $(2,1,2)$，面积 $6$：$\dfrac{2+4+4}{3}\cdot6=20$。
- **结果**：有相同边界的两个曲面，旋度的通量相同；闭曲面没有边界，旋度的通量为 $0$；旋度处处为零的场，环流量为 $0$。
- 斯托克斯公式把**曲线**积分与**曲面**积分联系起来；散度定理联系曲面与三重积分。

## 易错

- 法向量没有化为单位向量。
- 改变法向量的方向时，$C$ 的方向也要改变，环流量变号。

# vector_identities | 拉普拉斯算子与恒等式

## 要点

- **拉普拉斯算子** $\nabla^2f=f_{xx}+f_{yy}+f_{zz}$，是一个数。例：$f=x^3-y^2+4z^2$，点 $(1,0,0)$：$6x-2+8=12$。
- **调和函数** $\nabla^2f=0$。
  - $ax^2+by^2+cz^2$：$a+b+c=0$。例：$3x^2+y^2+kz^2$：$k=-4$。
  - $ax^3+kxy^2$：$6ax+2kx=0$，$k=-3a$。例：$2x^3+kxy^2$：$k=-6$。
  - 平面上的 $\ln r$，空间中的 $\dfrac{1}{r}$，在原点以外都是调和函数。反过来不是。
- **乘积法则**：
  - $\nabla\cdot(f\vec{F})=f\,\nabla\cdot\vec{F}+\nabla f\cdot\vec{F}$
  - $\nabla\times(f\vec{F})=f\,\nabla\times\vec{F}+\nabla f\times\vec{F}$
  - $\nabla\cdot(\vec{F}\times\vec{G})=\vec{G}\cdot(\nabla\times\vec{F})-\vec{F}\cdot(\nabla\times\vec{G})$，有一个**负号**。
- **二重向量积** $\vec{a}\times(\vec{b}\times\vec{c})=\vec{b}(\vec{a}\cdot\vec{c})-\vec{c}(\vec{a}\cdot\vec{b})$。对应地，$\nabla\times(\nabla\times\vec{F})=\nabla(\nabla\cdot\vec{F})-\nabla^2\vec{F}$。
- $\nabla r=\dfrac{\vec{r}}{r}$，指向外的单位向量。

## 易错

- 二次项求两次导后是常数 $2a$，不要再代入坐标；三次项才含 $x$。
- $\ln r$ 与 $\dfrac{1}{r}$ 的维数弄反。

# index_notation | 指标记号

## 要点

- **求和约定**：一项中**重复两次**的指标，从 $1$ 到 $3$ 求和。出现三次是错的写法。
  - $a_ib_i=\vec{a}\cdot\vec{b}$；$a_ia_i=|\vec{a}|^2$；$(AB)_{ij}=A_{ik}B_{kj}$。
- **克罗内克记号** $\delta_{ij}$：$i=j$ 时为 $1$，否则为 $0$。$\delta_{ii}=3$，$\delta_{ij}\delta_{ij}=3$，$\delta_{ij}a_j=a_i$。
- **列维-奇维塔记号** $\varepsilon_{ijk}$：$123$、$231$、$312$ 为 $1$；$132$、$213$、$321$ 为 $-1$；有重复时为 $0$。轮换不变，交换两个变号。
- **向量积** $(\vec{a}\times\vec{b})_i=\varepsilon_{ijk}a_jb_k$。例：$\vec{a}=(1,2,0)$，$\vec{b}=(3,1,4)$：$\varepsilon_{3jk}a_jb_k=a_1b_2-a_2b_1=1-6=-5$。
- **算子**：散度 $\partial_iF_i$；旋度 $\varepsilon_{ijk}\partial_jF_k$；拉普拉斯 $\partial_i\partial_if$。
- **最常用的恒等式** $\varepsilon_{ijk}\varepsilon_{ilm}=\delta_{jl}\delta_{km}-\delta_{jm}\delta_{kl}$。由它得 $\varepsilon_{ijk}\varepsilon_{ijk}=6$。

## 易错

- $\delta_{ii}$ 写成 $1$：要求和，是 $3$。
- 向量积的第二个分量为 $a_3b_1-a_1b_3$，不是相反数。

# curvilinear_operators | 极坐标与球坐标中的算子

## 要点

- **只与 $r$ 有关时**，设 $m$ 为维数减 $1$（平面 $m=1$，空间 $m=2$）：
  - 径向场 $F(r)\hat{r}$ 的散度为 $\dfrac{1}{r^m}(r^mF)'$；
  - $\nabla^2f=\dfrac{1}{r^m}(r^mf')'$。
- **幂函数**：
  - $r^n\hat{r}$ 的散度：平面 $(n+1)r^{n-1}$，空间 $(n+2)r^{n-1}$；
  - $\nabla^2(r^n)$：平面 $n^2r^{n-2}$，空间 $n(n+1)r^{n-2}$。
  - 例：空间中 $\nabla^2(r^4)=20r^2$；平面上 $\nabla^2(r^3)=9r$；空间中 $5r\hat{r}$ 的散度为 $15$。
- 平面上 $\dfrac{\hat{r}}{r}$、空间中 $\dfrac{\hat{r}}{r^2}$，在原点以外散度为 $0$。
- **标度因子**：沿 $\theta$ 方向走的距离为 $r\,\mathrm{d}\theta$，所以极坐标中 $\nabla f=f_r\hat{r}+\dfrac{1}{r}f_\theta\hat{\theta}$，体积元要乘 $r$。
- $\hat{r}$ 不是常向量，方向随点改变。径向场 $f(r)\hat{r}$ 的旋度为零，是保守场。

## 易错

- 没有看是平面还是空间。
- 只写了 $F'$，漏了 $\dfrac{m}{r}F$ 一项。例：$\hat{r}$ 的散度不是 $0$，空间中为 $\dfrac{2}{r}$。

# conservation_laws | 守恒律与麦克斯韦方程组

## 要点

- **连续性方程** $\dfrac{\partial\rho}{\partial t}+\nabla\cdot(\rho\vec{v})=0$：质量守恒，密度的变化来自流入与流出。**不可压缩流体** $\nabla\cdot\vec{v}=0$。
- **热流** $\vec{q}=-k\nabla T$：从热到冷，与温度梯度的方向**相反**。
- **麦克斯韦方程组**：
  - 高斯定律 $\nabla\cdot\vec{E}=\dfrac{\rho}{\varepsilon_0}$，没有电荷的地方才为 $0$；
  - $\nabla\cdot\vec{B}=0$，没有磁单极，穿过闭曲面的磁通量为 $0$；
  - 法拉第定律 $\nabla\times\vec{E}=-\dfrac{\partial\vec{B}}{\partial t}$，变化的磁场产生电场；
  - 安培定律 $\nabla\times\vec{B}=\mu_0\vec{J}+\mu_0\varepsilon_0\dfrac{\partial\vec{E}}{\partial t}$。
- **微分形式到积分形式**：含**散度**的用散度定理，含**旋度**的用斯托克斯公式。
- **静电场** $\nabla\times\vec{E}=\vec{0}$，是保守场。
- 真空中，对旋度方程再求旋度，得 $\vec{E}$ 与 $\vec{B}$ 的每个分量满足波动方程。

## 易错

- 热流与梯度同向：差一个负号。
- 高斯定律用了斯托克斯公式。
