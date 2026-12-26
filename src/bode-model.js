import { evaluateOpenLoopBode } from '../pe-control-core.js';

export const BODE_LAYOUT = {
  width: 600,
  height: 320,
  left: 48,
  right: 14,
  gainTop: 24,
  gainHeight: 116,
  phaseTop: 168,
  phaseHeight: 116,
};

const TWO_PI = 2 * Math.PI;
const BASE_SAMPLE_COUNT = 321;
// Strictly proper discrete filters can have transmission zeros at Nyquist.
// Keep the auto-scaled magnitude plot readable instead of letting a deep
// near-Nyquist notch shrink the useful passband and transition band.
const MAX_GAIN_SPAN_DB = 140;
const FREQUENCY_PREFIXES = {
  '-12': 'p',
  '-9': 'n',
  '-6': 'µ',
  '-3': 'm',
  '0': '',
  '3': 'k',
  '6': 'M',
  '9': 'G',
  '12': 'T',
  '15': 'P',
};

function finitePositive(value) {
  return Number.isFinite(value) && value > 0;
}

function cleanZero(value) {
  return Object.is(value, -0) ? 0 : value;
}

function buildProbeFrequencies(result, logMin, logMax) {
  const probes = [];
  const continuousFeatures = [];
  const add = (frequency) => {
    if (!finitePositive(frequency)) return;
    const exponent = Math.log10(frequency);
    if (exponent >= logMin - 1e-9 && exponent <= logMax + 1e-9) probes.push(frequency);
  };
  const addAround = (frequency, factors) => {
    for (const factor of factors) add(frequency * factor);
  };
  const continuousFactors = [0.85, 0.94, 0.98, 1, 1.02, 1.06, 1.15];
  for (const root of [...result.continuous.zeros, ...result.continuous.poles]) {
    if (!root || !Number.isFinite(root.re) || !Number.isFinite(root.im)) continue;
    if (root.im === 0) {
      if (root.re === 0) continue;
      const frequency = Math.abs(root.re) / TWO_PI;
      continuousFeatures.push(frequency);
      addAround(frequency, continuousFactors);
      continue;
    }
    const magnitude = Math.hypot(root.re, root.im);
    if (!finitePositive(magnitude)) continue;
    const naturalFrequency = magnitude / TWO_PI;
    continuousFeatures.push(naturalFrequency);
    addAround(naturalFrequency, continuousFactors);
    const damping = -root.re / magnitude;
    if (damping > 0 && damping < Math.SQRT1_2) {
      const resonantFrequency = naturalFrequency * Math.sqrt(1 - 2 * damping * damping);
      addAround(resonantFrequency, [0.97, 0.99, 1, 1.01, 1.03]);
    }
  }
  if (finitePositive(result.sampling_period_s)) {
    for (const root of [...result.discrete.zeros, ...result.discrete.poles]) {
      if (!root || !Number.isFinite(root.re) || !Number.isFinite(root.im) || !(root.im > 0)) continue;
      const angle = Math.atan2(root.im, root.re);
      const frequency = angle / (TWO_PI * result.sampling_period_s);
      if (finitePositive(frequency) && frequency < result.nyquist_hz) {
        addAround(frequency, continuousFactors);
      }
    }
  }
  addAround(result.nyquist_hz, [0.8, 0.9, 0.95, 0.98, 0.99, 0.995, 0.998, 0.999, 0.9995, 0.9999]);
  return { continuousFeatures: [...new Set(continuousFeatures)].sort((a, b) => a - b), probes };
}

function decimalsForStep(step) {
  if (!finitePositive(step)) return 0;
  let decimals = Math.max(0, Math.min(6, Math.ceil(-Math.log10(step))));
  while (decimals < 6) {
    const scaled = step * 10 ** decimals;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-8) break;
    decimals += 1;
  }
  return decimals;
}

function formatAxisTick(value, step, suffix = '') {
  const decimals = decimalsForStep(step);
  const rounded = cleanZero(Number(value.toFixed(decimals)));
  return `${String(rounded).replace('-', '−')}${suffix}`;
}

