# functions_of_two | 二元函数与等高线

## 要点

- **求值**：分别代入 $x$ 与 $y$。例：$f=x^2-3xy+y$，$f(-1,2)=1+6+2=9$。
- **等高线** $f(x,y)=c$：函数值相同的点。看 $x^2$ 与 $y^2$ 的系数：
  - 相同，同号：圆；不同，同号：椭圆；
  - 异号，或 $xy=c$（$c\ne0$）：双曲线；
  - 只有一个平方，另一个是一次：抛物线；都是一次：直线。
- 等高线越密，坡度越大。不同高度的等高线不相交，因为一点只有一个函数值。
- **定义域**：根号内 $\ge0$，对数内 $>0$，分母 $\ne0$。例：$\sqrt{4-x^2-y^2}$：半径为 $2$ 的圆及其内部；$\ln(xy)$：第一与第三象限；$\dfrac{1}{x-y}$：去掉直线 $y=x$。
- **图象**：$z=\sqrt{x^2+y^2}$ 是圆锥；$z=x^2+y^2$ 是旋转抛物面；$z=\sqrt{1-x^2-y^2}$ 是上半球面；式子中没有 $y$ 时，是柱面，如 $z=x^2$。

## 易错

- 代入负数时不加括号：$-3\cdot(-1)\cdot2=6$。
- $z=x^2+y^2$ 与 $z=\sqrt{x^2+y^2}$ 的图象弄混。

# quadric_surfaces | 二次曲面

## 要点

- **三个平方都有**，右边为 $1$，数负号：
  - 没有负号：**椭球面**；
  - 一个负号：**单叶双曲面**（连成一片）；
  - 两个负号：**双叶双曲面**（分成两片）。
- 右边为 $0$，平方有不同的符号：**锥面**，如 $z^2=x^2+y^2$。
- **一个变量是一次**，另外两个是平方：
  - 两个平方同号：**椭圆抛物面**，如 $z=x^2+y^2$；
  - 两个平方异号：**双曲抛物面**（马鞍面），如 $z=x^2-y^2$。
- 先移项，使常数在右边并为正，再数负号。例：$x^2+y^2-z^2=-1$ 变为 $z^2-x^2-y^2=1$，两个负号，双叶双曲面。
- 与字母无关：$x=y^2+z^2$ 也是椭圆抛物面，只是开口沿 $x$ 轴。

## 易错

- 右边为负时，直接数了负号。
- $z^2=x^2+y^2$ 与 $z=x^2+y^2$ 弄混：前者是锥面，后者是抛物面。

# vector_functions | 空间曲线、速度与加速度

## 要点

- **速度** $\vec{v}=\vec{r}\,'(t)$，**加速度** $\vec{a}=\vec{r}\,''(t)$，各分量分别求导。例：$\vec{r}=(2t,t^2,t^3)$，$t=2$：$\vec{v}=(2,2t,3t^2)=(2,4,12)$，$\vec{a}=(0,2,6t)=(0,2,12)$。
- **速率** $|\vec{v}|$；**长度** $\displaystyle\int|\vec{v}|\,\mathrm{d}t$。
- **螺旋线** $(a\cos t,a\sin t,bt)$：速率为常数 $\sqrt{a^2+b^2}$，长度为它乘以 $t$ 的长度。例：$a=3$，$b=4$，$0\le t\le2\pi$：$10\pi$。
- **加速度为常向量**：$\vec{r}=\vec{r}_0+\vec{v}_0t+\dfrac{1}{2}\vec{a}t^2$。例：$\vec{a}=(0,-4)$，$\vec{v}_0=(1,6)$，$\vec{r}_0=(0,0)$，$t=2$：$(2,12-8)=(2,4)$。

## 易错

- 求加速度只求了一次导。
- 忘了 $\dfrac{1}{2}$。
- 螺旋线的长度忘了乘 $t$ 的长度。

# curvature | 曲率与活动标架

## 要点

