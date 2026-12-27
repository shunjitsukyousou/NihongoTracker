# Draft: the skills of Math

This is the first map for [stem-skills-plan.md](stem-skills-plan.md). It is a draft for the owner to correct.

The owner chose the scope on 2026-12-27: nine courses at the level of a top university, with everything that they need from school. The map has 388 skills and 754 links.

| Course | Fields | Skills | Skills needed from other fields |
| --- | --- | --- | --- |
| Calculus I & II | Calculus, Infinite series | 54 | 76 |
| Linear Algebra | Linear algebra | 34 | 116 |
| Multivariable Calculus | Multivariable calculus | 25 | 108 |
| Differential Equations | Differential equations | 29 | 148 |
| Probability & Statistics | Probability and statistics | 43 | 148 |
| Vector Calculus | Vector calculus | 15 | 90 |
| Complex Numbers | Complex numbers | 12 | 49 |
| Fourier & Laplace Transforms | Fourier and Laplace transforms | 24 | 137 |
| Numerical Methods | Numerical methods | 28 | 194 |

The other fields have the school mathematics below these courses.

## Sources

The topics of six courses were compared with public outlines of MIT OpenCourseWare: 18.01 (single variable calculus), 18.02 (multivariable and vector calculus), 18.03 (differential equations), 18.05 and 18.440 (probability and statistics), 18.06 (linear algebra), and 18.330 (numerical analysis). The Fourier and Laplace part was compared with its parts in 18.03 and 18.330. The needs, the school fields, and "Complex numbers" come from general knowledge.

Left out on purpose:

- Subjects of their own: complex analysis with contour integrals, real analysis, abstract algebra, and topology.
- Single lectures of those courses: linear programming (18.06), and entropy, martingales, and Black-Scholes (18.440).

## How to read it

- Each heading is a field. These 10 fields are new in the app: Sets and logic, Vectors, Complex numbers, Infinite series, Linear algebra, Multivariable calculus, Vector calculus, Differential equations, Fourier and Laplace transforms, and Numerical methods.
- "Needs" has only the direct needs. `chain-rule` needs `derivative-rules`, so it does not name `limits` again.
- A need can be in another field. A dash means that the skill needs nothing on this map.
- The key never changes after the first release, because the ID of the skill comes from it. The name can change.

How to correct it: change a name, take a row out, split a row that is too broad, or change the needs. Keys can still change now.

### Algebra

| Key | Skill | Needs |
| --- | --- | --- |
| `arithmetic` | Whole numbers and order of operations | - |
| `fractions` | Fractions, decimals, and ratios | `arithmetic` |
| `percentages` | Percentages | `fractions` |
| `proportion` | Direct and inverse proportion | `fractions` |
| `powers` | Integer powers | `fractions` |
| `scientific-notation` | Scientific notation | `powers` |
| `roots` | Roots and rational exponents | `powers` |
| `expressions` | Algebraic expressions | `fractions` |
| `expanding` | Expanding and special products | `expressions`, `powers` |
| `factoring` | Factoring | `expanding` |
| `algebraic-fractions` | Algebraic fractions | `factoring` |
| `linear-equations` | Linear equations | `expressions` |
| `linear-systems` | Systems of linear equations | `linear-equations` |
| `formulas` | Rearranging formulas | `linear-equations` |
| `word-problems` | Word problems with equations | `linear-systems`, `percentages`, `proportion` |
| `linear-inequalities` | Linear inequalities | `linear-equations`, `sets` |
| `absolute-value` | Absolute value equations and inequalities | `linear-inequalities` |
| `completing-square` | Completing the square | `factoring` |
| `quadratic-equations` | Quadratic equations | `completing-square`, `linear-equations`, `roots` |
| `vieta` | Sums and products of roots (Vieta) | `quadratic-equations` |
| `quadratic-inequalities` | Quadratic inequalities | `quadratic-equations`, `linear-inequalities` |
| `polynomial-division` | Polynomial division and the remainder theorem | `factoring` |
| `polynomial-equations` | Polynomial equations of higher degree | `polynomial-division`, `quadratic-equations` |
| `rational-equations` | Equations with algebraic fractions | `algebraic-fractions`, `quadratic-equations` |
| `rational-inequalities` | Inequalities with algebraic fractions | `algebraic-fractions`, `quadratic-inequalities` |
| `radical-equations` | Equations with roots | `quadratic-equations` |
| `mean-inequalities` | Arithmetic and geometric mean inequality | `expanding`, `roots`, `linear-inequalities` |
| `partial-fraction-decomposition` | Splitting into partial fractions | `algebraic-fractions`, `polynomial-division`, `linear-systems` |

### Sets and logic

| Key | Skill | Needs |
| --- | --- | --- |
| `sets` | Sets and intervals | `arithmetic` |
| `statements` | Statements, and, or, not | - |
| `necessary-sufficient` | Necessary and sufficient conditions | `statements` |
| `quantifiers` | "For all" and "there exists" | `statements`, `sets` |
| `proofs` | Direct proof and proof by contradiction | `necessary-sufficient`, `quantifiers`, `expressions` |
| `induction` | Mathematical induction | `proofs`, `summation` |

