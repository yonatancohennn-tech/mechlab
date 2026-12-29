/**
 * SI engineering unit conversions and decibel helpers.
 * Pure functions — zero DOM dependencies.
 */

const UNIT_FACTORS = {
  // Length -> meters (m)
  m: { dim: 'length', toSI: 1 },
  cm: { dim: 'length', toSI: 1e-2 },
  mm: { dim: 'length', toSI: 1e-3 },
  km: { dim: 'length', toSI: 1e3 },
  in: { dim: 'length', toSI: 0.0254 },

  // Force -> Newtons (N)
  N: { dim: 'force', toSI: 1 },
  kN: { dim: 'force', toSI: 1e3 },
  MN: { dim: 'force', toSI: 1e6 },

  // Moment / Torque -> N·m
  'N*m': { dim: 'moment', toSI: 1 },
  'kN*m': { dim: 'moment', toSI: 1e3 },
  'N*mm': { dim: 'moment', toSI: 1e-3 },

  // Stress / Pressure / Elastic modulus -> Pascals (Pa)
  Pa: { dim: 'stress', toSI: 1 },
  kPa: { dim: 'stress', toSI: 1e3 },
  MPa: { dim: 'stress', toSI: 1e6 },
  GPa: { dim: 'stress', toSI: 1e9 },

  // Angle -> radians (rad)
  rad: { dim: 'angle', toSI: 1 },
  deg: { dim: 'angle', toSI: Math.PI / 180 },

  // Angular / cyclic frequency -> rad/s
  'rad/s': { dim: 'freq', toSI: 1 },
  Hz: { dim: 'freq', toSI: 2 * Math.PI },
  rpm: { dim: 'freq', toSI: (2 * Math.PI) / 60 },
};

export function convertUnit(value, fromUnit, toUnit) {
  const src = UNIT_FACTORS[fromUnit];
  const dst = UNIT_FACTORS[toUnit];
  if (!src) throw new RangeError(`convertUnit: unknown unit "${fromUnit}"`);
  if (!dst) throw new RangeError(`convertUnit: unknown unit "${toUnit}"`);
  if (src.dim !== dst.dim) {
    throw new RangeError(`convertUnit: incompatible dimensions (${src.dim} vs ${dst.dim})`);
  }
  return (value * src.toSI) / dst.toSI;
}

export function magToDb(mag) {
  if (mag <= 0) return -Infinity;
  return 20 * Math.log10(mag);
}

export function dbToMag(db) {
  return 10 ** (db / 20);
}
