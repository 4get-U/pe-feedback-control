import { designCompensator } from '../pe-control-core.js';

const methods = ['tustin', 'tustin_prewarp', 'backward_euler', 'forward_euler', 'zoh', 'matched'];
const cases = [
  {
    name: 'resonant_pole_k1',
    input: { sampling_frequency_hz: 5, gain: 1, zeros: [], poles: [{ type: 'complex', frequency_hz: 1 / Math.PI, damping_ratio: 0.5 }], prewarp_frequency_hz: 0.5 },
  },
  {
    name: 'pi',
    input: { sampling_frequency_hz: 10000, gain: 1.5, zeros: [], poles: [{ type: 'real', frequency_hz: 0 }, { type: 'real', frequency_hz: 100 }], prewarp_frequency_hz: 50 },
  },
  {
    name: 'lead',
    input: { sampling_frequency_hz: 20000, gain: 2, zeros: [{ type: 'real', frequency_hz: 100 }], poles: [{ type: 'real', frequency_hz: 1000 }], prewarp_frequency_hz: 500 },
  },
  {
    name: 'lead_lag_2',
    input: {
      sampling_frequency_hz: 50000, gain: 1.2,
      zeros: [{ type: 'real', frequency_hz: 100 }, { type: 'real', frequency_hz: 500 }],
      poles: [{ type: 'real', frequency_hz: 10 }, { type: 'real', frequency_hz: 2000 }],
      prewarp_frequency_hz: 800,
    },
  },
  {
    name: 'notch_like_complex',
    input: {
      sampling_frequency_hz: 50000, gain: 2,
      zeros: [{ type: 'complex', frequency_hz: 1000, damping_ratio: 0.3 }],
      poles: [{ type: 'complex', frequency_hz: 500, damping_ratio: 0.7 }],
      prewarp_frequency_hz: 1000,
    },
  },
  {
    name: 'full_order4_equal',
    input: {
      sampling_frequency_hz: 100000, gain: 0.75,
      zeros: [{ type: 'real', frequency_hz: 100 }, { type: 'complex', frequency_hz: 1000, damping_ratio: 0.2 }, { type: 'real', frequency_hz: 5000 }],
      poles: [{ type: 'real', frequency_hz: 0 }, { type: 'complex', frequency_hz: 500, damping_ratio: 0.6 }, { type: 'real', frequency_hz: 10000 }],
      prewarp_frequency_hz: 1000,
    },
  },
  {
    name: 'order4_strictly_proper',
    input: {
      sampling_frequency_hz: 100000, gain: 1.3,
      zeros: [{ type: 'real', frequency_hz: 100 }, { type: 'complex', frequency_hz: 1000, damping_ratio: 0.2 }],
      poles: [{ type: 'real', frequency_hz: 0 }, { type: 'complex', frequency_hz: 500, damping_ratio: 0.6 }, { type: 'real', frequency_hz: 10000 }],
      prewarp_frequency_hz: 2000,
    },
  },
  {
    name: 'pole_zero_cancellation',
    input: { sampling_frequency_hz: 10000, gain: 3.5, zeros: [{ type: 'real', frequency_hz: 1000 }], poles: [{ type: 'real', frequency_hz: 1000 }], prewarp_frequency_hz: 200 },
  },
  {
    name: 'integrator',
    input: { sampling_frequency_hz: 10000, gain: 2.5, zeros: [], poles: [{ type: 'real', frequency_hz: 0 }], prewarp_frequency_hz: 100 },
  },
  {
    name: 'double_integrator',
    input: { sampling_frequency_hz: 10000, gain: 100, zeros: [], poles: [{ type: 'real', frequency_hz: 0 }, { type: 'real', frequency_hz: 0 }], prewarp_frequency_hz: 100 },
  },
  {
    name: 'undamped_complex',
    input: { sampling_frequency_hz: 20000, gain: 1, zeros: [], poles: [{ type: 'complex', frequency_hz: 1000, damping_ratio: 0 }], prewarp_frequency_hz: 1000 },
  },
  {
    name: 'forward_euler_unstable',
    input: { sampling_frequency_hz: 10000, gain: 1, zeros: [], poles: [{ type: 'real', frequency_hz: 5000 }], prewarp_frequency_hz: 1000 },
  },
  {
    name: 'above_nyquist_warning',
    input: { sampling_frequency_hz: 2000, gain: 1, zeros: [{ type: 'real', frequency_hz: 300 }], poles: [{ type: 'real', frequency_hz: 1200 }], prewarp_frequency_hz: 300 },
  },
  {
    name: 'pure_gain_equal_zero_pole',
    input: { sampling_frequency_hz: 12345, gain: 0.125, zeros: [], poles: [], prewarp_frequency_hz: 1000 },
  },
  {
    name: 'differentiator_over_lowpass',
    input: { sampling_frequency_hz: 20000, gain: 0.2, zeros: [{ type: 'real', frequency_hz: 0 }], poles: [{ type: 'real', frequency_hz: 500 }], prewarp_frequency_hz: 500 },
  },
  {
    name: 'origin_zero_lead_lowpass',
    input: { sampling_frequency_hz: 50000, gain: 2.2, zeros: [{ type: 'real', frequency_hz: 0 }, { type: 'real', frequency_hz: 200 }], poles: [{ type: 'real', frequency_hz: 100 }, { type: 'real', frequency_hz: 5000 }], prewarp_frequency_hz: 1000 },
  },
  {
    name: 'high_fs_controller',
    input: {
      sampling_frequency_hz: 2e6, gain: 0.5,
      zeros: [{ type: 'complex', frequency_hz: 2000, damping_ratio: 0.1 }],
      poles: [{ type: 'complex', frequency_hz: 500, damping_ratio: 0.8 }],
      prewarp_frequency_hz: 2000,
    },
  },
];

