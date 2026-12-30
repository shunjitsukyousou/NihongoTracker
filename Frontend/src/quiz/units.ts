/** A unit as its kind of quantity and its size in SI units. Units with the same kind can stand for each other. */
type Unit = [kind: string, size: number];

const UNITS: Record<string, Unit> = {
  m: ['length', 1], cm: ['length', 0.01], mm: ['length', 0.001], km: ['length', 1000], nm: ['length', 1e-9],
  s: ['time', 1], ms: ['time', 0.001], min: ['time', 60], h: ['time', 3600],
  kg: ['mass', 1], g: ['mass', 0.001], t: ['mass', 1000],
  'm/s': ['speed', 1], 'km/h': ['speed', 1 / 3.6], 'cm/s': ['speed', 0.01], 'km/s': ['speed', 1000],
  'm/s^2': ['acceleration', 1], 'N/kg': ['acceleration', 1], 'rad/s': ['angular speed', 1],
  N: ['force', 1], kN: ['force', 1000], 'N/m': ['stiffness', 1], 'N/cm': ['stiffness', 100],
  J: ['energy', 1], kJ: ['energy', 1000], 'N*m': ['energy', 1], W: ['power', 1], kW: ['power', 1000], 'J/s': ['power', 1],
  'kg*m/s': ['momentum', 1], 'N*s': ['momentum', 1],
  Pa: ['pressure', 1], kPa: ['pressure', 1000], K: ['temperature', 1], L: ['volume', 0.001], 'm^3': ['volume', 1], mL: ['volume', 1e-6],
  Hz: ['frequency', 1], kHz: ['frequency', 1000], '°': ['angle', 1], '°C': ['celsius', 1],
  C: ['charge', 1], 'μC': ['charge', 1e-6], 'nC': ['charge', 1e-9], 'A*s': ['charge', 1], A: ['current', 1], mA: ['current', 0.001],
  V: ['voltage', 1], kV: ['voltage', 1000], 'Ω': ['resistance', 1], 'kΩ': ['resistance', 1000],
  'N/C': ['field', 1], 'kN/C': ['field', 1000], 'kV/m': ['field', 1000], 'V/m': ['field', 1], T: ['magnetic field', 1], mT: ['magnetic field', 0.001], Wb: ['flux', 1], 'T*m^2': ['flux', 1], 'Wb/s': ['voltage', 1],
  'm^2': ['area', 1], 'cm^2': ['area', 1e-4],
};

/** The Chinese names. A longer name comes before the shorter one in it. */
const CHINESE: [RegExp, string][] = [
  [/每|／/g, '/'], [/二次方秒|平方秒/g, 's^2'],
  [/平方米/g, 'm^2'], [/平方厘米/g, 'cm^2'], [/立方米/g, 'm^3'], [/千米|公里/g, 'km'], [/厘米/g, 'cm'], [/毫米/g, 'mm'], [/纳米/g, 'nm'], [/米/g, 'm'],
  [/毫秒/g, 'ms'], [/秒/g, 's'], [/分钟?/g, 'min'], [/小?时/g, 'h'], [/千克|公斤/g, 'kg'], [/克/g, 'g'], [/吨/g, 't'], [/弧度/g, 'rad'],
  [/千牛/g, 'kN'], [/牛顿?/g, 'N'], [/千焦/g, 'kJ'], [/焦耳?/g, 'J'], [/千瓦/g, 'kW'], [/瓦特?/g, 'W'], [/千帕/g, 'kPa'], [/帕/g, 'Pa'],
  [/毫升/g, 'mL'], [/升/g, 'L'], [/千赫兹?/g, 'kHz'], [/赫兹?/g, 'Hz'], [/微库仑?/g, 'μC'], [/库仑?/g, 'C'], [/毫安培?/g, 'mA'], [/安培?/g, 'A'],
  [/千伏/g, 'kV'], [/伏特?/g, 'V'], [/千欧姆?/g, 'kΩ'], [/韦伯?/g, 'Wb'], [/毫特/g, 'mT'], [/特斯拉|特/g, 'T'], [/开尔文/g, 'K'],
];

const SPELLINGS: [RegExp, string][] = [
  ...CHINESE,
  [/\s+/g, ''], [/\^\((-?\d)\)/g, '^$1'], [/omega$/i, 'Ω'], [/^mu(?=C$)/, 'μ'], [/ohms?$|欧姆?$|Ω/i, 'Ω'], [/度$/, '°'], [/℃|摄氏°/g, '°C'], [/[·⋅×]|(?<=[a-zA-Z])\.(?=[a-zA-Z])/g, '*'], [/²/g, '^2'], [/³/g, '^3'],
  // A negative power is a division, as in m*s^-2.
  [/(?<=[a-zA-Z])\*?([sCmg]|kg)\^?-1$/, '/$1'], [/(?<=[a-zA-Z])\*?s\^?-2$/, '/s^2'],
  [/\/s2$/, '/s^2'], [/^(c?m)([23])$/, '$1^$2'], [/^[uµμ](?=C)/, 'μ'], [/^kgm\/s$/i, 'kg*m/s'], [/^Ns$/i, 'N*s'], [/^As$/, 'A*s'], [/^Nm$/, 'N*m'], [/^degrees?$|^deg$/i, '°'],
];

/** Finds a unit as somebody types it. The letter case can be wrong when only one unit fits. */
export function readUnit(text: string): Unit | null {
  const plain = SPELLINGS.reduce((all, [from, to]) => all.replace(from, to), text);
  const name = plain in UNITS ? plain : Object.keys(UNITS).find((unit) => unit.toLowerCase() === plain.toLowerCase());
  return name ? UNITS[name] : null;
}

/** Splits "54 km/h" into its number and its unit. The unit is null when the text has none. */
export function splitUnit(text: string): { number: string; unit: Unit | null } {
  const trimmed = text.trim();
  for (let at = 1; at < trimmed.length; at += 1) {
    const number = trimmed.slice(0, at).trimEnd();
    // Before a unit, there is a digit, a bracket, or pi.
    const unit = /(?:[\d.)π]|pi)$/i.test(number) ? readUnit(trimmed.slice(at)) : null;
    if (unit) return { number, unit };
  }
  return { number: trimmed, unit: null };
}
