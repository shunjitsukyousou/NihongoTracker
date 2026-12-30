import type { Group } from '../quiz';
import { algebra } from './algebra';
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

export const math: Group[] = [algebra, sets, inequalities, functions, logarithms, geometry, conics, trigonometry, vectors, complex, sequences, probability];