### Functions

| Key | Skill | Needs |
| --- | --- | --- |
| `coordinate-plane` | Points in the coordinate plane | `fractions` |
| `function-concept` | Functions, domain, and range | `coordinate-plane`, `expressions`, `sets` |
| `linear-functions` | Linear functions and slope | `function-concept`, `linear-equations` |
| `piecewise-functions` | Piecewise functions | `linear-functions` |
| `quadratic-functions` | Quadratic functions and their graphs | `linear-functions`, `quadratic-equations` |
| `quadratic-extremes` | Largest and smallest values of quadratics | `quadratic-functions`, `linear-inequalities` |
| `transformations` | Shifts, stretches, and reflections of graphs | `quadratic-functions` |
| `monotonicity` | Increasing and decreasing functions | `function-concept`, `linear-inequalities` |
| `parity` | Even and odd functions | `function-concept` |
| `composition` | Composition of functions | `function-concept` |
| `inverse-functions` | Inverse functions | `composition`, `formulas` |
| `power-functions` | Power functions | `roots`, `parity`, `monotonicity` |
| `exponential-functions` | Exponential functions | `roots`, `monotonicity` |
| `logarithms` | Logarithms and their laws | `roots`, `expressions` |
| `logarithmic-functions` | Logarithmic functions | `logarithms`, `exponential-functions`, `inverse-functions` |
| `exp-log-equations` | Exponential and logarithmic equations | `logarithmic-functions`, `quadratic-equations` |
| `exponential-models` | Growth and decay | `exponential-functions`, `logarithms`, `percentages` |
| `polynomial-functions` | Graphs of polynomials | `polynomial-equations`, `monotonicity` |
| `rational-functions` | Rational functions and asymptotes | `algebraic-fractions`, `transformations` |
| `function-zeros` | Zeros and intersections of graphs | `quadratic-functions`, `monotonicity` |
| `hyperbolic-functions` | Hyperbolic functions and their inverses | `logarithmic-functions`, `parity`, `quadratic-equations` |

### Geometry

| Key | Skill | Needs |
| --- | --- | --- |
| `angles` | Angles and parallel lines | `arithmetic` |
| `triangles` | Triangles and their special lines | `angles` |
| `congruence` | Congruent triangles | `triangles` |
| `similarity` | Similar triangles | `congruence`, `proportion` |
| `pythagoras` | Pythagorean theorem | `triangles`, `roots` |
| `quadrilaterals` | Quadrilaterals and polygons | `congruence` |
| `circles` | Circles, chords, tangents, and angles | `congruence` |
| `area` | Perimeter and area | `quadrilaterals`, `circles`, `pythagoras` |
| `solids` | Surface and volume of solids | `area` |
| `space-geometry` | Lines and planes in space | `quadrilaterals`, `pythagoras` |
| `distance-midpoint` | Distance and midpoint | `coordinate-plane`, `pythagoras` |
| `line-equations` | Equations of a line | `linear-functions` |
| `line-relations` | Parallel and perpendicular lines, distance to a line | `line-equations`, `distance-midpoint`, `linear-systems` |
| `circle-equations` | Equation of a circle | `distance-midpoint`, `completing-square`, `circles` |
| `line-circle` | Lines and circles together | `circle-equations`, `line-relations`, `quadratic-equations` |
| `ellipse` | Ellipse | `circle-equations` |
| `hyperbola` | Hyperbola | `ellipse` |
| `parabola` | Parabola with focus and directrix | `distance-midpoint`, `quadratic-functions` |
| `line-conic` | Lines and conics together | `hyperbola`, `parabola`, `line-circle`, `vieta` |
| `parametric-equations` | Parametric equations | `line-equations`, `trig-identities` |

### Trigonometry

| Key | Skill | Needs |
| --- | --- | --- |
| `right-triangle-trig` | Sine, cosine, and tangent in a right triangle | `similarity`, `pythagoras` |
| `radians` | Radians, arcs, and sectors | `circles`, `proportion` |
| `trig-any-angle` | Unit circle and any angle | `right-triangle-trig`, `radians`, `coordinate-plane` |
| `trig-identities` | Basic identities | `trig-any-angle`, `algebraic-fractions` |
| `trig-graphs` | Graphs of sine, cosine, and tangent | `trig-any-angle`, `transformations`, `parity` |
| `trig-equations` | Trigonometric equations | `trig-graphs`, `trig-identities` |
| `angle-sums` | Sum and difference formulas | `trig-identities` |
| `double-angles` | Double and half angles | `angle-sums` |
| `sine-cosine-sum` | Sums of sine and cosine as one wave | `angle-sums`, `trig-graphs` |
| `inverse-trig` | Inverse trigonometric functions | `trig-graphs`, `inverse-functions` |
| `law-of-sines` | Law of sines | `trig-any-angle` |
| `law-of-cosines` | Law of cosines | `trig-any-angle` |
| `solving-triangles` | Solving triangles and their area | `law-of-sines`, `law-of-cosines`, `area` |
| `polar-coordinates` | Polar coordinates and curves | `trig-graphs` |

