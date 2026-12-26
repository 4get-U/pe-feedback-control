import React from 'react';
import {
  METHOD_IDS,
  designCompensator,
  formatCoefficient,
  formatDifferenceEquation,
} from '../pe-control-core.js';
import { TEXT, METHOD_COPY, localizeError, localizeWarning } from './dictionary.js';
import { CSS } from './styles.js';
import {
  BODE_LAYOUT,
  buildBodeModel,
  buildBodePath,
  formatBodeFrequency,
  formatBodeGain,
  formatBodePhase,
} from './bode-model.js';
import { ROOT_LIMIT, changeRootType, resizeRootRows, rootCost } from './root-state.js';
import { designNotchFilter, designPeakFilter } from './filter-model.js';

const h = React.createElement;
const { useCallback, useEffect, useId, useMemo, useRef, useState } = React;

const STORAGE_KEY = 'pe-feedback-control.lang';
const COPY_RESET_MS = 1700;

const METHODS = [
  'tustin',
  'tustin_prewarp',
  'backward_euler',
  'forward_euler',
  'zoh',
  'matched',
].filter((id) => METHOD_IDS.includes(id));

const FS_PRESETS = ['10000', '20000', '50000', '100000'];

function exampleState(designMode = 'manual') {
  return {
    designMode,
    fs: '10000',
    gain: '1',
    method: 'tustin',
    prewarp: '',
    zeros: [
      { id: 'example-z1', type: 'complex', fc: '400', zeta: '0.4' },
      { id: 'example-z2', type: 'complex', fc: '1200', zeta: '0.6' },
    ],
    poles: [
      { id: 'example-p1', type: 'real', fc: '50', zeta: '0.5' },
      { id: 'example-p2', type: 'complex', fc: '150', zeta: '0.8' },
      { id: 'example-p3', type: 'real', fc: '2400', zeta: '0.5' },
    ],
    peak: { fc: '1000', q: '5', gainDb: '6' },
    notch: { fc: '1000', q: '5', gainDb: '0', depthDb: '40' },
  };
}

function readNumber(value) {
  const text = String(value ?? '').trim();
  return text === '' ? NaN : Number(text);
}

function toCoreRows(rows) {
  return rows.map((row) => {
    const frequencyHz = row.frequency_hz ?? readNumber(row.fc);
    return row.type === 'real'
      ? { type: 'real', frequency_hz: frequencyHz }
      : { type: 'complex', frequency_hz: frequencyHz, damping_ratio: row.damping_ratio ?? readNumber(row.zeta) };
  });
}

function computeDesign(state) {
  let filterSpec = null;
  if (state.designMode === 'peak') {
    filterSpec = designPeakFilter({
      center_frequency_hz: readNumber(state.peak.fc),
      quality_factor: readNumber(state.peak.q),
      peak_gain_db: readNumber(state.peak.gainDb),
    });
  } else if (state.designMode === 'notch') {
    filterSpec = designNotchFilter({
      center_frequency_hz: readNumber(state.notch.fc),
      quality_factor: readNumber(state.notch.q),
      passband_gain_db: readNumber(state.notch.gainDb),
      notch_depth_db: readNumber(state.notch.depthDb),
    });
  }
  const model = filterSpec || state;
  const input = {
    sampling_frequency_hz: readNumber(state.fs),
    gain: readNumber(model.gain),
    zeros: toCoreRows(model.zeros),
    poles: toCoreRows(model.poles),
    method: state.method,
  };
  if (state.method === 'tustin_prewarp') {
    input.prewarp_frequency_hz = readNumber(state.prewarp);
  }
  return { result: designCompensator(input), filterSpec };
}

function loadLanguage(locale) {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'zh' || stored === 'en') return stored;
  } catch {
    // Private browsing and restricted webviews can deny localStorage.
  }
  try {
    const active = locale && typeof locale.getSnapshot === 'function'
      ? locale.getSnapshot()
      : null;
    if (active && typeof active.active === 'string') {
      return active.active.toLowerCase().startsWith('en') ? 'en' : 'zh';
    }
  } catch {
    // The host locale is optional; Chinese is the default.
  }
  return 'zh';
}

async function writeClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to a hidden selection for webviews that deny Clipboard API.
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  area.style.top = '0';
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(area);
  return copied;
}

function localize(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (match, key) => (
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
  ));
}

