export const CSS = `
.pfc-root {
  --pfc-pole: color-mix(in srgb, #f59e0b 74%, var(--dsw-alias-label-primary));
  --pfc-zero: color-mix(in srgb, var(--dsw-alias-brand-primary) 84%, var(--dsw-alias-label-primary));
  --pfc-good: color-mix(in srgb, #10b981 70%, var(--dsw-alias-label-primary));
  --pfc-warn: color-mix(in srgb, #f59e0b 74%, var(--dsw-alias-label-primary));
  --pfc-bad: color-mix(in srgb, #ef4444 72%, var(--dsw-alias-label-primary));
  --pfc-bode-gain: color-mix(in srgb, #0ea5e9 86%, var(--dsw-alias-label-primary));
  --pfc-bode-phase: color-mix(in srgb, #f59e0b 88%, var(--dsw-alias-label-primary));
  height: 100%;
  min-height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  background:
    radial-gradient(1000px 440px at 3% -12%, color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent), transparent 66%),
    radial-gradient(760px 360px at 100% 0%, color-mix(in srgb, #f59e0b 6%, transparent), transparent 70%),
    var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
.pfc-root *, .pfc-root *::before, .pfc-root *::after { box-sizing: border-box; }
.pfc-shell { width: min(1280px, 100%); margin: 0 auto; padding: 24px 28px 52px; }
.pfc-sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}

/* Hero */
.pfc-hero {
  position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between;
  gap: 24px; padding: 26px 28px; margin-bottom: 16px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 24px; background: linear-gradient(135deg, var(--dsw-alias-bg-layer-1), var(--dsw-alias-bg-layer-2));
}
.pfc-hero::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background-image: radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--dsw-alias-label-secondary) 20%, transparent) 1px, transparent 1.3px);
  background-size: 23px 23px; opacity: .25; mask-image: linear-gradient(90deg, transparent, #000 56%, #000);
}
.pfc-hero::after {
  content: ""; position: absolute; width: 380px; height: 380px; right: -145px; top: -215px; border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); pointer-events: none;
  box-shadow: 0 0 0 46px color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent),
              0 0 0 92px color-mix(in srgb, var(--dsw-alias-brand-primary) 3%, transparent);
}
.pfc-hero > * { position: relative; z-index: 1; }
.pfc-hero-main { display: flex; align-items: center; gap: 16px; min-width: 0; }
.pfc-brandmark {
  width: 58px; height: 58px; flex: none; border-radius: 17px; overflow: hidden;
  box-shadow: 0 7px 20px color-mix(in srgb, #062c37 28%, transparent);
}
.pfc-brandmark svg { display: block; width: 100%; height: 100%; }
.pfc-brand-copy { min-width: 0; }
.pfc-kicker, .pfc-step {
  font-size: 10px; font-weight: 750; letter-spacing: .15em; line-height: 1.3;
  text-transform: uppercase; color: color-mix(in srgb, var(--dsw-alias-brand-primary) 82%, var(--dsw-alias-label-primary));
}
.pfc-hero h1 {
  margin: 5px 0 0; font-size: clamp(25px, 3vw, 36px); line-height: 1.12;
  letter-spacing: -.035em; font-weight: 760; overflow-wrap: anywhere;
}
.pfc-hero-sub { margin: 8px 0 0; max-width: 640px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.65; }
.pfc-hero-side { display: flex; flex-direction: column; align-items: flex-end; gap: 9px; flex: none; }
.pfc-hero-actions { display: flex; align-items: center; gap: 6px; }
.pfc-back-btn, .pfc-lang-btn { height: 26px; padding: 0 9px; font-size: 10.5px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 68%, transparent); }
.pfc-hero-facts { display: flex; gap: 8px; flex: none; }
.pfc-fact {
  min-width: 102px; max-width: 145px; padding: 11px 12px; border-radius: 13px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent);
  backdrop-filter: blur(6px);
}
.pfc-fact strong { display: block; font-size: 19px; line-height: 1.15; letter-spacing: -.035em; font-weight: 760; white-space: nowrap; }
.pfc-fact span { display: block; margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.4; }

/* Grid and cards */
.pfc-grid { display: grid; grid-template-columns: minmax(0, .93fr) minmax(0, 1.07fr); gap: 16px; align-items: start; }
.pfc-card {
  min-width: 0; padding: 20px 21px 21px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 20px; background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 10px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent);
}
.pfc-section-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 15px; }
.pfc-section-title { margin: 4px 0 0; font-size: 19px; font-weight: 730; line-height: 1.25; letter-spacing: -.02em; }
.pfc-section-sub { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.5; }
.pfc-block-title { margin: 0; font-size: 12.5px; font-weight: 680; letter-spacing: -.005em; }
.pfc-block-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
.pfc-block-hint { color: var(--dsw-alias-label-secondary); font-size: 10.8px; line-height: 1.45; }
.pfc-section { margin-top: 17px; }

/* Buttons and inputs */
.pfc-btn, .pfc-ghost-btn, .pfc-copy-btn, .pfc-count-btn, .pfc-type-btn, .pfc-fs-chip, .pfc-method, .pfc-design-tab {
  appearance: none; font: inherit; color: inherit; cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.pfc-btn:focus-visible, .pfc-ghost-btn:focus-visible, .pfc-copy-btn:focus-visible,
.pfc-count-btn:focus-visible, .pfc-type-btn:focus-visible,
.pfc-fs-chip:focus-visible, .pfc-method:focus-visible, .pfc-design-tab:focus-visible, .pfc-input:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px;
}
.pfc-ghost-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px; flex: none;
  height: 30px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-size: 11px; font-weight: 600; white-space: nowrap; transition: background .15s ease, border-color .15s ease;
}
.pfc-ghost-btn:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.pfc-ghost-btn svg { flex: none; opacity: .75; }
.pfc-input {
  width: 100%; height: 37px; padding: 0 34px 0 10px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; font-weight: 550;
  font-variant-numeric: tabular-nums; transition: border-color .15s ease, box-shadow .15s ease;
}
.pfc-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .65; }
.pfc-input:hover { border-color: var(--dsw-alias-border-l2); }
.pfc-input:focus { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.pfc-input--prewarp { height: 36px; }
.pfc-input--plain { padding-right: 10px; }

/* Design mode */
.pfc-design-section { margin-top: 0; }
.pfc-design-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.pfc-design-tab {
  display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; min-height: 38px;
  padding: 7px 6px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 56%, transparent);
  color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 660; line-height: 1.25;
  text-align: center; transition: background .15s ease, border-color .15s ease, color .15s ease, box-shadow .15s ease;
}
.pfc-design-tab:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.pfc-design-tab[aria-pressed="true"] {
  color: color-mix(in srgb, var(--dsw-alias-brand-primary) 84%, var(--dsw-alias-label-primary));
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
}
.pfc-design-glyph { flex: none; }
.pfc-design-description { margin: 8px 1px 0; color: var(--dsw-alias-label-secondary); font-size: 10.8px; line-height: 1.55; }

/* Sampling */
.pfc-sampling-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
.pfc-sampling-grid--single { grid-template-columns: minmax(0, 1fr); }
.pfc-field-label { display: block; margin-bottom: 5px; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; }
.pfc-unit-field { position: relative; display: block; min-width: 0; }
.pfc-unit {
  position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
  color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; pointer-events: none;
}
.pfc-fs-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
.pfc-fs-chip {
  height: 24px; padding: 0 8px; border-radius: 7px; border: 1px solid transparent;
  background: transparent; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600;
  font-variant-numeric: tabular-nums; transition: background .15s ease, color .15s ease;
}
.pfc-fs-chip:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.pfc-fs-chip[aria-pressed="true"] {
  color: color-mix(in srgb, var(--dsw-alias-brand-primary) 84%, var(--dsw-alias-label-primary));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1));
}
.pfc-sampling-meta {
  display: flex; flex-wrap: wrap; gap: 5px 14px; margin-top: 8px;
  color: var(--dsw-alias-label-secondary); font-size: 10.8px; line-height: 1.5;
}
.pfc-sampling-meta b { color: var(--dsw-alias-label-primary); font-weight: 600; font-variant-numeric: tabular-nums; }
.pfc-gain-hint { margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.8px; line-height: 1.5; }

/* Parameterized peak / notch filters */
.pfc-filter-card {
  margin-top: 14px; padding: 13px 13px 12px; border-radius: 15px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1));
  background: linear-gradient(140deg,
    color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)),
    color-mix(in srgb, var(--dsw-alias-brand-primary) 2%, var(--dsw-alias-bg-layer-1)));
}
.pfc-filter-card--notch {
  border-color: color-mix(in srgb, #f59e0b 27%, var(--dsw-alias-border-l1));
  background: linear-gradient(140deg,
    color-mix(in srgb, #f59e0b 8%, var(--dsw-alias-bg-layer-1)),
    color-mix(in srgb, #f59e0b 2%, var(--dsw-alias-bg-layer-1)));
}
.pfc-filter-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.pfc-filter-card-title { margin: 0; font-size: 12.5px; font-weight: 700; line-height: 1.35; }
.pfc-filter-card-sub { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }
.pfc-filter-badge {
  flex: none; padding: 3px 8px; border-radius: 999px; white-space: nowrap;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 27%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-brand-primary) 82%, var(--dsw-alias-label-primary));
  font-size: 9.5px; font-weight: 700; line-height: 1.4;
}
.pfc-filter-card--notch .pfc-filter-badge {
  border-color: color-mix(in srgb, #f59e0b 30%, transparent);
  background: color-mix(in srgb, #f59e0b 10%, transparent);
  color: color-mix(in srgb, #d97706 78%, var(--dsw-alias-label-primary));
}
.pfc-filter-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 9px; }
.pfc-filter-field { min-width: 0; }
.pfc-filter-field .pfc-input { height: 35px; font-size: 12.5px; }
.pfc-filter-readonly {
  display: flex; align-items: center; width: 100%; height: 35px; padding: 0 10px; border-radius: 10px;
  border: 1px dashed var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-bg-base) 48%, transparent);
  color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 630;
  font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pfc-filter-derived {
  margin-top: 11px; padding: 10px 11px; border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 82%, transparent);
}
.pfc-filter-derived--empty { border-style: dashed; color: var(--dsw-alias-label-secondary); font-size: 10.8px; line-height: 1.55; }
.pfc-filter-derived-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 8px; margin-bottom: 6px; }
.pfc-filter-derived-title { color: color-mix(in srgb, var(--dsw-alias-label-primary) 86%, var(--dsw-alias-label-secondary)); font-size: 10.5px; font-weight: 700; }
.pfc-filter-derived-freq { color: var(--dsw-alias-label-secondary); font-size: 10.2px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pfc-filter-facts { display: flex; flex-direction: column; gap: 4px; margin: 0; }
.pfc-filter-facts > div { display: grid; grid-template-columns: 55px minmax(0, 1fr); align-items: baseline; gap: 7px; }
.pfc-filter-facts dt { color: var(--dsw-alias-label-secondary); font-size: 10.2px; line-height: 1.55; }
.pfc-filter-facts dd { min-width: 0; margin: 0; color: var(--dsw-alias-label-primary); font-size: 10.6px; line-height: 1.55; overflow-wrap: anywhere; }
.pfc-filter-facts dd.pfc-filter-number { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.4px; font-weight: 560; letter-spacing: -.025em; font-variant-numeric: tabular-nums; }
.pfc-filter-derived-note {
  margin: 8px 0 0; padding-top: 7px; border-top: 1px dashed var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); font-size: 10.2px; line-height: 1.55; overflow-wrap: anywhere;
}

/* Methods */
.pfc-method-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.pfc-method {
  display: flex; align-items: flex-start; gap: 8px; min-width: 0; padding: 9px 10px 9px 9px;
  border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 54%, transparent);
  text-align: left; transition: background .15s ease, border-color .15s ease, box-shadow .15s ease;
}
.pfc-method:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.pfc-method[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 58%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
}
.pfc-radio {
  position: relative; width: 14px; height: 14px; flex: none; margin-top: 2px; border-radius: 50%;
  border: 1.5px solid var(--dsw-alias-border-l2); background: transparent;
}
.pfc-method[aria-pressed="true"] .pfc-radio { border-color: var(--dsw-alias-brand-primary); }
.pfc-method[aria-pressed="true"] .pfc-radio::after {
  content: ""; position: absolute; inset: 2.5px; border-radius: 50%; background: var(--dsw-alias-brand-primary);
}
.pfc-method-copy { min-width: 0; }
.pfc-method-label { display: block; font-size: 12px; font-weight: 680; line-height: 1.35; overflow-wrap: anywhere; }
.pfc-method-note { display: block; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 10.2px; line-height: 1.45; overflow-wrap: anywhere; }
.pfc-prewarp {
  margin-top: 9px; padding: 10px 11px 11px; border-radius: 12px;
  border: 1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent);
}
.pfc-prewarp-label { display: block; margin-bottom: 5px; font-size: 11.5px; font-weight: 650; }
.pfc-prewarp-hint { margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }

/* Model note */
.pfc-model-note {
  display: flex; align-items: flex-start; gap: 8px; margin-top: 14px; padding: 9px 10px;
  border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 7%, transparent);
  color: var(--dsw-alias-label-secondary); font-size: 10.8px; line-height: 1.62;
}
.pfc-model-tag {
  flex: none; padding: 1px 6px; border-radius: 5px; font-size: 9.5px; font-weight: 750; letter-spacing: .06em;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-brand-primary) 82%, var(--dsw-alias-label-primary));
}

/* Root editors */
.pfc-root-editor { margin-top: 14px; }
.pfc-root-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 7px; }
.pfc-root-head-left { display: flex; align-items: center; gap: 7px; min-width: 0; }
.pfc-root-symbol {
  display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px;
  border-radius: 6px; font-size: 16px; font-weight: 700; line-height: 1; flex: none;
}
.pfc-root-symbol--zero { color: var(--pfc-zero); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.pfc-root-symbol--pole { color: var(--pfc-pole); background: color-mix(in srgb, #f59e0b 11%, transparent); }
.pfc-root-title { font-size: 12.5px; font-weight: 680; }
.pfc-cap { display: inline-flex; align-items: center; gap: 3px; margin-left: 2px; }
.pfc-cap-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-border-l2); opacity: .55; }
.pfc-cap-dot--on { opacity: 1; background: var(--pfc-zero); }
.pfc-root-editor--pole .pfc-cap-dot--on { background: var(--pfc-pole); }
.pfc-root-count-picker {
  display: inline-flex; align-items: center; gap: 1px; flex: none; padding: 2px;
  border-radius: 9px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 55%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 8%, transparent);
  font-variant-numeric: tabular-nums;
}
.pfc-root-count-label {
  padding: 0 4px 0 5px; color: var(--dsw-alias-label-secondary);
  font-size: 9.8px; font-weight: 600; line-height: 1.4; white-space: nowrap;
}
.pfc-count-btn {
  display: inline-flex; align-items: center; justify-content: center; width: 23px; height: 24px;
  padding: 0; border: 0; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; line-height: 1;
  transition: background .15s ease, color .15s ease, box-shadow .15s ease;
}
.pfc-count-btn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-bg-base) 54%, transparent); }
.pfc-count-btn[aria-pressed="true"] {
  color: var(--pfc-zero); background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent);
}
.pfc-root-editor--pole .pfc-count-btn[aria-pressed="true"] { color: var(--pfc-pole); }
.pfc-count-btn:disabled { opacity: .27; cursor: not-allowed; }
.pfc-root-rows { display: flex; flex-direction: column; gap: 6px; }
.pfc-root-row {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 7px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent);
}
.pfc-type-switch {
  display: inline-flex; flex: none; padding: 2px; gap: 1px; border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent);
}
.pfc-type-btn {
  height: 24px; padding: 0 6px; border: 0; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 600; white-space: nowrap;
  transition: background .15s ease, color .15s ease;
}
.pfc-type-btn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.pfc-type-btn[aria-pressed="true"] {
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
}
.pfc-type-btn:disabled { opacity: .35; cursor: not-allowed; }
.pfc-row-freq { flex: 1 1 92px; min-width: 82px; }
.pfc-row-freq .pfc-input { height: 34px; padding-right: 30px; font-size: 12.5px; }
.pfc-row-zeta { flex: 0 1 90px; min-width: 76px; }
.pfc-row-zeta .pfc-input { height: 34px; padding: 0 7px 0 25px; font-size: 12.5px; }
.pfc-prefix {
  position: absolute; left: 9px; top: 50%; transform: translateY(-50%);
  color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 600; pointer-events: none;
}
.pfc-empty-roots {
  padding: 10px 11px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 11px;
  color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.55;
}
.pfc-limit-hint { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }

/* Results */
.pfc-status {
  display: inline-flex; align-items: center; gap: 6px; flex: none; max-width: 100%;
  padding: 5px 10px; border-radius: 999px; border: 1px solid transparent;
  font-size: 11px; font-weight: 680; line-height: 1.4;
}
.pfc-status-dot { width: 6px; height: 6px; flex: none; border-radius: 50%; background: currentColor; }
.pfc-status--stable {
  color: var(--pfc-good); border-color: color-mix(in srgb, #10b981 27%, transparent);
  background: color-mix(in srgb, #10b981 10%, transparent);
}
.pfc-status--marginal {
  color: var(--pfc-warn); border-color: color-mix(in srgb, #f59e0b 30%, transparent);
  background: color-mix(in srgb, #f59e0b 10%, transparent);
}
.pfc-status--unstable {
  color: var(--pfc-bad); border-color: color-mix(in srgb, #ef4444 30%, transparent);
  background: color-mix(in srgb, #ef4444 10%, transparent);
}
.pfc-equation {
  position: relative; overflow: hidden; padding: 15px 16px 14px; border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 23%, var(--dsw-alias-border-l1));
  background:
    linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--dsw-alias-brand-primary) 2%, var(--dsw-alias-bg-layer-1)));
}
.pfc-equation::after {
  content: ""; position: absolute; width: 170px; height: 170px; right: -70px; bottom: -105px;
  border-radius: 50%; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);
  box-shadow: 0 0 0 24px color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, transparent);
  pointer-events: none;
}
.pfc-equation > * { position: relative; z-index: 1; }
.pfc-eq-label { color: color-mix(in srgb, var(--dsw-alias-brand-primary) 80%, var(--dsw-alias-label-primary)); font-size: 10px; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; margin-bottom: 7px; }
.pfc-eq-main {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  font-size: 12.8px; font-weight: 550; line-height: 1.78; overflow-wrap: anywhere; word-break: break-word;
}
.pfc-eq-diff {
  margin-top: 10px; padding-top: 9px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 76%, transparent);
  color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.68;
}
.pfc-eq-diff span { display: block; margin-bottom: 2px; font-size: 9.5px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; opacity: .85; }
.pfc-eq-diff code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow-wrap: anywhere; word-break: break-word; }
.pfc-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 11px; }
.pfc-metric { min-width: 0; padding: 9px 10px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 58%, transparent); }
.pfc-metric-label { display: block; color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pfc-metric-value { display: block; margin-top: 2px; font-size: 15px; font-weight: 720; letter-spacing: -.02em; line-height: 1.35; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pfc-metric-value--mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; letter-spacing: -.03em; }
.pfc-metric-sub { display: block; margin-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 9.8px; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* Open-loop Bode plot */
.pfc-bode-card {
  min-width: 0; margin-top: 13px; padding: 12px 12px 11px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 58%, transparent);
}
.pfc-bode-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 10px; }
.pfc-bode-heading { flex: 1 1 150px; min-width: 0; padding-top: 1px; }
.pfc-bode-title { margin: 0; font-size: 12.5px; font-weight: 700; line-height: 1.35; letter-spacing: -.005em; }
.pfc-bode-sub { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.2px; line-height: 1.45; }
.pfc-bode-dc {
  flex: 0 1 auto; min-width: 0; padding: 6px 9px 7px;
  border: 1px solid color-mix(in srgb, var(--pfc-bode-gain) 26%, var(--dsw-alias-border-l1));
  border-radius: 10px; background: color-mix(in srgb, var(--pfc-bode-gain) 5%, var(--dsw-alias-bg-layer-1));
  font-variant-numeric: tabular-nums;
}
.pfc-bode-dc--zero { border-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 5%, var(--dsw-alias-bg-layer-1)); }
.pfc-bode-dc--pole { border-color: color-mix(in srgb, var(--pfc-bode-phase) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--pfc-bode-phase) 6%, var(--dsw-alias-bg-layer-1)); }
.pfc-bode-dc-main { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 6px; line-height: 1.4; }
.pfc-bode-dc-label { color: var(--dsw-alias-label-secondary); font-size: 9.9px; font-weight: 600; white-space: nowrap; }
.pfc-bode-dc-value { color: var(--pfc-bode-gain); font-size: 11.5px; font-weight: 720; white-space: nowrap; }
.pfc-bode-dc--pole .pfc-bode-dc-value { color: var(--pfc-bode-phase); }
.pfc-bode-dc-phase { color: var(--pfc-bode-phase); font-style: normal; font-size: 10px; font-weight: 680; white-space: nowrap; }
.pfc-bode-dc-sub { display: block; margin-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.4; white-space: nowrap; }
.pfc-bode-readout {
  flex: 0 1 290px; min-width: 238px; margin-left: auto; padding: 6px 9px 7px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 84%, transparent);
  font-variant-numeric: tabular-nums;
}
.pfc-bode-readout-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 2px; color: var(--dsw-alias-label-secondary); font-size: 9.6px; line-height: 1.4; }
.pfc-bode-readout-head strong { color: var(--dsw-alias-label-primary); font-size: 11px; font-weight: 700; white-space: nowrap; }
.pfc-bode-readout-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 10px; line-height: 1.55; }
.pfc-bode-readout-name { color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.pfc-bode-readout-metric { display: inline-flex; align-items: baseline; gap: 7px; white-space: nowrap; }
.pfc-bode-readout-metric b { color: var(--pfc-bode-gain); font-weight: 680; }
.pfc-bode-readout-metric em { color: var(--pfc-bode-phase); font-style: normal; font-weight: 680; }
.pfc-bode-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 8px 1px 6px; color: var(--dsw-alias-label-secondary); font-size: 9.8px; line-height: 1.45; }
.pfc-bode-legend-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.pfc-bode-swatch { display: inline-block; width: 19px; flex: none; border-top: 2px solid var(--dsw-alias-label-primary); }
.pfc-bode-swatch--discrete { border-top-style: dashed; border-top-color: var(--dsw-alias-label-secondary); }
.pfc-bode-swatch--nyquist { width: 0; height: 9px; border-top: 0; border-left: 1.5px dashed var(--dsw-alias-label-secondary); }
.pfc-bode-svg {
  display: block; width: 100%; height: auto; border-radius: 10px; outline: none;
  cursor: crosshair; touch-action: pan-y; user-select: none; -webkit-user-select: none;
}
.pfc-bode-svg:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.pfc-bode-plot-bg { fill: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, transparent); stroke: var(--dsw-alias-border-l1); stroke-width: .8; }
.pfc-bode-grid { stroke: var(--dsw-alias-border-l1); stroke-width: .7; opacity: .76; }
.pfc-bode-tick { fill: var(--dsw-alias-label-secondary); font-family: inherit; font-size: 9.2px; font-variant-numeric: tabular-nums; }
.pfc-bode-axis-title { fill: var(--dsw-alias-label-secondary); font-family: inherit; font-size: 10px; font-weight: 700; letter-spacing: .02em; }
.pfc-bode-axis-title--gain { fill: var(--pfc-bode-gain); }
.pfc-bode-axis-title--phase { fill: var(--pfc-bode-phase); }
.pfc-bode-line { fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.pfc-bode-line--gain { stroke: var(--pfc-bode-gain); }
.pfc-bode-line--phase { stroke: var(--pfc-bode-phase); }
.pfc-bode-line--continuous { stroke-width: 2.1; }
.pfc-bode-line--discrete { stroke-width: 1.6; stroke-dasharray: 5 4; opacity: .66; }
.pfc-bode-nyquist { stroke: var(--dsw-alias-label-secondary); stroke-width: 1; stroke-dasharray: 3 3; opacity: .55; }
.pfc-bode-probe-layer { pointer-events: none; }
.pfc-bode-probe { stroke: var(--dsw-alias-label-primary); stroke-width: 1; stroke-dasharray: 3 3; opacity: .55; }
.pfc-bode-dot--gain.pfc-bode-dot--continuous { fill: var(--dsw-alias-bg-layer-1); stroke: var(--pfc-bode-gain); stroke-width: 2; }
.pfc-bode-dot--phase.pfc-bode-dot--continuous { fill: var(--dsw-alias-bg-layer-1); stroke: var(--pfc-bode-phase); stroke-width: 2; }
.pfc-bode-dot--gain.pfc-bode-dot--discrete { fill: var(--pfc-bode-gain); stroke: var(--dsw-alias-bg-layer-1); stroke-width: 1.2; }
.pfc-bode-dot--phase.pfc-bode-dot--discrete { fill: var(--pfc-bode-phase); stroke: var(--dsw-alias-bg-layer-1); stroke-width: 1.2; }
.pfc-bode-hint { margin: 6px 2px 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; }

/* Coefficient table */
.pfc-coeff-box { margin-top: 13px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 58%, transparent); }
.pfc-coeff-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.pfc-coeff-heading { min-width: 0; }
.pfc-coeff-title { display: block; font-size: 12px; font-weight: 680; }
.pfc-coeff-hint { display: block; margin-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 10.2px; }
.pfc-copy-row { display: flex; flex-wrap: wrap; gap: 5px; }
.pfc-copy-btn {
  display: inline-flex; align-items: center; gap: 4px; height: 27px; padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 10.3px; font-weight: 620; white-space: nowrap;
  transition: background .15s ease, border-color .15s ease, color .15s ease;
}
.pfc-copy-btn:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.pfc-copy-btn--done { color: var(--pfc-good); border-color: color-mix(in srgb, #10b981 32%, var(--dsw-alias-border-l1)); }
.pfc-copy-btn--fail { color: var(--pfc-bad); border-color: color-mix(in srgb, #ef4444 32%, var(--dsw-alias-border-l1)); }
.pfc-copy-btn svg { flex: none; }
.pfc-coeff-scroll { overflow-x: auto; }
.pfc-coeff-table { width: 100%; min-width: 455px; border-collapse: collapse; font-size: 12px; }
.pfc-coeff-table th {
  padding: 7px 12px; text-align: left; white-space: nowrap;
  color: var(--dsw-alias-label-secondary); font-size: 9.8px; font-weight: 680; letter-spacing: .035em;
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 4%, transparent);
}
.pfc-coeff-table td { padding: 9px 12px; vertical-align: middle; border-top: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 70%, transparent); }
.pfc-coeff-table tbody tr:first-child td { border-top: 0; }
.pfc-coeff-index { width: 58px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; font-size: 11px; }
.pfc-coeff-delay {
  width: 64px; white-space: nowrap; color: var(--dsw-alias-label-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; font-weight: 550;
}
.pfc-coeff-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  font-size: 12.2px; font-weight: 560; letter-spacing: -.025em; white-space: nowrap; font-variant-numeric: tabular-nums;
}
.pfc-coeff-b { color: color-mix(in srgb, var(--dsw-alias-brand-primary) 68%, var(--dsw-alias-label-primary)); }
.pfc-coeff-a { color: color-mix(in srgb, #d97706 64%, var(--dsw-alias-label-primary)); }
.pfc-coeff-tag {
  display: inline-block; margin-left: 6px; padding: 1px 5px; border-radius: 5px;
  color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 9%, transparent);
  font-family: inherit; font-size: 9px; font-weight: 600; vertical-align: 1px;
}

/* Lower result cards */
.pfc-lower { display: grid; grid-template-columns: 228px minmax(0, 1fr); gap: 10px; margin-top: 12px; }
.pfc-mini-card { min-width: 0; padding: 11px 12px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 58%, transparent); }
.pfc-mini-title { margin: 0 0 7px; color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 700; letter-spacing: .075em; text-transform: uppercase; }
.pfc-plane { display: flex; align-items: center; justify-content: center; gap: 7px; }
.pfc-plane svg { display: block; width: 120px; height: 120px; flex: none; }
.pfc-plane-legend { display: flex; flex-direction: column; gap: 5px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.4; }
.pfc-legend-row { display: flex; align-items: center; gap: 5px; white-space: nowrap; }
.pfc-legend-mark { display: inline-flex; align-items: center; justify-content: center; width: 12px; height: 12px; flex: none; font-size: 15px; line-height: 1; font-weight: 700; }
.pfc-legend-mark--zero { color: var(--pfc-zero); }
.pfc-legend-mark--pole { color: var(--pfc-pole); }
.pfc-legend-line { display: inline-block; width: 13px; height: 0; flex: none; border-top: 1.5px dashed var(--dsw-alias-label-secondary); opacity: .8; }
.pfc-z-unit { fill: none; stroke: var(--dsw-alias-label-secondary); stroke-width: 1.15; stroke-dasharray: 3.5 3.5; opacity: .8; }
.pfc-z-axis { stroke: var(--dsw-alias-border-l2); stroke-width: 1; opacity: .8; }
.pfc-z-tick { fill: var(--dsw-alias-label-secondary); font-size: 8px; font-family: inherit; opacity: .8; }
.pfc-z-origin { fill: var(--dsw-alias-label-secondary); opacity: .5; }
.pfc-z-zero { fill: none; stroke: var(--pfc-zero); stroke-width: 2; }
.pfc-z-pole { stroke: var(--pfc-pole); stroke-width: 2.2; stroke-linecap: round; }
.pfc-alerts { display: flex; flex-direction: column; gap: 6px; }
.pfc-alert {
  display: flex; align-items: flex-start; gap: 7px; padding: 8px 9px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-primary); font-size: 10.8px; line-height: 1.62;
}
.pfc-alert svg { flex: none; margin-top: 1.5px; }
.pfc-alert--warning { border-color: color-mix(in srgb, #f59e0b 28%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, #f59e0b 7%, transparent); }
.pfc-alert--warning svg { color: var(--pfc-warn); }
.pfc-alert--error { border-color: color-mix(in srgb, #ef4444 29%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, #ef4444 7%, transparent); }
.pfc-alert--error svg { color: var(--pfc-bad); }
.pfc-alert--info { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent); }
.pfc-alert--info svg { color: var(--pfc-zero); }
.pfc-ok-note {
  display: flex; align-items: flex-start; gap: 7px; padding: 8px 9px; border-radius: 10px;
  border: 1px solid color-mix(in srgb, #10b981 25%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, #10b981 7%, transparent); color: var(--dsw-alias-label-primary);
  font-size: 10.8px; line-height: 1.62;
}
.pfc-ok-note svg { flex: none; margin-top: 1.5px; color: var(--pfc-good); }
.pfc-footnote { margin: 10px 2px 0; color: var(--dsw-alias-label-secondary); font-size: 10.4px; line-height: 1.6; }
.pfc-footnote strong { color: var(--dsw-alias-label-primary); font-weight: 600; }

/* Error state */
.pfc-error-box {
  display: flex; align-items: flex-start; gap: 10px; padding: 14px; border-radius: 14px;
  border: 1px solid color-mix(in srgb, #ef4444 32%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, #ef4444 7%, transparent);
}
.pfc-error-icon { display: inline-flex; align-items: center; justify-content: center; width: 29px; height: 29px; flex: none; border-radius: 9px; background: color-mix(in srgb, #ef4444 13%, transparent); color: var(--pfc-bad); }
.pfc-error-box strong { display: block; font-size: 13px; font-weight: 690; }
.pfc-error-box p { margin: 3px 0 0; font-size: 12px; line-height: 1.62; }
.pfc-error-help { margin-top: 7px !important; color: var(--dsw-alias-label-secondary); font-size: 11px !important; }
.pfc-error-code { display: inline-block; margin-top: 7px; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10px; }

@media (max-width: 1100px) {
  .pfc-hero { align-items: flex-start; flex-direction: column; gap: 16px; }
  .pfc-hero-side { width: 100%; align-items: stretch; }
  .pfc-hero-actions { justify-content: flex-start; }
  .pfc-hero-facts { width: 100%; flex-wrap: wrap; }
  .pfc-fact { flex: 1 1 120px; }
  .pfc-grid { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 680px) {
  .pfc-shell { padding: 14px 12px 38px; }
  .pfc-hero { padding: 20px 18px; border-radius: 19px; }
  .pfc-hero-main { align-items: flex-start; gap: 11px; }
  .pfc-brandmark { width: 46px; height: 46px; border-radius: 13px; }
  .pfc-card { padding: 16px 14px 17px; border-radius: 17px; }
  .pfc-lower { grid-template-columns: minmax(0, 1fr); }
  .pfc-plane svg { width: 134px; height: 134px; }
  .pfc-plane-legend { font-size: 11px; gap: 7px; }
  .pfc-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pfc-bode-readout { flex: 1 1 100%; min-width: 0; margin-left: 0; }
  .pfc-method-note { font-size: 10px; }
}
@media (max-width: 430px) {
  .pfc-hero h1 { font-size: 24px; }
  .pfc-sampling-grid { grid-template-columns: minmax(0, 1fr); }
  .pfc-method-grid { grid-template-columns: minmax(0, 1fr); }
  .pfc-design-tab { gap: 4px; padding: 7px 4px; font-size: 10.6px; }
  .pfc-design-glyph { width: 19px; }
  .pfc-filter-card { padding: 12px 11px 11px; }
  .pfc-root-row { gap: 5px; }
  .pfc-row-freq { flex-basis: 110px; }
  .pfc-coeff-top { align-items: flex-start; }
}
@media (max-width: 370px) {
  .pfc-design-glyph { display: none; }
  .pfc-design-tab { font-size: 10px; padding: 7px 3px; }
}
@media (prefers-reduced-motion: reduce) {
  .pfc-root *, .pfc-root *::before, .pfc-root *::after { transition: none !important; animation: none !important; }
}
`;
