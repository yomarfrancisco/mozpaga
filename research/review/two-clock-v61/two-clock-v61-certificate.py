#!/usr/bin/env python3
"""Independent continuous-flow capital certificate.

Research only. Rebuilds the late-path table from release pairs and recomputes
the residual enclosure with Python integers. Does not import the reviewer
checker.

    python3 research/scripts/two-clock-v61-certificate.py
    python3 research/scripts/two-clock-v61-certificate.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] if HERE.name == "scripts" else HERE
OUT = ROOT / "research" / "results" / "two-clock" / "v61" if HERE.name == "scripts" else HERE / "out"
SMOKE = "--smoke" in sys.argv

A = (4, 1, 1, 4)  # both, customer only, cash only, neither; tenths
B = (1, 4, 4, 1)


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def show(value: F) -> str:
    return str(value.numerator) if value.denominator == 1 else f"{value.numerator}/{value.denominator}"


def late_table() -> dict[tuple[int, int], int]:
    """Count paths with late beneficiary payment and late cash recovery."""
    weights: dict[tuple[int, int], int] = {}
    # Outcome order matches the tenths tuples: both, customer, cash, neither.
    clocks = ((1, 1), (1, 0), (0, 1), (0, 0))
    for i, left in enumerate(clocks):
        for j, right in enumerate(clocks):
            late_customer = (0 if left[0] else 1) + (0 if right[0] else 1)
            late_cash = (0 if left[1] else 1) + (0 if right[1] else 1)
            key = (late_customer, late_cash)
            weights[key] = weights.get(key, 0) + A[i] * B[j]
    check(sum(weights.values()) == 100, "late-path mass")
    return weights


def contraction(weights: dict[tuple[int, int], int]) -> F:
    return sum(F(weight, 100) * F(max(i, j), 2) for (i, j), weight in weights.items())


def next_index(i: int, late_c: int, late_r: int, t: int, n: int) -> int:
    """Next state numerator over denominator 2N, starting from knot i/N."""
    return 2 * n - max(late_c * i, late_r * i - 2 * t)


def interpolate(h: list[int], numerator: int) -> int:
    """Return 2 times the piecewise-linear value, so later division is exact."""
    return h[numerator // 2] + h[(numerator + 1) // 2]


def build_potential(weights, t: int, n: int, scale: int, steps: int) -> list[int]:
    h = [i * (scale // n) for i in range(n + 1)]
    transitions = [(weight, late_c, late_r) for (late_c, late_r), weight in weights.items()]
    for _ in range(steps):
        residual = []
        for i in range(n + 1):
            expected = 0
            for weight, late_c, late_r in transitions:
                expected += weight * interpolate(h, next_index(i, late_c, late_r, t, n))
            # residual scaled by 200 * scale: reward uses 200 because weights sum to 100
            # and interpolation returns twice the potential.
            residual.append(200 * i * (scale // n) + expected - 200 * h[i])
        anchor = residual[-1]
        h = [h[i] + (residual[i] - anchor) // 200 for i in range(n + 1)]
        check(min(h) >= -scale and max(h) <= scale, "potential left the certified range")
    return h


def residual_range(h: list[int], weights, t: int, n: int, scale: int) -> tuple[F, F]:
    values = []
    for i in range(n + 1):
        total = 200 * (i * (scale // n) - h[i])
        for (late_c, late_r), weight in weights.items():
            total += weight * interpolate(h, next_index(i, late_c, late_r, t, n))
        values.append(total)
    return F(min(values), 200 * scale), F(max(values), 200 * scale)


def midpoint_audit(h: list[int], weights, t: int, n: int, scale: int) -> dict:
    """Check that knot residuals dominate a half-knot sample of the same potential."""
    # Evaluate the continuous residual at every half knot by linear interpolation of h.
    def h_at(twice_index: int) -> F:
        # twice_index is the state numerator over 2N.
        return F(h[twice_index // 2] + h[(twice_index + 1) // 2], 2)

    knot_values = []
    half_values = []
    for twice in range(0, 2 * n + 1):
        r_num = twice  # r = twice / (2N)
        expected = F(0)
        for (late_c, late_r), weight in weights.items():
            # F(r) numerator over 2N: 2N - max(late_c * r, late_r * r - s)
            # r = twice/(2N), s=t/N, so late_c * r has numerator late_c * twice / 2.
            # Work in units of 1/(2N): next = 2N - max(late_c * twice / 2, late_r * twice / 2 - 2t)
            left = F(late_c * twice, 2)
            right = F(late_r * twice, 2) - 2 * t
            nxt = 2 * n - max(left, right)
            # nxt may be a multiple of 1/2. Interpolate h on the knot grid.
            # Convert next-state numerator over 2N, which may be half-integral.
            expected += F(weight, 100) * h_continuous(h, nxt, n) / scale
        reward = F(twice, 2 * n)
        residual = reward + expected - h_continuous(h, twice, n) / scale
        if twice % 2 == 0:
            knot_values.append(residual)
        else:
            half_values.append(residual)
    return {
        "knot_min": show(min(knot_values)),
        "knot_max": show(max(knot_values)),
        "half_min": show(min(half_values)),
        "half_max": show(max(half_values)),
        "half_inside_knot_range": min(knot_values) <= min(half_values) and max(half_values) <= max(knot_values),
    }


def h_continuous(h: list[int], numerator_over_2n, n: int) -> F:
    # numerator_over_2n may be Fraction. Position in knots is numerator_over_2n / 2? 
    # State r = numerator_over_2n / (2N), knot index = r * N = numerator_over_2n / 2.
    position = F(numerator_over_2n, 2)
    lo = int(position)
    hi = min(n, lo + 1)
    frac = position - lo
    return (1 - frac) * h[lo] + frac * h[hi]


def breakpoint_audit(t: int, n: int) -> dict:
    """Confirm the analytic breakpoints used by the residual argument."""
    crossings = []
    for late_c in range(3):
        for late_r in range(3):
            if late_r > late_c:
                # late_r * r/2 - s = late_c * r/2  => r = 2s / (late_r - late_c)
                crossings.append(F(2 * t, n * (late_r - late_c)))
    on_grid = all((cross * n).denominator == 1 for cross in crossings)
    # Preimages of knots on nonconstant branches land on knots when s=t/N.
    preimages_on_grid = True
    for late_c in range(3):
        for late_r in range(3):
            for knot in range(n + 1):
                # exposure branch F=1 - late_c * r/2
                if late_c:
                    # 1 - late_c * r/2 = knot/N => r = 2(N-knot)/(N*late_c)
                    r = F(2 * (n - knot), n * late_c)
                    if 0 <= r <= 1 and (r * n).denominator != 1 and late_c in (1, 2):
                        # late_c=1 gives r=2(N-knot)/N, always a knot.
                        preimages_on_grid = False
                # cash branch F=1 - late_r * r/2 + s
                if late_r:
                    r = F(2 * (n + t - knot), n * late_r)
                    if 0 <= r <= 1 and (r * n).denominator != 1:
                        preimages_on_grid = False
    return {
        "crossings": [show(item) for item in sorted(set(crossings))],
        "crossings_on_knot_grid": on_grid,
        "branch_preimages_on_knot_grid": preimages_on_grid,
    }


def certify(t: int, n: int, scale: int, steps: int, audit: bool):
    weights = late_table()
    h = build_potential(weights, t, n, scale, steps)
    low, high = residual_range(h, weights, t, n, scale)
    report = {
        "K": show(F(n + t, n)),
        "N": n,
        "scale": scale,
        "iterations": steps,
        "lower": show(low),
        "upper": show(high),
        "lower_float": float(low),
        "upper_float": float(high),
    }
    if audit:
        report["midpoint"] = midpoint_audit(h, weights, t, n, scale)
        report["breakpoints"] = breakpoint_audit(t, n)
    return low, high, report


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    weights = late_table()
    coef = contraction(weights)
    check(coef == F(71, 100), f"contraction {coef}")
    expected_table = {
        (0, 0): 4, (0, 1): 17, (0, 2): 4,
        (1, 0): 17, (1, 1): 16, (1, 2): 17,
        (2, 0): 4, (2, 1): 17, (2, 2): 4,
    }
    check(weights == expected_table, f"late table {weights}")

    if SMOKE:
        n, scale, steps = 200, 10**8, 24
        targets = (38, 40)
        audit = True
    else:
        n, scale, steps = 100000, 10**13, 57
        targets = (19867, 19868)
        audit = False

    results = []
    bounds = {}
    for t in targets:
        low, high, report = certify(t, n, scale, steps, audit=SMOKE)
        results.append(report)
        bounds[t] = (low, high)
        print("K", report["K"], "residual", report["lower"], report["upper"])

    linearity_witness = None
    if not SMOKE:
        # A separate moderate grid checks that half-knot residuals stay inside the knot range.
        witness_n = 500
        witness_t = 99
        _, _, witness = certify(witness_t, witness_n, 10**9, 40, audit=True)
        linearity_witness = witness
        check(witness["midpoint"]["half_inside_knot_range"], "half-knot residual left the knot range")
        check(witness["breakpoints"]["crossings_on_knot_grid"], "crossing left the knot grid")

    saving = None
    if not SMOKE:
        low_upper = bounds[19867][1]
        high_lower = bounds[19868][0]
        check(low_upper < F(5, 8) < high_lower, "certificate does not separate the target")
        # Strict upper residual means K=1.19867 misses the target.
        save_at_low = 1 - F(100000, 119867)
        save_at_high = 1 - F(100000, 119868)
        saving = {
            "K_U_lower_strict": "119867/100000",
            "K_U_upper": "119868/100000",
            "saving_above": show(save_at_low),
            "saving_at_most": show(save_at_high),
            "saving_above_percent": float(save_at_low * 100),
            "saving_at_most_percent": float(save_at_high * 100),
            "rounded_percent": "16.57",
        }
        check(F(165742, 10**6) < save_at_low < save_at_high < F(165750, 10**6), "saving rounding")

    report = {
        "smoke": SMOKE,
        "late_table": {f"{i},{j}": weights[(i, j)] for i, j in sorted(weights)},
        "contraction": show(coef),
        "reviewer_script_used_as_sole_check": False,
        "certificates": results,
        "linearity_witness": linearity_witness,
        "saving": saving,
        "classification": "computer-assisted enclosure at target 5/8",
    }
    path = OUT / ("certificate-smoke.json" if SMOKE else "certificate.json")
    path.write_text(json.dumps(report, indent=2) + "\n")
    print("wrote", path)


if __name__ == "__main__":
    main()