### Vectors

| Key | Skill | Needs |
| --- | --- | --- |
| `vectors` | Vectors in the plane | `distance-midpoint` |
| `dot-product` | Dot product and angles | `vectors`, `trig-any-angle` |
| `space-vectors` | Vectors in space | `dot-product`, `space-geometry` |
| `cross-product` | Cross product | `space-vectors` |
| `triple-product` | Triple product and volume | `cross-product`, `solids` |
| `plane-equations` | Lines and planes with vectors | `cross-product`, `line-equations`, `linear-systems` |
| `space-distances` | Distances between points, lines, and planes | `plane-equations`, `triple-product` |

### Complex numbers

| Key | Skill | Needs |
| --- | --- | --- |
| `complex-numbers` | Complex arithmetic and conjugates | `quadratic-equations` |
| `complex-plane` | Complex plane, modulus, and argument | `complex-numbers`, `trig-any-angle` |
| `complex-polar` | Polar form and multiplication as rotation | `complex-plane`, `angle-sums` |
| `complex-exponential` | Euler's formula and complex exponentials | `complex-polar`, `exponential-functions` |
| `de-moivre` | De Moivre's theorem and multiple angles | `complex-polar`, `binomial-theorem` |
| `complex-roots` | Roots of complex numbers and roots of unity | `complex-exponential` |
| `complex-polynomials` | Fundamental theorem of algebra and conjugate roots | `complex-numbers`, `polynomial-equations` |
| `complex-loci` | Curves and regions in the complex plane | `complex-plane`, `circle-equations` |
| `complex-trig` | Trigonometric and hyperbolic functions of complex numbers | `complex-exponential`, `hyperbolic-functions` |
| `complex-logarithm` | Complex logarithms and powers | `complex-exponential`, `logarithms` |
| `phasors` | Oscillations as complex exponentials | `complex-exponential`, `sine-cosine-sum` |
| `complex-mappings` | Complex functions as maps of the plane | `complex-loci`, `complex-logarithm` |

### Combinatorics

| Key | Skill | Needs |
| --- | --- | --- |
| `counting-principles` | Addition and multiplication principles | `arithmetic` |
| `permutations` | Factorials and permutations | `counting-principles` |
| `combinations` | Combinations | `permutations`, `fractions` |
| `restricted-counting` | Counting with restrictions | `combinations` |
| `inclusion-exclusion` | Inclusion and exclusion | `counting-principles`, `sets` |
| `binomial-theorem` | Newton's binomial | `combinations`, `expanding` |
| `pigeonhole` | Pigeonhole principle | `counting-principles` |
| `multinomials` | Multinomial coefficients and distributions into groups | `binomial-theorem`, `restricted-counting` |

### Sequences

| Key | Skill | Needs |
| --- | --- | --- |
| `sequence-concept` | Sequences and their terms | `function-concept` |
| `arithmetic-sequences` | Arithmetic sequences | `sequence-concept`, `linear-systems` |
| `arithmetic-series` | Sum of an arithmetic sequence | `arithmetic-sequences` |
| `geometric-sequences` | Geometric sequences | `sequence-concept`, `roots` |
| `geometric-series` | Sum of a geometric sequence | `geometric-sequences`, `algebraic-fractions` |
| `summation` | Sigma notation | `sequence-concept` |
| `summation-methods` | Telescoping and other sums | `summation`, `arithmetic-series`, `geometric-series` |
| `recurrences` | Recurrence relations | `arithmetic-sequences`, `geometric-sequences` |
| `sequence-limits` | Limits of sequences | `geometric-sequences`, `algebraic-fractions` |
| `infinite-series` | Infinite geometric series | `geometric-series`, `sequence-limits` |
| `monotone-sequences` | Bounded monotone sequences | `sequence-limits`, `monotonicity`, `induction` |

### Number theory

| Key | Skill | Needs |
| --- | --- | --- |
| `divisibility` | Divisibility and remainders | `arithmetic` |
| `primes` | Primes and factorization | `divisibility` |
| `gcd-lcm` | Greatest common divisor and least common multiple | `primes` |
| `euclid` | Euclidean algorithm and Bézout | `gcd-lcm`, `linear-equations` |
| `linear-diophantine` | Linear equations in whole numbers | `euclid` |
| `modular-arithmetic` | Modular arithmetic | `divisibility`, `expressions` |
| `linear-congruences` | Linear congruences | `modular-arithmetic`, `euclid` |
| `fermat` | Fermat's little theorem | `linear-congruences`, `powers` |
| `number-bases` | Number bases | `divisibility`, `powers` |

### Calculus

