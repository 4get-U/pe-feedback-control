import assert from 'node:assert/strict';
import {
  METHOD_IDS,
  DesignError,
  designCompensator,
  describeContinuousFactors,
  evaluateOpenLoopBode,
  formatCoefficient,
  formatDifferenceEquation,
  polynomialRootsDescending,
} from '../pe-control-core.js';
import {
  buildBodeModel,
  buildBodePath,
  computeBodeDcGain,
  formatBodeFrequency,
  formatBodeGain,
  formatBodePhase,
} from '../src/bode-model.js';
import { ROOT_LIMIT, changeRootType, resizeRootRows, rootCost } from '../src/root-state.js';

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
function arraysNear(actual, expected, rel = 1e-9, abs = 1e-12) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, i) => near(value, expected[i], rel, abs, `index ${i}`));
}
function expectCode(code, fn) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof DesignError);
    assert.equal(error.code, code);
    return true;
  });
}
function cMul(a, b) {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function cAdd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}
function evaluate(coeffs, z) {
  return coeffs.reduce((acc, c) => cAdd(cMul(acc, z), { re: c, im: 0 }), { re: 0, im: 0 });
}
function discreteAt(result, frequencyHz) {
  const omegaT = 2 * Math.PI * frequencyHz * result.sampling_period_s;
  const z = { re: Math.cos(omegaT), im: Math.sin(omegaT) };
  const x = { re: z.re, im: -z.im }; // z^-1 on the unit circle
  return { n: evaluate([...result.discrete.b].reverse(), x), d: evaluate([...result.discrete.a].reverse(), x) };
}
function cDiv(a, b) {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
function wrapDegrees(degrees) {
  return ((degrees + 180) % 360 + 360) % 360 - 180;
}

const allRealFour = {
  sampling_frequency_hz: 50000,
  gain: 2.5,
  zeros: [
    { type: 'real', frequency_hz: 50 },
    { type: 'real', frequency_hz: 120 },
    { type: 'real', frequency_hz: 300 },
    { type: 'real', frequency_hz: 800 },
  ],
  poles: [
    { type: 'real', frequency_hz: 0 },
    { type: 'real', frequency_hz: 20 },
    { type: 'real', frequency_hz: 100 },
    { type: 'real', frequency_hz: 500 },
  ],
  prewarp_frequency_hz: 800,
};

console.log('Core regression checks');

test('six discretization methods are exported', () => {
  assert.deepEqual([...METHOD_IDS], [
    'tustin', 'tustin_prewarp', 'backward_euler', 'forward_euler', 'zoh', 'matched',
  ]);
});

test('four real zeros and four real poles are accepted by every method', () => {
  for (const method of METHOD_IDS) {
    const result = designCompensator({ ...allRealFour, method });
    assert.equal(result.ok, true, method);
    assert.equal(result.method, method);
    assert.equal(result.continuous.order, 4);
    assert.equal(result.continuous.zero_count, 4);
    assert.equal(result.continuous.pole_count, 4);
    assert.equal(result.discrete.order, 4);
    assert.equal(result.discrete.a.length, 5);
    assert.equal(result.discrete.b.length, 5);
    assert.equal(result.discrete.a[0], 1);
    assert.ok(result.discrete.a.every(Number.isFinite));
    assert.ok(result.discrete.b.every(Number.isFinite));
    // The pole at s = 0 is an integrator, so z = 1 gives a marginally stable design.
    assert.equal(result.discrete.status, 'marginal', method);
    assert.equal(result.discrete.stable, false, method);
    near(result.discrete.spectral_radius, 1, 1e-9, 1e-12, method);
    assert.ok(result.warnings.some((w) => w.code === 'marginal_discrete_poles'), method);
    assert.equal(result.discrete.variable, 'x = z^-1');
    assert.ok(result.summary.startsWith('Gd(z) = ('));
  }
});

test('complex conjugate rows count as two roots and the four-root ceiling is enforced', () => {
  const twoPairs = {
    sampling_frequency_hz: 10000, gain: 1, method: 'tustin',
    zeros: [{ type: 'complex', frequency_hz: 100, damping_ratio: 0.3 }, { type: 'complex', frequency_hz: 300, damping_ratio: 0.4 }],
    poles: [{ type: 'complex', frequency_hz: 80, damping_ratio: 0.7 }, { type: 'complex', frequency_hz: 240, damping_ratio: 0.8 }],
  };
  const ok = designCompensator(twoPairs);
  assert.equal(ok.continuous.zero_count, 4);
  assert.equal(ok.continuous.pole_count, 4);
  // Three complex rows exceed four roots even though only three rows were entered.
  expectCode('too_many_zeros', () => designCompensator({
    ...twoPairs, zeros: [...twoPairs.zeros, { type: 'complex', frequency_hz: 500, damping_ratio: 0.5 }],
  }));
  expectCode('too_many_poles', () => designCompensator({
    ...allRealFour, method: 'tustin', poles: [...allRealFour.poles, { type: 'real', frequency_hz: 1000 }],
  }));
  expectCode('too_many_poles', () => designCompensator({
    sampling_frequency_hz: 10000, gain: 1, method: 'tustin', zeros: [],
    poles: [{ type: 'real', frequency_hz: 50 }, { type: 'real', frequency_hz: 60 },
      { type: 'complex', frequency_hz: 100, damping_ratio: 0.5 }, { type: 'real', frequency_hz: 200 }],
  }));
});

test('common real factors cancel and a pure gain reduces to order zero', () => {
  for (const method of METHOD_IDS) {
    const result = designCompensator({
      sampling_frequency_hz: 10000, gain: 3.5, method,
      zeros: [{ type: 'real', frequency_hz: 1000 }],
      poles: [{ type: 'real', frequency_hz: 1000 }],
    });
    assert.equal(result.reduction.original_zero_count, 1);
    assert.equal(result.reduction.original_pole_count, 1);
    assert.equal(result.reduction.effective_zero_count, 0);
    assert.equal(result.reduction.effective_pole_count, 0);
    assert.equal(result.reduction.canceled_root_count, 1);
    assert.deepEqual(result.discrete.a, [1]);
    arraysNear(result.discrete.b, [3.5]);
  }
});

test('Tustin integrator matches the analytical coefficients', () => {
  const fs = 10000;
  const k = 2.5;
  const r = designCompensator({ sampling_frequency_hz: fs, gain: k, method: 'tustin', zeros: [], poles: [{ type: 'real', frequency_hz: 0 }] });
  const half = k / (2 * fs);
  arraysNear(r.discrete.a, [1, -1]);
  arraysNear(r.discrete.b, [half, half]);
});

test('backward Euler integrator matches the analytical coefficients', () => {
  const fs = 10000;
  const k = 2.5;
  const r = designCompensator({ sampling_frequency_hz: fs, gain: k, method: 'backward_euler', zeros: [], poles: [{ type: 'real', frequency_hz: 0 }] });
  arraysNear(r.discrete.a, [1, -1]);
  arraysNear(r.discrete.b, [k / fs, 0], 1e-9, 1e-15);
});

test('forward Euler integrator uses the one-step-delayed forward-difference convention', () => {
  const fs = 10000;
  const k = 2.5;
  const r = designCompensator({ sampling_frequency_hz: fs, gain: k, method: 'forward_euler', zeros: [], poles: [{ type: 'real', frequency_hz: 0 }] });
  arraysNear(r.discrete.a, [1, -1]);
  arraysNear(r.discrete.b, [0, k / fs], 1e-9, 1e-15);
});

test('ZOH of a first-order low-pass matches the step-invariant closed form', () => {
  const fs = 50000;
  const k = 3.2;
  const fc = 1000;
  const r = designCompensator({
    sampling_frequency_hz: fs, gain: k, method: 'zoh', zeros: [],
    poles: [{ type: 'real', frequency_hz: fc }],
  });
  const p = Math.exp(-2 * Math.PI * fc / fs);
  arraysNear(r.discrete.a, [1, -p], 1e-9, 1e-12);
  arraysNear(r.discrete.b, [0, k * (1 - p)], 1e-9, 1e-12);
});

test('prewarped Tustin matches the continuous response exactly at the prewarp frequency', () => {
  const result = designCompensator({
    sampling_frequency_hz: 20000, gain: 2, method: 'tustin_prewarp',
    zeros: [{ type: 'real', frequency_hz: 100 }],
    poles: [{ type: 'real', frequency_hz: 1000 }],
    prewarp_frequency_hz: 500,
  });
  // Continuous numerator_s/denominator_s are stored in ascending powers of s.
  const s = { re: 0, im: 2 * Math.PI * 500 };
  const analog = { n: evaluate([...result.continuous.numerator_s].reverse(), s),
    d: evaluate([...result.continuous.denominator_s].reverse(), s) };
  const digital = discreteAt(result, 500);
  const hA = cDiv(analog.n, analog.d);
  const hD = cDiv(digital.n, digital.d);
  near(hD.re, hA.re, 1e-9, 1e-12, 'real part at prewarp frequency');
  near(hD.im, hA.im, 1e-9, 1e-12, 'imaginary part at prewarp frequency');
});

test('all methods discretize a fourth-order mixed real/complex design', () => {
  const input = {
    sampling_frequency_hz: 100000, gain: 0.75,
    zeros: [{ type: 'real', frequency_hz: 100 }, { type: 'complex', frequency_hz: 1000, damping_ratio: 0.2 }, { type: 'real', frequency_hz: 5000 }],
    poles: [{ type: 'real', frequency_hz: 0 }, { type: 'complex', frequency_hz: 500, damping_ratio: 0.6 }, { type: 'real', frequency_hz: 10000 }],
    prewarp_frequency_hz: 1000,
  };
  const poleSets = [];
  for (const method of METHOD_IDS) {
    const r = designCompensator({ ...input, method });
    assert.equal(r.continuous.zero_count, 4);
    assert.equal(r.continuous.pole_count, 4);
    assert.equal(r.discrete.status, 'marginal', method);
    assert.equal(r.discrete.poles.length, 4);
    poleSets.push(r.discrete.poles.map((p) => p.re).sort((a, b) => a - b));
  }
  assert.ok(poleSets.slice(1).some((set) => set.some((v, i) => Math.abs(v - poleSets[0][i]) > 1e-4)),
    'method selection must change the resulting discrete poles');
});

test('above-Nyquist design frequencies are accepted with an explicit warning', () => {
  const r = designCompensator({
    sampling_frequency_hz: 2000, gain: 1, method: 'tustin',
    zeros: [{ type: 'real', frequency_hz: 300 }], poles: [{ type: 'real', frequency_hz: 1200 }],
  });
  assert.ok(r.warnings.some((w) => w.code === 'frequency_above_nyquist'));
});

test('forward Euler reports instability when a discrete pole leaves the unit circle', () => {
  const r = designCompensator({
    sampling_frequency_hz: 10000, gain: 1, method: 'forward_euler', zeros: [],
    poles: [{ type: 'real', frequency_hz: 5000 }],
  });
  assert.equal(r.discrete.stable, false);
  assert.equal(r.discrete.status, 'unstable');
  assert.ok(r.discrete.spectral_radius > 1);
  assert.ok(r.warnings.some((w) => w.code === 'unstable_discrete_poles'));
});

test('zero and pole validation rejects malformed, excessive, and improper designs', () => {
  const base = { sampling_frequency_hz: 10000, gain: 1, method: 'tustin', zeros: [], poles: [] };
  expectCode('invalid_input', () => designCompensator(null));
  expectCode('invalid_sampling_frequency', () => designCompensator({ ...base, sampling_frequency_hz: 0 }));
  expectCode('invalid_gain', () => designCompensator({ ...base, gain: 0 }));
  expectCode('invalid_method', () => designCompensator({ ...base, method: 'nope' }));
  expectCode('invalid_rows', () => designCompensator({ ...base, poles: 'bad' }));
  expectCode('invalid_root_type', () => designCompensator({ ...base, poles: [{ type: 'triple', frequency_hz: 1 }] }));
  expectCode('invalid_frequency', () => designCompensator({ ...base, poles: [{ type: 'real', frequency_hz: -1 }] }));
  expectCode('invalid_frequency', () => designCompensator({ ...base, poles: [{ type: 'complex', frequency_hz: 0 }] }));
  expectCode('invalid_damping', () => designCompensator({ ...base, poles: [{ type: 'complex', frequency_hz: 10, damping_ratio: 1 }] }));
  expectCode('invalid_damping', () => designCompensator({ ...base, poles: [{ type: 'complex', frequency_hz: 10, damping_ratio: -0.1 }] }));
  expectCode('improper_transfer_function', () => designCompensator({ ...base, zeros: [{ type: 'real', frequency_hz: 10 }] }));
  expectCode('too_many_zeros', () => designCompensator({
    ...base,
    zeros: [{ type: 'complex', frequency_hz: 10 }, { type: 'complex', frequency_hz: 20 }, { type: 'complex', frequency_hz: 30 }],
    poles: [{ type: 'real', frequency_hz: 40 }],
  }));
});

test('root-count controls realize every 0–4 selection and conserve conjugate pairs', () => {
  assert.equal(ROOT_LIMIT, 4);
  const initial = {
    zeros: [{ id: 'z0', type: 'real', fc: '400', zeta: '0.5' }, { id: 'z1', type: 'complex', fc: '1200', zeta: '0.2' }],
    poles: [{ id: 'p0', type: 'real', fc: '50', zeta: '0.5' }, { id: 'p1', type: 'complex', fc: '150', zeta: '0.4' }],
  };
  for (const side of ['zeros', 'poles']) {
    for (let target = 0; target <= ROOT_LIMIT; target += 1) {
      const rows = resizeRootRows(initial[side], target, side, (index) => `fill-${side}-${index}`);
      assert.equal(rootCost(rows), target, `${side}: selected count ${target}`);
      assert.ok(rootCost(rows) <= ROOT_LIMIT);
      assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, `${side}: unique row ids`);
      rows.forEach((row) => assert.ok(Number(row.fc) > 0, `${side}: new row needs an immediately usable frequency`));
    }
  }
  const filled = resizeRootRows(initial.zeros, 4, 'zeros', (index) => `zero-${index}`);
  assert.deepEqual(filled.map((row) => row.id), ['z0', 'z1', 'zero-2']);
  assert.equal(filled[2].type, 'real');
  assert.equal(filled[2].fc, '2000');
  assert.equal(resizeRootRows(initial.zeros, 1, 'zeros').length, 1);

  const pairs = [
    { id: 'a', type: 'complex', fc: '100', zeta: '0.3' },
    { id: 'b', type: 'complex', fc: '200', zeta: '0.7' },
  ];
  const three = resizeRootRows(pairs, 3, 'poles', (index) => `fill-${index}`);
  assert.equal(three.length, 2, 'the second pair becomes one real root in the last slot');
  assert.equal(three[0].type, 'complex');
  assert.equal(three[1].type, 'real');
  assert.equal(three[1].fc, '200');
  assert.equal(rootCost(three), 3);
  assert.equal(rootCost(resizeRootRows(pairs, 1, 'poles')), 1);
  assert.equal(resizeRootRows(pairs, 1, 'poles')[0].type, 'real');
  assert.deepEqual(resizeRootRows(pairs, 0, 'poles'), []);
});