function niceStep(span, targetSteps) {
  const raw = Math.max(span, 1e-9) / Math.max(1, targetSteps);
  const exponent = Math.floor(Math.log10(raw));
  const power = 10 ** exponent;
  const fraction = raw / power;
  const candidates = [1, 2, 2.5, 5, 10];
  let best = candidates[0];
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = Math.abs(Math.log(candidate / fraction));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best * power;
}

function buildAxis(values, { targetSteps = 5, minSpan, padding, suffix = '', maxSpan = Infinity }) {
  const finiteValues = values.filter((value) => Number.isFinite(value));
  if (finiteValues.length === 0) {
    return { min: -1, max: 1, step: 0.5, ticks: [-1, -0.5, 0, 0.5, 1].map((value) => ({ value, label: formatAxisTick(value, 0.5, suffix) })) };
  }
  let dataMin = Math.min(...finiteValues);
  let dataMax = Math.max(...finiteValues);
  let spanLimited = false;
  if (Number.isFinite(maxSpan) && dataMax - dataMin > maxSpan) {
    dataMin = dataMax - maxSpan;
    spanLimited = true;
  }
  let span = dataMax - dataMin;
  if (span < minSpan) {
    const center = (dataMin + dataMax) / 2;
    dataMin = center - minSpan / 2;
    dataMax = center + minSpan / 2;
    span = minSpan;
  }
  const paddedMin = dataMin - span * padding;
  const paddedMax = dataMax + span * padding;
  const step = niceStep(paddedMax - paddedMin, targetSteps);
  let min = Math.floor(paddedMin / step) * step;
  let max = Math.ceil(paddedMax / step) * step;
  let count = Math.max(1, Math.round((max - min) / step));
  if (count > 10) {
    const rough = (max - min) / 6;
    const adjusted = niceStep(rough * 1.35, 5);
    min = Math.floor(paddedMin / adjusted) * adjusted;
    max = Math.ceil(paddedMax / adjusted) * adjusted;
    count = Math.max(1, Math.round((max - min) / adjusted));
    const ticks = [];
    for (let i = 0; i <= count; i += 1) {
      let value = min + i * adjusted;
      if (Math.abs(value) < adjusted * 1e-9) value = 0;
      ticks.push({ value, label: formatAxisTick(value, adjusted, suffix) });
    }
    return spanLimited
      ? { min, max, step: adjusted, ticks, span_limited: true }
      : { min, max, step: adjusted, ticks };
  }
  const ticks = [];
  for (let i = 0; i <= count; i += 1) {
    let value = min + i * step;
    if (Math.abs(value) < step * 1e-9) value = 0;
    ticks.push({ value, label: formatAxisTick(value, step, suffix) });
  }
  return spanLimited
    ? { min, max, step, ticks, span_limited: true }
    : { min, max, step, ticks };
}

/** Format a frequency for a live readout, using engineering prefixes. */
export function formatBodeFrequency(frequencyHz, withUnit = true) {
  if (!finitePositive(frequencyHz)) return '—';
  const exponent = Math.floor(Math.log10(frequencyHz));
  if (exponent < -12 || exponent > 15) {
    const text = frequencyHz.toExponential(2).replace('-', '−');
    return withUnit ? `${text} Hz` : text;
  }
  const group = Math.floor(exponent / 3) * 3;
  const mantissa = frequencyHz / 10 ** group;
  let decimals = 2;
  if (mantissa >= 100) decimals = 0;
  else if (mantissa >= 10) decimals = 1;
  let text = mantissa.toFixed(decimals);
  if (text.includes('.')) text = text.replace(/\.?0+$/, '');
  const prefix = FREQUENCY_PREFIXES[String(group)] || '';
  return withUnit ? `${text} ${prefix}Hz` : `${text}${prefix}`;
}

