import { csca, group, type Group, withMore } from '../quiz';
import { algebra } from './algebra';
import { logic, moreAlgebra, moreCounting, moreFunctions, moreSequences } from './basics';
import { combinedComplex, combinedFunctions, combinedLogarithms, combinedProbability, combinedSequences } from './combinedAlgebra';
import { combinedConics, combinedLines, combinedTrigonometry, combinedVectors, trigFacts } from './combinedGeometry';
import { complex } from './complex';
import { complexRoots } from './complexRoots';
import { derivatives, derivativeUses, limits } from './derivatives';
import { firstOrder, secondOrder, systemsAndPdes } from './differentialEquations';
import { functions } from './functions';
import { conics, geometry } from './geometry';
import { inequalities } from './inequalities';
import { integrals, integralUses } from './integrals';
import { eigen, matrices, orthogonality, spaces } from './linearAlgebra';
import { logarithms } from './logarithms';
import { multipleIntegrals, partials } from './multivariable';
import { numberTheory } from './numberTheory';
import { approximation, numericalAlgebra, numericalEquations, rootFinding } from './numerical';
import { polar } from './polar';
import { probability } from './probability';
import { cardinalityQuizzes, equivalenceQuizzes, relationQuizzes } from './relations';
import { sequences } from './sequences';
import { infiniteSeries } from './series';
import { sets } from './sets';
import { moreComplex, moreConics, planeGeometry, spaceVectors } from './shapes';
import { distributions, inference, jointStatistics, moreStatistics } from './statistics';
import { fourier, fourierTransforms, laplace } from './transforms';
import { moreTriangles, triangleConditions, triangleProblems } from './triangles';
import { inverseTrig, reciprocalTrig, trigEquations, trigInequalities } from './trigEquations';
import { angleSplits, moreFormulas, oneWave } from './trigFormulas';
import { graphMoves, graphProperties, graphReading } from './trigGraphs';
import { trigonometry } from './trigonometry';
import { vectorCalculus } from './vectorCalculus';
import { vectors } from './vectors';

export const math: Group[] = [
  csca(
    algebra,
    sets,
    inequalities,
    withMore(functions, combinedFunctions),
    withMore(logarithms, combinedLogarithms),
    withMore(geometry, combinedLines),
    withMore(conics, combinedConics),
    withMore(trigonometry, combinedTrigonometry, trigFacts),
    withMore(vectors, combinedVectors),
    withMore(complex, combinedComplex),
    withMore(sequences, combinedSequences),
    withMore(probability, combinedProbability),
  ),
  group('more-trigonometry', '三角函数（进阶）', [
    trigEquations,
    trigInequalities,
    graphProperties,
    graphMoves,
    graphReading,
    moreFormulas,
    angleSplits,
    oneWave,
    inverseTrig,
    reciprocalTrig,
    moreTriangles,
    triangleConditions,
    triangleProblems,
    polar,
  ]),
  moreAlgebra,
  logic,
  group('relations-and-sizes', '关系与集合的大小', [relationQuizzes, equivalenceQuizzes, cardinalityQuizzes]),
  moreFunctions,
  planeGeometry,
  moreConics,
  spaceVectors,
  withMore(moreComplex, complexRoots),
  moreCounting,
  moreSequences,
  numberTheory,
  group('calculus', '微积分', [limits, derivatives, derivativeUses, integrals, integralUses]),
  infiniteSeries,
  group('linear-algebra', '线性代数', [matrices, spaces, orthogonality, eigen]),
  group('multivariable-calculus', '多元微积分', [partials, multipleIntegrals]),
  vectorCalculus,
  group('differential-equations', '微分方程', [firstOrder, secondOrder, systemsAndPdes]),
  group('fourier-and-laplace', '傅里叶分析与拉普拉斯变换', [fourier, laplace, fourierTransforms]),
  group('statistics', '概率与统计（进阶）', [moreStatistics, distributions, jointStatistics, inference]),
  group('numerical-methods', '数值方法', [rootFinding, approximation, numericalAlgebra, numericalEquations]),
];