function Icon({ name, size = 14, strokeWidth = 1.8 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: 'false',
  };
  if (name === 'copy') {
    return h('svg', common,
      h('rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }),
      h('path', { d: 'M5 15V6a2 2 0 0 1 2-2h9' }));
  }
  if (name === 'check') {
    return h('svg', common, h('path', { d: 'm5 12 4 4L19 6' }));
  }
  if (name === 'plus') {
    return h('svg', common, h('path', { d: 'M12 5v14M5 12h14' }));
  }
  if (name === 'x') {
    return h('svg', common, h('path', { d: 'M6 6l12 12M18 6 6 18' }));
  }
  if (name === 'alert') {
    return h('svg', common,
      h('path', { d: 'M10.3 3.7 2.5 17a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z' }),
      h('path', { d: 'M12 9v4M12 17h.01' }));
  }
  if (name === 'info') {
    return h('svg', common,
      h('circle', { cx: 12, cy: 12, r: 9 }),
      h('path', { d: 'M12 11v5M12 8h.01' }));
  }
  if (name === 'shield') {
    return h('svg', common,
      h('path', { d: 'M12 3 4.5 6v5.2c0 4.5 3 7.7 7.5 9.8 4.5-2.1 7.5-5.3 7.5-9.8V6L12 3Z' }),
      h('path', { d: 'm8.5 12 2.3 2.3 4.7-4.6' }));
  }
  if (name === 'reset') {
    return h('svg', common,
      h('path', { d: 'M4 4v6h6' }),
      h('path', { d: 'M4.5 15a8 8 0 1 0 1.2-8.5L4 10' }));
  }
  return null;
}

function BrandMark() {
  return h('svg', { viewBox: '0 0 58 58', 'aria-hidden': true, focusable: 'false' },
    h('defs', null,
      h('linearGradient', { id: 'pfc-brand-bg', x1: '0', y1: '0', x2: '1', y2: '1' },
        h('stop', { offset: '0', stopColor: '#0c5f66' }),
        h('stop', { offset: '1', stopColor: '#0d3b52' }))),
    h('rect', { width: 58, height: 58, fill: 'url(#pfc-brand-bg)' }),
    h('circle', { cx: 43, cy: 15, r: 16, fill: 'none', stroke: '#78e1d3', strokeOpacity: '.16' }),
    h('circle', { cx: 43, cy: 15, r: 23, fill: 'none', stroke: '#78e1d3', strokeOpacity: '.09' }),
    h('path', { d: 'M12 12v34h35', fill: 'none', stroke: '#c8f5ed', strokeOpacity: '.56', strokeWidth: 1.4, strokeLinecap: 'round' }),
    h('path', { d: 'M9 27h38', fill: 'none', stroke: '#c8f5ed', strokeOpacity: '.3', strokeWidth: 1, strokeDasharray: '2.5 3' }),
    h('path', { d: 'M15 42c5-1 6-22 16-24 7-1.5 9 6 15 3', fill: 'none', stroke: '#e8fffb', strokeWidth: 2.6, strokeLinecap: 'round' }),
    h('circle', { cx: 31, cy: 27, r: 3.2, fill: '#f8b84e', stroke: '#0d4654', strokeWidth: 1.5 }),
    h('circle', { cx: 46, cy: 21, r: 2.2, fill: '#70e3d4' }));
}

function DesignModeGlyph({ mode }) {
  const common = {
    className: 'pfc-design-glyph',
    width: 23,
    height: 16,
    viewBox: '0 0 24 17',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.55,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: 'false',
  };
  if (mode === 'manual') {
    return h('svg', common,
      h('path', { d: 'M2 9h20' }),
      h('circle', { cx: 8, cy: 9, r: 3 }),
      h('path', { d: 'm15 5 6 8m0-8-6 8' }));
  }
  if (mode === 'peak') {
    return h('svg', common,
      h('path', { d: 'M2 8h7l1.6-2 2.2-4.5 2.6 7.5 1.6 2h5' }));
  }
  return h('svg', common,
    h('path', { d: 'M2 9h6l2 2 2-7 2 8 2 1h6' }));
}

function DesignModePicker({ mode, update, t }) {
  const modes = [
    { id: 'manual', label: t.modeManual, aria: t.designModeManualAria },
    { id: 'peak', label: t.modePeak, aria: t.designModePeakAria },
    { id: 'notch', label: t.modeNotch, aria: t.designModeNotchAria },
  ];
  const descriptions = {
    manual: t.designModeManualNote,
    peak: t.designModePeakNote,
    notch: t.designModeNotchNote,
  };
  return h('div', { className: 'pfc-section pfc-design-section' },
    h('div', { className: 'pfc-block-head' },
      h('h3', { className: 'pfc-block-title' }, t.designModeTitle),
      h('span', { className: 'pfc-block-hint' }, t.designModeHint)),
    h('div', { className: 'pfc-design-tabs', role: 'group', 'aria-label': t.designModeTitle },
      modes.map((item) => h('button', {
        key: item.id,
        type: 'button',
        className: `pfc-design-tab pfc-design-tab--${item.id}`,
        'aria-pressed': mode === item.id ? 'true' : 'false',
        'aria-label': item.aria,
        onClick: () => update({ designMode: item.id }),
      },
      h(DesignModeGlyph, { mode: item.id }),
      h('span', null, item.label)))),
    h('p', { className: 'pfc-design-description' }, descriptions[mode]));
}

function SamplingCard({ state, update, t, showGain = true }) {
  const fs = readNumber(state.fs);
  const validFs = Number.isFinite(fs) && fs > 0;
  const ts = validFs ? 1 / fs : NaN;
  const nyquist = validFs ? fs / 2 : NaN;
  const timeUnit = (value) => {
    if (!Number.isFinite(value)) return '—';
    if (value >= 1) return `${formatCoefficient(value)} s`;
    if (value >= 1e-3) return `${formatCoefficient(value * 1e3)} ms`;
    if (value >= 1e-6) return `${formatCoefficient(value * 1e6)} µs`;
    return `${formatCoefficient(value * 1e9)} ns`;
  };
  return h('div', { className: 'pfc-section' },
    h('div', { className: 'pfc-block-head' },
      h('h3', { className: 'pfc-block-title' }, showGain ? t.samplingTitle : t.samplingTitleFs)),
    h('div', { className: `pfc-sampling-grid${showGain ? '' : ' pfc-sampling-grid--single'}` },
      h('div', null,
        h('label', { className: 'pfc-field-label', htmlFor: 'pfc-fs-input' }, t.fsLabel),
        h('div', { className: 'pfc-unit-field' },
          h('input', {
            id: 'pfc-fs-input',
            className: 'pfc-input',
            type: 'text',
            inputMode: 'decimal',
            autoComplete: 'off',
            spellCheck: false,
            value: state.fs,
            'aria-label': t.fsAria,
            placeholder: '10000',
            onChange: (event) => update({ fs: event.target.value }),
          }),
          h('span', { className: 'pfc-unit', 'aria-hidden': true }, 'Hz')),
        h('div', { className: 'pfc-fs-chips', role: 'group', 'aria-label': t.fsLabel },
          FS_PRESETS.map((preset) => {
            const khz = Number(preset) / 1000;
            const active = validFs && Math.abs(fs - Number(preset)) <= Number.EPSILON * Number(preset) * 2;
            return h('button', {
              key: preset,
              type: 'button',
              className: 'pfc-fs-chip',
              'aria-pressed': active ? 'true' : 'false',
              onClick: () => update({ fs: preset }),
            }, `${khz} kHz`);
          }))),
      showGain ? h('div', null,
        h('label', { className: 'pfc-field-label', htmlFor: 'pfc-gain-input' }, t.gainLabel),
        h('div', { className: 'pfc-unit-field' },
          h('input', {
            id: 'pfc-gain-input',
            className: 'pfc-input',
            type: 'text',
            inputMode: 'decimal',
            autoComplete: 'off',
            spellCheck: false,
            value: state.gain,
            'aria-label': t.gainAria,
            placeholder: '1.0',
            onChange: (event) => update({ gain: event.target.value }),
          })),
        h('p', { className: 'pfc-gain-hint' }, t.gainHint)) : null),
    h('div', { className: 'pfc-sampling-meta' },
      h('span', null, `${t.tsLabel} `, h('b', null, timeUnit(ts))),
      h('span', null, `${t.nyquistLabel} `, h('b', null, timeUnit(nyquist)))));
}

function FilterField({ id, label, unit = '', value, onChange }) {
  return h('div', { className: 'pfc-filter-field' },
    h('label', { className: 'pfc-field-label', htmlFor: id }, label),
    h('div', { className: 'pfc-unit-field' },
      h('input', {
        id,
        className: `pfc-input${unit ? '' : ' pfc-input--plain'}`,
        type: 'text',
        inputMode: 'decimal',
        autoComplete: 'off',
        spellCheck: false,
        value,
        'aria-label': unit ? `${label} (${unit})` : label,
        onChange: (event) => onChange(event.target.value),
      }),
      unit ? h('span', { className: 'pfc-unit', 'aria-hidden': true }, unit) : null));
}

function describeQuadraticRows(rows, t) {
  if (rows.length === 1 && rows[0].type === 'complex') {
    return localize(t.filterRootComplex, {
      f: formatBodeFrequency(rows[0].frequency_hz),
      zeta: formatCoefficient(rows[0].damping_ratio),
    });
  }
  if (rows.length === 1 && rows[0].type === 'real') {
    if (rows[0].frequency_hz === 0) return t.filterRootOrigin;
    return localize(t.filterRootReal, { f: formatBodeFrequency(rows[0].frequency_hz) });
  }
  if (rows.length === 2 && rows[0].type === 'real' && rows[1].type === 'real') {
    return localize(t.filterRootsReal, {
      f1: formatBodeFrequency(rows[0].frequency_hz),
      f2: formatBodeFrequency(rows[1].frequency_hz),
    });
  }
  return '—';
}

function FilterDerived({ spec, t }) {
  if (!spec) {
    return h('div', { className: 'pfc-filter-derived pfc-filter-derived--empty' }, t.filterDerivedEmpty);
  }
  const isPeak = spec.type === 'peak';
  const zeroText = isPeak ? t.filterRootOrigin : describeQuadraticRows(spec.zeros, t);
  const poleText = describeQuadraticRows(spec.poles, t);
  const stats = isPeak
    ? localize(t.peakDerivedStats, {
      gain: formatBodeGain(spec.peak_gain_db),
      linear: formatCoefficient(spec.peak_gain_linear),
      bandwidth: formatBodeFrequency(spec.bandwidth_3db_hz),
    })
    : localize(t.notchDerivedStats, {
      passband: formatBodeGain(spec.passband_gain_db),
      residual: formatBodeGain(spec.center_gain_db),
      linear: formatCoefficient(spec.center_gain_linear),
    });
  return h('div', { className: 'pfc-filter-derived' },
    h('div', { className: 'pfc-filter-derived-head' },
      h('span', { className: 'pfc-filter-derived-title' }, t.filterDerivedTitle),
      h('span', { className: 'pfc-filter-derived-freq' }, `f₀ = ${formatBodeFrequency(spec.center_frequency_hz)}`)),
    h('dl', { className: 'pfc-filter-facts' },
      h('div', null,
        h('dt', null, t.filterFactZeros),
        h('dd', null, zeroText)),
      h('div', null,
        h('dt', null, t.filterFactPoles),
        h('dd', null, poleText)),
      h('div', null,
        h('dt', null, t.filterFactCoreGain),
        h('dd', { className: 'pfc-filter-number', title: String(spec.gain) }, `K₀ = ${formatCoefficient(spec.gain)}`))),
    h('p', { className: 'pfc-filter-derived-note' }, stats));
}

function FilterDesignCard({ mode, state, updateFilter, spec, t }) {
  const isPeak = mode === 'peak';
  const values = state[mode];
  return h('div', { className: `pfc-filter-card pfc-filter-card--${mode}` },
    h('div', { className: 'pfc-filter-card-head' },
      h('div', null,
        h('h3', { className: 'pfc-filter-card-title' }, isPeak ? t.peakTitle : t.notchTitle),
        h('p', { className: 'pfc-filter-card-sub' }, isPeak ? t.peakParamNote : t.notchParamNote)),
      h('span', { className: 'pfc-filter-badge' }, t.filterOrderBadge)),
    h('div', { className: 'pfc-filter-grid' },
      h(FilterField, {
        id: `pfc-${mode}-fc`,
        label: t.filterFreqLabel,
        unit: 'Hz',
        value: values.fc,
        onChange: (value) => updateFilter(mode, { fc: value }),
      }),
      h(FilterField, {
        id: `pfc-${mode}-q`,
        label: t.filterQLabel,
        value: values.q,
        onChange: (value) => updateFilter(mode, { q: value }),
      }),
      isPeak
        ? h(FilterField, {
          id: `pfc-${mode}-gain`,
          label: t.peakGainDbLabel,
          unit: 'dB',
          value: values.gainDb,
          onChange: (value) => updateFilter(mode, { gainDb: value }),
        })
        : h(FilterField, {
          id: `pfc-${mode}-gain`,
          label: t.passbandGainDbLabel,
          unit: 'dB',
          value: values.gainDb,
          onChange: (value) => updateFilter(mode, { gainDb: value }),
        }),
      isPeak
        ? h('div', { className: 'pfc-filter-field pfc-filter-field--readonly' },
          h('span', { className: 'pfc-field-label' }, t.filterBandwidthLabel),
          h('div', { className: 'pfc-filter-readonly' }, spec ? formatBodeFrequency(spec.bandwidth_3db_hz) : '—'))
        : h(FilterField, {
          id: `pfc-${mode}-depth`,
          label: t.notchDepthDbLabel,
          unit: 'dB',
          value: values.depthDb,
          onChange: (value) => updateFilter(mode, { depthDb: value }),
        })),
    h(FilterDerived, { spec, t }));
}

function MethodPicker({ state, update, t, lang }) {
  const copy = METHOD_COPY[lang] || METHOD_COPY.zh;
  return h('div', { className: 'pfc-section' },
    h('div', { className: 'pfc-block-head' },
      h('h3', { className: 'pfc-block-title' }, t.methodTitle),
      h('span', { className: 'pfc-block-hint' }, t.methodHint)),
    h('div', { className: 'pfc-method-grid', role: 'group', 'aria-label': t.methodTitle },
      METHODS.map((id) => h('button', {
        key: id,
        type: 'button',
        className: 'pfc-method',
        'aria-pressed': state.method === id ? 'true' : 'false',
        onClick: () => update({ method: id }),
      },
      h('span', { className: 'pfc-radio', 'aria-hidden': true }),
      h('span', { className: 'pfc-method-copy' },
        h('span', { className: 'pfc-method-label' }, copy[id].label),
        h('span', { className: 'pfc-method-note' }, copy[id].note))))),
    state.method === 'tustin_prewarp' ? h('div', { className: 'pfc-prewarp' },
      h('label', { className: 'pfc-prewarp-label', htmlFor: 'pfc-prewarp-input' }, t.prewarpLabel),
      h('div', { className: 'pfc-unit-field' },
        h('input', {
          id: 'pfc-prewarp-input',
          className: 'pfc-input pfc-input--prewarp',
          type: 'text',
          inputMode: 'decimal',
          autoComplete: 'off',
          spellCheck: false,
          value: state.prewarp,
          'aria-label': t.prewarpAria,
          placeholder: '1000',
          'aria-describedby': 'pfc-prewarp-hint',
          onChange: (event) => update({ prewarp: event.target.value }),
        }),
        h('span', { className: 'pfc-unit', 'aria-hidden': true }, 'Hz')),
      h('p', { id: 'pfc-prewarp-hint', className: 'pfc-prewarp-hint' }, t.prewarpHint)) : null);
}

function RootEditor({ side, rows, setRows, onCountChange, minCount = 0, t }) {
  const isZero = side === 'zeros';
  const used = rootCost(rows);
  const sideLabel = isZero ? t.zerosTitle : t.polesTitle;
  const kindLabel = isZero ? t.sideZero : t.sidePole;

  const patchRow = (id, patch) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };
  const switchType = (row, type) => {
    if (row.type === type) return;
    setRows((current) => changeRootType(current, row.id, type));
  };

  return h('div', { className: `pfc-root-editor pfc-root-editor--${isZero ? 'zero' : 'pole'}` },
    h('div', { className: 'pfc-root-head' },
      h('div', { className: 'pfc-root-head-left' },
        h('span', { className: `pfc-root-symbol pfc-root-symbol--${isZero ? 'zero' : 'pole'}`, 'aria-hidden': true }, isZero ? '○' : '×'),
        h('span', { className: 'pfc-root-title' }, sideLabel),
        h('span', { className: 'pfc-cap', 'aria-hidden': true },
          [0, 1, 2, 3].map((i) => h('span', { key: i, className: `pfc-cap-dot${i < used ? ' pfc-cap-dot--on' : ''}` })))),
      h('div', {
        className: 'pfc-root-count-picker',
        role: 'group',
        'aria-label': localize(t.rootCountGroup, { side: sideLabel }),
      },
      h('span', { className: 'pfc-root-count-label', 'aria-hidden': true }, t.rootCountLabel),
      Array.from({ length: ROOT_LIMIT + 1 }, (_, n) => {
        const belowFloor = !isZero && n < minCount;
        return h('button', {
          key: n,
          type: 'button',
          className: 'pfc-count-btn',
          'aria-pressed': used === n ? 'true' : 'false',
          'aria-label': localize(t.rootCountButtonAria, { side: sideLabel, n }),
          disabled: belowFloor,
          title: belowFloor ? localize(t.poleCountFloor, { min: minCount }) : t.rootCountHint,
          onClick: () => onCountChange(n),
        }, String(n));
      }))),
    rows.length === 0
      ? h('div', { className: 'pfc-empty-roots' }, isZero ? t.zeroEmpty : t.poleEmpty)
      : h('div', { className: 'pfc-root-rows' },
        rows.map((row, index) => {
          const n = index + 1;
          const kindText = row.type === 'real' ? t.real : t.complex;
          const realLocked = !isZero && row.type === 'complex' && used - 1 < minCount;
          return h('div', { key: row.id, className: 'pfc-root-row' },
            h('div', { className: 'pfc-type-switch', role: 'group', 'aria-label': localize(t.rowTypeGroup, { n }) },
              h('button', {
                type: 'button',
                className: 'pfc-type-btn',
                'aria-pressed': row.type === 'real' ? 'true' : 'false',
                disabled: realLocked,
                title: realLocked ? localize(t.poleCountFloor, { min: minCount }) : undefined,
                onClick: () => switchType(row, 'real'),
              }, t.real),
              h('button', {
                type: 'button',
                className: 'pfc-type-btn',
                'aria-pressed': row.type === 'complex' ? 'true' : 'false',
                onClick: () => switchType(row, 'complex'),
              }, t.complex)),
            h('div', { className: 'pfc-row-freq' },
              h('div', { className: 'pfc-unit-field' },
                h('input', {
                  className: 'pfc-input',
                  type: 'text',
                  inputMode: 'decimal',
                  autoComplete: 'off',
                  spellCheck: false,
                  value: row.fc,
                  'aria-label': localize(t.rowFreqAria, { side: kindLabel, n, kind: kindText }),
                  placeholder: t.freqLabel,
                  onChange: (event) => patchRow(row.id, { fc: event.target.value }),
                }),
                h('span', { className: 'pfc-unit', 'aria-hidden': true }, 'Hz'))),
            row.type === 'complex' ? h('div', { className: 'pfc-row-zeta' },
              h('div', { className: 'pfc-unit-field' },
                h('span', { className: 'pfc-prefix', 'aria-hidden': true }, 'ζ'),
                h('input', {
                  className: 'pfc-input',
                  type: 'text',
                  inputMode: 'decimal',
                  autoComplete: 'off',
                  spellCheck: false,
                  value: row.zeta,
                  'aria-label': localize(t.rowZetaAria, { side: kindLabel, n }),
                  placeholder: '0.50',
                  onChange: (event) => patchRow(row.id, { zeta: event.target.value }),
                }))) : null);
        })));
}

