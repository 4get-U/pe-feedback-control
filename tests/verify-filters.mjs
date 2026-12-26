import assert from 'node:assert/strict';
import {
  METHOD_IDS,
  designCompensator,
  evaluateOpenLoopBode,
} from '../pe-control-core.js';
import {
  FilterDesignError,
  NOTCH_DEPTH_DB_LIMITS,
  FILTER_GAIN_DB_LIMITS,
  designNotchFilter,
  designPeakFilter,
} from '../src/filter-model.js';
import { buildBodeModel } from '../src/bode-model.js';
import { TEXT, localizeError } from '../src/dictionary.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}
function near(actual, expected, rel = 1e-9, abs = 1e-12, message = '') {
  const scale = Math.max(Math.abs(expected), abs);
  assert.ok(Math.abs(actual - expected) <= Math.max(abs, rel * scale),
    `${message || 'not close'}: actual=${actual}, expected=${expected}`);
}
function expectFilterError(code, fn) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof FilterDesignError);
    assert.equal(error.code, code);
    assert.ok(error.message.length > 0);
    return true;
  });
}
function continuousAt(spec, frequencyHz, samplingFrequencyHz = 10000) {
  const result = designCompensator({
    ...spec,
    sampling_frequency_hz: samplingFrequencyHz,
    method: 'tustin',
  });
  return evaluateOpenLoopBode(result, [frequencyHz]).continuous[0];
}

console.log('Peak / notch filter design checks');

const peakDefaultInput = { center_frequency_hz: 1000, quality_factor: 5, peak_gain_db: 6 };
const notchDefaultInput = { center_frequency_hz: 1000, quality_factor: 5, passband_gain_db: 0, notch_depth_db: 40 };

test('peak filter produces the normalized origin-zero / resonant-pair core gain', () => {
  const spec = designPeakFilter(peakDefaultInput);
  assert.equal(spec.type, 'peak');
  const linearGain = 10 ** (6 / 20);
  near(spec.peak_gain_linear, linearGain, 1e-14);
  near(spec.gain, linearGain / (5 * 2 * Math.PI * 1000), 1e-14);
  near(spec.pole_damping_ratio, 0.1, 1e-15);
  near(spec.bandwidth_3db_hz, 200, 1e-15);
  assert.deepEqual(spec.zeros, [{ type: 'real', frequency_hz: 0 }]);
  assert.deepEqual(spec.poles, [{ type: 'complex', frequency_hz: 1000, damping_ratio: 0.1 }]);
});

test('peak magnitude equals A at f0, phase is zero, and half-power frequencies have f0/Q spacing', () => {
  const spec = designPeakFilter(peakDefaultInput);
  const root = Math.sqrt(1 + 1 / (4 * spec.quality_factor ** 2));
  const fLow = spec.center_frequency_hz * (root - 1 / (2 * spec.quality_factor));
  const fHigh = spec.center_frequency_hz * (root + 1 / (2 * spec.quality_factor));
  near(fHigh - fLow, spec.bandwidth_3db_hz, 1e-12, 1e-12, 'bandwidth');
  near(Math.sqrt(fLow * fHigh), spec.center_frequency_hz, 1e-12, 1e-12, 'geometric center');
  const result = designCompensator({
    ...spec,
    sampling_frequency_hz: 10000,
    method: 'tustin_prewarp',
    prewarp_frequency_hz: spec.center_frequency_hz,
  });
  const frequencies = [0.01 * 1000, fLow, 1000, fHigh, 10 * 1000];
  const { continuous, discrete } = evaluateOpenLoopBode(result, frequencies);
  const halfPowerDb = spec.peak_gain_db - 10 * Math.log10(2);
  const directPeakDb = (frequencyHz) => {
    const ratio = frequencyHz / spec.center_frequency_hz;
    const numerator = spec.peak_gain_linear * ratio / spec.quality_factor;
    const denominator = Math.hypot(1 - ratio * ratio, ratio / spec.quality_factor);
    return 20 * Math.log10(numerator / denominator);
  };
  near(continuous[0].gain_db, directPeakDb(frequencies[0]), 1e-10, 1e-10, 'low-frequency skirt');
  near(continuous[1].gain_db, halfPowerDb, 1e-9, 1e-9, 'lower −3 dB frequency');
  near(continuous[2].gain_db, spec.peak_gain_db, 1e-10, 1e-10, 'center gain');
  near(continuous[2].phase_deg, 0, 1e-9, 1e-9, 'center phase');
  near(continuous[3].gain_db, halfPowerDb, 1e-9, 1e-9, 'upper −3 dB frequency');
  near(continuous[4].gain_db, directPeakDb(frequencies[4]), 1e-10, 1e-10, 'high-frequency skirt');
  near(continuous[1].phase_deg, 45, 1e-8, 1e-8, 'lower half-power phase');
  near(continuous[3].phase_deg, -45, 1e-8, 1e-8, 'upper half-power phase');
  near(discrete[2].gain_db, spec.peak_gain_db, 1e-9, 1e-9, 'prewarped discrete center gain');
  near(discrete[2].phase_deg, 0, 1e-9, 1e-9, 'prewarped discrete center phase');
});