- **曲率** $\kappa$ 是切线方向对弧长的变化率。与参数的选择无关。
  - 圆：$\kappa=\dfrac{1}{R}$，圆越大，曲率越小。直线：$0$。
  - $y=f(x)$：$\kappa=\dfrac{|y''|}{(1+y'^2)^{\frac{3}{2}}}$。例：$y'=2$，$y''=-5$：$\dfrac{5}{5\sqrt{5}}=\dfrac{\sqrt{5}}{5}$。
- **螺旋线** $(a\cos t,a\sin t,bt)$：曲率 $\kappa=\dfrac{a}{a^2+b^2}$，挠率 $\tau=\dfrac{b}{a^2+b^2}$。例：$a=2$，$b=1$：$\dfrac{2}{5}$ 与 $\dfrac{1}{5}$。
- **加速度分成两部分**：切向是速率的变化率，法向为 $a_n=\kappa v^2=\dfrac{v^2}{R}$。例：速率 $6$，$R=4$：$9$。
- **匀速率**运动时，加速度与速度垂直，但不一定为 $0$。
- **标架**：单位切向量 $\vec{T}$、主法向量 $\vec{N}$、$\vec{B}=\vec{T}\times\vec{N}$，两两垂直。平面曲线的挠率为 $0$，因为 $\vec{B}$ 不变。

## 易错

- 分母的指数是 $\dfrac{3}{2}$，不是 $\dfrac{1}{2}$。
- $y''$ 为负时忘了绝对值。
- 螺旋线的曲率与挠率弄反：曲率的分子是**半径** $a$。

# limits_two_variables | 二元函数的极限

## 要点

- **极限存在**，要求沿**每条**路径都趋于同一个值。
- **证明不存在**：找两条路径，极限不同。
  - 沿 $y=mx$ 代入，约去 $x^2$。结果与 $m$ 有关 → 不存在。例：$\dfrac{xy}{x^2+y^2}\to\dfrac{m}{1+m^2}$。
  - 直线都相同时，再试 $y=x^2$。例：$\dfrac{x^2y}{x^4+y^2}$ 沿直线为 $0$，沿 $y=x^2$ 为 $\dfrac{1}{2}$。
- **证明存在**：用极坐标或夹逼。**比较次数**：分子、分母都是齐次式，分母只在原点为 $0$ 时，分子的次数**更高** → 极限为 $0$。例：$\dfrac{x^2y}{x^2+y^2}$，$3>2$，绝对值不大于 $|y|$，极限为 $0$。次数相同时，结果是 $\theta$ 的函数，不是常数就不存在。
- 只含 $x^2+y^2$ 时，设 $t=x^2+y^2$，变为一元的极限。
- **沿直线求值**：例：$\dfrac{3x^2+xy-y^2}{x^2+y^2}$ 沿 $y=2x$：$\dfrac{3+2-4}{1+4}=\dfrac{1}{5}$。

## 易错

- 沿所有直线相同，就说极限存在。
- 沿 $y=mx$ 时，$y^2$ 写成 $mx^2$：是 $m^2x^2$。

# partial_derivatives | 偏导数

## 要点

- **求 $f_x$ 时，把 $y$ 看作常数**；求 $f_y$ 时，把 $x$ 看作常数。例：$f=3x^2y-5x$：$f_x=6xy-5$，$f_y=3x^2$。
- **复合函数**：外层照常求导，再乘里层对这个变量的偏导数。
  - $f=e^{2xy}$：$f_x=2ye^{2xy}$，$f_y=2xe^{2xy}$。
  - $f=\sin(x+4y)$：$f_y=4\cos(x+4y)$。
  - $f=\ln(x^2+5y^2)$：$f_y=\dfrac{10y}{x^2+5y^2}$。
- **二阶**：$f_{xx}$ 是对 $x$ 求两次，$f_{xy}$ 是先对 $x$ 再对 $y$。二阶偏导数连续时，$f_{xy}=f_{yx}$。例：$f=x^3y^2$：$f_{xx}=6xy^2$，$f_{xy}=6x^2y$，$f_{yy}=2x^3$。

## 易错

- 单独的 $x$ 项对 $y$ 求导为 $0$，不要留下来。
- 乘在一起的“常数”不能去掉：$3x^2y$ 对 $y$ 求导是 $3x^2$，不是 $0$。
- 里层求导时，乘错了变量：对 $x$ 求 $e^{2xy}$，乘的是 $2y$。

# tangent_plane | 切平面与全微分

## 要点

- **切平面** $z=f(a,b)+f_x(a,b)(x-a)+f_y(a,b)(y-b)$。
- 例：$z=x^2+2y^2$，点 $(1,1)$：$f=3$，$f_x=2$，$f_y=4$。$z=3+2(x-1)+4(y-1)=2x+4y-3$。
- **全微分** $\mathrm{d}f=f_x\,\mathrm{d}x+f_y\,\mathrm{d}y$，用来估计附近的值。例：$f(2,1)=5$，$f_x=3$，$f_y=-1$：$f(2.1,0.8)\approx5+3\cdot0.1-1\cdot(-0.2)=5.5$。
- **曲面 $F(x,y,z)=c$ 的法向量**为 $\nabla F=(F_x,F_y,F_z)$，在这一点取值。例：$F=x^2+3y^2+z^2$，点 $(2,-1,1)$：$(4,-6,2)$。

## 易错

- 偏导数没有代入点的坐标，留下了 $x$、$y$：切平面必须是一次方程。
- $a$、$b$ 为负时，$x-a$ 的符号错。
- $\mathrm{d}y$ 为负时忘了符号。

# differentiability | 可微与偏导数的关系

## 要点

- **可微**：函数有好的线性近似，误差比距离**更快**趋于 $0$，也就是有切平面。
- **强弱的次序**：
  偏导数连续 → 可微 → 连续，而且每个方向的方向导数都存在 → 偏导数存在。
  每个箭头**反过来都不成立**。
- **反例**（在原点取 $0$）：
  - $\dfrac{xy}{x^2+y^2}$：两个偏导数都为 $0$，但不连续，所以不可微。
  - $\dfrac{x^2y}{x^4+y^2}$：每个方向的方向导数都存在，但不连续。
  - $\sqrt{x^2+y^2}$：连续，但原点是锥的顶点，不可微。
- 可微时，方向导数为 $\nabla f\cdot\vec{u}$。
- $f_{xy}$ 与 $f_{yx}$ **连续**时，两者相等（克莱罗定理）。

## 易错

- 像一元函数那样，由偏导数存在推出连续：偏导数只看两个方向。
- 由可微推出偏导数连续：这只是充分条件。

# chain_rule_several | 多元函数的链式法则

## 要点

- **沿曲线** $x(t)$、$y(t)$：$\dfrac{\mathrm{d}z}{\mathrm{d}t}=f_x\dfrac{\mathrm{d}x}{\mathrm{d}t}+f_y\dfrac{\mathrm{d}y}{\mathrm{d}t}$。每条路一项，再相加。例：$f_x=2$，$f_y=-1$，$x'=3$，$y'=4$：$6-4=2$。
- **给出具体的函数时**，先代入往往更快。例：$z=x^2y$，$x=t^2$，$y=t^3$：$z=t^7$，导数为 $7t^6$。
- **极坐标** $x=\rho\cos\theta$，$y=\rho\sin\theta$：
  - $f_\rho=f_x\cos\theta+f_y\sin\theta=\dfrac{xf_x+yf_y}{\rho}$；
  - $f_\theta=-yf_x+xf_y$。
  - 例：点 $(4,3)$，$\rho=5$，$f_x=5$，$f_y=10$：$f_\rho=\dfrac{20+30}{5}=10$，$f_\theta=-15+40=25$。

## 易错

- 只写了一项，漏了另一条路。
- $f_\rho$ 忘了除以 $\rho$，或 $f_\theta$ 也除以了 $\rho$。

# gradient | 梯度与方向导数

## 要点

- **梯度** $\nabla f=(f_x,f_y)$。例：$f=x^2-xy+3y$，点 $(1,2)$：$(2x-y,-x+3)=(0,2)$。
- **方向导数** $D_{\vec{u}}f=\nabla f\cdot\dfrac{\vec{u}}{|\vec{u}|}$，**先化为单位向量**。例：$\nabla f=(2,-1)$，方向 $(4,3)$：$\dfrac{8-3}{5}=1$。
- **最大的方向导数为 $|\nabla f|$**，沿梯度的方向。例：$\nabla f=(3,-4)$：$5$。
- **意义**：
  - $\nabla f$ 指向增加最快的方向，$-\nabla f$ 指向减少最快的方向；
  - 梯度**垂直**于等高线（不是相切），沿等高线的方向导数为 $0$；
  - $\nabla f=\vec{0}$ 的点不一定是极值点，也可以是鞍点。
- $\nabla(fg)=f\nabla g+g\nabla f$。

## 易错

- 方向导数没有除以 $|\vec{u}|$。
- 最大的变化率写成了梯度向量：它是**长度**，一个数。

# constrained_partials | 有约束时的偏导数

## 要点

- $\left(\dfrac{\partial w}{\partial x}\right)_y$ 的下标是**固定的变量**。其余的变量随 $x$ 改变。
- **做法**：用约束消去既不固定、也不求导的变量，再求偏导数。例：$w=3x+2y+z$，$z=x-4y$：求 $\left(\dfrac{\partial w}{\partial x}\right)_y$，消去 $z$：$w=4x-2y$，得 $4$。
- **固定不同的变量，结果可以不同**。同一个例子，固定 $z$：$y=\dfrac{x-z}{4}$，$w=\dfrac{7}{2}x+\dfrac{1}{2}z$，得 $\dfrac{7}{2}$。
- **约束 $g(x,y)=0$**：$\dfrac{\mathrm{d}y}{\mathrm{d}x}=-\dfrac{g_x}{g_y}$，$\dfrac{\mathrm{d}f}{\mathrm{d}x}=f_x+f_y\dfrac{\mathrm{d}y}{\mathrm{d}x}$。例：$f_x=1$，$f_y=6$，$g_x=2$，$g_y=-3$：$\dfrac{\mathrm{d}y}{\mathrm{d}x}=\dfrac{2}{3}$，$1+4=5$。
- **关系**：$\left(\dfrac{\partial x}{\partial y}\right)_z\left(\dfrac{\partial y}{\partial x}\right)_z=1$，但 $\left(\dfrac{\partial x}{\partial y}\right)_z\left(\dfrac{\partial y}{\partial z}\right)_x\left(\dfrac{\partial z}{\partial x}\right)_y=-1$。
- 三个变量有一个约束时，只有两个自由变量。

## 易错

- 直接对 $w$ 的式子求 $x$ 的系数，忘了 $z$ 也随 $x$ 改变。
- $-\dfrac{g_x}{g_y}$ 的负号丢了。

# jacobian | 雅可比矩阵与行列式

## 要点

- **雅可比矩阵** $\begin{pmatrix}u_x&u_y\\v_x&v_y\end{pmatrix}$：第一行是 $u$，第二行是 $v$。例：$u=x^2+3y$，$v=xy$，点 $(2,1)$：$\begin{pmatrix}4&3\\1&2\end{pmatrix}$。
- **雅可比行列式** $\dfrac{\partial(u,v)}{\partial(x,y)}=u_xv_y-u_yv_x$。上例为 $8-3=5$。它的绝对值是面积的倍数。
- **极坐标**：$\dfrac{\partial(x,y)}{\partial(\rho,\theta)}=\rho$。
- **复合**：行列式**相乘**，$\dfrac{\partial(s,t)}{\partial(x,y)}=\dfrac{\partial(s,t)}{\partial(u,v)}\cdot\dfrac{\partial(u,v)}{\partial(x,y)}$。
- **逆映射**：行列式是**倒数**。例：$\dfrac{\partial(u,v)}{\partial(x,y)}=-4$，则 $\dfrac{\partial(x,y)}{\partial(u,v)}=-\dfrac{1}{4}$。

## 易错

- 行与列写反：同一个函数的偏导数在同一**行**。
- 求行列式前没有代入点的坐标，符号容易错。

# implicit_function | 隐函数定理与反函数定理

## 要点

- **$F(x,y,z)=c$ 确定 $z$**：$\dfrac{\partial z}{\partial x}=-\dfrac{F_x}{F_z}$，$\dfrac{\partial z}{\partial y}=-\dfrac{F_y}{F_z}$。
- 例：$x^2+2y^2+z^2+xyz=5$，点 $(1,1,1)$：$F_x=2x+yz=3$，$F_z=2z+xy=3$，$\dfrac{\partial z}{\partial x}=-1$。
- **隐函数定理**：$F$ 的偏导数连续，在一点处 $F_y\ne0$，则 $F(x,y)=c$ 在这一点附近确定 $y$ 为 $x$ 的函数。例：$x^2+y^2=1$ 在 $(1,0)$ 处 $F_y=0$，切线竖直，不能确定 $y$，但 $F_x=2\ne0$，可以确定 $x$。
- **这是充分条件**：$F_y=0$ 时也可能有函数，如 $y^3=x$。
- **反函数定理**：雅可比行列式不为 $0$ 时，在**附近**有逆映射，它的雅可比矩阵是原来的逆矩阵。处处不为 $0$，也不保证在整个平面上一一对应，如 $(e^x\cos y,e^x\sin y)$。

## 易错

- 负号丢了，或分子、分母弄反。
- $xyz$ 一项求偏导数时漏掉。

# second_order_approximation | 二阶近似与黑塞矩阵

## 要点

- **黑塞矩阵** $H=\begin{pmatrix}f_{xx}&f_{xy}\\f_{xy}&f_{yy}\end{pmatrix}$，对称。例：$f=x^3+2x^2y-y^2$，点 $(1,1)$：$f_{xx}=6x+4y=10$，$f_{xy}=4x=4$，$f_{yy}=-2$，$H=\begin{pmatrix}10&4\\4&-2\end{pmatrix}$。
- **二阶泰勒多项式**：$f(a,b)+f_xh+f_yk+\dfrac{1}{2}(f_{xx}h^2+2f_{xy}hk+f_{yy}k^2)$，$h=x-a$，$k=y-b$。
- **里层是一次式 $u=ax+by$ 时，用一元的展开式**：
  - $e^u\approx1+u+\dfrac{u^2}{2}$
  - $\cos u\approx1-\dfrac{u^2}{2}$，$\sin u\approx u$
  - $\ln(1+u)\approx u-\dfrac{u^2}{2}$
  - 例：$e^{x-2y}\approx1+x-2y+\dfrac{(x-2y)^2}{2}$。

## 易错

- 二阶项忘了 $\dfrac{1}{2}$，或 $f_{xy}$ 一项忘了 $2$。
- $(x-2y)^2$ 展开时漏了 $-4xy$。

# extrema_two_variables | 二元函数的极值

## 要点

- **驻点**：解 $f_x=0$，$f_y=0$。例：$f=x^2+xy+y^2-3y$：$2x+y=0$，$x+2y=3$，得 $(-1,2)$。
- **判别** $D=f_{xx}f_{yy}-f_{xy}^2$：
  - $D>0$，$f_{xx}>0$：极小；
  - $D>0$，$f_{xx}<0$：极大；
  - $D<0$：**鞍点**；
  - $D=0$：不能判断。
- 上例：$f_{xx}=2$，$f_{yy}=2$，$f_{xy}=1$，$D=3>0$，极小。
- $f_{xx}$ 与 $f_{yy}$ 异号时，$D$ 一定为负，是鞍点。

## 易错

- $D$ 中 $f_{xy}$ 忘了平方：负数平方后也是正的。
- $f_{xx}$、$f_{yy}$ 都为正，就说是极小：还要看 $D$。例：$f_{xx}=1$，$f_{yy}=2$，$f_{xy}=3$，$D=-7$，是鞍点。
- $f_{xx}<0$ 说成极小：与一元函数一样，是极大。

# lagrange_multipliers | 拉格朗日乘数法

## 要点

- 在约束 $g=c$ 下求 $f$ 的极值：解 **$\nabla f=\lambda\nabla g$** 与 $g=c$，再比较各点的函数值。
- **圆 $x^2+y^2=r^2$ 上的 $ax+by$**：最大值 $r\sqrt{a^2+b^2}$，最小值是它的相反数。例：$r=2$，$3x-4y$：$10$。
- **$ax+by=c$，$x,y>0$，求 $xy$ 最大**：$ax=by=\dfrac{c}{2}$，最大值为 $\dfrac{c^2}{4ab}$。例：$2x+3y=12$：$x=3$，$y=2$，最大值为 $6$。
- **$x+y+z=c$，求 $xyz$ 最大**：三个相等，$\left(\dfrac{c}{3}\right)^3$。
- **平面 $\vec{n}\cdot\vec{r}=d$ 上离原点最近的点**：在法线上，$\dfrac{d}{|\vec{n}|^2}\vec{n}$。例：$x+2y-2z=18$：$\dfrac{18}{9}(1,2,-2)=(2,4,-4)$。
- **意义**：极值点处，$\nabla f$ 与 $\nabla g$ 平行，$f$ 的等高线与约束曲线相切。$\nabla f$ 本身不必为 $0$。
- $\lambda$ 是 $c$ 增加时最优值的变化率。$\lambda=0$ 表示约束不起作用。两个约束要两个乘数。

## 易错

- 求出点就停了：题目要的是最大值还是点的坐标。
- 忘了用约束方程。
- 解出的点不都是极大值点。

# double_integral | 矩形上的二重积分

## 要点

- **逐次积分**：先算里面的，把另一个变量看作常数，再算外面的。
- **矩形上，被积函数是 $x$ 的函数乘以 $y$ 的函数时**，等于两个积分之**积**。例：$\displaystyle\int_0^2\int_0^13x^2y\,\mathrm{d}y\,\mathrm{d}x=3\cdot\dfrac{8}{3}\cdot\dfrac{1}{2}=4$。
- **和**：逐项积分。
- **一次函数** $ax+by+c$ 在矩形上：等于**中心处的值乘以面积**。例：$0\le x\le2$，$0\le y\le4$，$3x-y+1$：中心 $(1,2)$，值为 $2$，面积为 $8$，积分为 $16$。

## 易错

- 里外的上下限弄混：里面的积分号对应里面的微分。
- 和不能写成两个积分之积。
- 常数项忘了乘以面积。

# general_regions | 一般区域与交换积分次序

## 要点

- **区域 $0\le y\le x\le a$**：$\displaystyle\int_0^a\int_0^xf\,\mathrm{d}y\,\mathrm{d}x$。外层的上下限是**常数**，里层可以含外层的变量。例：$a=2$，$f=y$：$\displaystyle\int_0^2\dfrac{x^2}{2}\,\mathrm{d}x=\dfrac{4}{3}$。
- **交换次序**：① 写出不等式，画出区域；② 换一个方向看。
  - $\displaystyle\int_0^a\int_x^a\,\mathrm{d}y\,\mathrm{d}x$：$0\le x\le y\le a$，所以 $y$ 从 $0$ 到 $a$，$x$ 从 $0$ 到 $y$。
  - $\displaystyle\int_0^1\int_{x^2}^1\,\mathrm{d}y\,\mathrm{d}x$：$y$ 从 $0$ 到 $1$，$x$ 从 $0$ 到 $\sqrt{y}$。
- **里层没有初等的原函数时，交换次序**。例：$\displaystyle\int_0^1\int_x^1e^{y^2}\,\mathrm{d}y\,\mathrm{d}x=\int_0^1\int_0^ye^{y^2}\,\mathrm{d}x\,\mathrm{d}y=\int_0^1ye^{y^2}\,\mathrm{d}y=\dfrac{e-1}{2}$。多出的因子 $y$ 正好使它能积分。

## 易错

- 直接交换上下限，没有看区域。
- 外层的上下限含有变量：一定错了。

# polar_double_integral | 极坐标的二重积分

## 要点

- **$x^2+y^2=\rho^2$，$\mathrm{d}A=\rho\,\mathrm{d}\rho\,\mathrm{d}\theta$**。区域是圆，或式子含 $x^2+y^2$ 时使用。
- **圆盘**，半径为 $R$：$\displaystyle\iint\rho^n\,\mathrm{d}A=2\pi\int_0^R\rho^{n+1}\,\mathrm{d}\rho=\dfrac{2\pi R^{n+2}}{n+2}$。例：$\displaystyle\iint\sqrt{x^2+y^2}\,\mathrm{d}A$，$R=3$：$\dfrac{2\pi\cdot27}{3}=18\pi$。
- **对称性**：$\displaystyle\iint x^2\,\mathrm{d}A=\iint y^2\,\mathrm{d}A=\dfrac{1}{2}\iint\rho^2\,\mathrm{d}A=\dfrac{\pi R^4}{4}$。
- **抛物面 $z=R^2-x^2-y^2$ 与 $xy$ 平面围成的体积**：$2\pi\displaystyle\int_0^R(R^2-\rho^2)\rho\,\mathrm{d}\rho=\dfrac{\pi R^4}{2}$。例：$z=1-x^2-y^2$：$\dfrac{\pi}{2}$。第一卦限中是四分之一。

## 易错

- 忘了因子 $\rho$。
- $z=16-x^2-y^2$ 的 $R=4$，不是 $16$。
- 第一卦限除以了 $8$：$z\ge0$ 已经满足，只有 $x$、$y$ 两个条件，除以 $4$。

# gaussian_integral | 高斯积分

## 要点

- **$\displaystyle\int_{-\infty}^{+\infty}e^{-ax^2}\,\mathrm{d}x=\sqrt{\dfrac{\pi}{a}}$**，$a>0$。从 $0$ 到 $+\infty$ 时取**一半**。例：$a=4$：$\dfrac{\sqrt{\pi}}{2}$。
- **$\displaystyle\int_{-\infty}^{+\infty}x^2e^{-ax^2}\,\mathrm{d}x=\dfrac{1}{2a}\sqrt{\dfrac{\pi}{a}}$**：上式对 $a$ 求导，再变号。例：$a=4$：$\dfrac{1}{8}\cdot\dfrac{\sqrt{\pi}}{2}=\dfrac{\sqrt{\pi}}{16}$。
- **$xe^{-ax^2}$** 是奇函数，在整个数轴上的积分为 $0$。
- **平面上** $e^{-ax^2-by^2}$：两个高斯积分之积，$\dfrac{\pi}{\sqrt{ab}}$。例：$a=4$，$b=9$：$\dfrac{\pi}{6}$。
- **为什么**：设 $I=\displaystyle\int e^{-x^2}\,\mathrm{d}x$，则 $I^2=\displaystyle\iint e^{-(x^2+y^2)}\,\mathrm{d}A=2\pi\int_0^{+\infty}e^{-\rho^2}\rho\,\mathrm{d}\rho=\pi$。

## 易错

- $\sqrt{\dfrac{\pi}{a}}$ 写成 $\dfrac{\pi}{a}$ 或 $\dfrac{\sqrt{\pi}}{a}$。
- 没有看下限是 $0$ 还是 $-\infty$。

# triple_integral | 三重积分

## 要点

- **长方体上**，被积函数是 $x$、$y$、$z$ 各自的函数之积时，等于三个积分之**积**。例：$\displaystyle\int_0^1\int_0^2\int_0^3xyz\,\mathrm{d}z\,\mathrm{d}y\,\mathrm{d}x=\dfrac{1}{2}\cdot2\cdot\dfrac{9}{2}=\dfrac{9}{2}$。
- **四面体** $x,y,z\ge0$，$\dfrac{x}{a}+\dfrac{y}{b}+\dfrac{z}{c}\le1$：体积为 **$\dfrac{abc}{6}$**。例：$a=2$，$b=3$，$c=5$：$5$。
- **$\displaystyle\iiint z\,\mathrm{d}V$** $=$ 体积 $\times$ 形心的高。四面体的形心高为 $\dfrac{c}{4}$，所以结果为 $\dfrac{abc^2}{24}$。上例：$5\cdot\dfrac{5}{4}=\dfrac{25}{4}$。
- 直接积分时，$z$ 从 $0$ 到 $c\left(1-\dfrac{x}{a}-\dfrac{y}{b}\right)$，再对底面的三角形积分。

## 易错

- 式子中的 $y$ 没有分母时，$b=1$，不是 $0$。
- 各个上下限要对应里外的微分：最里面的是 $\mathrm{d}z$。
- 体积写成 $\dfrac{abc}{3}$ 或 $\dfrac{abc}{2}$。

# cylindrical_spherical | 柱坐标与球坐标

## 要点

- **柱坐标** $x=\rho\cos\theta$，$y=\rho\sin\theta$，$\mathrm{d}V=\rho\,\mathrm{d}\rho\,\mathrm{d}\theta\,\mathrm{d}z$。例：$x^2+y^2\le R^2$，$0\le z\le h$，$\displaystyle\iiint(x^2+y^2)\,\mathrm{d}V=\dfrac{\pi R^4h}{2}$；$R=2$，$h=1$：$8\pi$。
- **球坐标**，$\varphi$ 是与 $z$ 轴的夹角：
  $x=r\sin\varphi\cos\theta$，$y=r\sin\varphi\sin\theta$，$z=r\cos\varphi$，$\mathrm{d}V=r^2\sin\varphi\,\mathrm{d}r\,\mathrm{d}\varphi\,\mathrm{d}\theta$。
  - 例：$r=6$，$\varphi=\dfrac{\pi}{6}$，$\theta=\dfrac{\pi}{2}$：$\sin\varphi=\dfrac{1}{2}$，点为 $(0,3,3\sqrt{3})$。
  - $\varphi=0$：在 $z$ 轴上；$\varphi=\dfrac{\pi}{2}$：在 $xy$ 平面上。
- **只与 $r$ 有关的函数在球上积分**：角度部分为 $4\pi$，$\displaystyle\iiint f(r)\,\mathrm{d}V=4\pi\int_0^Rf(r)r^2\,\mathrm{d}r$。例：$f=r^2$，$R=1$：$\dfrac{4\pi}{5}$。

## 易错

- 忘了 $r^2\sin\varphi$ 或 $\rho$。
- $(x^2+y^2+z^2)^{\frac{3}{2}}=r^3$，不是 $r^{\frac{3}{2}}$。
- $\varphi$ 与 $\theta$ 弄混。

# change_of_variables | 重积分的变量替换

## 要点

- **$\mathrm{d}x\,\mathrm{d}y=\left|\dfrac{\partial(x,y)}{\partial(u,v)}\right|\mathrm{d}u\,\mathrm{d}v$**。
- **线性变换** $x=au+bv$，$y=cu+dv$：面积乘以 $|ad-bc|$。例：$x=2u+v$，$y=u-v$，面积为 $4$ 的区域：$|-2-1|\cdot4=12$。
- **椭圆** $\dfrac{x^2}{a^2}+\dfrac{y^2}{b^2}\le1$：设 $x=au$，$y=bv$，变为单位圆，$\mathrm{d}A=ab\,\mathrm{d}u\,\mathrm{d}v$。
  - 面积为 $\pi ab$；$\displaystyle\iint x^2\,\mathrm{d}A=\dfrac{\pi a^3b}{4}$。例：$a=2$，$b=3$：$6\pi$ 与 $6\pi$。
- **平行四边形**：设 $u=x-y$，$v=x+y$，区域变为矩形。$\dfrac{\partial(u,v)}{\partial(x,y)}=2$，取**倒数**，$\mathrm{d}A=\dfrac{1}{2}\,\mathrm{d}u\,\mathrm{d}v$。例：$0\le u\le1$，$0\le v\le2$，$\displaystyle\iint uv\,\mathrm{d}A=\dfrac{1}{2}\cdot\dfrac{1}{2}\cdot2=\dfrac{1}{2}$。

## 易错

- 用 $u$、$v$ 表示 $x$、$y$ 与反过来时，行列式互为倒数，不要用错。
- 椭圆的 $a$ 是分母的平方根：$\dfrac{x^2}{36}$ 中 $a=6$。
- 忘了取绝对值。

# mass_moments | 质量、形心与转动惯量

## 要点

- **质量** $m=\displaystyle\iint\rho\,\mathrm{d}A$。密度为一次函数，在矩形上时，等于中心处的密度乘以面积。例：$0\le x\le2$，$0\le y\le2$，$\rho=x+4y$：中心 $(1,1)$，$5\cdot4=20$。
- **形心到平的一边的距离**：
  - 半圆板：$\dfrac{4R}{3\pi}$，因为 $\dfrac{1}{\frac{1}{2}\pi R^2}\displaystyle\iint y\,\mathrm{d}A=\dfrac{\frac{2}{3}R^3}{\frac{1}{2}\pi R^2}$。
  - 半球体：$\dfrac{3R}{8}$。
  - 例：$R=3$：$\dfrac{4}{\pi}$ 与 $\dfrac{9}{8}$。
- **转动惯量** $I=\displaystyle\int r^2\,\mathrm{d}m$，$r$ 是到**转动轴**的距离：
  - 圆盘，绕中心轴：$\dfrac{1}{2}MR^2$；绕直径：$\dfrac{1}{4}MR^2$；
  - 实心球，绕直径：$\dfrac{2}{5}MR^2$。
  - 例：$M=4$，$R=3$ 的圆盘：$18$ 与 $9$。

## 易错

- 圆盘的两种轴弄混：绕中心轴的是绕直径的两倍。
- 半圆板有 $\pi$，半球体没有。
- $R$ 忘了平方。

# parameter_integrals | 积分号下求导

## 要点

- **上下限为常数时**：$\dfrac{\mathrm{d}}{\mathrm{d}t}\displaystyle\int_a^bf(x,t)\,\mathrm{d}x=\int_a^b\dfrac{\partial f}{\partial t}\,\mathrm{d}x$，对 $t$ 求导，$x$ 看作常数。
- **由已知的积分求新的**：$\displaystyle\int_0^{+\infty}e^{-tx}\,\mathrm{d}x=\dfrac{1}{t}$，两边对 $t$ 求导，左边多出 $-x$：
  $\displaystyle\int_0^{+\infty}xe^{-tx}\,\mathrm{d}x=\dfrac{1}{t^2}$，一般地 $\displaystyle\int_0^{+\infty}x^ne^{-tx}\,\mathrm{d}x=\dfrac{n!}{t^{n+1}}$。
- **消去分母中的 $\ln x$**：$\dfrac{\partial}{\partial t}x^t=x^t\ln x$。例：$F(t)=\displaystyle\int_0^1\dfrac{x^t-1}{\ln x}\,\mathrm{d}x$，$F'(t)=\displaystyle\int_0^1x^t\,\mathrm{d}x=\dfrac{1}{t+1}$。分子中减去的部分不含 $t$，导数为 $0$。
- **上限也含 $t$**（莱布尼茨公式）：$\dfrac{\mathrm{d}}{\mathrm{d}t}\displaystyle\int_0^tf(x,t)\,\mathrm{d}x=f(t,t)+\int_0^tf_t\,\mathrm{d}x$。例：$f=2x+t^2$：$f(t,t)=2t+t^2$，$\displaystyle\int_0^t2t\,\mathrm{d}x=2t^2$，和为 $2t+3t^2$。验算：先积分得 $t^2+t^3$，求导相同。

## 易错

- 上限含 $t$ 时，只写了一项。
- 对 $x$ 求导了：变量是 $t$。
- 求导 $n$ 次的符号 $(-1)^n$ 两边都有，要消去。