// Deterministic pseudo-random cases covering different relative degrees/orders.
let seed = 0x2f6e2b1;
function random() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 0x100000000;
}
function pick(n) { return Math.floor(random() * n); }
function randomRows(maxRoots, n0) {
  let roots = n0;
  const rows = [];
  for (let attempt = 0; attempt < 20 && rows.length < 4; attempt += 1) {
    const complex = random() < 0.35 && roots + 2 <= maxRoots;
    if (complex) {
      rows.push({ type: 'complex', frequency_hz: 1000 + pick(20000), damping_ratio: Number((0.05 + random() * 0.8).toFixed(3)) });
      roots += 2;
    } else if (roots + 1 <= maxRoots) {
      rows.push({ type: 'real', frequency_hz: pick(10) === 0 ? 0 : 100 + pick(20000) });
      roots += 1;
    }
    if (roots >= maxRoots) break;
  }
  return { rows, roots };
}
for (let index = 0; index < 28; index += 1) {
  const fs = [20000, 50000, 100000, 200000][pick(4)];
  const poleInfo = randomRows(4, 0);
  if (poleInfo.roots === 0) {
    poleInfo.rows.push({ type: 'real', frequency_hz: 100 + pick(5000) });
    poleInfo.roots = 1;
  }
  const zeroInfo = randomRows(poleInfo.roots, 0);
  // Avoid numerical near-cancellation from the random generator (not a cancellation test).
  const gain = Number(((random() < 0.5 ? -1 : 1) * (0.2 + random() * 5)).toPrecision(4));
  cases.push({
    name: `random_${index + 1}`,
    input: {
      sampling_frequency_hz: fs,
      gain,
      zeros: zeroInfo.rows,
      poles: poleInfo.rows,
      prewarp_frequency_hz: Number((fs * (0.02 + random() * 0.2)).toFixed(3)),
    },
  });
}

const output = [];
for (const testCase of cases) {
  for (const method of methods) {
    const input = { ...testCase.input, method };
    try {
      const result = designCompensator(input);
      output.push({ case: testCase.name, method, input, ok: true, result });
    } catch (error) {
      output.push({ case: testCase.name, method, input, ok: false, error: error.code || String(error), message: error.message });
    }
  }
}
process.stdout.write(JSON.stringify(output));