test('peak filter remains well-defined when Q makes the pole pair critically damped or overdamped', () => {
  const critical = designPeakFilter({ center_frequency_hz: 100, quality_factor: 0.5, peak_gain_db: 3 });
  near(critical.pole_damping_ratio, 1, 1e-15);
  assert.equal(critical.poles.length, 2);
  assert.ok(critical.poles.every((row) => row.type === 'real'));
  near(critical.poles[0].frequency_hz, 100, 1e-14);
  near(critical.poles[1].frequency_hz, 100, 1e-14);
  near(continuousAt(critical, 100).gain_db, 3, 1e-8, 1e-8, 'critically damped peak');

  const overdamped = designPeakFilter({ center_frequency_hz: 100, quality_factor: 0.25, peak_gain_db: 0 });
  near(overdamped.pole_damping_ratio, 2, 1e-15);
  assert.equal(overdamped.poles.length, 2);
  assert.ok(overdamped.poles.every((row) => row.type === 'real'));
  near(overdamped.poles[0].frequency_hz, 100 * (2 - Math.sqrt(3)), 1e-12, 1e-12);
  near(overdamped.poles[1].frequency_hz, 100 * (2 + Math.sqrt(3)), 1e-12, 1e-12);
  near(continuousAt(overdamped, 100).gain_db, 0, 1e-8, 1e-8, 'overdamped peak gain');
  near(continuousAt(overdamped, 100).phase_deg, 0, 1e-8, 1e-8, 'overdamped peak phase');

  const highQ = designPeakFilter({ center_frequency_hz: 2000, quality_factor: 1e5, peak_gain_db: -12 });
  assert.equal(highQ.poles.length, 1);
  assert.equal(highQ.poles[0].type, 'complex');
  near(highQ.poles[0].damping_ratio, 5e-6, 1e-15);
  near(continuousAt(highQ, 2000).gain_db, -12, 1e-8, 1e-8, 'high-Q center gain');
});

test('notch filter creates a finite center dip exactly D dB below its passband', () => {
  const spec = designNotchFilter(notchDefaultInput);
  assert.equal(spec.type, 'notch');
  near(spec.gain, 1, 1e-15);
  near(spec.passband_gain_linear, 1, 1e-15);
  near(spec.pole_damping_ratio, 0.1, 1e-15);
  near(spec.zero_damping_ratio, 0.001, 1e-15);
  near(spec.center_gain_linear, 0.01, 1e-15);
  near(spec.center_gain_db, -40, 1e-14);
  assert.deepEqual(spec.zeros, [{ type: 'complex', frequency_hz: 1000, damping_ratio: 0.001 }]);
  assert.deepEqual(spec.poles, [{ type: 'complex', frequency_hz: 1000, damping_ratio: 0.1 }]);

  const result = designCompensator({
    ...spec,
    sampling_frequency_hz: 10000,
    method: 'tustin_prewarp',
    prewarp_frequency_hz: 1000,
  });
  const frequencies = [1, 10, 950, 1000, 1050, 10000, 100000];
  const { continuous, discrete } = evaluateOpenLoopBode(result, frequencies);
  const directNotchDb = (frequencyHz) => {
    const ratio = frequencyHz / spec.center_frequency_hz;
    const numerator = spec.passband_gain_linear * Math.hypot(1 - ratio * ratio, 2 * spec.zero_damping_ratio * ratio);
    const denominator = Math.hypot(1 - ratio * ratio, 2 * spec.pole_damping_ratio * ratio);
    return 20 * Math.log10(numerator / denominator);
  };
  near(continuous[2].gain_db, directNotchDb(frequencies[2]), 1e-9, 1e-9, 'lower shoulder');
  near(continuous[2].gain_db, -6.8085024010570345, 1e-9, 1e-9, 'lower shoulder reference');
  near(continuous[3].gain_db, -40, 1e-9, 1e-9, 'notch center gain');
  near(continuous[3].phase_deg, 0, 1e-9, 1e-9, 'notch center phase');
  near(continuous[4].gain_db, directNotchDb(frequencies[4]), 1e-9, 1e-9, 'upper shoulder');
  assert.ok(Number.isFinite(continuous[3].gain_linear) && continuous[3].gain_linear > 0);
  near(discrete[3].gain_db, -40, 1e-8, 1e-8, 'prewarped discrete notch depth');
  near(discrete[3].phase_deg, 0, 1e-8, 1e-8, 'prewarped discrete notch phase');
  for (const point of [continuous[0], continuous[1], continuous[5], continuous[6]]) {
    near(point.gain_db, 0, 2e-3, 2e-3, `passband near ${point.frequency_hz} Hz`);
  }
});

