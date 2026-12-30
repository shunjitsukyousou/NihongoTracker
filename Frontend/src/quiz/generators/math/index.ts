import { csca, group, type Group, withMore } from '../quiz';
import { algebra } from './algebra';
import { combinedComplex, combinedFunctions, combinedLogarithms, combinedProbability, combinedSequences } from './combinedAlgebra';
import { combinedConics, combinedLines, combinedTrigonometry, combinedVectors, trigFacts } from './combinedGeometry';
import { complex } from './complex';
import { functions } from './functions';
import { conics, geometry } from './geometry';
import { inequalities } from './inequalities';
import { logarithms } from './logarithms';
import { polar } from './polar';
import { probability } from './probability';
import { sequences } from './sequences';
import { sets } from './sets';
import { moreTriangles, triangleConditions, triangleProblems } from './triangles';
import { inverseTrig, reciprocalTrig, trigEquations, trigInequalities } from './trigEquations';
import { angleSplits, moreFormulas, oneWave } from './trigFormulas';
import { graphMoves, graphProperties, graphReading } from './trigGraphs';
import { trigonometry } from './trigonometry';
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
];
