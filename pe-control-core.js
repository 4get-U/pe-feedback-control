/**
 * pe-control-core.js
 * Continuous zero-pole compensator builder + six exact discretization paths.
 *
 * Shared by the browser panel (bundled into client.js) and the DSH host tool
 * (imported by index.js). No third-party import, no DOM, no Node API.
 *
 * Convention
 * ----------
 *   Gc(s) = K * product(1 + s/wz) * product(1 + 2*zeta*s/wn + s^2/wn^2)
 *               / [product(1 + s/wp) * product(1 + 2*zeta*s/wn + s^2/wn^2)]
 *   Real zero/pole: s = -w, or s = 0 when frequency_hz = 0 (origin).
 *   Complex pair:   s = -zeta*wn +/- j*wn*sqrt(1-zeta^2), 0 <= zeta < 1.
 *
 * Output
 * ------
 *   Gd(z) = (b[0] + b[1] z^-1 + ... + b[n] z^-n)
 *           / (1 + a[1] z^-1 + ... + a[n] z^-n)
 *   => y[k] = sum_i b[i] u[k-i] - sum_i a[i] y[k-i]
 *   The same arrays are the usual descending-z polynomial coefficient arrays
 *   A(z) = a[0] z^n + ... + a[n], B(z) = b[0] z^n + ... + b[n].
 */

export const METHOD_IDS = Object.freeze([
  'tustin',
  'tustin_prewarp',
  'backward_euler',
  'forward_euler',
  'zoh',
  'matched',
]);

export const METHOD_INFO = Object.freeze({
  tustin: {
    label_zh: '双线性变换（Tustin）',
    label_en: 'Bilinear transform (Tustin)',
    short_zh: '频率轴压缩，设计频率需预畸变或接受翘曲',
  },
  tustin_prewarp: {
    label_zh: '预畸变双线性（Prewarped Tustin）',
    label_en: 'Prewarped bilinear transform',
    short_zh: '在指定预畸变频率处保持幅值/相位与连续域一致',
  },
  backward_euler: {
    label_zh: '后向欧拉（Backward Euler）',
    label_en: 'Backward Euler',
    short_zh: 's = (1 − z⁻¹)/T，数值阻尼较大，稳定域较宽',
  },
  forward_euler: {
    label_zh: '前向欧拉（Forward Euler）',
    label_en: 'Forward Euler',
    short_zh: 's = (z − 1)/T，可能把快速极点推出单位圆，需检查稳定性',
  },
  zoh: {
    label_zh: '零阶保持等效（ZOH）',
    label_en: 'Zero-order hold equivalent',
    short_zh: '精确保持阶跃采样点响应，相当于 (1 − z⁻¹)·𝒵{G(s)/s}',
  },
  matched: {
    label_zh: '匹配零极点法（MPZ）',
    label_en: 'Matched pole–zero (MPZ)',
    short_zh: '有限零极点按 z = e^{sT} 映射；r−1 个零点放 z=−1，保留一拍延迟；低频增益匹配',
  },
});

export class DesignError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'DesignError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

const MAX_ROOTS = 4;
const REL_EPS = 1e-12;
const POLISH_EPS = 1e-14;
const STABILITY_TOL = 1e-9;
const TWO_PI = 2 * Math.PI;

function fail(code, message, details) {
  throw new DesignError(code, message, details);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function nearlyEqual(a, b, rel = REL_EPS, abs = 0) {
  return Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b), 1e-300));
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

function normalizeRootRows(rows, side) {
  const isZero = side === 'zero';
  const label = isZero ? '零点' : '极点';
  const field = isZero ? 'zeros' : 'poles';
  if (!Array.isArray(rows)) {
    fail('invalid_rows', `${field} 必须是数组（最多 4 行，每行 1 个实根或一对共轭复根）。`, { field });
  }
  if (rows.length > MAX_ROOTS) {
    fail(`too_many_${field}`, `${label}行数不能超过 4。`, { field, count: rows.length });
  }
  let rootCount = 0;
  const normalized = rows.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      fail('invalid_row', `${label}第 ${index + 1} 行不是有效对象。`, { field, index });
    }
    const type = row.type === undefined ? 'real' : String(row.type);
    if (type !== 'real' && type !== 'complex') {
      fail('invalid_root_type', `${label}第 ${index + 1} 行的类型必须是 real 或 complex。`, { field, index });
    }
    const frequency = row.frequency_hz;
    if (!isFiniteNumber(frequency) || frequency < 0) {
      fail('invalid_frequency', `${label}第 ${index + 1} 行的频率必须是非负有限数值（单位 Hz）。`, { field, index });
    }
    const roots = type === 'complex' ? 2 : 1;
    rootCount += roots;
    if (rootCount > MAX_ROOTS) {
      fail(
        `too_many_${field}`,
        `${label}总数不能超过 ${MAX_ROOTS} 个（共轭复根占 2 个）。当前第 ${index + 1} 行已超出。`,
        { field, index, root_count: rootCount },
      );
    }
    if (type === 'complex') {
      if (!(frequency > 0)) {
        fail('invalid_frequency', `${label}第 ${index + 1} 行为共轭复根，自然频率必须大于 0 Hz。`, { field, index });
      }
      const zetaRaw = row.damping_ratio === undefined || row.damping_ratio === null ? 0.5 : row.damping_ratio;
      const zeta = zetaRaw;
      if (!isFiniteNumber(zeta) || zeta < 0 || zeta >= 1) {
        fail(
          'invalid_damping',
          `${label}第 ${index + 1} 行的阻尼比 ζ 必须满足 0 ≤ ζ < 1（ζ = 1 请改用两个实根输入）。`,
          { field, index },
        );
      }
      return { type, frequency_hz: frequency, damping_ratio: zeta, roots, side, index };
    }
    return { type, frequency_hz: frequency, damping_ratio: 0, roots, side, index };
  });
  return { rows: normalized, rootCount };
}

function validateInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    fail('invalid_input', '缺少设计参数。');
  }
  const fs = input.sampling_frequency_hz;
  if (!isFiniteNumber(fs) || !(fs > 0)) {
    fail('invalid_sampling_frequency', '采样频率 fs 必须为大于 0 的有限数值（Hz）。');
  }
  const T = 1 / fs;
  if (!isFiniteNumber(T) || !(T > 0)) {
    fail('invalid_sampling_frequency', '采样周期 T = 1/fs 超出可计算的数值范围。');
  }
  const gain = input.gain;
  if (!isFiniteNumber(gain) || gain === 0) {
    fail('invalid_gain', '增益 K 必须为非零有限数值（不能为 0）。');
  }
  const method = input.method;
  if (!METHOD_IDS.includes(method)) {
    fail('invalid_method', `不支持的离散化方法：${String(method)}。`, { available_methods: METHOD_IDS });
  }
  const zNorm = normalizeRootRows(input.zeros, 'zero');
  const pNorm = normalizeRootRows(input.poles, 'pole');
  if (zNorm.rootCount > pNorm.rootCount) {
    fail(
      'improper_transfer_function',
      `连续传递函数必须为真分式或有理真分式：零点总数（${zNorm.rootCount}）不能大于极点总数（${pNorm.rootCount}）。`,
      { zero_count: zNorm.rootCount, pole_count: pNorm.rootCount },
    );
  }
  let prewarp = null;
  let bilinearConstant = null;
  const nyquist = fs / 2;
  if (method === 'tustin_prewarp') {
    const raw = input.prewarp_frequency_hz === undefined || input.prewarp_frequency_hz === null
      ? fs / 10
      : input.prewarp_frequency_hz;
    if (!isFiniteNumber(raw) || !(raw > 0)) {
      fail('invalid_prewarp_frequency', '预畸变频率必须为大于 0 的有限数值（Hz）。');
    }
    if (!(raw < nyquist)) {
      fail(
        'prewarp_out_of_range',
        `预畸变频率必须严格小于 Nyquist 频率 fs/2 = ${formatCompact(nyquist)} Hz。`,
        { prewarp_frequency_hz: raw, nyquist_hz: nyquist },
      );
    }
    prewarp = raw;
    const omegaW = TWO_PI * prewarp;
    bilinearConstant = omegaW / Math.tan(omegaW * T / 2);
    if (!isFiniteNumber(bilinearConstant) || !(bilinearConstant > 0)) {
      fail('numerical_range', '预畸变频率过于接近 Nyquist 频率，双线性常数无法稳定计算，请降低预畸变频率。');
    }
  }
  return {
    fs,
    T,
    gain,
    method,
    zeros: zNorm.rows,
    poles: pNorm.rows,
    prewarp,
    bilinearConstant,
    nyquist,
  };
}

/* -------------------------------------------------------------------------- */
/* Polynomial and matrix utilities                                            */
/* -------------------------------------------------------------------------- */

function multiplyPoly(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] === 0) continue;
    for (let j = 0; j < b.length; j += 1) {
      if (b[j] === 0) continue;
      out[i + j] += a[i] * b[j];
    }
  }
  return out;
}

function addScaledPoly(target, source, scale) {
  const len = Math.max(target.length, source.length);
  const out = new Array(len).fill(0);
  for (let i = 0; i < len; i += 1) {
    out[i] = (target[i] || 0) + scale * (source[i] || 0);
  }
  return out;
}

function polyPow(base, exponent) {
  let out = [1];
  for (let i = 0; i < exponent; i += 1) out = multiplyPoly(out, base);
  return out;
}

function evaluatePoly(poly, x) {
  let value = 0;
  for (let i = poly.length - 1; i >= 0; i -= 1) value = value * x + poly[i];
  return value;
}

function maxAbs(values) {
  let max = 0;
  for (const value of values) {
    const a = Math.abs(value);
    if (a > max) max = a;
  }
  return max;
}

function assertFiniteVector(values, what) {
  for (const value of values) {
    if (!Number.isFinite(value)) {
      fail('numerical_overflow', `${what} 出现非有限数值；请检查频率、增益与采样频率的数量级。`);
    }
  }
}

function multiplyMatrices(a, b) {
  const n = a.length;
  const out = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < n; k += 1) {
      const aik = a[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < n; j += 1) out[i][j] += aik * b[k][j];
    }
  }
  return out;
}

