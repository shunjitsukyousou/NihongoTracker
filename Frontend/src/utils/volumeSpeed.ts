import type { ILog } from '../types';
import { readingSpeed } from './statsReport';

type VolumeLog = Pick<ILog, 'volume' | 'chars' | 'time' | 'pass'>;

export interface VolumeSpeeds {
  /** The volumes with a speed, the first one first. */
  volumes: number[];
  /** The characters per hour of each volume in one pass. Null when that pass has none for the volume. */
  passes: { pass: number; speeds: (number | null)[] }[];
  /** The logs without a volume, characters, or a time. */
  missing: number;
}

/** How fast the owner read each volume, with a line for each pass. */
export function speedByVolume(logs: VolumeLog[]): VolumeSpeeds {
  const counted = logs.filter(({ volume, chars, time }) => volume && volume > 0 && chars && chars > 0 && time && time > 0);
  const unique = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const passOf = (log: VolumeLog) => log.pass ?? 1;
  const volumes = unique(counted.map(({ volume }) => volume!));
  return {
    volumes,
    passes: unique(counted.map(passOf)).map((pass) => ({
      pass,
      speeds: volumes.map((volume) => readingSpeed(counted.filter((log) => passOf(log) === pass && log.volume === volume))),
    })),
    missing: logs.length - counted.length,
  };
}

/** Such as "58% faster in volume 9 than in volume 1", for the pass with the most volumes. */
export function volumeChangeText({ volumes, passes }: VolumeSpeeds): string | null {
  const sizes = passes.map(({ speeds }) => speeds.filter((speed) => speed !== null).length);
  const { speeds } = passes[sizes.indexOf(Math.max(...sizes))];
  const read = volumes.flatMap((volume, index) => (speeds[index] === null ? [] : [{ volume, speed: speeds[index] }]));
  if (read.length < 2) return null;
  const [first, last] = [read[0], read[read.length - 1]];
  const change = Math.round((last.speed / first.speed - 1) * 100);
  const than = `in volume ${last.volume} ${change ? 'than' : 'and'} in volume ${first.volume}`;
  return change ? `${Math.abs(change)}% ${change > 0 ? 'faster' : 'slower'} ${than}` : `The same speed ${than}`;
}