| Key | Skill | Needs |
| --- | --- | --- |
| `limits` | Limits of functions | `piecewise-functions`, `algebraic-fractions` |
| `continuity` | Continuity | `limits` |
| `special-limits` | Special limits with sine and e | `limits`, `trig-any-angle`, `exponential-functions` |
| `derivative-concept` | The derivative as a rate and a slope | `limits`, `line-equations` |
| `limit-definition` | Precise definition of a limit | `limits`, `quantifiers`, `absolute-value` |
| `derivative-rules` | Derivatives of powers, products, and quotients | `derivative-concept`, `roots` |
| `definite-integral` | The definite integral as an area | `summation`, `sequence-limits`, `area`, `continuity` |
| `intermediate-value` | Intermediate and extreme value theorems | `continuity` |
| `tangent-lines` | Tangent lines | `derivative-rules` |
| `chain-rule` | Chain rule | `derivative-rules`, `composition` |
| `derivative-monotonicity` | Increase and decrease with derivatives | `derivative-rules`, `monotonicity`, `quadratic-inequalities` |
| `mean-value-theorem` | Mean value theorem | `derivative-rules`, `continuity` |
| `limits-infinity` | Limits at infinity | `limits`, `rational-functions` |
| `derivative-special` | Derivatives of sine, exponentials, and logarithms | `chain-rule`, `special-limits`, `logarithmic-functions` |
| `implicit-differentiation` | Implicit differentiation | `chain-rule` |
| `extrema` | Local and global extrema | `derivative-monotonicity`, `continuity` |
| `linear-approximation` | Linear approximation and differentials | `tangent-lines` |
| `related-rates` | Related rates | `implicit-differentiation`, `word-problems` |
| `curve-sketching` | Second derivative and curve sketching | `extrema`, `limits-infinity` |
| `optimization` | Optimization problems | `extrema`, `word-problems` |
| `lhopital` | L'Hôpital's rule | `derivative-special`, `limits-infinity` |
| `derivative-inequalities` | Inequalities and zeros with derivatives | `extrema`, `derivative-special`, `function-zeros` |
| `taylor` | Taylor polynomials and the remainder | `derivative-special`, `summation`, `permutations`, `mean-value-theorem` |
| `antiderivatives` | Antiderivatives | `derivative-special` |
| `logarithmic-differentiation` | Logarithmic differentiation | `derivative-special`, `implicit-differentiation` |
| `derivative-inverse` | Derivatives of inverse functions | `implicit-differentiation`, `inverse-trig` |
| `derivative-hyperbolic` | Calculus of hyperbolic functions | `derivative-special`, `hyperbolic-functions` |
| `fundamental-theorem` | Fundamental theorem of calculus | `definite-integral`, `antiderivatives` |
| `substitution` | Integration by substitution | `fundamental-theorem` |
| `area-between-curves` | Area between curves | `fundamental-theorem`, `function-zeros` |
| `integral-average` | Average value and the mean value theorem for integrals | `fundamental-theorem`, `mean-value-theorem` |
| `integration-by-parts` | Integration by parts | `substitution` |
| `partial-fractions` | Integration with partial fractions | `partial-fraction-decomposition`, `substitution`, `derivative-inverse` |
| `volume-revolution` | Volumes with slices, disks, and shells | `area-between-curves`, `solids` |
| `improper-integrals` | Improper integrals and their convergence | `substitution`, `lhopital` |
| `trig-integrals` | Integrals of products of sine and cosine | `substitution`, `double-angles` |
| `integral-applications` | Work, mass, and center of mass | `area-between-curves`, `integral-average` |
| `trig-substitution` | Trigonometric substitution | `trig-integrals`, `derivative-inverse` |
| `reduction-formulas` | Reduction formulas | `integration-by-parts`, `trig-integrals` |
| `arc-length` | Arc length and surfaces of revolution | `substitution`, `volume-revolution`, `distance-midpoint` |
| `gamma-function` | Gamma function | `improper-integrals`, `integration-by-parts` |
| `parametric-calculus` | Slope and length of parametric curves | `parametric-equations`, `arc-length` |
| `polar-calculus` | Area and length in polar coordinates | `polar-coordinates`, `parametric-calculus`, `trig-integrals` |

### Infinite series

| Key | Skill | Needs |
| --- | --- | --- |
| `series-convergence` | Convergence of a series and the divergence test | `infinite-series`, `summation-methods` |
| `integral-test` | Integral test and p-series | `series-convergence`, `improper-integrals`, `monotone-sequences` |
| `comparison-tests` | Comparison tests | `integral-test` |
| `alternating-series` | Alternating series and their error | `series-convergence`, `monotone-sequences` |
| `absolute-convergence` | Absolute and conditional convergence | `comparison-tests`, `alternating-series` |
| `ratio-root-tests` | Ratio and root tests | `absolute-convergence`, `permutations` |
| `power-series` | Power series and the radius of convergence | `ratio-root-tests`, `absolute-value` |
| `power-series-calculus` | Derivatives and integrals of power series | `power-series` |
| `taylor-series` | Taylor series | `power-series-calculus`, `taylor` |
| `taylor-applications` | Limits, integrals, and sums with Taylor series | `taylor-series` |
| `uniform-convergence` | Uniform convergence | `power-series`, `limit-definition` |

### Linear algebra