function identityMatrix(n) {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

function matrixMaxAbs(matrix) {
  let max = 0;
  for (const row of matrix) {
    for (const value of row) {
      const a = Math.abs(value);
      if (a > max) max = a;
    }
  }
  return max;
}

/**
 * Matrix exponential by scaling-and-squaring with a Taylor series on a matrix
 * whose infinity norm is <= 0.5. The matrices here are at most 5 x 5.
 */
function matrixExp(matrix) {
  const n = matrix.length;
  let norm = 0;
  for (const row of matrix) {
    let sum = 0;
    for (const value of row) sum += Math.abs(value);
    if (sum > norm) norm = sum;
  }
  const squarings = norm > 0 ? Math.max(0, Math.ceil(Math.log2(norm)) + 1) : 0;
  const scale = Math.pow(2, squarings);
  const scaled = matrix.map((row) => row.map((value) => value / scale));
  let term = identityMatrix(n);
  let result = identityMatrix(n);
  for (let k = 1; k <= 24; k += 1) {
    term = multiplyMatrices(term, scaled).map((row) => row.map((value) => value / k));
    result = result.map((row, i) => row.map((value, j) => value + term[i][j]));
  }
  for (let i = 0; i < squarings; i += 1) result = multiplyMatrices(result, result);
  return result;
}

function matrixVector(matrix, vector) {
  return matrix.map((row) => row.reduce((sum, value, j) => sum + value * vector[j], 0));
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

/* -------------------------------------------------------------------------- */
/* Continuous model                                                           */
/* -------------------------------------------------------------------------- */

function sameFactor(zero, pole) {
  if (zero.type !== pole.type) return false;
  if (zero.type === 'real') {
    if (zero.frequency_hz === 0 || pole.frequency_hz === 0) {
      return zero.frequency_hz === 0 && pole.frequency_hz === 0;
    }
    return nearlyEqual(zero.frequency_hz, pole.frequency_hz);
  }
  return nearlyEqual(zero.frequency_hz, pole.frequency_hz)
    && Math.abs(zero.damping_ratio - pole.damping_ratio) <= REL_EPS;
}

function cancelCommonFactors(zeros, poles) {
  const remainingZeros = zeros.slice();
  const remainingPoles = poles.slice();
  let canceledRootCount = 0;
  for (let i = remainingZeros.length - 1; i >= 0; i -= 1) {
    const zi = remainingZeros[i];
    const match = remainingPoles.findIndex((pole) => sameFactor(zi, pole));
    if (match >= 0) {
      remainingZeros.splice(i, 1);
      remainingPoles.splice(match, 1);
      canceledRootCount += zi.roots;
    }
  }
  return { zeros: remainingZeros, poles: remainingPoles, canceledRootCount };
}

function multiplyFactor(poly, row) {
  if (row.type === 'real') {
    if (row.frequency_hz === 0) return multiplyPoly(poly, [0, 1]);
    const omega = TWO_PI * row.frequency_hz;
    return multiplyPoly(poly, [1, 1 / omega]);
  }
  const omega = TWO_PI * row.frequency_hz;
  const zeta = row.damping_ratio;
  return multiplyPoly(poly, [1, 2 * zeta / omega, 1 / (omega * omega)]);
}

function continuousRoots(rows) {
  const roots = [];
  for (const row of rows) {
    if (row.type === 'real') {
      roots.push({ re: row.frequency_hz === 0 ? 0 : -TWO_PI * row.frequency_hz, im: 0 });
    } else {
      const omega = TWO_PI * row.frequency_hz;
      const re = -row.damping_ratio * omega;
      const im = omega * Math.sqrt(Math.max(0, 1 - row.damping_ratio * row.damping_ratio));
      roots.push({ re, im }, { re, im: -im });
    }
  }
  return roots;
}

function buildContinuousModel(cfg) {
  const reduced = cancelCommonFactors(cfg.zeros, cfg.poles);
  let N = [1];
  let D = [1];
  for (const row of reduced.zeros) N = multiplyFactor(N, row);
  for (const row of reduced.poles) D = multiplyFactor(D, row);
  N = N.map((value) => value * cfg.gain);
  assertFiniteVector(N, '连续域分子 N(s)');
  assertFiniteVector(D, '连续域分母 D(s)');
  if (N.every((value) => value === 0) || D.every((value) => value === 0)) {
    fail('numerical_underflow', '连续传递函数系数下溢为零，请调整增益或频率的数量级。');
  }
  if (!(D[D.length - 1] > 0)) {
    fail('numerical_range', '连续域分母最高次系数异常（应为正有限数）。');
  }
  const n = D.length - 1;
  const m = N.length - 1;
  if (m > n) {
    fail('improper_transfer_function', '化简后的连续传递函数不是真分式或有理真分式。');
  }
  return {
    ...reduced,
    gain: cfg.gain,
    N,
    D,
    n,
    m,
  };
}

/* -------------------------------------------------------------------------- */
/* Discretization transforms                                                  */
/* -------------------------------------------------------------------------- */

/**
 * For s = (a0 + a1*x)/(b0 + b1*x), return
 *   numerator   = sum_i N_i a(x)^i b(x)^(n-i)
 *   denominator = sum_i D_i a(x)^i b(x)^(n-i)
 * where n = deg D. Common powers of b(x) are cancelled.
 */
function substituteFraction(poly, n, a, b) {
  let out = [0];
  for (let i = 0; i < poly.length; i += 1) {
    if (poly[i] === 0) continue;
    const term = multiplyPoly(polyPow(a, i), polyPow(b, n - i));
    out = addScaledPoly(out, term, poly[i]);
  }
  return out;
}

/* ------------------------- ZOH: modal partial fractions ------------------- */

const zohZero = () => ({ re: 0, im: 0 });
const zohReal = (value) => ({ re: value, im: 0 });
const zohScale = (value, scalar) => ({ re: value.re * scalar, im: value.im * scalar });

function zohExp(value) {
  const decay = Math.exp(value.re);
  return { re: decay * Math.cos(value.im), im: decay * Math.sin(value.im) };
}

function zohSeriesMultiply(a, b, length) {
  const out = Array.from({ length }, zohZero);
  for (let i = 0; i < a.length && i < length; i += 1) {
    for (let j = 0; j < b.length && i + j < length; j += 1) {
      out[i + j] = cAdd(out[i + j], cMul(a[i], b[j]));
    }
  }
  return out;
}

/** Taylor series in eps of one normalized factor at s = p + eps. */
function zohFactorSeries(row, p, length) {
  const out = Array.from({ length }, zohZero);
  if (row.type === 'real') {
    if (row.frequency_hz === 0) {
      if (length > 0) out[0] = p;
      if (length > 1) out[1] = zohReal(1);
      return out;
    }
    const omega = TWO_PI * row.frequency_hz;
    if (length > 0) out[0] = cAdd(zohReal(1), zohScale(p, 1 / omega));
    if (length > 1) out[1] = zohReal(1 / omega);
    return out;
  }
  const omega = TWO_PI * row.frequency_hz;
  const zeta = row.damping_ratio;
  const a2 = 1 / (omega * omega);
  const a1 = (2 * zeta) / omega;
  if (length > 0) {
    out[0] = cAdd(cAdd(zohReal(1), zohScale(p, a1)), zohScale(cMul(p, p), a2));
  }
  if (length > 1) out[1] = cAdd(zohReal(a1), zohScale(p, 2 * a2));
  if (length > 2) out[2] = zohReal(a2);
  return out;
}

function zohIntegralMoment(p, T, k) {
  const z = cMul(p, zohReal(T));
  const tPow = Math.pow(T, k + 1);
  let factorial = 1;
  for (let j = 1; j <= k; j += 1) factorial *= j;
  if (cAbs(z) <= 12) {
    // I_k = T^(k+1)/k! * sum_{r>=0} z^r / (r! (r+k+1)).
    let sum = zohZero();
    let term = zohReal(1);
    for (let r = 0; r <= 180; r += 1) {
      sum = cAdd(sum, zohScale(term, 1 / (r + k + 1)));
      term = cDiv(cMul(term, z), zohReal(r + 1));
      if (r > cAbs(z) && cAbs(term) / (r + k + 2) <= 1e-17 * Math.max(cAbs(sum), 1e-300)) break;
    }
    return zohScale(sum, tPow / factorial);
  }
  // Stable recurrence far from the origin: I_k = (e^(pT) T^k/k! - I_(k-1))/p.
  const invP = cDiv(zohReal(1), p);
  const lambda = zohExp(z);
  let moment = cMul(cSub(lambda, zohReal(1)), invP);
  for (let j = 1; j <= k; j += 1) {
    let f = 1;
    for (let q = 1; q <= j; q += 1) f *= q;
    const boundary = zohScale(lambda, Math.pow(T, j) / f);
    moment = cMul(cSub(boundary, moment), invP);
  }
  return moment;
}

/**
 * Zero-order-hold pulse transfer of a proper rational function.
 *
 * A controllable canonical realization becomes extremely ill-conditioned for
 * four fast poles. Scaling-and-squaring then squares its round-off ~2^s times.
 * Instead, build the ZOH realization in modal/Jordan coordinates from the
 * (known) poles and partial-fraction residues, then read off the transfer
 * polynomial. Every matrix here has small norm; repeated and complex poles
 * are handled exactly, without root finding or coefficient-basis inversion.
 */
function zohTransform(model, T) {
  const { N, D, n } = model;
  if (n === 0) return { num: [N[0] / D[0]], den: [1] };
  const feed = (n < N.length ? N[n] : 0) / D[n];
  if (!Number.isFinite(feed)) fail('numerical_overflow', 'ZOH 直通项超出浮点范围。');

  // Group identical pole rows. A complex row stands for one upper-half-plane
  // pole; its conjugate is generated by the real realization below.
  const groups = [];
  for (const row of model.poles) {
    const same = groups.find((group) => group.type === row.type
      && nearlyEqual(group.frequency_hz, row.frequency_hz)
      && (row.type === 'real' || Math.abs(group.damping_ratio - row.damping_ratio) <= REL_EPS));
    if (same) {
      same.multiplicity += 1;
      same.rows.push(row);
    } else {
      groups.push({
        type: row.type,
        frequency_hz: row.frequency_hz,
        damping_ratio: row.damping_ratio,
        multiplicity: 1,
        rows: [row],
      });
    }
  }

  const phi = Array.from({ length: n }, () => new Array(n).fill(0));
  const gamma = new Array(n).fill(0);
  const output = new Array(n).fill(0);
  let offset = 0;
  let az = [1];

  for (const group of groups) {
    const order = group.multiplicity;
    let p;
    if (group.type === 'real') {
      const omega = TWO_PI * group.frequency_hz;
      p = { re: group.frequency_hz === 0 ? 0 : -omega, im: 0 };
    } else {
      const omega = TWO_PI * group.frequency_hz;
      const zeta = group.damping_ratio;
      p = {
        re: -zeta * omega,
        im: omega * Math.sqrt(Math.max(0, 1 - zeta * zeta)),
      };
    }

    // N(p+eps) and Q_p(p+eps) = [D(p+eps)/(eps^order)] by series division.
    let numeratorSeries = Array.from({ length: order }, zohZero);
    numeratorSeries[0] = zohReal(model.gain);
    for (const zero of model.zeros) {
      numeratorSeries = zohSeriesMultiply(numeratorSeries, zohFactorSeries(zero, p, order), order);
    }
    let qSeries = Array.from({ length: order }, zohZero);
    qSeries[0] = zohReal(1);
    for (const pole of model.poles) {
      const selected = group.rows.includes(pole);
      let factor = zohFactorSeries(pole, p, selected ? order + 1 : order);
      if (selected) factor = factor.slice(1); // divide out the eps root (s-p)
      qSeries = zohSeriesMultiply(qSeries, factor, order);
    }
    if (cAbs(qSeries[0]) === 0) {
      fail('singular_zoh_residue', 'ZOH 部分分式分解遇到数值奇异的相近极点；请检查零极点输入精度。');
    }
    const f = Array.from({ length: order }, zohZero);
    for (let k = 0; k < order; k += 1) {
      let acc = numeratorSeries[k];
      for (let j = 1; j <= k; j += 1) acc = cSub(acc, cMul(qSeries[j], f[k - j]));
      f[k] = cDiv(acc, qSeries[0]);
    }
    const residues = new Array(order + 1).fill(null);
    for (let k = 0; k < order; k += 1) residues[order - k] = f[k];

    // Continuous modal Jordan block: J = p I + N, b = e_order,
    // c = [R_order, R_(order-1), ..., R_1]. Its ZOH discretization is exact
    // and exp(J T) = exp(pT) * upper triangular Toeplitz(T^k/k!).
    const lambda = zohExp(cMul(p, zohReal(T)));
    const phiC = Array.from({ length: order }, () => Array.from({ length: order }, zohZero));
    for (let i = 0; i < order; i += 1) {
      let f = 1;
      for (let j = i; j < order; j += 1) {
        const gap = j - i;
        if (gap > 0) f *= gap;
        phiC[i][j] = zohScale(lambda, Math.pow(T, gap) / f);
      }
    }
    const gammaC = Array.from({ length: order }, zohZero);
    for (let k = 0; k < order; k += 1) gammaC[order - 1 - k] = zohIntegralMoment(p, T, k);
    const outputC = new Array(order);
    for (let i = 0; i < order; i += 1) outputC[i] = residues[order - i];

    if (group.type === 'real') {
      for (let i = 0; i < order; i += 1) {
        gamma[offset + i] = gammaC[i].re;
        output[offset + i] = outputC[i].re;
        for (let j = 0; j < order; j += 1) phi[offset + i][offset + j] = phiC[i][j].re;
      }
      const factor = [1, -lambda.re];
      for (let i = 0; i < order; i += 1) az = multiplyPoly(az, factor);
      offset += order;
    } else {
      // z = x + j y: real realization [[Re, -Im], [Im, Re]],
      // y = 2 Re(c^T z) = 2 Re(c)^T x - 2 Im(c)^T y.
      for (let i = 0; i < order; i += 1) {
        gamma[offset + i] = gammaC[i].re;
        gamma[offset + order + i] = gammaC[i].im;
        output[offset + i] = 2 * outputC[i].re;
        output[offset + order + i] = -2 * outputC[i].im;
        for (let j = 0; j < order; j += 1) {
          const re = phiC[i][j].re;
          const im = phiC[i][j].im;
          phi[offset + i][offset + j] = re;
          phi[offset + i][offset + order + j] = -im;
          phi[offset + order + i][offset + j] = im;
          phi[offset + order + i][offset + order + j] = re;
        }
      }
      const factor = [1, -2 * lambda.re, lambda.re * lambda.re + lambda.im * lambda.im];
      for (let i = 0; i < order; i += 1) az = multiplyPoly(az, factor);
      offset += 2 * order;
    }
  }
  if (offset !== n) fail('numerical_range', 'ZOH 模态状态维数与连续阶数不一致。');
  if (az.length !== n + 1) fail('numerical_range', 'ZOH 离散特征多项式阶数异常。');

  // h[k] = C Phi^(k-1) Gamma is the impulse-response sample at k >= 1.
  const h = new Array(n + 1).fill(0);
  let power = identityMatrix(n);
  for (let k = 1; k <= n; k += 1) {
    h[k] = dot(output, matrixVector(power, gamma));
    power = multiplyMatrices(power, phi);
  }
  // B(x) = A(x) * (feed + H_sp(x)) mod x^(n+1), x = z^-1.
  const num = new Array(n + 1).fill(0);
  for (let j = 0; j <= n; j += 1) {
    let sum = feed * az[j];
    for (let i = 0; i <= j; i += 1) sum += az[i] * h[j - i];
    num[j] = sum;
  }
  assertFiniteVector(num, 'ZOH 分子 B(x)');
  assertFiniteVector(az, 'ZOH 分母 A(x)');
  return { num, den: az };
}

function realMappedFactor(lambda) {
  return [1, -lambda];
}

function complexMappedFactor(lambdaReal, lambdaImag) {
  // |1 - lambda x|^2 = 1 - 2 Re(lambda) x + |lambda|^2 x^2
  return [1, -2 * lambdaReal, lambdaReal * lambdaReal + lambdaImag * lambdaImag];
}

/**
 * Matched pole-zero transform (modified / MATLAB convention):
 *   - finite non-origin zeros and poles map with z = exp(s T);
 *   - origin factors (1 - x) stay at z = 1;
 *   - relative degree r = n - m >= 1: add r-1 zeros at z = -1 and one
 *     sample of delay (a factor x); r = 0 adds nothing;
 *   - match the low-frequency Laurent coefficient at s = 0 (DC gain when no
 *     origin zero/pole is present), which also covers pure integrators.
 */
function matchedTransform(model, T) {
  const { N, D, n, m, zeros, poles } = model;
  let m0 = 0;
  let n0 = 0;
  let nNonOrigin = [1];
  let dNonOrigin = [1];
  for (const row of zeros) {
    if (row.type === 'real' && row.frequency_hz === 0) {
      m0 += 1;
      continue;
    }
    const omega = TWO_PI * row.frequency_hz;
    if (row.type === 'real') {
      nNonOrigin = multiplyPoly(nNonOrigin, realMappedFactor(Math.exp(-omega * T)));
    } else {
      const decay = Math.exp(-row.damping_ratio * omega * T);
      const theta = omega * T * Math.sqrt(Math.max(0, 1 - row.damping_ratio * row.damping_ratio));
      nNonOrigin = multiplyPoly(nNonOrigin, complexMappedFactor(decay * Math.cos(theta), decay * Math.sin(theta)));
    }
  }
  for (const row of poles) {
    if (row.type === 'real' && row.frequency_hz === 0) {
      n0 += 1;
      continue;
    }
    const omega = TWO_PI * row.frequency_hz;
    if (row.type === 'real') {
      dNonOrigin = multiplyPoly(dNonOrigin, realMappedFactor(Math.exp(-omega * T)));
    } else {
      const decay = Math.exp(-row.damping_ratio * omega * T);
      const theta = omega * T * Math.sqrt(Math.max(0, 1 - row.damping_ratio * row.damping_ratio));
      dNonOrigin = multiplyPoly(dNonOrigin, complexMappedFactor(decay * Math.cos(theta), decay * Math.sin(theta)));
    }
  }
  const relativeDegree = n - m;
  if (relativeDegree >= 1) {
    nNonOrigin = multiplyPoly(nNonOrigin, polyPow([1, 1], relativeDegree - 1));
  }
  const n0Value = evaluatePoly(nNonOrigin, 1);
  const d0Value = evaluatePoly(dNonOrigin, 1);
  const nSumAbs = nNonOrigin.reduce((sum, value) => sum + Math.abs(value), 0);
  const dSumAbs = dNonOrigin.reduce((sum, value) => sum + Math.abs(value), 0);
  if (!isFiniteNumber(n0Value) || !isFiniteNumber(d0Value) || Math.abs(n0Value) <= 1e-14 * Math.max(nSumAbs, 1e-300)
      || Math.abs(d0Value) <= 1e-14 * Math.max(dSumAbs, 1e-300)) {
    fail(
      'singular_matched_gain',
      '匹配零极点法的低频增益匹配奇异：存在非零频零/极点 ε^{sT} = 1（或采样严重混叠）。请改变采样频率，或改用 Tustin/欧拉法。',
      { canonical_zero_sum: n0Value, canonical_pole_sum: d0Value },
    );
  }
  const r0 = n0 - m0;
  const cc = N[m0] / D[n0];
  if (!isFiniteNumber(cc) || cc === 0) {
    fail('numerical_range', '匹配零极点法无法确定 s→0 处的低频系数。');
  }
  let kd = cc * Math.pow(T, r0) * d0Value / n0Value;
  if (!isFiniteNumber(kd) || kd === 0) {
    fail('numerical_range', '匹配零极点法的增益匹配系数溢出或下溢，请调整频率/增益的数量级。');
  }
  let num = nNonOrigin;
  let den = dNonOrigin;
  for (let i = 0; i < m0; i += 1) num = multiplyPoly(num, [1, -1]);
  for (let i = 0; i < n0; i += 1) den = multiplyPoly(den, [1, -1]);
  if (relativeDegree >= 1) num = multiplyPoly(num, [0, 1]);
  num = num.map((value) => value * kd);
  assertFiniteVector(num, 'MPZ 分子 B(x)');
  assertFiniteVector(den, 'MPZ 分母 A(x)');
  return {
    num,
    den,
    gainMatch: {
      kind: r0 === 0 ? 'dc' : 'low_frequency',
      continuous_laurent_coefficient: cc,
      origin_zero_count: m0,
      origin_pole_count: n0,
      relative_degree_near_origin: r0,
      matched_gain: kd,
      added_zeros_at_minus_one: relativeDegree >= 1 ? relativeDegree - 1 : 0,
      extra_sample_delays: relativeDegree >= 1 ? 1 : 0,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Final normalization and roots                                              */
/* -------------------------------------------------------------------------- */

function cleanArray(values, structural = []) {
  const max = maxAbs(values);
  const threshold = max > 0 ? max * 1e-14 : 0;
  const out = values.map((value) => {
    if (!Number.isFinite(value)) return value;
    return Math.abs(value) <= threshold ? 0 : value;
  });
  for (const index of structural) out[index] = 0;
  return out.map((value) => (value === 0 ? 0 : value));
}

function normalizeRational(numIn, denIn, n, structuralZeroIndices = []) {
  if (!Number.isFinite(denIn[0]) || denIn[0] === 0) {
    fail('singular_denominator', '分母常数项为 0（出现 z = 0 极点或数值异常），无法归一化为 A[0] = 1。');
  }
  const den0 = denIn[0];
  const num = new Array(n + 1).fill(0);
  const den = new Array(n + 1).fill(0);
  for (let i = 0; i <= n; i += 1) {
    num[i] = (i < numIn.length ? numIn[i] : 0) / den0;
    den[i] = (i < denIn.length ? denIn[i] : 0) / den0;
  }
  if (!num.every(Number.isFinite) || !den.every(Number.isFinite)) {
    fail('numerical_overflow', '离散化后的 A/B 系数超出双精度浮点范围，请检查采样频率、频率与增益。');
  }
  let a = cleanArray(den);
  let b = cleanArray(num, structuralZeroIndices);
  a[0] = 1;
  if (!b.some((value) => value !== 0)) {
    fail('numerical_underflow', '离散化后的分子系数全部下溢为 0，请调整增益或频率的数量级。');
  }
  return { a, b };
}

/* ----------------------------- polynomial roots --------------------------- */

function cAdd(a, b) { return { re: a.re + b.re, im: a.im + b.im }; }
function cSub(a, b) { return { re: a.re - b.re, im: a.im - b.im }; }
function cMul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }
function cDiv(a, b) {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
function cAbs(a) { return Math.hypot(a.re, a.im); }

function evalComplexPoly(coeffs, z) {
  let acc = { re: 0, im: 0 };
  for (let i = 0; i < coeffs.length; i += 1) {
    acc = cAdd(cMul(acc, z), { re: coeffs[i], im: 0 });
  }
  return acc;
}

function evalComplexDerivative(coeffs, z) {
  const degree = coeffs.length - 1;
  let acc = { re: 0, im: 0 };
  for (let i = 0; i < degree; i += 1) {
    const power = degree - 1 - i;
    const factor = coeffs[i] * power;
    // z^power
    let zp = { re: 1, im: 0 };
    for (let k = 0; k < power; k += 1) zp = cMul(zp, z);
    acc = cAdd(acc, { re: factor * zp.re, im: factor * zp.im });
  }
  return acc;
}

function cleanRoot(root) {
  const zeroTiny = (value, reference) => (Math.abs(value) <= 1e-11 * Math.max(1, Math.abs(reference)) ? 0 : value);
  return {
    re: zeroTiny(root.re, root.re),
    im: zeroTiny(root.im, root.re),
  };
}

/** Roots of a real polynomial in descending powers of z. Degree <= 4. */
export function polynomialRootsDescending(coeffs) {
  let start = 0;
  while (start < coeffs.length - 1 && coeffs[start] === 0) start += 1;
  const c = coeffs.slice(start);
  const degree = c.length - 1;
  if (degree <= 0) return [];
  if (degree === 1) return [cleanRoot({ re: -c[1] / c[0], im: 0 })];
  const b = c[1] / c[0];
  const d = c[2] / c[0];
  if (degree === 2) {
    const disc = b * b - 4 * d;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      return [cleanRoot({ re: (-b + s) / 2, im: 0 }), cleanRoot({ re: (-b - s) / 2, im: 0 })];
    }
    const s = Math.sqrt(-disc);
    return [cleanRoot({ re: -b / 2, im: s / 2 }), cleanRoot({ re: -b / 2, im: -s / 2 })];
  }

  // Monic coefficients: z^degree + m[0] z^(degree-1) + ... + m[degree-1].
  const monic = c.map((value) => value / c[0]);
  const bound = 1 + Math.max(...monic.slice(1).map((value) => Math.abs(value)));
  const radius = Number.isFinite(bound) && bound > 0 ? bound : 1;
  const roots = Array.from({ length: degree }, (_, k) => {
    const angle = (TWO_PI * k) / degree + 0.4;
    return { re: radius * Math.cos(angle), im: radius * Math.sin(angle) };
  });
  for (let iteration = 0; iteration < 2500; iteration += 1) {
    let maxStep = 0;
    for (let k = 0; k < degree; k += 1) {
      const z = roots[k];
      const pz = evalComplexPoly(monic, z);
      let denom = { re: 1, im: 0 };
      for (let j = 0; j < degree; j += 1) {
        if (j === k) continue;
        denom = cMul(denom, cSub(z, roots[j]));
      }
      if (cAbs(denom) < 1e-300) {
        roots[k] = { re: z.re + 1e-12 * (k + 1), im: z.im + 1e-12 };
        continue;
      }
      const step = cDiv(pz, denom);
      const magnitude = cAbs(step);
      if (magnitude > maxStep) maxStep = magnitude;
      roots[k] = cSub(z, step);
    }
    if (maxStep <= 1e-14 * Math.max(1, radius)) break;
  }
  // Newton polishing (keeps already-converged simple/complex roots sharp).
  for (let k = 0; k < degree; k += 1) {
    for (let it = 0; it < 4; it += 1) {
      const p = evalComplexPoly(monic, roots[k]);
      const dp = evalComplexDerivative(monic, roots[k]);
      if (cAbs(dp) < 1e-300) break;
      const step = cDiv(p, dp);
      roots[k] = cSub(roots[k], step);
      if (cAbs(step) <= 1e-15 * Math.max(1, cAbs(roots[k]))) break;
    }
  }
  return roots.map(cleanRoot).sort((a, b) => (b.re - a.re) || (b.im - a.im));
}

function discretePoles(a) {
  return polynomialRootsDescending(a).map((root) => ({
    re: root.re,
    im: root.im,
    magnitude: Math.hypot(root.re, root.im),
  }));
}

function discreteZerosFromB(b) {
  // With x = z^-1, B(x) = b0 + b1 x + ... + bm x^m becomes
  // b0 z^m + b1 z^(m-1) + ... + bm after multiplying by z^m.
  let last = b.length - 1;
  while (last > 0 && b[last] === 0) last -= 1;
  const zCoeffs = b.slice(0, last + 1);
  let start = 0;
  while (start < zCoeffs.length - 1 && zCoeffs[start] === 0) start += 1;
  const roots = polynomialRootsDescending(zCoeffs.slice(start));
  return roots.map((root) => ({
    re: root.re,
    im: root.im,
    magnitude: Math.hypot(root.re, root.im),
  }));
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

export function designCompensator(input) {
  const cfg = validateInput(input);
  const model = buildContinuousModel(cfg);
  const { N, D, n, m, T, method } = { ...model, T: cfg.T, method: cfg.method };
  let transformed;
  const structuralZeros = [];
  if (method === 'tustin' || method === 'tustin_prewarp') {
    const c = method === 'tustin' ? 2 / T : cfg.bilinearConstant;
    const a = [c, -c];
    const b = [1, 1];
    transformed = {
      num: substituteFraction(N, n, a, b),
      den: substituteFraction(D, n, a, b),
    };
  } else if (method === 'backward_euler') {
    transformed = {
      num: substituteFraction(N, n, [1, -1], [T, 0]),
      den: substituteFraction(D, n, [1, -1], [T, 0]),
    };
  } else if (method === 'forward_euler') {
    transformed = {
      num: substituteFraction(N, n, [1, -1], [0, T]),
      den: substituteFraction(D, n, [1, -1], [0, T]),
    };
  } else if (method === 'zoh') {
    transformed = zohTransform(model, T);
  } else {
    transformed = matchedTransform(model, T);
    if (n - m >= 1) structuralZeros.push(0);
  }
  if (method === 'zoh' && n > 0 && m < n) structuralZeros.push(0);

  const { a, b } = normalizeRational(transformed.num, transformed.den, n, structuralZeros);
  const polesZ = discretePoles(a);
  const zerosZ = discreteZerosFromB(b);
  const spectralRadius = polesZ.reduce((max, pole) => Math.max(max, pole.magnitude), 0);
  let status = 'stable';
  if (spectralRadius > 1 + STABILITY_TOL) status = 'unstable';
  else if (spectralRadius >= 1 - STABILITY_TOL) status = 'marginal';
  const warnings = [];
  const aboveNyquist = [...cfg.zeros, ...cfg.poles]
    .filter((row) => row.frequency_hz > 0 && row.frequency_hz >= cfg.nyquist)
    .map((row) => ({
      side: row.side === 'zero' ? 'zero' : 'pole',
      type: row.type,
      frequency_hz: row.frequency_hz,
    }));
  if (aboveNyquist.length > 0) {
    warnings.push({
      code: 'frequency_above_nyquist',
      severity: 'warning',
      message: '至少一个零/极点的频率不低于 Nyquist 频率 fs/2，离散化后会发生混叠，结果仅作为数学映射参考。',
      parameters: { nyquist_hz: cfg.nyquist, items: aboveNyquist },
    });
  }
  if (status === 'unstable') {
    warnings.push({
      code: 'unstable_discrete_poles',
      severity: 'error',
      message: `离散域存在单位圆外极点（最大极点模 ${formatCompact(spectralRadius)} > 1）。该系数不能直接用于闭环控制器；请提高采样频率或改用 Tustin/后向欧拉等方法。`,
      parameters: { spectral_radius: spectralRadius },
    });
  } else if (status === 'marginal') {
    warnings.push({
      code: 'marginal_discrete_poles',
      severity: 'warning',
      message: '存在位于单位圆上的离散极点（例如 s=0 积分器映射到 z=1 或 ζ=0 的无阻尼模态）。这表示临界稳定，实际实现需依靠外环或阻尼。',
      parameters: { spectral_radius: spectralRadius },
    });
  }
  if (method === 'forward_euler' && status === 'stable') {
    warnings.push({
      code: 'forward_euler_sensitivity',
      severity: 'info',
      message: '前向欧拉不是 A-稳定方法：当前极点虽在单位圆内，采样频率降低或频率参数增大时可能变为不稳定，请结合 spectral_radius 复核。',
      parameters: { spectral_radius: spectralRadius },
    });
  }

  const result = {
    ok: true,
    method,
    method_label: METHOD_INFO[method].label_en,
    sampling_frequency_hz: cfg.fs,
    sampling_period_s: T,
    nyquist_hz: cfg.nyquist,
    prewarp_frequency_hz: cfg.prewarp,
    bilinear_constant: cfg.bilinearConstant,
    gain: cfg.gain,
    continuous: {
      numerator_s: N,
      denominator_s: D,
      zeros: continuousRoots(model.zeros),
      poles: continuousRoots(model.poles),
      zero_count: m,
      pole_count: n,
      order: n,
      origin_zero_count: model.zeros.filter((row) => row.type === 'real' && row.frequency_hz === 0).length,
      origin_pole_count: model.poles.filter((row) => row.type === 'real' && row.frequency_hz === 0).length,
    },
    reduction: {
      original_zero_count: cfg.zeros.reduce((sum, row) => sum + row.roots, 0),
      original_pole_count: cfg.poles.reduce((sum, row) => sum + row.roots, 0),
      effective_zero_count: m,
      effective_pole_count: n,
      canceled_root_count: model.canceledRootCount,
    },
    discrete: {
      variable: 'x = z^-1',
      equation: 'Gd(z) = (b[0] + b[1] z^-1 + ... + b[n] z^-n) / (1 + a[1] z^-1 + ... + a[n] z^-n)',
      a,
      b,
      poles: polesZ,
      zeros: zerosZ,
      spectral_radius: spectralRadius,
      status,
      stable: status === 'stable',
      marginal: status === 'marginal',
      order: n,
      direct_feedthrough: b[0],
      ...(transformed.gainMatch ? { gain_match: transformed.gainMatch } : {}),
    },
    warnings,
    summary: `Gd(z) = (${formatCoefficientList(b, 'z^-')}) / (${formatCoefficientList(a, 'z^-')})`,
  };
  return result;
}

/* -------------------------------------------------------------------------- */
/* Open-loop Bode / frequency response                                        */
/* -------------------------------------------------------------------------- */

function validateBodeQuery(result, frequenciesHz) {
  if (
    !result || typeof result !== 'object'
    || !result.continuous || !Array.isArray(result.continuous.zeros) || !Array.isArray(result.continuous.poles)
    || !result.discrete || !Array.isArray(result.discrete.a) || !Array.isArray(result.discrete.b)
    || !isFiniteNumber(result.gain) || result.gain === 0
    || !isFiniteNumber(result.sampling_period_s) || !(result.sampling_period_s > 0)
    || !isFiniteNumber(result.nyquist_hz) || !(result.nyquist_hz > 0)
  ) {
    fail('invalid_bode_design', '缺少有效的连续域或离散域设计结果，无法计算频率响应。');
  }
  if (!Array.isArray(frequenciesHz)) {
    fail('invalid_bode_frequency_grid', '频率点必须为正的、严格递增的有限数值数组（单位 Hz）。');
  }
  let previous = -Infinity;
  for (const frequency of frequenciesHz) {
    if (!isFiniteNumber(frequency) || !(frequency > 0)) {
      fail('invalid_bode_frequency_grid', '频率点必须为正的、严格递增的有限数值数组（单位 Hz）。');
    }
    if (!(frequency > previous)) {
      fail('invalid_bode_frequency_grid', '频率点必须严格递增，不允许重复或乱序。');
    }
    previous = frequency;
  }
}

/** Wrap an angle in degrees to (-180, 180]. */
function wrapPhaseDegrees(angle) {
  if (!Number.isFinite(angle)) return angle;
  let wrapped = ((angle + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180 && angle > 0) wrapped = 180;
  return wrapped === 0 ? 0 : wrapped;
}

/** Unwrap principal phase values along increasing frequency. */
function unwrapPhaseDegrees(rawDegrees) {
  let rawPrevious = NaN;
  let outputPrevious = NaN;
  let hasPrevious = false;
  return rawDegrees.map((raw) => {
    if (!Number.isFinite(raw)) {
      hasPrevious = false;
      return NaN;
    }
    let value;
    if (!hasPrevious) {
      value = wrapPhaseDegrees(raw);
    } else {
      let delta = raw - rawPrevious;
      delta -= 360 * Math.round(delta / 360);
      value = outputPrevious + delta;
    }
    rawPrevious = raw;
    outputPrevious = value;
    hasPrevious = true;
    return value;
  });
}

function rawContinuousOpenLoop(result, frequencyHz) {
  const omega = TWO_PI * frequencyHz;
  let logMagnitude = Math.log(Math.abs(result.gain));
  // The stored continuous factors are normalized as (1 + s/wz) and
  // (1 + 2*zeta*s/wn + s^2/wn^2), while each root contributes a frequency
  // scale. Restore those scales so the root-form evaluation uses the same
  // gain K (and the same DC/low-frequency level) as numerator_s/denominator_s.
  for (const pole of result.continuous.poles) {
    const norm = continuousRootNorm(pole);
    if (norm > 0) logMagnitude += Math.log(norm);
  }
  for (const zero of result.continuous.zeros) {
    const norm = continuousRootNorm(zero);
    if (norm > 0) logMagnitude -= Math.log(norm);
  }
  let phaseRad = result.gain < 0 ? Math.PI : 0;
  let zeroOnAxis = false;
  let poleOnAxis = false;
  const factor = (root) => {
    const re = root.re === 0 ? 0 : -root.re;
    const im = omega - root.im;
    return {
      magnitude: Math.hypot(re, im),
      angle: Math.atan2(im, re),
    };
  };
  for (const zero of result.continuous.zeros) {
    const value = factor(zero);
    if (value.magnitude === 0) {
      zeroOnAxis = true;
      continue;
    }
    logMagnitude += Math.log(value.magnitude);
    phaseRad += value.angle;
  }
  for (const pole of result.continuous.poles) {
    const value = factor(pole);
    if (value.magnitude === 0) {
      poleOnAxis = true;
      continue;
    }
    logMagnitude -= Math.log(value.magnitude);
    phaseRad -= value.angle;
  }
  let gainDb;
  let gainLinear;
  if (zeroOnAxis && poleOnAxis) {
    gainDb = NaN;
    gainLinear = NaN;
  } else if (zeroOnAxis) {
    gainDb = -Infinity;
    gainLinear = 0;
  } else if (poleOnAxis) {
    gainDb = Infinity;
    gainLinear = Infinity;
  } else {
    gainDb = (20 / Math.LN10) * logMagnitude;
    gainLinear = Math.pow(10, gainDb / 20);
  }
  return {
    gain_db: gainDb,
    gain_linear: gainLinear,
    phase_rad: (zeroOnAxis || poleOnAxis) ? NaN : phaseRad,
  };
}

function continuousRootNorm(root) {
  if (root.im === 0) return root.re === 0 ? 1 : Math.abs(root.re);
  return Math.hypot(root.re, root.im);
}

function rawDiscreteOpenLoop(result, frequencyHz) {
  const omegaT = TWO_PI * frequencyHz * result.sampling_period_s;
  const x = { re: Math.cos(omegaT), im: -Math.sin(omegaT) };
  const numerator = evalComplexPoly([...result.discrete.b].reverse(), x);
  const denominator = evalComplexPoly([...result.discrete.a].reverse(), x);
  const numeratorMagnitude = cAbs(numerator);
  const denominatorMagnitude = cAbs(denominator);
  let gainDb;
  let gainLinear;
  let phaseRad = NaN;
  if (numeratorMagnitude === 0 && denominatorMagnitude === 0) {
    gainDb = NaN;
    gainLinear = NaN;
  } else if (denominatorMagnitude === 0) {
    gainDb = Infinity;
    gainLinear = Infinity;
  } else if (numeratorMagnitude === 0) {
    gainDb = -Infinity;
    gainLinear = 0;
  } else {
    const ratio = numeratorMagnitude / denominatorMagnitude;
    gainDb = 20 * Math.log10(ratio);
    gainLinear = ratio;
    phaseRad = Math.atan2(numerator.im, numerator.re) - Math.atan2(denominator.im, denominator.re);
  }
  return { gain_db: gainDb, gain_linear: gainLinear, phase_rad: phaseRad };
}

/**
 * Evaluate the continuous zero-pole open-loop response and the realized
 * discrete response at positive frequencies in Hz.
 *
 * The continuous curve evaluates the normalized factors returned by
 * designCompensator(): K times the product of (1 + jw/wz) and
 * (1 + 2*zeta*jw/wn + (jw)^2/wn^2) numerator factors divided by the
 * corresponding pole factors. The discrete curve is Gd(e^(jwT)), evaluated
 * directly from the generated A/B arrays on the unit circle. Discrete entries
 * are null above Nyquist. Phase is unwrapped in degrees along the supplied
 * increasing frequency grid (starting in (-180, 180]).
 *
 * @param {object} result A successful designCompensator() result.
 * @param {number[]} frequenciesHz Strictly increasing positive frequencies.
 */
export function evaluateOpenLoopBode(result, frequenciesHz) {
  validateBodeQuery(result, frequenciesHz);
  const continuousRaw = frequenciesHz.map((frequency) => rawContinuousOpenLoop(result, frequency));
  const continuousPhase = unwrapPhaseDegrees(continuousRaw.map((point) => point.phase_rad * 180 / Math.PI));
  const continuous = continuousRaw.map((point, index) => ({
    frequency_hz: frequenciesHz[index],
    gain_db: point.gain_db,
    gain_linear: point.gain_linear,
    phase_deg: continuousPhase[index],
  }));

  const activeDiscrete = frequenciesHz.map((frequency) => (
    frequency <= result.nyquist_hz ? rawDiscreteOpenLoop(result, frequency) : null
  ));
  const discreteRawPhase = activeDiscrete.map((point) => (point ? point.phase_rad * 180 / Math.PI : NaN));
  const discretePhase = unwrapPhaseDegrees(discreteRawPhase);
  const discrete = activeDiscrete.map((point, index) => (
    point ? {
      frequency_hz: frequenciesHz[index],
      gain_db: point.gain_db,
      gain_linear: point.gain_linear,
      phase_deg: discretePhase[index],
    } : null
  ));
  return { continuous, discrete };
}

/* -------------------------------------------------------------------------- */
/* Formatting helpers (shared with the panel and tests)                       */
/* -------------------------------------------------------------------------- */

function formatCompact(value) {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e6 || abs < 1e-4) return value.toExponential(6).replace(/\.?0+e/, 'e');
  return String(Number(value.toPrecision(10)));
}

export function formatCoefficient(value) {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e9 || abs < 1e-6) return value.toExponential(10).replace(/\.?0+e/, 'e');
  return String(Number(value.toPrecision(12)));
}

function formatTerm(value, power) {
  const sign = value < 0 ? ' − ' : ' + ';
  const mag = formatCoefficient(Math.abs(value));
  if (power === 0) return `${sign}${mag}`;
  return `${sign}${mag} z^${-power}`;
}

function formatCoefficientList(values, _prefix) {
  let text = '';
  values.forEach((value, index) => {
    if (value === 0) return;
    if (!text) {
      text = (value < 0 ? '−' : '') + formatCoefficient(Math.abs(value)) + (index === 0 ? '' : ` z^-${index}`);
    } else {
      text += formatTerm(value, index);
    }
  });
  return text || '0';
}

export function formatDifferenceEquation(result) {
  if (!result || !result.discrete) return '';
  const { a, b } = result.discrete;
  const yTerms = [];
  const uTerms = [];
  b.forEach((value, i) => {
    if (value === 0) return;
    const mag = formatCoefficient(Math.abs(value));
    const sign = value < 0 ? '−' : (uTerms.length ? '+' : '');
    const factor = i === 0 ? 'u[k]' : `u[k−${i}]`;
    uTerms.push(`${sign}${uTerms.length ? ' ' : ''}${mag}${i === 0 ? '' : '·'}${factor}`);
  });
  a.forEach((value, i) => {
    if (i === 0 || value === 0) return;
    const mag = formatCoefficient(Math.abs(value));
    const sign = value > 0 ? '−' : '+';
    yTerms.push(`${sign} ${mag}·y[k−${i}]`);
  });
  return `y[k] = ${uTerms.join(' ')}${yTerms.length ? ' ' + yTerms.join(' ') : ''}`;
}

export function describeContinuousFactors(result) {
  const c = result && result.continuous;
  if (!c) return '';
  const coeffs = c.numerator_s.map(formatCoefficient).join(', ');
  const den = c.denominator_s.map(formatCoefficient).join(', ');
  return `N(s) = [${coeffs}] ; D(s) = [${den}]`;
}
