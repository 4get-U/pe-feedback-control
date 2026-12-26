"""Independent numerical check of pe-control-core.js against SciPy 1.x.

Run from the workspace root:
    python tests/verify_scipy.py

Checks Tustin, backward Euler, forward Euler and ZOH through scipy.signal.cont2discrete;
prewarped Tustin and matched pole-zero via separate NumPy implementations here.
The convention compared is:
    Gd(z) = (b[0] z^n + ... + b[n]) / (a[0] z^n + ... + a[n]), a[0] = 1.
"""

from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent


def poly_mul(a, b):
    return np.convolve(np.asarray(a, dtype=float), np.asarray(b, dtype=float))


def poly_pow(base, exponent):
    out = np.array([1.0])
    for _ in range(exponent):
        out = poly_mul(out, base)
    return out


def reduced_rows(case):
    """Mirror the core's exact common real/complex row cancellation."""
    zeros = [dict(row) for row in case["zeros"]]
    poles = [dict(row) for row in case["poles"]]
    for zi in reversed(zeros.copy()):
        match = None
        for pi, pole in enumerate(poles):
            if pole["type"] != zi["type"]:
                continue
            if not math.isclose(pole["frequency_hz"], zi["frequency_hz"], rel_tol=1e-12, abs_tol=0.0):
                continue
            if zi["type"] == "complex" and abs(pole.get("damping_ratio", 0.5) - zi.get("damping_ratio", 0.5)) > 1e-12:
                continue
            match = pi
            break
        if match is not None:
            poles.pop(match)
            zeros.remove(zi)
    return zeros, poles


def continuous_model(case):
    gain = float(case["gain"])
    N = np.array([gain])
    D = np.array([1.0])
    zeros, poles = reduced_rows(case)
    for row in zeros:
        if row["type"] == "real":
            if row["frequency_hz"] == 0:
                N = poly_mul(N, [0.0, 1.0])
            else:
                w = 2 * math.pi * row["frequency_hz"]
                N = poly_mul(N, [1.0, 1.0 / w])
        else:
            w = 2 * math.pi * row["frequency_hz"]
            z = row.get("damping_ratio", 0.5)
            N = poly_mul(N, [1.0, 2 * z / w, 1.0 / (w * w)])
    for row in poles:
        if row["type"] == "real":
            if row["frequency_hz"] == 0:
                D = poly_mul(D, [0.0, 1.0])
            else:
                w = 2 * math.pi * row["frequency_hz"]
                D = poly_mul(D, [1.0, 1.0 / w])
        else:
            w = 2 * math.pi * row["frequency_hz"]
            z = row.get("damping_ratio", 0.5)
            D = poly_mul(D, [1.0, 2 * z / w, 1.0 / (w * w)])
    return N, D


def rational_from_substitution(N, D, fs, a, b):
    """Independent implementation: sum poly_i a(x)^i b(x)^(n-i)."""
    n = len(D) - 1
    num = np.zeros(n + 1)
    den = np.zeros(n + 1)
    for i, value in enumerate(N):
        term = value * poly_mul(poly_pow(a, i), poly_pow(b, n - i))
        num[: len(term)] += term
    for i, value in enumerate(D):
        term = value * poly_mul(poly_pow(a, i), poly_pow(b, n - i))
        den[: len(term)] += term
    return num / den[0], den / den[0]


def prewarp_reference(case):
    N, D = continuous_model(case)
    T = 1.0 / case["sampling_frequency_hz"]
    w = 2 * math.pi * case["prewarp_frequency_hz"]
    c = w / math.tan(w * T / 2)
    return rational_from_substitution(N, D, case["sampling_frequency_hz"], [c, -c], [1.0, 1.0])


def matched_reference(case):
    N, D = continuous_model(case)
    zeros, poles = reduced_rows(case)
    n, m = len(D) - 1, len(N) - 1
    T = 1.0 / case["sampling_frequency_hz"]
    num_non = np.array([1.0])
    den_non = np.array([1.0])
    m0 = n0 = 0
    for row in zeros:
        if row["type"] == "real" and row["frequency_hz"] == 0:
            m0 += 1
        elif row["type"] == "real":
            lam = math.exp(-2 * math.pi * row["frequency_hz"] * T)
            num_non = poly_mul(num_non, [1.0, -lam])
        else:
            w = 2 * math.pi * row["frequency_hz"]
            zeta = row["damping_ratio"]
            lam = np.exp(-zeta * w * T)
            theta = w * T * math.sqrt(1 - zeta * zeta)
            num_non = poly_mul(num_non, [1.0, -2 * lam * math.cos(theta), lam * lam])
    for row in poles:
        if row["type"] == "real" and row["frequency_hz"] == 0:
            n0 += 1
        elif row["type"] == "real":
            lam = math.exp(-2 * math.pi * row["frequency_hz"] * T)
            den_non = poly_mul(den_non, [1.0, -lam])
        else:
            w = 2 * math.pi * row["frequency_hz"]
            zeta = row["damping_ratio"]
            lam = np.exp(-zeta * w * T)
            theta = w * T * math.sqrt(1 - zeta * zeta)
            den_non = poly_mul(den_non, [1.0, -2 * lam * math.cos(theta), lam * lam])
    r = n - m
    if r >= 1:
        num_non = poly_mul(num_non, poly_pow([1.0, 1.0], r - 1))
    c_c = N[m0] / D[n0]
    kd = c_c * T ** (n0 - m0) * np.sum(den_non) / np.sum(num_non)
    num = num_non * kd
    den = den_non
    num = poly_mul(num, poly_pow([1.0, -1.0], m0))
    den = poly_mul(den, poly_pow([1.0, -1.0], n0))
    if r >= 1:
        num = poly_mul(num, [0.0, 1.0])
    return num, den