| Key | Skill | Needs |
| --- | --- | --- |
| `matrices` | Matrix operations and transposes | `linear-systems` |
| `gaussian-elimination` | Elimination and reduced row echelon form | `matrices` |
| `linear-solution-sets` | All solutions of Ax = b | `gaussian-elimination`, `vectors` |
| `inverse-matrix` | Inverse of a matrix | `gaussian-elimination` |
| `lu-factorization` | LU factorization and permutation matrices | `inverse-matrix` |
| `determinants` | Determinants and their properties | `gaussian-elimination` |
| `cofactors` | Cofactors, Cramer's rule, and volume | `determinants`, `inverse-matrix`, `triple-product` |
| `vector-spaces` | Vector spaces and subspaces | `linear-solution-sets`, `proofs` |
| `linear-independence` | Span and linear independence | `vector-spaces` |
| `basis-dimension` | Basis and dimension | `linear-independence` |
| `four-subspaces` | Rank and the four fundamental subspaces | `basis-dimension` |
| `incidence-matrices` | Graphs, networks, and incidence matrices | `four-subspaces` |
| `linear-maps` | Linear maps, kernel, and image | `four-subspaces`, `composition` |
| `matrix-of-map` | The matrix of a linear map | `linear-maps`, `inverse-matrix` |
| `change-of-basis` | Change of basis and similar matrices | `matrix-of-map` |
| `orthogonality` | Orthogonal vectors and subspaces | `four-subspaces`, `dot-product` |
| `projections` | Projections onto subspaces | `orthogonality`, `inverse-matrix` |
| `least-squares` | Least squares | `projections` |
| `gram-schmidt` | Gram-Schmidt and QR | `projections` |
| `orthogonal-matrices` | Orthogonal matrices | `gram-schmidt` |
| `inner-products` | Inner product spaces and function spaces | `gram-schmidt`, `linear-maps`, `fundamental-theorem` |
| `eigenvalues` | Eigenvalues and eigenvectors | `determinants`, `basis-dimension`, `polynomial-equations` |
| `complex-eigenvalues` | Complex eigenvalues | `eigenvalues`, `complex-polar`, `complex-polynomials` |
| `diagonalization` | Diagonalization | `eigenvalues`, `change-of-basis` |
| `matrix-powers` | Matrix powers and linear recurrences | `diagonalization`, `recurrences` |
| `markov-matrices` | Markov matrices and steady states | `matrix-powers`, `probability-basics` |
| `symmetric-matrices` | Symmetric matrices and the spectral theorem | `diagonalization`, `orthogonal-matrices` |
| `hermitian-matrices` | Hermitian and unitary matrices | `symmetric-matrices`, `complex-eigenvalues` |
| `quadratic-forms` | Quadratic forms and positive definite matrices | `symmetric-matrices` |
| `svd` | Singular value decomposition | `quadratic-forms` |
| `pseudoinverse` | Pseudoinverse | `svd`, `least-squares` |
| `principal-components` | Principal component analysis | `svd`, `covariance` |
| `jordan-form` | Repeated eigenvalues and Jordan form | `diagonalization`, `complex-eigenvalues` |
| `matrix-exponential` | Matrix exponential | `diagonalization`, `taylor-series` |

### Multivariable calculus

| Key | Skill | Needs |
| --- | --- | --- |
| `multivariable-functions` | Functions of several variables and level curves | `transformations`, `space-vectors` |
| `quadric-surfaces` | Quadric surfaces | `multivariable-functions`, `hyperbola`, `parabola` |
| `vector-functions` | Curves in space, velocity, and acceleration | `parametric-calculus`, `cross-product` |
| `curvature` | Curvature and the moving frame | `vector-functions` |
| `multivariable-limits` | Limits and continuity in several variables | `multivariable-functions`, `limits`, `polar-coordinates` |
| `partial-derivatives` | Partial derivatives | `multivariable-functions`, `chain-rule` |
| `tangent-planes` | Tangent planes and total differentials | `partial-derivatives`, `plane-equations`, `linear-approximation` |
| `differentiability` | Differentiability in several variables | `tangent-planes`, `multivariable-limits` |
| `multivariable-chain-rule` | Chain rule in several variables | `tangent-planes` |
| `gradient` | Gradient and directional derivatives | `multivariable-chain-rule` |
| `constrained-partials` | Partial derivatives with dependent variables | `multivariable-chain-rule`, `implicit-differentiation` |
| `jacobian` | Jacobian matrix | `multivariable-chain-rule`, `matrix-of-map` |
| `implicit-function` | Implicit and inverse function theorems | `jacobian`, `constrained-partials` |
| `multivariable-taylor` | Second-order approximation and the Hessian | `gradient`, `taylor`, `matrices` |
| `multivariable-extrema` | Extrema and the second derivative test | `multivariable-taylor`, `extrema`, `determinants` |
| `lagrange-multipliers` | Lagrange multipliers | `multivariable-extrema` |
| `double-integrals` | Double integrals over rectangles | `multivariable-functions`, `substitution` |
| `integration-regions` | General regions and the order of integration | `double-integrals`, `area-between-curves` |
| `polar-integrals` | Double integrals in polar coordinates | `integration-regions`, `polar-coordinates` |
| `gaussian-integral` | Gaussian integral | `polar-integrals`, `improper-integrals` |
| `triple-integrals` | Triple integrals | `integration-regions` |
| `cylindrical-spherical` | Cylindrical and spherical coordinates | `triple-integrals`, `polar-integrals` |
| `change-of-variables` | Change of variables in integrals | `polar-integrals`, `jacobian`, `determinants` |
| `multiple-integral-applications` | Mass, center of mass, and moments of inertia | `triple-integrals`, `integral-applications` |
| `parameter-integrals` | Derivatives under the integral sign | `partial-derivatives`, `improper-integrals` |