function StatusPill({ result, t }) {
  const status = result.discrete.status;
  let text = t.statusStable;
  if (status === 'unstable') text = t.statusUnstable;
  else if (status === 'marginal') text = t.statusMarginal;
  return h('span', { className: `pfc-status pfc-status--${status}`, title: text },
    h('span', { className: 'pfc-status-dot', 'aria-hidden': true }),
    text);
}

function Metric({ label, value, sub, mono = false, title }) {
  return h('div', { className: 'pfc-metric', title: title || undefined },
    h('span', { className: 'pfc-metric-label' }, label),
    h('span', { className: `pfc-metric-value${mono ? ' pfc-metric-value--mono' : ''}` }, value),
    h('span', { className: 'pfc-metric-sub' }, sub));
}

function CoefficientTable({ result, copyState, onCopy, t }) {
  const { a, b, order } = result.discrete;
  const rows = Array.from({ length: order + 1 }, (_, k) => k);
  const copyButton = (key, label, ariaLabel, text) => {
    const state = copyState[key];
    return h('button', {
      type: 'button',
      className: `pfc-copy-btn${state === 'copied' ? ' pfc-copy-btn--done' : ''}${state === 'failed' ? ' pfc-copy-btn--fail' : ''}`,
      'aria-label': ariaLabel,
      onClick: () => onCopy(key, text),
    },
    h(Icon, { name: state === 'copied' ? 'check' : 'copy', size: 12 }),
    state === 'copied' ? t.copied : (state === 'failed' ? t.copyFailed : label));
  };
  const bodyRows = rows.map((k) => h('tr', { key: k },
    h('td', { className: 'pfc-coeff-index' }, `k = ${k}`),
    h('td', { className: 'pfc-coeff-delay' }, k === 0 ? '1' : (k === 1 ? 'z⁻¹' : `z⁻${k}`)),
    h('td', null,
      h('span', { className: 'pfc-coeff-val pfc-coeff-b', title: String(b[k]) }, formatCoefficient(b[k]))),
    h('td', null,
      h('span', { className: 'pfc-coeff-val pfc-coeff-a', title: String(a[k]) }, formatCoefficient(a[k])),
      k === 0 ? h('span', { className: 'pfc-coeff-tag' }, t.normalized) : null)));
  const table = h('table', { className: 'pfc-coeff-table' },
    h('thead', null,
      h('tr', null,
        h('th', { scope: 'col' }, t.indexCol),
        h('th', { scope: 'col' }, t.delayCol),
        h('th', { scope: 'col' }, t.bCol),
        h('th', { scope: 'col' }, t.aCol))),
    h('tbody', null, bodyRows));
  return h('div', { className: 'pfc-coeff-box' },
    h('div', { className: 'pfc-coeff-top' },
      h('div', { className: 'pfc-coeff-heading' },
        h('span', { className: 'pfc-coeff-title' }, t.coeffTitle),
        h('span', { className: 'pfc-coeff-hint' }, t.coeffHint)),
      h('div', { className: 'pfc-copy-row' },
        copyButton('a', t.copyA, t.copyAria, JSON.stringify(a)),
        copyButton('b', t.copyB, t.copyBaria, JSON.stringify(b)),
        copyButton('eq', t.copyEquation, t.copyEqAria, formatDifferenceEquation(result)))),
    h('div', { className: 'pfc-coeff-scroll' }, table));
}

