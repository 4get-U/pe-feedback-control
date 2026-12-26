/**
 * Second-order peak and notch filter design.
 *
 * Both filters are expressed with the same normalized frequency variable x = s / ω0
 * and converted into the core's continuous zero/pole factor model. The returned
 * `gain`, `zeros`, and `poles` can be passed straight to `designCompensator()`.
 */

export const FILTER_MODES = Object.freeze(['peak', 'notch']);
export const FILTER_GAIN_DB_LIMITS = Object.freeze({ min: -120, max: 120 });
export const NOTCH_DEPTH_DB_LIMITS = Object.freeze({ minExclusive: 0, max: 120 });

export class FilterDesignError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'FilterDesignError';
    this.code = code;
  }
}

function reject(code, message) {
  throw new FilterDesignError(code, message);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateCommon(centerFrequencyHz, qualityFactor) {
  if (!isFiniteNumber(centerFrequencyHz) || centerFrequencyHz <= 0) {
    reject('invalid_filter_center_frequency', '滤波器中心频率 f₀ 必须是大于 0 的有限数值（Hz）。');
  }
  if (!isFiniteNumber(qualityFactor) || qualityFactor <= 0) {
    reject('invalid_filter_q', '品质因数 Q 必须是大于 0 的有限数值。');
  }
  const omega0 = 2 * Math.PI * centerFrequencyHz;
  const poleDamping = 1 / (2 * qualityFactor);
  if (!isFiniteNumber(omega0) || omega0 <= 0 || !isFiniteNumber(poleDamping) || poleDamping <= 0) {
    reject('invalid_filter_q', '品质因数 Q 或中心频率的数量级无法计算，请调整 Q 或 f₀。');
  }
  return { omega0, poleDamping };
}

function validateGainDb(value, code) {
  if (!isFiniteNumber(value) || value < FILTER_GAIN_DB_LIMITS.min || value > FILTER_GAIN_DB_LIMITS.max) {
    reject(code, `滤波器增益必须是 ${FILTER_GAIN_DB_LIMITS.min} 至 ${FILTER_GAIN_DB_LIMITS.max} dB 范围内的有限数值。`);
  }
  return value;
}

function dbToLinear(value) {
  const linear = 10 ** (value / 20);
  if (!isFiniteNumber(linear) || linear <= 0) {
    reject('numerical_overflow', '滤波器增益换算超出数值范围。');
  }
  return linear;
}

/**
 * Convert 1 + 2ζ(s/ω0) + (s/ω0)^2 into core root rows.
 * With ζ < 1 the row is a complex pair at f0; with ζ = 1 it becomes two equal
 * real roots; with ζ > 1 it becomes two distinct real roots in Hz.
 */
function quadraticRows(centerFrequencyHz, dampingRatio) {
  if (!isFiniteNumber(dampingRatio) || dampingRatio < 0) {
    reject('numerical_overflow', '滤波器阻尼比超出数值范围。');
  }
  if (dampingRatio < 1) {
    return [{ type: 'complex', frequency_hz: centerFrequencyHz, damping_ratio: dampingRatio }];
  }
  if (dampingRatio === 1) {
    return [
      { type: 'real', frequency_hz: centerFrequencyHz },
      { type: 'real', frequency_hz: centerFrequencyHz },
    ];
  }
  const high = dampingRatio + Math.sqrt(dampingRatio - 1) * Math.sqrt(dampingRatio + 1);
  const low = 1 / high;
  const highFrequency = centerFrequencyHz * high;
  const lowFrequency = centerFrequencyHz * low;
  if (!isFiniteNumber(high) || !(low > 0) || !Number.isFinite(highFrequency) || !(lowFrequency > 0)) {
    reject('numerical_overflow', '滤波器实根频率超出数值范围，请增大 Q 或调整 f₀。');
  }
  return [
    { type: 'real', frequency_hz: lowFrequency },
    { type: 'real', frequency_hz: highFrequency },
  ];
}

/**
 * Peak (resonant band-pass) filter with adjustable peak gain:
 *
 *   Gp(s) = A · (s / (Q·ω0)) / [1 + (s / (Q·ω0)) + (s / ω0)^2]
 *         = K0 · s / [(s/ω0)^2 + 2ζp(s/ω0) + 1]
 *
 * where A = 10^(peak_gain_db/20), ω0 = 2πf0, ζp = 1/(2Q), and
 * K0 = A / (Q·ω0). Thus |Gp(jω0)| = A and ∠Gp(jω0) = 0°.
 */
export function designPeakFilter({ center_frequency_hz: centerFrequencyHz, quality_factor: qualityFactor, peak_gain_db: peakGainDb } = {}) {
  const { omega0, poleDamping } = validateCommon(centerFrequencyHz, qualityFactor);
  validateGainDb(peakGainDb, 'invalid_filter_gain_db');
  const peakGainLinear = dbToLinear(peakGainDb);
  const gain = peakGainLinear / (qualityFactor * omega0);
  if (!isFiniteNumber(gain) || gain <= 0) {
    reject(gain === 0 ? 'numerical_underflow' : 'numerical_overflow', '滤波器核心增益 K₀ 超出数值范围，请调整 Q、f₀ 或增益。');
  }
  const zeros = [{ type: 'real', frequency_hz: 0 }];
  const poles = quadraticRows(centerFrequencyHz, poleDamping);
  return {
    type: 'peak',
    gain,
    zeros,
    poles,
    center_frequency_hz: centerFrequencyHz,
    quality_factor: qualityFactor,
    omega0_rad_s: omega0,
    peak_gain_db: peakGainDb,
    peak_gain_linear: peakGainLinear,
    center_gain_db: peakGainDb,
    center_gain_linear: peakGainLinear,
    pole_damping_ratio: poleDamping,
    bandwidth_3db_hz: centerFrequencyHz / qualityFactor,
  };
}

/**
 * Notch filter with a selectable, finite rejection depth:
 *
 *   Gn(s) = A · [1 + 2ζz(s/ω0) + (s/ω0)^2] / [1 + 2ζp(s/ω0) + (s/ω0)^2]
 *
 * where A = 10^(passband_gain_db/20), ζp = 1/(2Q), and
 * ζz = ζp · 10^(-notch_depth_db/20). At f0 the response is exactly D dB below
 * the passband; DC and far-above-resonance gains approach A. Keeping ζz > 0
 * makes the notch finite-depth, so the Bode magnitude and phase stay finite
 * everywhere on the jω axis.
 */
export function designNotchFilter({
  center_frequency_hz: centerFrequencyHz,
  quality_factor: qualityFactor,
  passband_gain_db: passbandGainDb,
  notch_depth_db: notchDepthDb,
} = {}) {
  const { omega0, poleDamping } = validateCommon(centerFrequencyHz, qualityFactor);
  validateGainDb(passbandGainDb, 'invalid_filter_gain_db');
  if (!isFiniteNumber(notchDepthDb) || notchDepthDb <= NOTCH_DEPTH_DB_LIMITS.minExclusive || notchDepthDb > NOTCH_DEPTH_DB_LIMITS.max) {
    reject('invalid_notch_depth_db', '陷波深度必须大于 0 且不超过 120 dB。');
  }
  const passbandGainLinear = dbToLinear(passbandGainDb);
  const attenuation = dbToLinear(-notchDepthDb);
  const zeroDamping = poleDamping * attenuation;
  const centerGainLinear = passbandGainLinear * attenuation;
  if (!isFiniteNumber(zeroDamping) || zeroDamping <= 0 || !isFiniteNumber(centerGainLinear) || centerGainLinear <= 0) {
    reject('numerical_underflow', '滤波器零点阻尼或中心残余增益下溢，请减小陷波深度或调整 Q。');
  }
  const zeros = quadraticRows(centerFrequencyHz, zeroDamping);
  const poles = quadraticRows(centerFrequencyHz, poleDamping);
  return {
    type: 'notch',
    gain: passbandGainLinear,
    zeros,
    poles,
    center_frequency_hz: centerFrequencyHz,
    quality_factor: qualityFactor,
    omega0_rad_s: omega0,
    passband_gain_db: passbandGainDb,
    passband_gain_linear: passbandGainLinear,
    notch_depth_db: notchDepthDb,
    zero_damping_ratio: zeroDamping,
    pole_damping_ratio: poleDamping,
    center_gain_db: passbandGainDb - notchDepthDb,
    center_gain_linear: centerGainLinear,
    bandwidth_3db_hz: centerFrequencyHz / qualityFactor,
  };
}