### Vector calculus

| Key | Skill | Needs |
| --- | --- | --- |
| `vector-fields` | Vector fields | `multivariable-functions` |
| `scalar-line-integrals` | Line integrals of functions | `vector-functions`, `multivariable-functions` |
| `work-integrals` | Work and line integrals of fields | `scalar-line-integrals`, `vector-fields` |
| `conservative-fields` | Potentials and path independence | `work-integrals`, `gradient` |
| `divergence-curl` | Divergence and curl | `vector-fields`, `partial-derivatives` |
| `greens-theorem` | Green's theorem | `conservative-fields`, `integration-regions` |
| `plane-flux` | Flux in the plane | `greens-theorem`, `divergence-curl` |
| `parametric-surfaces` | Parametric surfaces and their area | `vector-functions`, `tangent-planes`, `polar-integrals` |
| `surface-integrals` | Surface integrals and flux | `parametric-surfaces`, `vector-fields` |
| `divergence-theorem` | Divergence theorem | `surface-integrals`, `divergence-curl`, `cylindrical-spherical` |
| `stokes-theorem` | Stokes' theorem | `surface-integrals`, `greens-theorem`, `divergence-curl` |
| `vector-identities` | Vector identities and the Laplacian | `divergence-curl`, `triple-product` |
| `index-notation` | Index notation | `vector-identities`, `summation`, `determinants` |
| `curvilinear-operators` | Gradient, divergence, and curl in other coordinates | `vector-identities`, `cylindrical-spherical`, `gradient` |
| `conservation-laws` | Continuity and Maxwell's equations | `divergence-theorem`, `stokes-theorem`, `vector-identities` |

### Differential equations

| Key | Skill | Needs |
| --- | --- | --- |
| `ode-concept` | Differential equations and initial values | `antiderivatives` |
| `direction-fields` | Direction fields and solution curves | `ode-concept`, `tangent-lines` |
| `separable-equations` | Separable equations | `ode-concept`, `substitution`, `exponential-models` |
| `linear-first-order` | First-order linear equations | `separable-equations`, `integration-by-parts` |
| `exact-equations` | Exact equations | `separable-equations`, `partial-derivatives` |
| `ode-substitutions` | Homogeneous and Bernoulli equations | `linear-first-order` |
| `ode-models` | Mixing, cooling, and circuits | `linear-first-order`, `word-problems` |
| `autonomous-equations` | Autonomous equations and stability | `direction-fields`, `separable-equations`, `partial-fractions` |
| `existence-uniqueness` | Existence and uniqueness of solutions | `direction-fields`, `partial-derivatives`, `continuity` |
| `second-order-homogeneous` | Second-order equations with constant coefficients | `linear-first-order`, `complex-exponential` |
| `wronskian` | Superposition and the Wronskian | `second-order-homogeneous`, `linear-independence`, `determinants` |
| `undetermined-coefficients` | Undetermined coefficients | `second-order-homogeneous` |
| `exponential-response` | Operators and the exponential response formula | `undetermined-coefficients`, `phasors` |
| `variation-parameters` | Variation of parameters | `wronskian` |
| `damped-oscillations` | Damped and forced oscillations, and resonance | `exponential-response`, `ode-models` |
| `higher-order-equations` | Linear equations of higher order | `undetermined-coefficients`, `complex-polynomials` |
| `euler-cauchy` | Euler-Cauchy equations | `second-order-homogeneous` |
| `series-solutions` | Power series solutions | `second-order-homogeneous`, `power-series-calculus` |
| `frobenius` | Singular points and the Frobenius method | `series-solutions`, `euler-cauchy` |
| `special-functions` | Bessel and Legendre functions | `frobenius`, `gamma-function`, `inner-products` |
| `linear-ode-systems` | Linear systems with eigenvalues | `second-order-homogeneous`, `diagonalization`, `complex-eigenvalues` |
| `fundamental-matrix` | Fundamental matrix and systems with a source | `linear-ode-systems`, `matrix-exponential`, `variation-parameters` |
| `phase-portraits` | Phase portraits of linear systems | `linear-ode-systems`, `direction-fields` |
| `nonlinear-systems` | Nonlinear systems and linearization | `phase-portraits`, `autonomous-equations`, `jacobian` |
| `boundary-values` | Boundary value problems and eigenfunctions | `second-order-homogeneous`, `inner-products` |
| `sturm-liouville` | Sturm-Liouville problems | `boundary-values`, `symmetric-matrices`, `fourier-orthogonality` |
| `pde-concept` | Heat, wave, and Laplace equations | `partial-derivatives`, `ode-concept` |
| `separation-variables` | Separation of variables for partial differential equations | `pde-concept`, `boundary-values`, `fourier-half-range` |
| `dalembert` | Traveling waves and d'Alembert's solution | `pde-concept`, `multivariable-chain-rule` |