function PoleZeroPlane({ result, t }) {
  const poles = result.discrete.poles || [];
  const zeros = result.discrete.zeros || [];
  const maxMagnitude = Math.max(1, ...poles.map((p) => p.magnitude || 0), ...zeros.map((p) => p.magnitude || 0));
  const scale = Math.max(1.12, maxMagnitude * 1.16);
  const center = 60;
  const unitRadius = 44 / scale;
  const project = (point) => ({
    x: center + (point.re * unitRadius),
    y: center - (point.im * unitRadius),
  });
  const axisTicks = unitRadius > 13 ? [
    h('text', { key: 'neg', className: 'pfc-z-tick', x: center - unitRadius, y: 109, textAnchor: 'middle' }, '−1'),
    h('text', { key: 'pos', className: 'pfc-z-tick', x: center + unitRadius, y: 109, textAnchor: 'middle' }, '+1'),
  ] : [];
  return h('div', { className: 'pfc-mini-card' },
    h('h4', { className: 'pfc-mini-title' }, t.planeTitle),
    h('div', { className: 'pfc-plane' },
      h('svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': t.planeAria },
        h('circle', { className: 'pfc-z-unit', cx: 60, cy: 60, r: unitRadius }),
        h('line', { className: 'pfc-z-axis', x1: 9, y1: 60, x2: 111, y2: 60 }),
        h('line', { className: 'pfc-z-axis', x1: 60, y1: 8, x2: 60, y2: 112 }),
        h('text', { className: 'pfc-z-tick', x: 107, y: 72, textAnchor: 'end' }, 'Re'),
        h('text', { className: 'pfc-z-tick', x: 65, y: 13 }, 'Im'),
        axisTicks,
        h('circle', { className: 'pfc-z-origin', cx: 60, cy: 60, r: 1.25 }),
        zeros.map((zero, index) => {
          const p = project(zero);
          return h('circle', { key: `z-${index}`, className: 'pfc-z-zero', cx: p.x, cy: p.y, r: 2.6 });
        }),
        poles.map((pole, index) => {
          const p = project(pole);
          return h('g', { key: `p-${index}`, className: 'pfc-z-pole' },
            h('line', { x1: p.x - 2.6, y1: p.y - 2.6, x2: p.x + 2.6, y2: p.y + 2.6 }),
            h('line', { x1: p.x - 2.6, y1: p.y + 2.6, x2: p.x + 2.6, y2: p.y - 2.6 }));
        })),
      h('div', { className: 'pfc-plane-legend' },
        h('div', { className: 'pfc-legend-row', title: `${t.legendZero} · ${localize(t.legendCount, { n: zeros.length })}` },
          h('span', { className: 'pfc-legend-mark pfc-legend-mark--zero', 'aria-hidden': true }, '○'),
          h('span', null, `${t.legendZero} · ${localize(t.legendCount, { n: zeros.length })}`)),
        h('div', { className: 'pfc-legend-row', title: `${t.legendPole} · ${localize(t.legendCount, { n: poles.length })}` },
          h('span', { className: 'pfc-legend-mark pfc-legend-mark--pole', 'aria-hidden': true }, '×'),
          h('span', null, `${t.legendPole} · ${localize(t.legendCount, { n: poles.length })}`)),
        h('div', { className: 'pfc-legend-row', title: t.legendUnit },
          h('span', { className: 'pfc-legend-line', 'aria-hidden': true }),
          h('span', null, t.legendUnit)))));
}