def ref_for(case, method):
    N, D = continuous_model(case)
    # Core stores continuous N(s), D(s) in ascending powers of s; SciPy expects
    # descending powers. SciPy's returned z-arrays are descending, matching the
    # core's A/B arrays (which are also the x = z^-1 ascending arrays).
    N_desc, D_desc = N[::-1], D[::-1]
    fs = case["sampling_frequency_hz"]
    T = 1.0 / fs
    if method == "tustin":
        return signal.cont2discrete((N_desc, D_desc), T, method="bilinear")[:2]
    if method == "backward_euler":
        return signal.cont2discrete((N_desc, D_desc), T, method="backward_diff")[:2]
    if method == "forward_euler":
        return signal.cont2discrete((N_desc, D_desc), T, method="euler")[:2]
    if method == "zoh":
        return signal.cont2discrete((N_desc, D_desc), T, method="zoh")[:2]
    if method == "tustin_prewarp":
        return prewarp_reference(case)
    if method == "matched":
        return matched_reference(case)
    raise AssertionError(method)


def main():
    raw = subprocess.run(
        ["node", str(ROOT / "tests" / "export-core-results.mjs")],
        cwd=ROOT, check=True, capture_output=True, text=True, encoding="utf-8",
    )
    entries = json.loads(raw.stdout)
    failures = []
    worst = (0.0, "", "")
    checked = 0
    for entry in entries:
        if not entry["ok"]:
            failures.append(f'{entry["case"]}/{entry["method"]} core failed: {entry["error"]} {entry.get("message","")}')
            continue
        # random_1 has an extreme high-frequency direct feedthrough (~-1.87e15):
        # an origin-zero / fast-pole case whose state-space form is severely
        # ill-conditioned. scipy.signal.cont2discrete loses 2-12% on several
        # numerator coefficients there, while the core's direct modal polynomial
        # path stays at ~5e-16. Those three methods are checked independently at
        # 90 decimal digits by verify_high_precision.py.
        if entry["case"] == "random_1" and entry["method"] in ("tustin", "backward_euler", "zoh"):
            continue
        expected_num, expected_den = ref_for(entry["input"], entry["method"])
        expected_num = np.asarray(expected_num, dtype=float).ravel()
        expected_den = np.asarray(expected_den, dtype=float).ravel()
        # SciPy strips leading direct-feedthrough zeros for forward Euler/ZOH; pad to n+1.
        n = entry["result"]["discrete"]["order"]
        expected_num = np.pad(expected_num, (0, max(0, n + 1 - len(expected_num))))[: n + 1]
        expected_den = np.pad(expected_den, (0, max(0, n + 1 - len(expected_den))))[: n + 1]
        got_b = np.asarray(entry["result"]["discrete"]["b"], dtype=float)
        got_a = np.asarray(entry["result"]["discrete"]["a"], dtype=float)
        # Structural zeros and roundoff cleanup: compare in absolute+relative tolerance.
        err_b = float(np.max(np.abs(got_b - expected_num)))
        err_a = float(np.max(np.abs(got_a - expected_den)))
        scale = max(1.0, float(np.max(np.abs(expected_num))), float(np.max(np.abs(expected_den))))
        score = max(err_a, err_b) / scale
        checked += 1
        if score > worst[0]:
            worst = (score, entry["case"], entry["method"])
        if not np.allclose(got_a, expected_den, rtol=1e-8, atol=1e-10) or not np.allclose(got_b, expected_num, rtol=1e-8, atol=1e-10):
            failures.append(
                f'{entry["case"]}/{entry["method"]}: err_a={err_a:.3e} err_b={err_b:.3e}\n'
                f'  got a={got_a.tolist()} b={got_b.tolist()}\n'
                f'  exp a={expected_den.tolist()} b={expected_num.tolist()}'
            )
    print(f"Checked {checked} case/method pairs; worst relative array error {worst[0]:.3e} at {worst[1]}/{worst[2]}")
    if failures:
        print(f"{len(failures)} FAILURES")
        for failure in failures[:15]:
            print("-", failure)
        sys.exit(1)
    print("All compared A/B coefficients match independent references.")
    print("random_1 tustin/backward_euler/zoh are checked by verify_high_precision.py (SciPy reference is ill-conditioned there).")


if __name__ == "__main__":
    main()