export function formatBodeGain(value, withUnit = true) {
  const unit = withUnit ? ' dB' : '';
  if (value === Infinity) return `+∞${unit}`;
  if (value === -Infinity) return `−∞${unit}`;
  if (!Number.isFinite(value)) return '—';
  const magnitude = Math.abs(value);
  const text = magnitude >= 1000 ? value.toExponential(2) : value.toFixed(magnitude >= 100 ? 1 : 2);
  return `${text.replace('-', '−')}${unit}`;
}

export function formatBodePhase(value, withUnit = true) {
  const unit = withUnit ? '°' : '';
  if (!Number.isFinite(value)) return '—';
  const magnitude = Math.abs(value);
  const text = magnitude >= 1000 ? value.toExponential(1) : value.toFixed(magnitude >= 100 ? 1 : 2);
  return `${text.replace('-', '−')}${unit}`;
}

/**
 * Actual continuous open-loop gain at DC (s -> 0), including any effective
 * root at the origin. With no origin root, G(0) equals the normalized K0 gain.
 * An effective origin zero gives G(0) = 0; an effective origin pole gives an
 * infinite magnitude. Negative finite DC gain is reported as +180 degrees.
 */
export function computeBodeDcGain(result) {
  const continuous = result.continuous || {};
  const zeroCount = Number.isInteger(continuous.origin_zero_count)
    ? continuous.origin_zero_count
    : (continuous.zeros || []).filter((root) => root && root.re === 0 && root.im === 0).length;
  const poleCount = Number.isInteger(continuous.origin_pole_count)
    ? continuous.origin_pole_count
    : (continuous.poles || []).filter((root) => root && root.re === 0 && root.im === 0).length;
  const coefficient = result.gain;
  const base = {
    coefficient,
    origin_zero_count: zeroCount,
    origin_pole_count: poleCount,
  };
  if (poleCount > 0) {
    return { ...base, kind: 'pole', gain_linear: Infinity, gain_db: Infinity, phase_deg: null };
  }
  if (zeroCount > 0) {
    return { ...base, kind: 'zero', gain_linear: 0, gain_db: -Infinity, phase_deg: null };
  }
  return {
    ...base,
    kind: 'finite',
    gain_linear: Math.abs(coefficient),
    gain_db: 20 * Math.log10(Math.abs(coefficient)),
    phase_deg: coefficient < 0 ? 180 : 0,
  };
}

/**
 * Build an SVG path from logarithmic frequency samples. Non-finite samples
 * (singularities and frequencies above Nyquist) lift the pen so no misleading
 * bridge is drawn across missing data.
 */
