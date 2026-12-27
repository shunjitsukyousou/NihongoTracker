# Draft: the skills of Math

This is the first map for [stem-skills-plan.md](stem-skills-plan.md). It is a draft for the owner to correct. It comes from general knowledge of the usual order of school mathematics, not from one book or one exam syllabus.

It covers secondary school, first calculus in one variable, and the start of linear algebra.

How to read it:

- Each heading is a field. The fields exist in the app already, except **Sets and logic** and **Vectors and matrices**, which are new.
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
| `complex-numbers` | Complex numbers | `quadratic-equations` |
| `complex-plane` | Complex plane and polar form | `complex-numbers`, `trig-any-angle` |
| `complex-powers` | Powers and roots of complex numbers | `complex-plane`, `angle-sums` |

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

### Probability and statistics

| Key | Skill | Needs |
| --- | --- | --- |
| `reading-charts` | Tables and charts | `percentages` |
| `averages` | Mean, median, and mode | `fractions` |
| `spread` | Variance and standard deviation | `averages`, `roots` |
| `sampling` | Samples and populations | `averages`, `percentages` |
| `linear-regression` | Correlation and regression line | `spread`, `linear-functions` |
| `probability-basics` | Events and equally likely outcomes | `counting-principles`, `fractions`, `sets` |
| `probability-counting` | Probability with combinations | `probability-basics`, `combinations` |
| `conditional-probability` | Conditional probability | `probability-basics` |
| `independence` | Independent events | `conditional-probability` |
| `bayes` | Total probability and Bayes | `conditional-probability` |
| `random-variables` | Discrete random variables | `probability-basics` |
| `expected-value` | Expected value and variance | `random-variables`, `spread` |
| `binomial-distribution` | Binomial distribution | `independence`, `expected-value`, `combinations` |
| `normal-distribution` | Normal distribution | `expected-value`, `transformations` |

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

### Calculus

| Key | Skill | Needs |
| --- | --- | --- |
| `limits` | Limits of functions | `piecewise-functions`, `algebraic-fractions` |
| `limits-infinity` | Limits at infinity | `limits`, `rational-functions` |
| `continuity` | Continuity | `limits` |
| `special-limits` | Special limits with sine and e | `limits`, `trig-any-angle`, `exponential-functions` |
| `derivative-concept` | The derivative as a rate and a slope | `limits`, `line-equations` |
| `derivative-rules` | Derivatives of powers, products, and quotients | `derivative-concept`, `roots` |
| `tangent-lines` | Tangent lines | `derivative-rules` |
| `chain-rule` | Chain rule | `derivative-rules`, `composition` |
| `derivative-special` | Derivatives of sine, exponentials, and logarithms | `chain-rule`, `special-limits`, `logarithmic-functions` |
| `implicit-differentiation` | Implicit differentiation | `chain-rule` |
| `related-rates` | Related rates | `implicit-differentiation`, `word-problems` |
| `derivative-monotonicity` | Increase and decrease with derivatives | `derivative-rules`, `monotonicity`, `quadratic-inequalities` |
| `extrema` | Local and global extrema | `derivative-monotonicity`, `continuity` |
| `curve-sketching` | Second derivative and curve sketching | `extrema`, `limits-infinity` |
| `optimization` | Optimization problems | `extrema`, `word-problems` |
| `mean-value-theorem` | Mean value theorem | `derivative-rules`, `continuity` |
| `lhopital` | L'Hôpital's rule | `derivative-special`, `limits-infinity` |
| `derivative-inequalities` | Inequalities and zeros with derivatives | `extrema`, `derivative-special`, `function-zeros` |
| `taylor` | Taylor polynomials | `derivative-special`, `summation`, `permutations` |
| `antiderivatives` | Antiderivatives | `derivative-special` |
| `definite-integral` | The definite integral as an area | `summation`, `sequence-limits`, `area`, `continuity` |
| `fundamental-theorem` | Fundamental theorem of calculus | `definite-integral`, `antiderivatives` |
| `substitution` | Integration by substitution | `fundamental-theorem` |
| `integration-by-parts` | Integration by parts | `substitution` |
| `partial-fractions` | Integration with partial fractions | `substitution`, `polynomial-division`, `linear-systems` |
| `area-between-curves` | Area between curves | `fundamental-theorem`, `function-zeros` |
| `volume-revolution` | Volume of solids of revolution | `area-between-curves`, `solids` |
| `improper-integrals` | Improper integrals | `substitution`, `limits-infinity` |
| `separable-equations` | Separable differential equations | `substitution`, `exponential-models` |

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

### Vectors and matrices

| Key | Skill | Needs |
| --- | --- | --- |
| `vectors` | Vectors in the plane | `distance-midpoint` |
| `dot-product` | Dot product and angles | `vectors`, `trig-any-angle` |
| `space-vectors` | Vectors in space | `dot-product`, `space-geometry` |
| `cross-product` | Cross product | `space-vectors` |
| `plane-equations` | Lines and planes with vectors | `cross-product`, `line-equations`, `linear-systems` |
| `matrices` | Matrix operations | `linear-systems` |
| `gaussian-elimination` | Gaussian elimination | `matrices` |
| `determinants` | Determinants | `matrices` |
| `inverse-matrix` | Inverse of a matrix | `gaussian-elimination`, `determinants` |
| `linear-independence` | Linear independence and span | `gaussian-elimination`, `vectors` |
| `eigenvalues` | Eigenvalues and eigenvectors | `linear-independence`, `determinants`, `polynomial-equations` |