test('notch filter changes to real roots when low Q or requested depth makes a quadratic overdamped', () => {
  const mixed = designNotchFilter({
    center_frequency_hz: 100,
    quality_factor: 0.25,
    passband_gain_db: 6,
    notch_depth_db: 12,
  });
  near(mixed.pole_damping_ratio, 2, 1e-15);
  near(mixed.zero_damping_ratio, 2 * 10 ** (-12 / 20), 1e-15);
  assert.equal(mixed.poles.length, 2);
  assert.ok(mixed.poles.every((row) => row.type === 'real'));
  assert.equal(mixed.zeros.length, 1);
  assert.equal(mixed.zeros[0].type, 'complex');
  near(mixed.center_gain_db, -6, 1e-14);
  near(continuousAt(mixed, 100).gain_db, -6, 1e-8, 1e-8, 'mixed-damping center gain');

  const bothReal = designNotchFilter({
    center_frequency_hz: 100,
    quality_factor: 0.25,
    passband_gain_db: 0,
    notch_depth_db: 1,
  });
  assert.equal(bothReal.poles.length, 2);
  assert.equal(bothReal.zeros.length, 2);
  assert.ok([...bothReal.poles, ...bothReal.zeros].every((row) => row.type === 'real'));
  near(continuousAt(bothReal, 100).gain_db, -1, 1e-8, 1e-8, 'overdamped notch center gain');

  const highQ = designNotchFilter({
    center_frequency_hz: 2000,
    quality_factor: 50,
    passband_gain_db: 6,
    notch_depth_db: 80,
  });
  near(highQ.pole_damping_ratio, 0.01, 1e-15);
  near(highQ.zero_damping_ratio, 1e-6, 1e-16);
  near(highQ.center_gain_db, -74, 1e-13);
  assert.equal(highQ.zeros[0].type, 'complex');
  assert.equal(highQ.poles[0].type, 'complex');
  near(continuousAt(highQ, 2000).gain_db, -74, 1e-8, 1e-8, 'high-Q deep notch gain');
  assert.ok(continuousAt(highQ, 2000).gain_linear > 0);
});

test('all six discretization methods reach the core with both filter designs', () => {
  for (const method of METHOD_IDS) {
    const peak = designCompensator({
      ...designPeakFilter({ center_frequency_hz: 1200, quality_factor: 8, peak_gain_db: 9 }),
      sampling_frequency_hz: 50000,
      method,
    });
    const notch = designCompensator({
      ...designNotchFilter({ center_frequency_hz: 700, quality_factor: 12, passband_gain_db: 2, notch_depth_db: 26 }),
      sampling_frequency_hz: 50000,
      method,
    });
    for (const [name, result] of [['peak', peak], ['notch', notch]]) {
      assert.equal(result.ok, true, `${name}/${method} should be valid`);
      assert.equal(result.method, method);
      assert.ok(result.continuous.zeros.length >= 1, `${name}/${method} zeros`);
      assert.ok(result.continuous.poles.length >= 1, `${name}/${method} poles`);
      assert.ok(result.discrete.a.every(Number.isFinite), `${name}/${method} A finite`);
      assert.ok(result.discrete.b.every(Number.isFinite), `${name}/${method} B finite`);
      near(result.discrete.a[0], 1, 0, 1e-15, `${name}/${method} A0 normalization`);
      assert.ok(result.discrete.b.some((value) => value !== 0), `${name}/${method} non-zero B`);
    }
  }
});

