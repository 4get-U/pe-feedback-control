import {
  designCompensator,
  formatDifferenceEquation,
  METHOD_IDS,
  METHOD_INFO,
} from './pe-control-core.js';

export const name = 'pe-feedback-control';
export const inject = ['tools'];

const rowSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    type: {
      type: 'string',
      enum: ['real', 'complex'],
      description:
        "'real' = one real root at s = -2*pi*frequency_hz (frequency 0 means s = 0). 'complex' = one conjugate pair with natural frequency wn = 2*pi*frequency_hz and damping ratio zeta; it consumes TWO of the four root slots.",
    },
    frequency_hz: {
      type: 'number',
      minimum: 0,
      description: 'Root natural/corner frequency in Hz (NOT rad/s). Real roots use s = -2*pi*f; complex pairs use s = -zeta*wn +/- j*wn*sqrt(1-zeta^2).',
    },
    damping_ratio: {
      type: 'number',
      minimum: 0,
      exclusiveMaximum: 1,
      description: 'Only for type=complex: 0 <= zeta < 1. Defaults to 0.5 if omitted. Ignored for real roots.',
    },
  },
  required: ['type', 'frequency_hz'],
};

const inputSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    sampling_frequency_hz: {
      type: 'number',
      exclusiveMinimum: 0,
      description: 'Sampling frequency fs in Hz (> 0). Sampling period T = 1/fs; Nyquist frequency is fs/2.',
    },
    gain: {
      type: 'number',
      description: 'Nonzero finite 0-point gain K0 (may be negative): proportional multiplier of the time-constant factors, so G(s) approaches K0 as s -> 0 when no effective origin pole or zero remains. Also scales the numerator polynomial.',
    },
    zeros: {
      type: 'array',
      maxItems: 4,
      items: rowSchema,
      description: 'Continuous zero rows: 0 to 4 roots in total. Each real row is one root; each complex row is a conjugate pair (two roots). Total effective roots after cancellation must be <= 4 and <= total effective pole roots.',
    },
    poles: {
      type: 'array',
      maxItems: 4,
      items: rowSchema,
      description: 'Continuous pole rows: 0 to 4 roots in total. Each real row is one root; each complex row is a conjugate pair (two roots). Total roots must be <= 4.',
    },
    method: {
      type: 'string',
      enum: METHOD_IDS,
      description:
        'Discretization: tustin (bilinear), tustin_prewarp (bilinear with frequency prewarping), backward_euler, forward_euler, zoh (zero-order-hold equivalent), matched (matched pole-zero).',
    },
    prewarp_frequency_hz: {
      type: 'number',
      exclusiveMinimum: 0,
      description: 'Prewarp frequency in Hz, required for good accuracy with tustin_prewarp and ignored by other methods. Must be < fs/2. Defaults to fs/10 when omitted.',
    },
  },
  required: ['sampling_frequency_hz', 'gain', 'zeros', 'poles', 'method'],
};

const successSchema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean', const: true },
    method: { type: 'string', enum: METHOD_IDS },
    method_label: { type: 'string' },
    sampling_frequency_hz: { type: 'number' },
    sampling_period_s: { type: 'number' },
    continuous: { type: 'object', additionalProperties: true },
    reduction: { type: 'object', additionalProperties: true },
    discrete: {
      type: 'object',
      additionalProperties: true,
      properties: {
        a: { type: 'array', items: { type: 'number' } },
        b: { type: 'array', items: { type: 'number' } },
        order: { type: 'integer' },
        spectral_radius: { type: 'number' },
        status: { type: 'string', enum: ['stable', 'marginal', 'unstable'] },
        stable: { type: 'boolean' },
        marginal: { type: 'boolean' },
      },
      required: ['a', 'b', 'order', 'spectral_radius', 'status'],
    },
    warnings: { type: 'array', items: { type: 'object', additionalProperties: true } },
    summary: { type: 'string' },
    formatted_equation: { type: 'string' },
  },
  required: ['ok', 'method', 'continuous', 'discrete', 'warnings', 'summary', 'formatted_equation'],
};

const failureSchema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean', const: false },
    error: { type: 'string' },
    message: { type: 'string' },
    available_methods: { type: 'array', items: { type: 'string' } },
  },
  required: ['ok', 'error', 'message'],
};

export function apply(ctx) {
  const tool = {
    name: 'design_pe_compensator',
    description:
      'Synthesize discrete-time feedback-compensator coefficients from a selectable 0–4 continuous zeros and 0–4 continuous poles (each complex row counts as two roots) for power-electronics control loops (voltage/current regulators, Type I/II/III compensators, lead-lag, notch/resonant loops). Enter frequencies in Hz, nonzero 0-point gain K0 (may be negative), and real or conjugate-pair rows; the design must remain proper (effective zeros <= poles); choose tustin, tustin_prewarp, backward_euler, forward_euler, zoh, or matched. K0 multiplies low-frequency-normalized factors: real factors (1+s/(2*pi*f)) and complex factors (1+2*zeta*s/wn+(s/wn)^2), with origin real roots giving the factor s; G(s) approaches K0 as s -> 0 when no effective origin root remains. Returns continuous numerator/denominator polynomials plus difference-equation arrays a and b normalized to a[0]=1, with x=z^-1: Gd(z)=(b0+b1*x+...+bn*x^n)/(1+a1*x+...+an*x^n), i.e. y[k]=sum(b[i]u[k-i])-sum_{i>=1}a[i]y[k-i]. b0 is the direct feedthrough. Also returns discrete poles/zeros, spectral radius, pole-location status, localized warnings and a formatted equation. Invalid limits or singular cases return a structured error. The stability status describes the discretized compensator poles only, not closed-loop stability.',
    parameters: inputSchema,
    output: {
      schema: { oneOf: [successSchema, failureSchema] },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }];
      },
    },
    timeoutMs: 30000,
    isConcurrencySafe: () => true,
    async execute(args) {
      try {
        const result = designCompensator(args);
        return {
          ...result,
          formatted_equation: formatDifferenceEquation(result),
        };
      } catch (error) {
        if (error && error.code) {
          return {
            ok: false,
            error: error.code,
            message: error.message || 'Compensator design failed.',
            ...(error.details || {}),
            ...(error.code === 'invalid_method' ? { available_methods: METHOD_IDS } : {}),
          };
        }
        return {
          ok: false,
          error: 'internal_error',
          message: error && error.message ? error.message : String(error),
        };
      }
    },
  };

  ctx.effect(() => ctx.tools.register(tool));
}

export { METHOD_INFO };
