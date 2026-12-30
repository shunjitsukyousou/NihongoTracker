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
  'N/C': ['field', 1], 'V/m': ['field', 1], T: ['magnetic field', 1], mT: ['magnetic field', 0.001], Wb: ['flux', 1], 'T*m^2': ['flux', 1], 'Wb/s': ['voltage', 1],
  'm^2': ['area', 1], 'cm^2': ['area', 1e-4],
};

const SPELLINGS: [RegExp, string][] = [
  [/\s+/g, ''], [/\^\((\d)\)/g, '^$1'], [/omega$/i, 'Ω'], [/^mu(?=C$)/, 'μ'], [/ohms?$|欧姆?$|Ω/i, 'Ω'], [/度$/, '°'], [/℃|摄氏°/g, '°C'], [/[·⋅×]|(?<=[a-zA-Z])\.(?=[a-zA-Z])/g, '*'], [/²/g, '^2'], [/³/g, '^3'],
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