test('root-type conversion stays within four roots and releases a slot when a pair becomes real', () => {
  const rows = [
    { id: 'a', type: 'real', fc: '10', zeta: '0.5' },
    { id: 'b', type: 'real', fc: '20', zeta: '0.5' },
    { id: 'c', type: 'real', fc: '30', zeta: '0.5' },
    { id: 'd', type: 'real', fc: '40', zeta: '0.5' },
  ];
  const paired = changeRootType(rows, 'a', 'complex');
  assert.equal(rootCost(paired), 4);
  assert.deepEqual(paired.map((row) => row.id), ['a', 'b', 'c']);
  assert.equal(paired[0].type, 'complex');
  assert.equal(rows[0].type, 'real', 'input rows must not be mutated');

  const released = changeRootType(paired, 'a', 'real');
  assert.equal(released[0].type, 'real');
  assert.equal(rootCost(released), 3);
  assert.equal(changeRootType(paired, 'a', 'complex'), paired, 'same-type conversion is a no-op');

  const grown = changeRootType(rows.slice(0, 2), 'a', 'complex');
  assert.equal(rootCost(grown), 3);
  assert.deepEqual(grown.map((row) => row.id), ['a', 'b']);
});

test('prewarp frequency validation and default are wired to the selected method', () => {
  const base = { sampling_frequency_hz: 10000, gain: 1, zeros: [], poles: [{ type: 'real', frequency_hz: 100 }] };
  const byDefault = designCompensator({ ...base, method: 'tustin_prewarp' });
  assert.equal(byDefault.prewarp_frequency_hz, 1000);
  near(byDefault.bilinear_constant, 2 * Math.PI * 1000 / Math.tan(Math.PI * 1000 / 10000));
  expectCode('prewarp_out_of_range', () => designCompensator({ ...base, method: 'tustin_prewarp', prewarp_frequency_hz: 5000 }));
  expectCode('invalid_prewarp_frequency', () => designCompensator({ ...base, method: 'tustin_prewarp', prewarp_frequency_hz: 0 }));
  // Prewarp is irrelevant to other methods.
  const notUsed = designCompensator({ ...base, method: 'tustin', prewarp_frequency_hz: -1 });
  assert.equal(notUsed.prewarp_frequency_hz, null);
});