test('Tustin response illustrates frequency warping while prewarped Tustin aligns the center', () => {
  const spec = designPeakFilter(peakDefaultInput);
  const warped = designCompensator({ ...spec, sampling_frequency_hz: 10000, method: 'tustin' });
  const unwarpedAtCenter = evaluateOpenLoopBode(warped, [1000]);
  near(unwarpedAtCenter.continuous[0].gain_db, 6, 1e-10, 1e-10);
  assert.ok(unwarpedAtCenter.discrete[0].gain_db < 5.6, 'bilinear warping without prewarp should lower peak at 1 kHz');
  assert.ok(unwarpedAtCenter.discrete[0].phase_deg < -18 && unwarpedAtCenter.discrete[0].phase_deg > -19);

  const aligned = designCompensator({
    ...spec,
    sampling_frequency_hz: 10000,
    method: 'tustin_prewarp',
    prewarp_frequency_hz: 1000,
  });
  const alignedAtCenter = evaluateOpenLoopBode(aligned, [1000]);
  near(alignedAtCenter.discrete[0].gain_db, 6, 1e-9, 1e-9);
  near(alignedAtCenter.discrete[0].phase_deg, 0, 1e-9, 1e-9);
});

test('filter errors reject non-finite, non-positive, and out-of-range inputs with stable codes', () => {
  for (const value of [0, -1, NaN, Infinity, -Infinity, null, '1000']) {
    expectFilterError('invalid_filter_center_frequency', () => designPeakFilter({ ...peakDefaultInput, center_frequency_hz: value }));
    expectFilterError('invalid_filter_center_frequency', () => designNotchFilter({ ...notchDefaultInput, center_frequency_hz: value }));
  }
  for (const value of [0, -1, NaN, Infinity, -Infinity, null, '5']) {
    expectFilterError('invalid_filter_q', () => designPeakFilter({ ...peakDefaultInput, quality_factor: value }));
    expectFilterError('invalid_filter_q', () => designNotchFilter({ ...notchDefaultInput, quality_factor: value }));
  }
  for (const value of [-120.0001, 120.0001, NaN, Infinity, -Infinity, null]) {
    expectFilterError('invalid_filter_gain_db', () => designPeakFilter({ ...peakDefaultInput, peak_gain_db: value }));
    expectFilterError('invalid_filter_gain_db', () => designNotchFilter({ ...notchDefaultInput, passband_gain_db: value }));
  }
  for (const value of [0, -1, 120.0001, NaN, Infinity, -Infinity, null]) {
    expectFilterError('invalid_notch_depth_db', () => designNotchFilter({ ...notchDefaultInput, notch_depth_db: value }));
  }
  assert.equal(FILTER_GAIN_DB_LIMITS.min, -120);
  assert.equal(FILTER_GAIN_DB_LIMITS.max, 120);
  assert.equal(NOTCH_DEPTH_DB_LIMITS.minExclusive, 0);
  assert.equal(NOTCH_DEPTH_DB_LIMITS.max, 120);

  const lowest = designPeakFilter({ ...peakDefaultInput, peak_gain_db: -120 });
  const highest = designPeakFilter({ ...peakDefaultInput, peak_gain_db: 120 });
  near(continuousAt(lowest, 1000).gain_db, -120, 1e-8, 1e-8);
  near(continuousAt(highest, 1000).gain_db, 120, 1e-8, 1e-8);
  const deepest = designNotchFilter({ ...notchDefaultInput, notch_depth_db: 120 });
  near(continuousAt(deepest, 1000).gain_db, -120, 1e-8, 1e-8);
});

test('peak and notch frequency shapes scale with f0 and keep their core gain semantics', () => {
  const peakSmall = designPeakFilter({ center_frequency_hz: 100, quality_factor: 4, peak_gain_db: 3 });
  const peakLarge = designPeakFilter({ center_frequency_hz: 1000, quality_factor: 4, peak_gain_db: 3 });
  near(peakLarge.gain, peakSmall.gain / 10, 1e-14);
  for (const ratio of [0.1, 0.5, 1, 2, 10]) {
    near(continuousAt(peakLarge, ratio * 1000).gain_db, continuousAt(peakSmall, ratio * 100).gain_db, 1e-10, 1e-10);
    near(continuousAt(peakLarge, ratio * 1000).phase_deg, continuousAt(peakSmall, ratio * 100).phase_deg, 1e-8, 1e-8);
  }

  const notchSmall = designNotchFilter({ center_frequency_hz: 100, quality_factor: 4, passband_gain_db: 3, notch_depth_db: 25 });
  const notchLarge = designNotchFilter({ center_frequency_hz: 1000, quality_factor: 4, passband_gain_db: 3, notch_depth_db: 25 });
  near(notchLarge.gain, notchSmall.gain, 1e-15);
  for (const ratio of [0.1, 0.9, 1, 1.1, 10]) {
    near(continuousAt(notchLarge, ratio * 1000).gain_db, continuousAt(notchSmall, ratio * 100).gain_db, 1e-10, 1e-10);
    near(continuousAt(notchLarge, ratio * 1000).phase_deg, continuousAt(notchSmall, ratio * 100).phase_deg, 1e-8, 1e-8);
  }
});