### Fourier and Laplace transforms

| Key | Skill | Needs |
| --- | --- | --- |
| `fourier-series` | Fourier series | `trig-integrals`, `integration-by-parts`, `series-convergence` |
| `fourier-half-range` | Even and odd extensions | `fourier-series` |
| `fourier-operations` | Shifts, derivatives, and integrals of Fourier series | `fourier-series` |
| `fourier-convergence` | Convergence of Fourier series and the Gibbs effect | `fourier-series`, `uniform-convergence` |
| `fourier-orthogonality` | Fourier series as an orthogonal basis | `fourier-series`, `inner-products` |
| `fourier-complex` | Complex Fourier series | `fourier-series`, `complex-exponential` |
| `parseval` | Parseval's theorem | `fourier-orthogonality`, `fourier-complex` |
| `fourier-response` | Periodic forcing with Fourier series | `fourier-operations`, `damped-oscillations` |
| `laplace-transform` | Laplace transform | `improper-integrals`, `integration-by-parts` |
| `laplace-rules` | Shift and derivative rules | `laplace-transform` |
| `inverse-laplace` | Inverse Laplace transform | `laplace-rules`, `partial-fraction-decomposition` |
| `laplace-initial-values` | Initial value problems with Laplace | `inverse-laplace`, `second-order-homogeneous` |
| `step-functions` | Step functions and delays | `inverse-laplace` |
| `delta-function` | Delta function and impulse response | `step-functions`, `laplace-initial-values` |
| `convolution` | Convolution | `inverse-laplace`, `integration-regions` |
| `transfer-functions` | Transfer functions and poles | `delta-function`, `convolution`, `damped-oscillations` |
| `fourier-transform` | Fourier transform | `fourier-complex`, `improper-integrals` |
| `fourier-transform-rules` | Rules of the Fourier transform | `fourier-transform` |
| `fourier-inversion` | Inverse Fourier transform and Plancherel | `fourier-transform-rules`, `parseval` |
| `fourier-convolution` | Convolution and filters | `fourier-inversion`, `convolution` |
| `fourier-delta` | Fourier transforms of deltas and periodic signals | `fourier-inversion`, `delta-function` |
| `sampling-theorem` | Sampling theorem and aliasing | `fourier-delta`, `fourier-convolution` |
| `discrete-fourier` | Discrete Fourier transform and FFT | `fourier-complex`, `complex-roots`, `matrices` |
| `transforms-pde` | Partial differential equations with transforms | `fourier-convolution`, `pde-concept`, `gaussian-integral` |

### Probability and statistics

| Key | Skill | Needs |
| --- | --- | --- |
| `averages` | Mean, median, and mode | `fractions` |
| `probability-basics` | Events and equally likely outcomes | `counting-principles`, `fractions`, `sets` |
| `reading-charts` | Tables and charts | `percentages` |
| `sampling` | Samples and populations | `averages`, `percentages` |
| `conditional-probability` | Conditional probability | `probability-basics` |
| `random-variables` | Discrete random variables | `probability-basics` |
| `probability-axioms` | Sample spaces and probability axioms | `probability-basics`, `inclusion-exclusion` |
| `spread` | Variance and standard deviation | `averages`, `roots` |
| `probability-counting` | Probability with combinations | `probability-basics`, `combinations` |
| `independence` | Independent events | `conditional-probability` |
| `bayes` | Total probability and Bayes | `conditional-probability` |
| `linear-regression` | Correlation and regression line | `spread`, `linear-functions` |
| `expected-value` | Expected value and variance | `random-variables`, `spread` |
| `binomial-distribution` | Binomial distribution | `independence`, `expected-value`, `combinations` |
| `geometric-poisson` | Geometric and Poisson distributions | `binomial-distribution`, `infinite-series`, `exponential-functions` |
| `normal-distribution` | Normal distribution | `expected-value`, `transformations` |
| `continuous-variables` | Continuous random variables | `expected-value`, `improper-integrals` |
| `transformed-variables` | Functions of a random variable | `continuous-variables` |
| `exponential-distribution` | Exponential distribution and Poisson process | `continuous-variables`, `geometric-poisson` |
| `joint-distributions` | Joint and marginal distributions | `continuous-variables`, `integration-regions`, `independence` |
| `probability-inequalities` | Markov, Chebyshev, and Jensen inequalities | `continuous-variables`, `curve-sketching` |
| `gamma-beta` | Gamma and beta distributions | `exponential-distribution`, `gamma-function` |
| `sums-of-variables` | Sums of independent random variables | `joint-distributions` |
| `covariance` | Covariance and correlation | `joint-distributions` |
| `conditional-expectation` | Conditional distributions and expectation | `joint-distributions`, `bayes` |
| `normal-density` | Normal density and its integrals | `normal-distribution`, `transformed-variables`, `gaussian-integral` |
| `joint-transformations` | Change of variables for joint densities | `joint-distributions`, `change-of-variables` |
| `law-large-numbers` | Law of large numbers | `probability-inequalities`, `covariance` |
| `markov-chains` | Markov chains | `markov-matrices`, `conditional-expectation` |
| `multivariate-normal` | Multivariate normal distribution | `covariance`, `quadratic-forms`, `joint-transformations`, `normal-density` |
| `estimators` | Estimators, bias, and mean squared error | `law-large-numbers`, `sampling` |
| `maximum-likelihood` | Maximum likelihood | `estimators`, `multivariable-extrema`, `logarithmic-differentiation` |
| `bayesian-inference` | Bayesian inference and conjugate priors | `maximum-likelihood`, `conditional-expectation`, `gamma-beta` |
| `moment-generating` | Moment generating functions | `sums-of-variables`, `taylor-series` |
| `central-limit` | Central limit theorem | `law-large-numbers`, `moment-generating`, `normal-density` |
| `sampling-distributions` | Chi-squared, t, and F distributions | `central-limit`, `sampling`, `gamma-beta` |
| `confidence-intervals` | Confidence intervals | `sampling-distributions`, `estimators` |
| `hypothesis-tests` | Significance tests and p-values | `sampling-distributions`, `estimators` |
| `bootstrap` | Bootstrap | `confidence-intervals` |
| `test-power` | Errors and power of a test | `hypothesis-tests` |
| `chi-squared-tests` | Chi-squared tests | `hypothesis-tests` |
| `analysis-of-variance` | Analysis of variance | `hypothesis-tests` |
| `regression-model` | Linear regression as a model | `linear-regression`, `least-squares`, `maximum-likelihood`, `confidence-intervals`, `hypothesis-tests` |

