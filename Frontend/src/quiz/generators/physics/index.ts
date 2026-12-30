import type { Group } from '../quiz';
import { circuits, electrostatics } from './electricity';
import { circular, energy, momentum } from './energy';
import { forces, newton } from './forces';
import { induction, magnetism } from './magnetism';
import { motion } from './motion';
import { optics, thermal, waves } from './waves';

export const physics: Group[] = [motion, forces, newton, circular, energy, momentum, waves, optics, thermal, electrostatics, circuits, magnetism, induction];
