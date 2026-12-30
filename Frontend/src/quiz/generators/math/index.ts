import type { Group } from '../quiz';
import { algebra } from './algebra';
import { combinedComplex, combinedFunctions, combinedLogarithms, combinedProbability, combinedSequences } from './combinedAlgebra';
import { combinedConics, combinedLines, combinedTrigonometry, combinedVectors, trigFacts } from './combinedGeometry';
import { complex } from './complex';
import { functions } from './functions';
import { conics, geometry } from './geometry';
import { inequalities } from './inequalities';
import { logarithms } from './logarithms';
import { probability } from './probability';
import { sequences } from './sequences';
import { sets } from './sets';
import { trigonometry } from './trigonometry';
import { vectors } from './vectors';

/** A topic with the problems that combine its concepts, at its end. */
const withMore = (topic: Group, ...more: Group[]): Group => ({ ...topic, parts: [...topic.parts, ...more] });

export const math: Group[] = [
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
];