test('the live Bode model resolves the filter center feature for continuous and prewarped discrete curves', () => {
  const peak = designCompensator({
    ...designPeakFilter(peakDefaultInput),
    sampling_frequency_hz: 10000,
    method: 'tustin_prewarp',
    prewarp_frequency_hz: 1000,
  });
  const peakModel = buildBodeModel(peak);
  let peakIndex = 0;
  for (let i = 1; i < peakModel.frequencies_hz.length; i += 1) {
    if (Math.abs(peakModel.frequencies_hz[i] - 1000) < Math.abs(peakModel.frequencies_hz[peakIndex] - 1000)) peakIndex = i;
  }
  near(peakModel.frequencies_hz[peakIndex], 1000, 1e-9, 1e-9);
  near(peakModel.continuous_gain_db[peakIndex], 6, 1e-8, 1e-8);
  near(peakModel.discrete_gain_db[peakIndex], 6, 1e-8, 1e-8);
  near(peakModel.continuous_phase_deg[peakIndex], 0, 1e-8, 1e-8);
  near(peakModel.discrete_phase_deg[peakIndex], 0, 1e-8, 1e-8);
  assert.equal(peakModel.dc_gain.gain_db, -Infinity);
  assert.ok(peakModel.continuous_gain_db.every(Number.isFinite));
  assert.ok(peakModel.continuous_phase_deg.every(Number.isFinite));
  assert.ok(peakModel.discrete_gain_db.some((value) => value !== null));
  assert.ok(peakModel.gain_axis.max - peakModel.gain_axis.min <= 180);

  const notch = designCompensator({
    ...designNotchFilter({ ...notchDefaultInput, quality_factor: 20 }),
    sampling_frequency_hz: 10000,
    method: 'tustin_prewarp',
    prewarp_frequency_hz: 1000,
  });
  const notchModel = buildBodeModel(notch);
  let notchIndex = 0;
  for (let i = 1; i < notchModel.frequencies_hz.length; i += 1) {
    if (Math.abs(notchModel.frequencies_hz[i] - 1000) < Math.abs(notchModel.frequencies_hz[notchIndex] - 1000)) notchIndex = i;
  }
  near(notchModel.frequencies_hz[notchIndex], 1000, 1e-9, 1e-9);
  near(notchModel.continuous_gain_db[notchIndex], -40, 1e-8, 1e-8);
  near(notchModel.discrete_gain_db[notchIndex], -40, 1e-8, 1e-8);
  near(notchModel.continuous_phase_deg[notchIndex], 0, 1e-8, 1e-8);
  near(notchModel.discrete_phase_deg[notchIndex], 0, 1e-8, 1e-8);
  assert.ok(notchModel.continuous_gain_db.every(Number.isFinite));
  assert.ok(notchModel.discrete_gain_db.some((value) => value !== null));
});

test('filter UI strings and localized error codes exist in Chinese and English', () => {
  const keys = [
    'designModeTitle', 'modeManual', 'modePeak', 'modeNotch', 'peakTitle', 'notchTitle',
    'filterFreqLabel', 'filterQLabel', 'peakGainDbLabel', 'passbandGainDbLabel',
    'notchDepthDbLabel', 'filterBandwidthLabel', 'filterDerivedTitle', 'filterDerivedEmpty',
    'filterFactZeros', 'filterFactPoles', 'filterFactCoreGain', 'peakDerivedStats',
    'notchDerivedStats', 'peakModelNote', 'notchModelNote',
  ];
  for (const key of keys) {
    assert.equal(typeof TEXT.zh[key], 'string', `zh.${key}`);
    assert.equal(typeof TEXT.en[key], 'string', `en.${key}`);
    assert.ok(TEXT.zh[key].length > 0, `zh.${key} non-empty`);
    assert.ok(TEXT.en[key].length > 0, `en.${key} non-empty`);
    assert.equal(TEXT.zh[key].split('{').length, TEXT.en[key].split('{').length, `${key} placeholder arity`);
  }
  const codes = ['invalid_filter_center_frequency', 'invalid_filter_q', 'invalid_filter_gain_db', 'invalid_notch_depth_db'];
  for (const code of codes) {
    const error = new FilterDesignError(code, 'fallback');
    assert.notEqual(localizeError(error, 'zh'), 'fallback');
    assert.notEqual(localizeError(error, 'en'), 'fallback');
    assert.notEqual(localizeError(error, 'zh'), localizeError(error, 'en'));
  }
});

console.log(`\n${passed} filter design checks passed.`);