function AlertsCard({ result, lang, t }) {
  const notes = [];
  if (result.reduction && result.reduction.canceled_root_count > 0) {
    notes.push({
      key: 'reduction',
      kind: 'info',
      icon: 'info',
      text: localize(t.reductionNote, { n: result.reduction.canceled_root_count }),
    });
  }
  (result.warnings || []).forEach((warning, index) => {
    notes.push({
      key: `warning-${index}`,
      kind: warning.severity === 'error' ? 'error' : 'warning',
      icon: 'alert',
      text: localizeWarning(warning, lang),
    });
  });
  return h('div', { className: 'pfc-mini-card' },
    h('h4', { className: 'pfc-mini-title' }, t.alertsTitle),
    notes.length === 0
      ? h('div', { className: 'pfc-ok-note' }, h(Icon, { name: 'shield', size: 15 }), h('span', null, t.noWarnings))
      : h('div', { className: 'pfc-alerts' },
        notes.map((note) => h('div', { key: note.key, className: `pfc-alert pfc-alert--${note.kind}` },
          h(Icon, { name: note.icon, size: 14 }),
          h('span', null, note.text)))));
}

function BodeCard({ result, t }) {
  const model = useMemo(() => buildBodeModel(result), [result]);
  const clipSuffix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gainClipId = `pfc-gain-clip-${clipSuffix}`;
  const phaseClipId = `pfc-phase-clip-${clipSuffix}`;
  const dc = model.dc_gain;
  const dcDetail = dc.kind === 'finite'
    ? localize(t.bodeDcFiniteSub, { k: formatCoefficient(dc.coefficient) })
    : (dc.kind === 'zero' ? t.bodeDcZeroSub : t.bodeDcPoleSub);
  const [probeIndex, setProbeIndex] = useState(null);
  const frequencies = model.frequencies_hz;
  const lastIndex = frequencies.length - 1;

  useEffect(() => {
    setProbeIndex(null);
  }, [model]);

  const selectedIndex = Math.max(0, Math.min(lastIndex, probeIndex === null ? model.default_probe_index : probeIndex));
  const layout = BODE_LAYOUT;
  const plotWidth = layout.width - layout.left - layout.right;
  const gainBottom = layout.gainTop + layout.gainHeight;
  const phaseBottom = layout.phaseTop + layout.phaseHeight;
  const { min_log10: logMin, max_log10: logMax } = model.frequency_axis;
  const gainAxis = model.gain_axis;
  const phaseAxis = model.phase_axis;
  const projectX = (frequency) => {
    const ratio = (Math.log10(frequency) - logMin) / (logMax - logMin);
    return layout.left + Math.max(0, Math.min(1, ratio)) * plotWidth;
  };
  const projectGain = (value) => layout.gainTop + (gainAxis.max - value) / (gainAxis.max - gainAxis.min) * layout.gainHeight;
  const projectPhase = (value) => layout.phaseTop + (phaseAxis.max - value) / (phaseAxis.max - phaseAxis.min) * layout.phaseHeight;

  const continuousGainPath = buildBodePath(frequencies, model.continuous_gain_db, projectX, projectGain);
  const discreteGainPath = buildBodePath(frequencies, model.discrete_gain_db, projectX, projectGain);
  const continuousPhasePath = buildBodePath(frequencies, model.continuous_phase_deg, projectX, projectPhase);
  const discretePhasePath = buildBodePath(frequencies, model.discrete_phase_deg, projectX, projectPhase);

  const probeFrequency = frequencies[selectedIndex];
  const probeX = projectX(probeFrequency);
  const continuousGain = model.continuous_gain_db[selectedIndex];
  const continuousPhase = model.continuous_phase_deg[selectedIndex];
  const discreteGain = model.discrete_gain_db[selectedIndex];
  const discretePhase = model.discrete_phase_deg[selectedIndex];
  const nyquistInDomain = model.nyquist_hz >= model.frequency_axis.min_hz && model.nyquist_hz <= model.frequency_axis.max_hz;
  const nyquistX = nyquistInDomain ? projectX(model.nyquist_hz) : null;

  const indexFromPointer = (event) => {
    const svg = event.currentTarget;
    let localX;
    if (typeof svg.createSVGPoint === 'function' && typeof svg.getScreenCTM === 'function') {
      const matrix = svg.getScreenCTM();
      if (matrix) {
        const point = svg.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;
        localX = point.matrixTransform(matrix.inverse()).x;
      }
    }
    if (!Number.isFinite(localX)) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      localX = layout.left + (event.clientX - rect.left) / rect.width * layout.width;
    }
    const ratio = Math.max(0, Math.min(1, (localX - layout.left) / plotWidth));
    const targetExponent = logMin + ratio * (logMax - logMin);
    let low = 0;
    let high = lastIndex;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (Math.log10(frequencies[middle]) < targetExponent) low = middle + 1;
      else high = middle;
    }
    if (low > 0) {
      const before = Math.abs(Math.log10(frequencies[low - 1]) - targetExponent);
      const after = Math.abs(Math.log10(frequencies[low]) - targetExponent);
      if (before <= after) low -= 1;
    }
    setProbeIndex(low);
  };

  const handleKeyDown = (event) => {
    let next = selectedIndex;
    switch (event.key) {
      case 'ArrowLeft':
        next -= 1;
        break;
      case 'ArrowRight':
        next += 1;
        break;
      case 'PageUp':
        next += 10;
        break;
      case 'PageDown':
        next -= 10;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = lastIndex;
        break;
      case 'Escape':
        setProbeIndex(null);
        return;
      default:
        return;
    }
    event.preventDefault();
    setProbeIndex(Math.max(0, Math.min(lastIndex, next)));
  };

  const probeDot = (value, project, panel, series) => (
    Number.isFinite(value)
      ? h('circle', {
        cx: probeX,
        cy: project(value),
        r: series === 'discrete' ? 2.9 : 3.3,
        className: `pfc-bode-dot pfc-bode-dot--${panel} pfc-bode-dot--${series}`,
      })
      : null
  );
  const gainClip = `url(#${gainClipId})`;
  const phaseClip = `url(#${phaseClipId})`;

  return h('section', { className: 'pfc-bode-card', 'aria-label': t.bodeTitle },
    h('div', { className: 'pfc-bode-head' },
      h('div', { className: 'pfc-bode-heading' },
        h('h3', { className: 'pfc-bode-title' }, t.bodeTitle),
        h('p', { className: 'pfc-bode-sub' }, t.bodeSub)),
      h('div', {
        className: `pfc-bode-dc pfc-bode-dc--${dc.kind}`,
        title: t.bodeDcHint,
        'data-bode-dc-kind': dc.kind,
        'data-bode-dc-gain-db': String(dc.gain_db),
      },
      h('div', { className: 'pfc-bode-dc-main' },
        h('span', { className: 'pfc-bode-dc-label' }, t.bodeDcLabel),
        h('strong', { className: 'pfc-bode-dc-value' }, formatBodeGain(dc.gain_db)),
        dc.kind === 'finite' ? h('em', { className: 'pfc-bode-dc-phase' }, `∠${formatBodePhase(dc.phase_deg)}`) : null),
      h('small', { className: 'pfc-bode-dc-sub' }, dcDetail)),
      h('div', { className: 'pfc-bode-readout', 'aria-live': 'polite' },
        h('div', { className: 'pfc-bode-readout-head' },
          h('span', null, t.bodeProbe),
          h('strong', { 'data-bode-probe-frequency': String(probeFrequency) }, formatBodeFrequency(probeFrequency))),
        h('div', { className: 'pfc-bode-readout-row' },
          h('span', { className: 'pfc-bode-readout-name' }, t.bodeContinuousShort),
          h('span', { className: 'pfc-bode-readout-metric' },
            h('b', null, formatBodeGain(continuousGain)),
            h('em', null, formatBodePhase(continuousPhase)))),
        h('div', { className: 'pfc-bode-readout-row' },
          h('span', { className: 'pfc-bode-readout-name' }, t.bodeDiscreteShort),
          h('span', { className: 'pfc-bode-readout-metric' },
            h('b', null, discreteGain == null ? '—' : formatBodeGain(discreteGain)),
            h('em', null, discretePhase == null ? '—' : formatBodePhase(discretePhase)))))),
    h('div', { className: 'pfc-bode-legend' },
      h('span', { className: 'pfc-bode-legend-item' },
        h('i', { className: 'pfc-bode-swatch pfc-bode-swatch--continuous', 'aria-hidden': true }),
        t.bodeContinuous),
      h('span', { className: 'pfc-bode-legend-item' },
        h('i', { className: 'pfc-bode-swatch pfc-bode-swatch--discrete', 'aria-hidden': true }),
        t.bodeDiscrete),
      nyquistInDomain ? h('span', { className: 'pfc-bode-legend-item' },
        h('i', { className: 'pfc-bode-swatch pfc-bode-swatch--nyquist', 'aria-hidden': true }),
        `${t.bodeNyquist} ${formatBodeFrequency(model.nyquist_hz)}`) : null),
    h('svg', {
      className: 'pfc-bode-svg',
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: 'application',
      tabIndex: 0,
      'aria-label': `${t.bodeAria} ${t.bodeHint}`,
      onPointerMove: indexFromPointer,
      onPointerDown: indexFromPointer,
      onPointerLeave: (event) => {
        if (event.pointerType !== 'touch') setProbeIndex(null);
      },
      onPointerCancel: () => setProbeIndex(null),
      onKeyDown: handleKeyDown,
      onBlur: () => setProbeIndex(null),
    },
    h('defs', null,
      h('clipPath', { id: gainClipId },
        h('rect', { x: layout.left, y: layout.gainTop, width: plotWidth, height: layout.gainHeight, rx: 8 })),
      h('clipPath', { id: phaseClipId },
        h('rect', { x: layout.left, y: layout.phaseTop, width: plotWidth, height: layout.phaseHeight, rx: 8 }))),
    h('rect', { className: 'pfc-bode-plot-bg', x: layout.left, y: layout.gainTop, width: plotWidth, height: layout.gainHeight, rx: 8 }),
    h('rect', { className: 'pfc-bode-plot-bg', x: layout.left, y: layout.phaseTop, width: plotWidth, height: layout.phaseHeight, rx: 8 }),
    h('text', { className: 'pfc-bode-axis-title pfc-bode-axis-title--gain', x: 6, y: 15 }, t.bodeGainAxis),
    h('text', { className: 'pfc-bode-axis-title pfc-bode-axis-title--phase', x: 6, y: 160 }, t.bodePhaseAxis),
    gainAxis.ticks.map((tick) => {
      const y = projectGain(tick.value);
      return h('g', { key: `gain-tick-${tick.value}` },
        h('line', { className: 'pfc-bode-grid', x1: layout.left, x2: layout.left + plotWidth, y1: y, y2: y }),
        h('text', { className: 'pfc-bode-tick', x: layout.left - 7, y: y + 3.2, textAnchor: 'end' }, tick.label));
    }),
    phaseAxis.ticks.map((tick) => {
      const y = projectPhase(tick.value);
      return h('g', { key: `phase-tick-${tick.value}` },
        h('line', { className: 'pfc-bode-grid', x1: layout.left, x2: layout.left + plotWidth, y1: y, y2: y }),
        h('text', { className: 'pfc-bode-tick', x: layout.left - 7, y: y + 3.2, textAnchor: 'end' }, tick.label));
    }),
    model.frequency_axis.ticks.map((tick) => {
      const x = projectX(tick.frequencyHz);
      return h('g', { key: `frequency-tick-${tick.label}` },
        h('line', { className: 'pfc-bode-grid', x1: x, x2: x, y1: layout.gainTop, y2: gainBottom }),
        h('line', { className: 'pfc-bode-grid', x1: x, x2: x, y1: layout.phaseTop, y2: phaseBottom }),
        h('text', { className: 'pfc-bode-tick', x, y: phaseBottom + 16, textAnchor: 'middle' }, tick.label));
    }),
    nyquistX !== null ? h('g', { key: 'nyquist-line' },
      h('line', { className: 'pfc-bode-nyquist', x1: nyquistX, x2: nyquistX, y1: layout.gainTop, y2: gainBottom }),
      h('line', { className: 'pfc-bode-nyquist', x1: nyquistX, x2: nyquistX, y1: layout.phaseTop, y2: phaseBottom })) : null,
    h('g', { className: 'pfc-bode-probe-layer', 'clipPath': gainClip, 'aria-hidden': true },
      h('path', { className: 'pfc-bode-line pfc-bode-line--gain pfc-bode-line--discrete', d: discreteGainPath }),
      h('path', { className: 'pfc-bode-line pfc-bode-line--gain pfc-bode-line--continuous', d: continuousGainPath }),
      h('line', { className: 'pfc-bode-probe', x1: probeX, x2: probeX, y1: layout.gainTop, y2: gainBottom }),
      probeDot(continuousGain, projectGain, 'gain', 'continuous'),
      probeDot(discreteGain, projectGain, 'gain', 'discrete')),
    h('g', { className: 'pfc-bode-probe-layer', 'clipPath': phaseClip, 'aria-hidden': true },
      h('path', { className: 'pfc-bode-line pfc-bode-line--phase pfc-bode-line--discrete', d: discretePhasePath }),
      h('path', { className: 'pfc-bode-line pfc-bode-line--phase pfc-bode-line--continuous', d: continuousPhasePath }),
      h('line', { className: 'pfc-bode-probe', x1: probeX, x2: probeX, y1: layout.phaseTop, y2: phaseBottom }),
      probeDot(continuousPhase, projectPhase, 'phase', 'continuous'),
      probeDot(discretePhase, projectPhase, 'phase', 'discrete'))),
    h('p', { className: 'pfc-bode-hint' }, model.gain_axis.span_limited ? `${t.bodeHint} ${t.bodeGainClipHint}` : t.bodeHint));
}