### Numerical methods

| Key | Skill | Needs |
| --- | --- | --- |
| `floating-point` | Floating-point numbers and rounding | `scientific-notation`, `number-bases` |
| `error-analysis` | Absolute and relative error, and conditioning | `floating-point`, `linear-approximation` |
| `convergence-order` | Order of convergence | `sequence-limits`, `taylor` |
| `bisection` | Bisection | `intermediate-value`, `error-analysis` |
| `fixed-point-iteration` | Fixed-point iteration | `convergence-order`, `function-zeros` |
| `newtons-method` | Newton's method and the secant method | `bisection`, `fixed-point-iteration` |
| `newton-systems` | Newton's method for systems | `newtons-method`, `jacobian`, `numerical-elimination` |
| `polynomial-interpolation` | Polynomial interpolation | `polynomial-functions`, `linear-systems` |
| `interpolation-error` | Interpolation error and Chebyshev points | `polynomial-interpolation`, `taylor` |
| `splines` | Splines | `polynomial-interpolation`, `gaussian-elimination`, `curve-sketching` |
| `finite-differences` | Numerical derivatives and extrapolation | `convergence-order`, `error-analysis` |
| `numerical-integration` | Trapezoid and Simpson rules | `definite-integral`, `interpolation-error`, `convergence-order` |
| `gaussian-quadrature` | Gaussian quadrature | `numerical-integration`, `inner-products` |
| `numerical-elimination` | Pivoting and Cholesky | `lu-factorization`, `error-analysis` |
| `condition-number` | Matrix norms and condition number | `svd`, `numerical-elimination` |
| `iterative-solvers` | Jacobi and Gauss-Seidel iteration | `numerical-elimination`, `diagonalization`, `fixed-point-iteration` |
| `gradient-descent` | Gradient descent | `multivariable-extrema`, `convergence-order` |
| `conjugate-gradient` | Conjugate gradient | `iterative-solvers`, `quadratic-forms`, `gradient-descent` |
| `numerical-least-squares` | Least squares with QR and SVD | `pseudoinverse`, `condition-number` |
| `eigenvalue-algorithms` | Power method and QR algorithm | `matrix-powers`, `symmetric-matrices`, `iterative-solvers` |
| `euler-method` | Euler's method | `direction-fields`, `convergence-order` |
| `runge-kutta` | Runge-Kutta and adaptive steps | `euler-method`, `numerical-integration` |
| `multistep-methods` | Multistep methods | `runge-kutta` |
| `stiff-equations` | Stability and stiff equations | `runge-kutta`, `linear-ode-systems`, `newtons-method` |
| `numerical-boundary-values` | Boundary values with finite differences and shooting | `finite-differences`, `numerical-elimination`, `boundary-values`, `runge-kutta` |
| `finite-difference-pde` | Finite differences for partial differential equations | `numerical-boundary-values`, `pde-concept`, `stiff-equations`, `fourier-complex` |
| `spectral-methods` | Spectral methods | `interpolation-error`, `discrete-fourier`, `fourier-convergence`, `finite-differences` |
| `monte-carlo` | Monte Carlo methods | `central-limit` |