test('quartic root solver finds the exact real roots and complex conjugate pair', () => {
  // (z - 1)(z + 2)(z^2 - 2z + 5) = z^4 - z^3 + z^2 + 9z - 10
  const polynomial = [1, -1, 1, 9, -10];
  const roots = polynomialRootsDescending(polynomial);
  assert.equal(roots.length, 4);
  roots.forEach((root) => {
    const v = evaluate(polynomial, root);
    assert.ok(Math.hypot(v.re, v.im) < 1e-9);
  });
  const real = roots.filter((r) => Math.abs(r.im) < 1e-9).map((r) => r.re).sort((a, b) => a - b);
  near(real[0], -2, 0, 1e-9);
  near(real[1], 1, 0, 1e-9);
  const complex = roots.filter((r) => r.im > 1e-9);
  assert.equal(complex.length, 1);
  near(complex[0].re, 1, 0, 1e-9);
  near(complex[0].im, 2, 0, 1e-9);
});

test('formatting helpers produce readable equation and factor text', () => {
  const r = designCompensator({
    sampling_frequency_hz: 10000, gain: 1, method: 'tustin', zeros: [],
    poles: [{ type: 'real', frequency_hz: 0 }, { type: 'real', frequency_hz: 100 }],
  });
  assert.equal(formatCoefficient(0), '0');
  assert.match(formatCoefficient(1.25), /1\.25/);
  const eq = formatDifferenceEquation(r);
  assert.match(eq, /y\[k\]/);
  assert.match(eq, /u\[k\]/);
  const factors = describeContinuousFactors(r);
  const text = typeof factors === 'string' ? factors : JSON.stringify(factors);
  assert.match(text, /N\(s\)/);
  assert.match(text, /D\(s\)/);
});