function ResultCard({ result, t, lang, copyState, onCopy }) {
  const d = result.discrete;
  const methodCopy = (METHOD_COPY[lang] || METHOD_COPY.zh)[result.method];
  const methodName = methodCopy ? methodCopy.label : result.method;
  return h('section', { className: 'pfc-card', 'aria-label': t.resultTitle },
    h('div', { className: 'pfc-section-head' },
      h('div', null,
        h('div', { className: 'pfc-step' }, t.resultKicker),
        h('h2', { className: 'pfc-section-title' }, t.resultTitle),
        h('p', { className: 'pfc-section-sub' }, t.resultSub)),
      h(StatusPill, { result, t })),
    h('div', { className: 'pfc-equation' },
      h('div', { className: 'pfc-eq-label' }, t.equationLabel),
      h('div', { className: 'pfc-eq-main' }, result.summary),
      h('div', { className: 'pfc-eq-diff' },
        h('span', null, t.diffEquationLabel),
        h('code', null, formatDifferenceEquation(result)))),
    h('div', { className: 'pfc-metrics' },
      h(Metric, { label: t.metricOrder, value: String(d.order), sub: t.metricOrderSub }),
      h(Metric, {
        label: t.metricRho,
        value: formatCoefficient(d.spectral_radius),
        sub: t.metricRhoSub,
        title: String(d.spectral_radius),
      }),
      h(Metric, {
        label: t.metricTs,
        value: formatCoefficient(result.sampling_period_s),
        sub: localize(t.metricTsSub, {
          fs: formatCoefficient(result.sampling_frequency_hz),
          nyq: formatCoefficient(result.nyquist_hz),
        }),
        title: `${formatCoefficient(result.sampling_period_s)} s`,
      }),
      h(Metric, {
        label: t.metricB0,
        value: formatCoefficient(d.direct_feedthrough),
        sub: t.metricB0Sub,
        mono: true,
        title: String(d.direct_feedthrough),
      })),
    h(BodeCard, { result, t }),
    h(CoefficientTable, { result, copyState, onCopy, t }),
    h('div', { className: 'pfc-lower' },
      h(PoleZeroPlane, { result, t }),
      h(AlertsCard, { result, lang, t })),
    h('p', { className: 'pfc-footnote' },
      h('strong', null, localize(t.methodFootnote, { method: methodName })),
      ' · ',
      t.stabilityFootnote));
}

