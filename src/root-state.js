export const ROOT_LIMIT = 4;

const DEFAULT_FREQUENCIES = {
  zeros: ['400', '1200', '2000', '3200'],
  poles: ['50', '150', '2400', '4800'],
};

let fallbackSequence = 0;

function defaultIdFactory() {
  fallbackSequence += 1;
  return `root-${Date.now().toString(36)}-${fallbackSequence.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Count total roots; one conjugate row represents two roots. */
export function rootCost(rows) {
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((total, row) => total + (row && row.type === 'complex' ? 2 : 1), 0);
}

/**
 * Resize a zero or pole list to a selected root count from 0 to ROOT_LIMIT.
 * Whole complex pairs are preserved when they fit. If only one slot remains,
 * the trailing pair becomes a real root at the same corner frequency. New
 * slots are filled with valid real roots so every selection is immediately
 * usable by the solver.
 */
export function resizeRootRows(rows, targetCount, side, idFactory = defaultIdFactory) {
  const numericTarget = Number(targetCount);
  const target = Number.isFinite(numericTarget)
    ? Math.max(0, Math.min(ROOT_LIMIT, Math.trunc(numericTarget)))
    : 0;
  const defaults = DEFAULT_FREQUENCIES[side] || DEFAULT_FREQUENCIES.zeros;
  const next = [];
  let used = 0;

  for (const row of Array.isArray(rows) ? rows : []) {
    const remaining = target - used;
    if (remaining <= 0) break;
    const cost = row.type === 'complex' ? 2 : 1;
    if (cost <= remaining) {
      next.push(row);
      used += cost;
    } else if (remaining === 1 && row.type === 'complex') {
      next.push({ ...row, type: 'real' });
      used += 1;
    }
  }

  while (used < target) {
    const index = next.length;
    next.push({
      id: idFactory(index),
      type: 'real',
      fc: defaults[index % defaults.length],
      zeta: '0.5',
    });
    used += 1;
  }
  return next;
}

/**
 * Convert one row between a real root and a complex conjugate pair.
 * Complex -> real releases one root slot. Real -> complex uses one extra slot;
 * at the four-root ceiling, one other trailing real row is removed to make room.
 */
export function changeRootType(rows, id, type) {
  if (type !== 'real' && type !== 'complex') return rows;
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0 || rows[index].type === type) return rows;

  if (type === 'real') {
    return rows.map((row) => (row.id === id ? { ...row, type: 'real' } : row));
  }

  const converted = rows.map((row) => (row.id === id ? { ...row, type: 'complex' } : row));
  if (rootCost(rows) < ROOT_LIMIT) return converted;

  let removeIndex = -1;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (i !== index && rows[i].type === 'real') {
      removeIndex = i;
      break;
    }
  }
  if (removeIndex >= 0) converted.splice(removeIndex, 1);
  return converted;
}