console.log('\nOpen-loop Bode checks');

test('Bode gain and phase match direct continuous and realized-discrete transfer functions', () => {
  for (const method of METHOD_IDS) {
    const result = designCompensator({ ...allRealFour, method });
    const nyquist = result.nyquist_hz;
    const frequencies = [1, 10, 100, 1000, 0.25 * nyquist, 0.6 * nyquist, 0.9 * nyquist, 0.99 * nyquist, 1.01 * nyquist];
    const response = evaluateOpenLoopBode(result, frequencies);
    assert.equal(response.continuous.length, frequencies.length, method);
    assert.equal(response.discrete.length, frequencies.length, method);

    let previousContinuous;
    let previousDiscrete;
    let previousContinuousReference;
    let previousDiscreteReference;
    frequencies.forEach((frequency, i) => {
      const continuous = response.continuous[i];
      const s = { re: 0, im: 2 * Math.PI * frequency };
      const n = evaluate([...result.continuous.numerator_s].reverse(), s);
      const d = evaluate([...result.continuous.denominator_s].reverse(), s);
      const expectedGain = 20 * Math.log10(Math.hypot(n.re, n.im) / Math.hypot(d.re, d.im));
      const expectedPhase = Math.atan2(n.im, n.re) * 180 / Math.PI - Math.atan2(d.im, d.re) * 180 / Math.PI;
      assert.ok(Math.abs(continuous.gain_db - expectedGain) <= 1e-7 * Math.max(1, Math.abs(expectedGain)),
        `${method}: continuous gain at ${frequency} Hz`);
      near(continuous.gain_linear, 10 ** (continuous.gain_db / 20), 1e-12, 1e-15, `${method}: linear gain`);
      if (previousContinuous === undefined) {
        assert.ok(Math.abs(wrapDegrees(continuous.phase_deg - expectedPhase)) < 1e-5,
          `${method}: continuous phase at ${frequency} Hz`);
      } else {
        near(wrapDegrees(continuous.phase_deg - previousContinuous),
          wrapDegrees(expectedPhase - previousContinuousReference), 1e-6, 1e-5, `${method}: continuous phase step`);
      }
      previousContinuous = continuous.phase_deg;
      previousContinuousReference = expectedPhase;

      const discrete = response.discrete[i];
      if (frequency > nyquist) {
        assert.equal(discrete, null, `${method}: response above Nyquist must be masked`);
        return;
      }
      assert.ok(discrete !== null, `${method}: discrete response at ${frequency} Hz`);
      const omegaT = 2 * Math.PI * frequency * result.sampling_period_s;
      const digital = discreteAt(result, frequency);
      const digitalGain = 20 * Math.log10(Math.hypot(digital.n.re, digital.n.im) / Math.hypot(digital.d.re, digital.d.im));
      const digitalPhase = Math.atan2(digital.n.im, digital.n.re) * 180 / Math.PI - Math.atan2(digital.d.im, digital.d.re) * 180 / Math.PI;
      assert.ok(Math.abs(discrete.gain_db - digitalGain) <= 1e-6 * Math.max(1, Math.abs(digitalGain)),
        `${method}: discrete gain at ${frequency} Hz`);
      near(discrete.gain_linear, 10 ** (discrete.gain_db / 20), 1e-12, 1e-15, `${method}: discrete linear gain`);
      if (previousDiscrete === undefined) {
        assert.ok(Math.abs(wrapDegrees(discrete.phase_deg - digitalPhase)) < 1e-4,
          `${method}: discrete phase at ${frequency} Hz`);
      } else {
        near(wrapDegrees(discrete.phase_deg - previousDiscrete), wrapDegrees(digitalPhase - previousDiscreteReference), 1e-5, 1e-5,
          `${method}: discrete phase step`);
      }
      previousDiscrete = discrete.phase_deg;
      previousDiscreteReference = digitalPhase;
    });
  }
});