function ErrorCard({ error, t }) {
  return h('section', { className: 'pfc-card', 'aria-live': 'polite', 'aria-atomic': 'true' },
    h('div', { className: 'pfc-section-head' },
      h('div', null,
        h('div', { className: 'pfc-step' }, t.resultKicker),
        h('h2', { className: 'pfc-section-title' }, t.resultTitle))),
    h('div', { className: 'pfc-error-box' },
      h('span', { className: 'pfc-error-icon', 'aria-hidden': true }, h(Icon, { name: 'alert', size: 16 })),
      h('div', null,
        h('strong', null, t.errorTitle),
        h('p', null, localizeError(error, t === TEXT.zh ? 'zh' : 'en')),
        h('p', { className: 'pfc-error-help' }, t.errorHelp),
        error && error.code ? h('code', { className: 'pfc-error-code' }, error.code) : null)));
}

export function FeedbackControlApp(props) {
  const { layout, locale } = props || {};
  const [lang, setLang] = useState(() => loadLanguage(locale));
  const [state, setState] = useState(exampleState);
  const [copyState, setCopyState] = useState({});
  const timerRef = useRef(null);
  const t = TEXT[lang] || TEXT.zh;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Language preference is optional.
    }
  }, [lang]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const update = useCallback((patch) => {
    setState((current) => ({ ...current, ...patch }));
  }, []);
  const updateFilter = useCallback((mode, patch) => {
    setState((current) => ({ ...current, [mode]: { ...current[mode], ...patch } }));
  }, []);
  const setZeros = useCallback((updateRows) => {
    setState((current) => {
      const zeros = typeof updateRows === 'function' ? updateRows(current.zeros) : updateRows;
      const zerosCost = rootCost(zeros);
      const polesCost = rootCost(current.poles);
      const poles = zerosCost > polesCost ? resizeRootRows(current.poles, zerosCost, 'poles') : current.poles;
      return { ...current, zeros, poles };
    });
  }, []);
  const setPoles = useCallback((updateRows) => {
    setState((current) => {
      const zerosCost = rootCost(current.zeros);
      const updated = typeof updateRows === 'function' ? updateRows(current.poles) : updateRows;
      const poles = rootCost(updated) < zerosCost ? resizeRootRows(updated, zerosCost, 'poles') : updated;
      return { ...current, poles };
    });
  }, []);
  const setZeroCount = useCallback((count) => {
    setState((current) => {
      const zeros = resizeRootRows(current.zeros, count, 'zeros');
      const zerosCost = rootCost(zeros);
      const poles = rootCost(current.poles) < zerosCost
        ? resizeRootRows(current.poles, zerosCost, 'poles')
        : current.poles;
      return { ...current, zeros, poles };
    });
  }, []);
  const setPoleCount = useCallback((count) => {
    setState((current) => {
      const minimum = rootCost(current.zeros);
      const target = Math.max(minimum, count);
      return { ...current, poles: resizeRootRows(current.poles, target, 'poles') };
    });
  }, []);

  const computation = useMemo(() => {
    try {
      const computed = computeDesign(state);
      return { result: computed.result, filterSpec: computed.filterSpec, error: null };
    } catch (error) {
      return { result: null, filterSpec: null, error };
    }
  }, [state]);

  const handleCopy = useCallback(async (key, text) => {
    const copied = await writeClipboard(text);
    setCopyState((current) => ({ ...current, [key]: copied ? 'copied' : 'failed' }));
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopyState((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }, COPY_RESET_MS);
  }, []);

  const loadExample = useCallback(() => {
    setState(exampleState(state.designMode));
    setCopyState({});
  }, [state.designMode]);

  const isManual = state.designMode === 'manual';
  const modelNote = isManual
    ? t.modelNote
    : state.designMode === 'peak'
      ? t.peakModelNote
      : t.notchModelNote;

  return h('div', { className: 'pfc-root', 'data-pe-feedback-control': 'true' },
    h('style', null, CSS),
    h('div', { className: 'pfc-shell' },
      h('header', { className: 'pfc-hero' },
        h('div', { className: 'pfc-hero-main' },
          h('div', { className: 'pfc-brandmark' }, h(BrandMark)),
          h('div', { className: 'pfc-brand-copy' },
            h('div', { className: 'pfc-kicker' }, t.kicker),
            h('h1', null, t.title),
            h('p', { className: 'pfc-hero-sub' }, t.subtitle))),
        h('div', { className: 'pfc-hero-side' },
          h('div', { className: 'pfc-hero-actions' },
            layout && typeof layout.selectPanel === 'function' ? h('button', {
              type: 'button',
              className: 'pfc-ghost-btn pfc-back-btn',
              onClick: () => layout.selectPanel(null),
            }, '← ', t.backToChat) : null,
            h('button', {
              type: 'button',
              className: 'pfc-ghost-btn pfc-lang-btn',
              'aria-label': lang === 'zh' ? 'Switch to English' : '切换到中文',
              onClick: () => setLang((current) => (current === 'zh' ? 'en' : 'zh')),
            }, lang === 'zh' ? 'EN' : '中文')),
          h('div', { className: 'pfc-hero-facts' },
            h('div', { className: 'pfc-fact' },
              h('strong', null, '0–4'),
              h('span', null, `${t.zerosTitle} / ${t.polesTitle}`)),
            h('div', { className: 'pfc-fact' },
              h('strong', null, String(METHODS.length)),
              h('span', null, t.factMethods)),
            h('div', { className: 'pfc-fact' },
              h('strong', null, lang === 'zh' ? '实时' : 'Live'),
              h('span', null, t.factAuto))))),
      h('main', { className: 'pfc-grid' },
        h('section', { className: 'pfc-card', 'aria-label': t.inputTitle },
          h('div', { className: 'pfc-section-head' },
            h('div', null,
              h('div', { className: 'pfc-step' }, t.inputKicker),
              h('h2', { className: 'pfc-section-title' }, t.inputTitle),
              h('p', { className: 'pfc-section-sub' }, t.inputSub)),
            h('button', { type: 'button', className: 'pfc-ghost-btn', onClick: loadExample },
              h(Icon, { name: 'reset', size: 13 }),
              t.loadExample)),
          h(DesignModePicker, { mode: state.designMode, update, t }),
          h(SamplingCard, { state, update, t, lang, showGain: isManual }),
          isManual ? null : h(FilterDesignCard, {
            mode: state.designMode,
            state,
            updateFilter,
            spec: computation.filterSpec,
            t,
          }),
          h(MethodPicker, { state, update, t, lang }),
          h('div', { className: 'pfc-model-note' },
            h('span', { className: 'pfc-model-tag' }, 'MODEL'),
            h('span', null, modelNote)),
          isManual ? h('div', { className: 'pfc-section' },
            h(RootEditor, {
              side: 'zeros',
              rows: state.zeros,
              setRows: setZeros,
              onCountChange: setZeroCount,
              t,
            }),
            h(RootEditor, {
              side: 'poles',
              rows: state.poles,
              setRows: setPoles,
              onCountChange: setPoleCount,
              minCount: rootCost(state.zeros),
              t,
            }),
            h('p', { className: 'pfc-limit-hint' }, t.rootLimitHint)) : null),
        h('div', { 'aria-live': 'polite', 'aria-atomic': 'true' },
          computation.error
            ? h(ErrorCard, { error: computation.error, t })
            : h(ResultCard, {
              result: computation.result,
              t,
              lang,
              copyState,
              onCopy: handleCopy,
            })))));
}

const PANEL_ID = 'pe-feedback-control';
const NS = 'pe-feedback-control';

function PanelIcon(props) {
  const size = (props && props.size) || 18;
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    style: { display: 'block' },
  },
  h('rect', { x: 2.7, y: 2.7, width: 18.6, height: 18.6, rx: 5.2, strokeWidth: 1.25, opacity: '.5' }),
  h('path', { d: 'M4 16h4l2-8 4 12 3-11h4' }));
}

export const inject = ['slots', 'locale', 'layout'];

export function apply(ctx) {
  const t = ctx.locale.bind(NS);
  ctx.effect(() => {
    const disposeEn = ctx.locale.register(NS, 'en', { panelLabel: 'Feedback Control' });
    const disposeZh = ctx.locale.register(NS, 'zh', { panelLabel: '反馈控制' });
    return () => {
      disposeZh();
      disposeEn();
    };
  });
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    inject: () => ({ layout: ctx.layout, locale: ctx.locale }),
  }, FeedbackControlApp));
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 21,
    label: () => t('panelLabel'),
  }, PanelIcon));
}

export default { inject, apply };