export function buildBodePath(frequenciesHz, values, projectX, projectY) {
  let path = '';
  let drawing = false;
  for (let i = 0; i < frequenciesHz.length; i += 1) {
    const value = values[i];
    if (!Number.isFinite(value) || !finitePositive(frequenciesHz[i])) {
      drawing = false;
      continue;
    }
    const x = projectX(frequenciesHz[i]);
    const y = projectY(value);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      drawing = false;
      continue;
    }
    path += `${drawing ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
    drawing = true;
  }
  return path;
}

/**
 * Adaptively sample and scale the open-loop continuous and realized-discrete
 * Bode responses for rendering. Pure function: the same design result always
 * produces the same chart model.
 */
export function buildBodeModel(result) {
  const initialFeatures = [];
  for (const root of [...result.continuous.zeros, ...result.continuous.poles]) {
    if (!root || !Number.isFinite(root.re) || !Number.isFinite(root.im)) continue;
    const magnitude = Math.hypot(root.re, root.im);
    if (magnitude > 0) initialFeatures.push(magnitude / TWO_PI);
  }
  const references = [...initialFeatures, result.nyquist_hz].filter(finitePositive);
  const referenceMin = Math.min(...references);
  const referenceMax = Math.max(...references);
  const logMin = Math.max(-320, Math.log10(referenceMin) - 2);
  const logMax = Math.min(307, Math.log10(referenceMax) + Math.log10(20));
  const { continuousFeatures, probes } = buildProbeFrequencies(result, logMin, logMax);
  const frequencies = [];
  for (let i = 0; i < BASE_SAMPLE_COUNT; i += 1) {
    frequencies.push(10 ** (logMin + (logMax - logMin) * i / (BASE_SAMPLE_COUNT - 1)));
  }
  frequencies.push(...probes);
  frequencies.sort((a, b) => a - b);
  const unique = [];
  for (const frequency of frequencies) {
    if (!finitePositive(frequency)) continue;
    if (unique.length === 0 || frequency > unique[unique.length - 1] * (1 + 1e-10)) unique.push(frequency);
  }
  const response = evaluateOpenLoopBode(result, unique);

  const gainValues = [];
  const phaseValues = [];
  for (const point of response.continuous) {
    if (Number.isFinite(point.gain_db)) gainValues.push(point.gain_db);
    if (Number.isFinite(point.phase_deg)) phaseValues.push(point.phase_deg);
  }
  for (const point of response.discrete) {
    if (point && Number.isFinite(point.gain_db)) gainValues.push(point.gain_db);
    if (point && Number.isFinite(point.phase_deg)) phaseValues.push(point.phase_deg);
  }
  const gain = buildAxis(gainValues, { targetSteps: 5, minSpan: 2, padding: 0.07, maxSpan: MAX_GAIN_SPAN_DB });
  const phase = buildAxis(phaseValues, { targetSteps: 5, minSpan: 20, padding: 0.07, suffix: '°' });

  const firstDecade = Math.ceil(logMin - 1e-9);
  const lastDecade = Math.floor(logMax + 1e-9);
  const decadeSpan = Math.max(0, lastDecade - firstDecade);
  const decadeStep = Math.max(1, Math.ceil(decadeSpan / 7));
  const frequencyTicks = [];
  const tickStart = Math.ceil(firstDecade / decadeStep) * decadeStep;
  for (let exponent = tickStart; exponent <= lastDecade; exponent += decadeStep) {
    const frequencyHz = 10 ** exponent;
    frequencyTicks.push({ exponent, frequencyHz, label: formatBodeFrequency(frequencyHz, false) });
  }
  if (frequencyTicks.length === 0) {
    for (const fraction of [0, 0.5, 1]) {
      const frequencyHz = 10 ** (logMin + (logMax - logMin) * fraction);
      frequencyTicks.push({ frequencyHz, label: formatBodeFrequency(frequencyHz, false) });
    }
  }

  let defaultProbeTarget;
  if (continuousFeatures.length > 0) {
    const lowest = continuousFeatures[0];
    const highest = continuousFeatures[continuousFeatures.length - 1];
    defaultProbeTarget = 10 ** ((Math.log10(lowest) + Math.log10(highest)) / 2);
  } else {
    defaultProbeTarget = 10 ** ((logMin + logMax) / 2);
  }
  let defaultProbeIndex = 0;
  let bestDistance = Infinity;
  unique.forEach((frequency, index) => {
    const distance = Math.abs(Math.log(frequency / defaultProbeTarget));
    if (distance < bestDistance) {
      bestDistance = distance;
      defaultProbeIndex = index;
    }
  });

  return {
    frequencies_hz: unique,
    dc_gain: computeBodeDcGain(result),
    continuous_gain_db: response.continuous.map((point) => point.gain_db),
    continuous_phase_deg: response.continuous.map((point) => point.phase_deg),
    discrete_gain_db: response.discrete.map((point) => (point ? point.gain_db : null)),
    discrete_phase_deg: response.discrete.map((point) => (point ? point.phase_deg : null)),
    frequency_axis: { min_log10: logMin, max_log10: logMax, min_hz: 10 ** logMin, max_hz: 10 ** logMax, ticks: frequencyTicks },
    gain_axis: gain,
    phase_axis: phase,
    nyquist_hz: result.nyquist_hz,
    sampling_period_s: result.sampling_period_s,
    default_probe_index: defaultProbeIndex,
  };
}