test('Bode normalization handles signed gain, origin roots and reference Tustin integrators/differentiators', () => {
  const pure = designCompensator({ sampling_frequency_hz: 10000, gain: -2.5, method: 'zoh', zeros: [], poles: [] });
  const pureResponse = evaluateOpenLoopBode(pure, [1, 10, 100, 1000, 5000]);
  for (const point of pureResponse.continuous) {
    near(point.gain_db, 20 * Math.log10(2.5), 1e-12, 1e-12);
    near(point.gain_linear, 2.5, 1e-12, 1e-12);
    near(point.phase_deg, 180, 1e-12, 1e-10);
  }
  for (const point of pureResponse.discrete) {
    assert.ok(point);
    near(point.gain_db, 20 * Math.log10(2.5), 1e-12, 1e-12);
    near(point.phase_deg, 180, 1e-12, 1e-10);
  }

  const frequencies = [1, 10, 100, 1000, 3000];
  const fs = 10000;
  const integrator = designCompensator({ sampling_frequency_hz: fs, gain: 4, method: 'tustin', zeros: [], poles: [{ type: 'real', frequency_hz: 0 }] });
  const integratorResponse = evaluateOpenLoopBode(integrator, frequencies);
  const differentiator = designCompensator({
    sampling_frequency_hz: fs, gain: 0.01, method: 'tustin',
    zeros: [{ type: 'real', frequency_hz: 0 }], poles: [{ type: 'real', frequency_hz: 5000 }],
  });
  const differentiatorResponse = evaluateOpenLoopBode(differentiator, frequencies);
  frequencies.forEach((frequency, i) => {
    const omega = 2 * Math.PI * frequency;
    const warped = 2 * fs * Math.tan(Math.PI * frequency / fs);
    const poleOmega = 2 * Math.PI * 5000;
    const continuousIntegratorGain = 4 / omega;
    const discreteIntegratorGain = 4 / warped;
    const continuousDifferentiatorGain = 0.01 * omega / Math.hypot(1, omega / poleOmega);
    const discreteDifferentiatorGain = 0.01 * warped / Math.hypot(1, warped / poleOmega);
    const continuousDifferentiatorPhase = 90 - Math.atan(omega / poleOmega) * 180 / Math.PI;
    const discreteDifferentiatorPhase = 90 - Math.atan(warped / poleOmega) * 180 / Math.PI;
    near(integratorResponse.continuous[i].gain_db, 20 * Math.log10(continuousIntegratorGain), 1e-12, 1e-12);
    near(integratorResponse.discrete[i].gain_db, 20 * Math.log10(discreteIntegratorGain), 1e-11, 1e-11);
    near(integratorResponse.continuous[i].phase_deg, -90, 1e-12, 1e-10);
    near(integratorResponse.discrete[i].phase_deg, -90, 1e-12, 1e-10);
    near(differentiatorResponse.continuous[i].gain_db, 20 * Math.log10(continuousDifferentiatorGain), 1e-12, 1e-12);
    near(differentiatorResponse.discrete[i].gain_db, 20 * Math.log10(discreteDifferentiatorGain), 1e-10, 1e-9);
    near(differentiatorResponse.continuous[i].phase_deg, continuousDifferentiatorPhase, 1e-11, 1e-9);
    near(differentiatorResponse.discrete[i].phase_deg, discreteDifferentiatorPhase, 1e-9, 1e-7);
  });
});

