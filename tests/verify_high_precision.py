"""90-digit check for random_1's numerically extreme direct-feedthrough case.

SciPy's state-space conversion loses 2-12% on this case; the core's direct
polynomial substitution (Tustin / backward Euler) and modal ZOH stay near
machine epsilon. Requires mpmath (verification-only dependency).
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import mpmath as mp

ROOT = Path(__file__).resolve().parent.parent
mp.mp.dps = 90


def mul(a, b):
    out = [mp.mpc(0)] * (len(a) + len(b) - 1)
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            out[i + j] += x * y
    return out


def factor(row):
    if row["type"] == "real":
        w = 2 * mp.pi * mp.mpf(row["frequency_hz"])
        return [mp.mpc(0), mp.mpc(1)] if row["frequency_hz"] == 0 else [mp.mpc(1), 1 / w]
    w = 2 * mp.pi * mp.mpf(row["frequency_hz"])
    z = mp.mpf(row.get("damping_ratio", 0.5))
    return [mp.mpc(1), 2 * z / w, 1 / (w * w)]


def polynomial(rows, initial):
    out = [mp.mpc(initial)]
    for row in rows:
        out = mul(out, factor(row))
    return out


def power(base, exponent):
    out = [mp.mpc(1)]
    for _ in range(exponent):
        out = mul(out, base)
    return out


def substitute(poly, a, b, n):
    out = [mp.mpc(0)] * (n + 1)
    for i, c in enumerate(poly):
        term = mul(power(a, i), power(b, n - i))
        for j, value in enumerate(term):
            out[j] += c * value
    return out


def eval_poly(poly, z):
    value = mp.mpc(0)
    for c in reversed(poly):
        value = value * z + c
    return value


def references(case):
    zeros, poles = case["zeros"], case["poles"]
    T = 1 / mp.mpf(case["sampling_frequency_hz"])
    N = polynomial(zeros, case["gain"])
    D = polynomial(poles, 1)
    n = len(D) - 1
    refs = {}
    c = 2 / T
    for method, a, b in (
        ("tustin", [c, -c], [mp.mpc(1), mp.mpc(1)]),
        ("backward_euler", [mp.mpc(1), mp.mpc(-1)], [T, mp.mpc(0)]),
    ):
        num = substitute(N, a, b, n)
        den = substitute(D, a, b, n)
        refs[method] = ([v / den[0] for v in den], [v / den[0] for v in num])
    # Distinct-pole modal ZOH, avoiding any state-space similarity transform.
    roots = []
    for row in poles:
        w = 2 * mp.pi * mp.mpf(row["frequency_hz"])
        if row["type"] == "real":
            roots.append(mp.mpc(-w, 0))
        else:
            z = mp.mpf(row.get("damping_ratio", 0.5))
            wd = w * mp.sqrt(1 - z * z)
            roots.extend((mp.mpc(-z * w, wd), mp.mpc(-z * w, -wd)))
    derivative = [k * D[k] for k in range(1, len(D))]
    residues = [eval_poly(N, s) / eval_poly(derivative, s) for s in roots]
    lams = [mp.exp(s * T) for s in roots]
    feed = N[n] / D[n]
    den = [mp.mpc(1)]
    for lam in lams:
        den = mul(den, [mp.mpc(1), -lam])
    h = [sum(r * (lam ** k) * (1 - lam) / (-s) for s, r, lam in zip(roots, residues, lams)) for k in range(n)]
    f = [feed] + h
    b = [mp.mpc(0)] * (n + 1)
    for k in range(n + 1):
        for j in range(n + 1 - k):
            b[k + j] += den[k] * f[j]
    refs["zoh"] = (den, b)
    return refs


def main():
    raw = subprocess.run(
        ["node", str(ROOT / "tests" / "export-core-results.mjs")],
        cwd=ROOT, check=True, capture_output=True, text=True, encoding="utf-8",
    )
    entries = json.loads(raw.stdout)
    selected = [e for e in entries if e["case"] == "random_1" and e["method"] in ("tustin", "backward_euler", "zoh")]
    if len(selected) != 3:
        print(f"FAIL: expected 3 random_1 entries, got {len(selected)}")
        sys.exit(1)
    refs = references(selected[0]["input"])
    worst = (0.0, "")
    failed = False
    for entry in selected:
        method = entry["method"]
        got = entry["result"]["discrete"]
        for name, got_key, ref in (("a", "a", refs[method][0]), ("b", "b", refs[method][1])):
            for i, value in enumerate(got[got_key]):
                error = abs(mp.mpf(float(value)) - ref[i].real) / max(abs(ref[i]), mp.mpf("1e-300"))
                if error > worst[0]:
                    worst = (error, f"{method}/{name}[{i}]")
                if error > mp.mpf("1e-12"):
                    failed = True
                    print(f"FAIL {method} {name}[{i}] relative error {mp.nstr(error, 6)}")
    print(f"90-digit reference: 3 extreme case/method pairs; worst relative coefficient error {mp.nstr(worst[0], 6)} at {worst[1]}")
    if failed:
        sys.exit(1)
    print("All extreme-direct-feedthrough coefficients agree to < 1e-12.")


if __name__ == "__main__":
    main()
