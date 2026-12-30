import { csca, type Group, withMore } from '../quiz';
import { circuits, electrostatics } from './electricity';
import { circular, energy, momentum } from './energy';
import { forces, newton } from './forces';
import { induction, magnetism } from './magnetism';
import { motion } from './motion';
import { curvePictures, energyGraphs, fieldGraphs, forceGraphs, gasGraphs, oscillationGraphs, positionGraphs, velocityGraphs, waveGraphs } from './pictures';
import { optics, thermal, waves } from './waves';

export const physics: Group[] = [
  csca(
    withMore(motion, positionGraphs, velocityGraphs),
    forces,
    newton,
    withMore(circular, curvePictures),
    withMore(energy, energyGraphs),
    withMore(momentum, forceGraphs),
    withMore(waves, oscillationGraphs, waveGraphs),
    optics,
    withMore(thermal, gasGraphs),
    withMore(electrostatics, fieldGraphs),
    circuits,
    magnetism,
    induction,
  ),
];