test('Bode model covers every method with monotone sampling, auto-scaled axes and a Nyquist mask', () => {
  const source = {
    sampling_frequency_hz: 100000, gain: 0.75,
    zeros: [{ type: 'real', frequency_hz: 100 }, { type: 'complex', frequency_hz: 1000, damping_ratio: 0.2 }, { type: 'real', frequency_hz: 5000 }],
    poles: [{ type: 'real', frequency_hz: 0 }, { type: 'complex', frequency_hz: 500, damping_ratio: 0.6 }, { type: 'real', frequency_hz: 10000 }],
  };
  for (const method of METHOD_IDS) {
    const result = designCompensator({ ...source, method });
    const model = buildBodeModel(result);
    const count = model.frequencies_hz.length;
    assert.ok(count >= 321, method);
    assert.equal(model.continuous_gain_db.length, count, method);
    assert.equal(model.continuous_phase_deg.length, count, method);
    assert.equal(model.discrete_gain_db.length, count, method);
    assert.equal(model.discrete_phase_deg.length, count, method);
    for (let i = 0; i < count; i += 1) {
      const f = model.frequencies_hz[i];
      assert.ok(f > 0 && Number.isFinite(f), method);
      if (i > 0) assert.ok(f > model.frequencies_hz[i - 1], `${method}: frequencies must increase strictly`);
      if (f > model.nyquist_hz * (1 + 1e-12)) {
        assert.equal(model.discrete_gain_db[i], null, `${method}: gain above Nyquist at ${f}`);
        assert.equal(model.discrete_phase_deg[i], null, `${method}: phase above Nyquist at ${f}`);
      }
      if (f < model.nyquist_hz * (1 - 1e-12)) {
        assert.ok(model.discrete_gain_db[i] !== null, `${method}: realized discrete gain below Nyquist at ${f}`);
        assert.ok(Number.isFinite(model.discrete_gain_db[i]), `${method}: finite realized gain at ${f}`);
      }
    }
    assert.ok(model.frequencies_hz.at(-1) > model.nyquist_hz, `${method}: sweep should cross Nyquist`);
    assert.ok(model.frequencies_hz.some((f) => f < model.nyquist_hz), `${method}: sweep should include passband`);
    assert.ok(model.frequency_axis.min_hz > 0 && model.frequency_axis.max_hz > model.frequency_axis.min_hz, method);
    assert.ok(model.frequency_axis.ticks.length >= 2, method);
    model.frequency_axis.ticks.forEach((tick, i) => {
      assert.ok(Number.isFinite(tick.frequencyHz) && tick.frequencyHz > 0 && tick.label.length > 0, method);
      if (i > 0) assert.ok(tick.frequencyHz > model.frequency_axis.ticks[i - 1].frequencyHz, method);
    });
    for (const [axis, data] of [
      [model.gain_axis, [...model.continuous_gain_db, ...model.discrete_gain_db.filter((v) => v !== null)]],
      [model.phase_axis, [...model.continuous_phase_deg, ...model.discrete_phase_deg.filter((v) => v !== null)]],
    ]) {
      assert.ok(Number.isFinite(axis.min) && Number.isFinite(axis.max) && axis.min < axis.max, method);
      assert.ok(axis.step > 0 && axis.ticks.length >= 2, method);
      axis.ticks.forEach((tick, i) => {
        assert.ok(tick.value >= axis.min - 1e-9 && tick.value <= axis.max + 1e-9, method);
        assert.match(tick.label, /\d/, method);
        if (i > 0) assert.ok(tick.value > axis.ticks[i - 1].value, method);
      });
      for (const value of data.filter(Number.isFinite)) {
        assert.ok(value >= axis.min - 1e-9 * Math.max(1, Math.abs(axis.min)), `${method}: ${value} < ${axis.min}`);
        assert.ok(value <= axis.max + 1e-9 * Math.max(1, Math.abs(axis.max)), `${method}: ${value} > ${axis.max}`);
      }
    }
    assert.ok(Number.isInteger(model.default_probe_index) && model.default_probe_index >= 0 && model.default_probe_index < count, method);
    assert.ok(Number.isFinite(model.continuous_gain_db[model.default_probe_index]), method);
    assert.ok(Number.isFinite(model.continuous_phase_deg[model.default_probe_index]), method);
  }
});

test('Bode gain axis bounds deep near-Nyquist attenuation without altering response data', () => {
  const lowPass = designCompensator({
    sampling_frequency_hz: 10000, gain: 5, method: 'tustin', zeros: [],
    poles: [{ type: 'real', frequency_hz: 50 }, { type: 'real', frequency_hz: 150 }],
  });
  const model = buildBodeModel(lowPass);
  assert.equal(model.gain_axis.span_limited, true);
  const plottedSpan = model.gain_axis.max - model.gain_axis.min;
  assert.ok(plottedSpan >= 100 && plottedSpan <= 180, `bounded but useful gain axis span, got ${plottedSpan}`);
  assert.ok(model.continuous_gain_db.some((value) => value > 10), 'low-frequency passband remains in range');
  const finiteDiscrete = model.discrete_gain_db.filter(Number.isFinite);
  const deepAttenuation = Math.min(...finiteDiscrete);
  assert.ok(deepAttenuation < model.gain_axis.min - 20, 'near-Nyquist attenuation is retained in the raw response');
  const raw = evaluateOpenLoopBode(lowPass, [model.frequencies_hz.at(-1)]);
  assert.equal(raw.discrete[0], null, 'discrete response is still masked above Nyquist');

  const pureGain = buildBodeModel(designCompensator({
    sampling_frequency_hz: 10000, gain: 5, method: 'tustin', zeros: [], poles: [],
  }));
  assert.equal(pureGain.gain_axis.span_limited, undefined, 'compact gain ranges keep every value visible');
});

test('Bode model recalculates gain and phase when design inputs change', () => {
  const source = {
    sampling_frequency_hz: 20000, gain: 1, method: 'tustin',
    zeros: [{ type: 'complex', frequency_hz: 400, damping_ratio: 0.4 }],
    poles: [{ type: 'real', frequency_hz: 80 }, { type: 'real', frequency_hz: 1200 }],
  };
  const base = buildBodeModel(designCompensator(source));
  const doubled = buildBodeModel(designCompensator({ ...source, gain: 2 }));
  assert.equal(doubled.frequencies_hz.length, base.frequencies_hz.length);
  const gainShift = 20 * Math.log10(2);
  base.continuous_gain_db.forEach((value, i) => near(doubled.continuous_gain_db[i] - value, gainShift, 1e-10, 1e-9));
  base.discrete_gain_db.forEach((value, i) => {
    if (value !== null) near(doubled.discrete_gain_db[i] - value, gainShift, 1e-10, 1e-9);
  });
  base.continuous_phase_deg.forEach((value, i) => near(doubled.continuous_phase_deg[i], value, 1e-10, 1e-9));

  const moved = buildBodeModel(designCompensator({ ...source, poles: [{ type: 'real', frequency_hz: 800 }, { type: 'real', frequency_hz: 1200 }] }));
  assert.ok(moved.continuous_phase_deg.some((value, i) => Math.abs(value - base.continuous_phase_deg[i]) > 1),
    'moving a pole must visibly change the computed phase curve');
  assert.ok(moved.continuous_gain_db.some((value, i) => Math.abs(value - base.continuous_gain_db[i]) > 0.1),
    'moving a pole must visibly change the computed gain curve');
});

test('Bode 0-point gain handles finite signed gain, normalized K₀ and effective origin roots', () => {
  const source = {
    sampling_frequency_hz: 20000, gain: 2.5, method: 'tustin',
    zeros: [{ type: 'real', frequency_hz: 100 }],
    poles: [{ type: 'real', frequency_hz: 1000 }],
  };
  const finite = designCompensator(source);
  const model = buildBodeModel(finite);
  const dc = computeBodeDcGain(finite);
  assert.equal(dc.kind, 'finite');
  assert.equal(dc.coefficient, 2.5);
  assert.equal(dc.gain_linear, 2.5);
  near(dc.gain_db, 20 * Math.log10(2.5), 1e-12, 1e-12);
  assert.equal(dc.phase_deg, 0);
  assert.deepEqual(model.dc_gain, dc);
  const lowFrequency = evaluateOpenLoopBode(finite, [1e-6]).continuous[0];
  near(lowFrequency.gain_db, 20 * Math.log10(2.5), 1e-6, 1e-6, 'low-frequency gain approaches K₀');
  near(lowFrequency.phase_deg, 0, 0, 1e-3, 'low-frequency phase approaches 0 degrees');

  const negative = computeBodeDcGain(designCompensator({ ...source, gain: -2.5, zeros: [], poles: [] }));
  assert.equal(negative.kind, 'finite');
  assert.equal(negative.phase_deg, 180);
  near(negative.gain_db, 20 * Math.log10(2.5), 1e-12, 1e-12);

  const originPole = computeBodeDcGain(designCompensator({
    sampling_frequency_hz: 10000, gain: 4, method: 'tustin', zeros: [], poles: [{ type: 'real', frequency_hz: 0 }],
  }));
  assert.equal(originPole.kind, 'pole');
  assert.equal(originPole.gain_db, Infinity);
  assert.equal(originPole.phase_deg, null);
  assert.equal(formatBodeGain(originPole.gain_db), '+∞ dB');

  const originZero = computeBodeDcGain(designCompensator({
    sampling_frequency_hz: 10000, gain: 4, method: 'tustin',
    zeros: [{ type: 'real', frequency_hz: 0 }], poles: [{ type: 'real', frequency_hz: 5000 }],
  }));
  assert.equal(originZero.kind, 'zero');
  assert.equal(originZero.gain_linear, 0);
  assert.equal(originZero.gain_db, -Infinity);
  assert.equal(formatBodeGain(originZero.gain_db), '−∞ dB');

  const canceled = designCompensator({
    sampling_frequency_hz: 10000, gain: 1.75, method: 'tustin',
    zeros: [{ type: 'real', frequency_hz: 0 }], poles: [{ type: 'real', frequency_hz: 0 }, { type: 'real', frequency_hz: 200 }],
  });
  assert.equal(canceled.reduction.canceled_root_count, 1);
  const canceledDc = computeBodeDcGain(canceled);
  assert.equal(canceledDc.kind, 'finite');
  near(canceledDc.gain_db, 20 * Math.log10(1.75), 1e-12, 1e-12, 'canceled origin pair does not force zero or infinite DC gain');
});

test('Bode SVG paths lift the pen at nonfinite gaps and formatting is compact', () => {
  const frequencies = [1, 2, 3, 4, 5, 6, 7];
  const values = [0, 1, Infinity, NaN, 2, 3, null];
  const path = buildBodePath(frequencies, values, (f) => f, (v) => v);
  assert.equal(path, 'M1.00 0.00L2.00 1.00M5.00 2.00L6.00 3.00');
  assert.ok(!/NaN|Infinity|undefined/.test(path));
  assert.equal(buildBodePath([], [], (f) => f, (v) => v), '');
  assert.equal(formatBodeGain(Infinity), '+∞ dB');
  assert.equal(formatBodeGain(-Infinity), '−∞ dB');
  assert.equal(formatBodeGain(NaN), '—');
  assert.equal(formatBodeGain(12.3), '12.30 dB');
  assert.equal(formatBodeGain(-120.3), '−120.3 dB');
  assert.equal(formatBodePhase(-12.3), '−12.30°');
  assert.equal(formatBodePhase(Infinity), '—');
  assert.equal(formatBodeFrequency(1000), '1 kHz');
  assert.equal(formatBodeFrequency(12345), '12.3 kHz');
  assert.equal(formatBodeFrequency(0.0123), '12.3 mHz');
  assert.equal(formatBodeFrequency(0), '—');
});

console.log(`\n${passed} core regression tests passed.`);
