#!/usr/bin/env python3
"""Independent long-run checks for the two-clock recycling model.

Research only. Uses an explicit cash-and-exposure recursion and a separate
smaller-balance recursion. Does not import the reviewer scripts.

    python3 research/scripts/two-clock-v61-longrun.py
    python3 research/scripts/two-clock-v61-longrun.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from functools import cache
from itertools import product
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] if HERE.name == "scripts" else HERE
OUT = ROOT / "research" / "results" / "two-clock" / "v61" if HERE.name == "scripts" else HERE / "out"
SMOKE = "--smoke" in sys.argv

A40 = (((1, 1), F(2, 5)), ((1, 0), F(1, 10)), ((0, 1), F(1, 10)), ((0, 0), F(2, 5)))
B40 = (((1, 1), F(1, 10)), ((1, 0), F(2, 5)), ((0, 1), F(2, 5)), ((0, 0), F(1, 10)))


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def show(value) -> str:
    if isinstance(value, F):
        return str(value.numerator) if value.denominator == 1 else f"{value.numerator}/{value.denominator}"
    return str(value)


def atoms(swap: bool = False):
    left, right = (B40, A40) if swap else (A40, B40)
    rows = []
    for (a, pa), (b, pb) in product(left, right):
        rows.append((a, b, pa * pb))
    return rows


ATOMS = atoms(False)
SWAP = atoms(True)


def releases(x, y, left, right):
    customer = (x * left[0] if x else 0) + (y * right[0] if y else 0)
    recovered = (x * left[1] if x else 0) + (y * right[1] if y else 0)
    return customer, recovered


def pair_value(K: int, H: int, horizon: int, informed: bool, policy: str = "optimal"):
    @cache
    def value(left: int, cash: int, exposure: int) -> F:
        if left == 0:
            return F(0)
        best = F(0)
        cap = min(cash, exposure, H)
        for deployed in range(cap + 1):
            for y in range(deployed + 1):
                x = deployed - y
                if policy == "equal-full" and (deployed != cap or y not in (deployed // 2, (deployed + 1) // 2)):
                    continue
                if policy == "current-hedge":
                    target = hedge_y(cash, exposure, informed)
                    if deployed != cap or y != target:
                        continue
                laws = [(ATOMS, F(1))] if informed else [(ATOMS, F(1, 2)), (SWAP, F(1, 2))]
                expected = F(0)
                for law, prior in laws:
                    for a, b, weight in law:
                        customer, recovered = releases(x, y, a, b)
                        next_cash = min(K, max(0, K - deployed + recovered))
                        next_exposure = min(H, max(0, H - deployed + customer))
                        expected += prior * weight * value(left - 1, next_cash, next_exposure)
                total = deployed + expected
                if total > best:
                    best = total
        return best

    return value(horizon, K, H)


def r_value(K: int, H: int, horizon: int, informed: bool) -> F:
    @cache
    def value(left: int, balance: int) -> F:
        if left == 0:
            return F(0)
        best = F(0)
        for deployed in range(balance + 1):
            for y in range(deployed + 1):
                x = deployed - y
                laws = [(ATOMS, F(1))] if informed else [(ATOMS, F(1, 2)), (SWAP, F(1, 2))]
                expected = F(0)
                for law, prior in laws:
                    for a, b, weight in law:
                        customer, recovered = releases(x, y, a, b)
                        nxt = min(K - deployed + recovered, H - deployed + customer)
                        nxt = max(0, min(nxt, K, H))
                        expected += prior * weight * value(left - 1, nxt)
                total = deployed + expected
                if total > best:
                    best = total
        return best

    return value(horizon, min(K, H))


def hedge_y(cash: int, exposure: int, informed: bool) -> int:
    m = min(cash, exposure)
    if m == 0 or not informed:
        return m // 2
    s = abs(cash - exposure)
    # Integer form of the 40/10 two-window rule, with d>c.
    if s * 2 >= m:
        return m // 2
    return min(s, m)


def continuation_after(K: int, H: int, cash: int, exposure: int, horizon: int, y: int) -> F:
    deployed = min(cash, exposure, H)
    x = deployed - y
    expected = F(0)
    for a, b, weight in ATOMS:
        customer, recovered = releases(x, y, a, b)
        next_cash = min(K, max(0, K - deployed + recovered))
        next_exposure = min(H, max(0, H - deployed + customer))
        expected += weight * pair_horizon_value(K, H, horizon - 1, next_cash, next_exposure)
    return deployed + expected


@cache
def pair_horizon_value(K: int, H: int, horizon: int, cash: int, exposure: int) -> F:
    if horizon == 0:
        return F(0)
    best = F(0)
    cap = min(cash, exposure, H)
    for deployed in range(cap + 1):
        for y in range(deployed + 1):
            x = deployed - y
            expected = F(0)
            for a, b, weight in ATOMS:
                customer, recovered = releases(x, y, a, b)
                next_cash = min(K, max(0, K - deployed + recovered))
                next_exposure = min(H, max(0, H - deployed + customer))
                expected += weight * pair_horizon_value(K, H, horizon - 1, next_cash, next_exposure)
            best = max(best, deployed + expected)
    return best


def imbalance_bound_holds() -> dict:
    """Exact checks of E[(x DA + y DB + s)+] >= z/10 + 18s/25."""
    laws = {
        "A-then-B": ({1: F(1, 10), 0: F(4, 5), -1: F(1, 10)}, {1: F(2, 5), 0: F(1, 5), -1: F(2, 5)}),
        "B-then-A": ({1: F(2, 5), 0: F(1, 5), -1: F(2, 5)}, {1: F(1, 10), 0: F(4, 5), -1: F(1, 10)}),
    }
    checked = 0
    worst = None
    for name, (pa, pb) in laws.items():
        for s in (F(0), F(1, 20), F(1, 5), F(1, 2), F(9, 10)):
            for i in range(0, 11):
                for j in range(0, 11):
                    x, y = F(i, 10), F(j, 10)
                    expectation = F(0)
                    for da, wa in pa.items():
                        for db, wb in pb.items():
                            expectation += wa * wb * max(x * da + y * db + s, F(0))
                    need = F(1, 10) * (x + y) + F(18, 25) * s
                    gap = expectation - need
                    checked += 1
                    if worst is None or gap < worst[0]:
                        worst = (gap, name, s, x, y)
                    check(gap >= 0, f"imbalance bound failed {name} {s} {x} {y}")
    return {"checked": checked, "smallest_gap": show(worst[0]), "worst": [show(item) for item in worst[1:]]}


def expected_next(K: F, z: F, y: F, swap: bool = False) -> F:
    total = F(0)
    x = z - y
    for a, b, weight in (SWAP if swap else ATOMS):
        customer, recovered = releases(x, y, a, b)
        total += weight * min(K - z + recovered, 1 - z + customer)
    return total


def late_weights():
    weights = {}
    for (ca, ra), pa in A40:
        for (cb, rb), pb in B40:
            key = ((0 if ca else 1) + (0 if cb else 1), (0 if ra else 1) + (0 if rb else 1))
            weights[key] = weights.get(key, 0) + int(pa * pb * 100)
    check(sum(weights.values()) == 100, "late weights")
    return weights


def prior_residual(K: F, n: int, steps: int, scale: int):
    """Residual enclosure of prior throughput for K >= 1, with s on the knot grid."""
    check(K >= 1, "prior residual is implemented for K >= 1")
    surplus = (K - 1) * n
    check(surplus.denominator == 1, f"surplus does not land on the knot grid at K={K}")
    t = int(surplus)
    weights = late_weights()
    h = [i * (scale // n) for i in range(n + 1)]

    def nxt(i: int, late_c: int, late_r: int) -> int:
        return 2 * n - max(late_c * i, late_r * i - 2 * t)

    for _ in range(steps):
        residual = []
        for i in range(n + 1):
            expected = 0
            for (late_c, late_r), weight in weights.items():
                z = nxt(i, late_c, late_r)
                expected += weight * (h[z // 2] + h[(z + 1) // 2])
            residual.append(200 * i * (scale // n) + expected - 200 * h[i])
        anchor = residual[-1]
        h = [h[i] + (residual[i] - anchor) // 200 for i in range(n + 1)]
    values = []
    for i in range(n + 1):
        total = 200 * (i * (scale // n) - h[i])
        for (late_c, late_r), weight in weights.items():
            z = nxt(i, late_c, late_r)
            total += weight * (h[z // 2] + h[(z + 1) // 2])
        values.append(total)
    return F(min(values), 200 * scale), F(max(values), 200 * scale)


def concentration_diagnostic(K: float, grid: int, steps: int) -> float:
    """Finite grid rollout of informed concentration. Not a capital certificate."""
    mass = [0.0] * (grid + 1)
    mass[min(grid, int(round(min(K, 1.0) * grid)))] = 1.0
    funded = 0.0
    laws = ((A40, B40, 0.5, True), (B40, A40, 0.5, False))
    for _ in range(steps):
        funded += sum(mass[i] * (i / grid) for i in range(grid + 1))
        nxt = [0.0] * (grid + 1)
        for i, prob in enumerate(mass):
            if prob == 0.0:
                continue
            r = i / grid
            for left, right, prior, left_is_a in laws:
                x, y = (r, 0.0) if left_is_a else (0.0, r)
                for a, pa in left:
                    for b, pb in right:
                        customer = x * a[0] + y * b[0]
                        recovered = x * a[1] + y * b[1]
                        nr = min(K - r + recovered, 1.0 - r + customer)
                        nr = min(1.0, max(0.0, nr))
                        pos = nr * grid
                        lo = min(grid, int(pos))
                        hi = min(grid, lo + 1)
                        frac = pos - lo
                        weight = prob * prior * float(pa * pb)
                        nxt[lo] += weight * (1.0 - frac)
                        nxt[hi] += weight * frac
        mass = nxt
    return funded / steps


def concentration_residual(K: F, n: int, steps: int, scale: int):
    """Residual enclosure for the feasible informed policy that concentrates on the observed A path."""
    surplus = (K - 1) * n
    check(surplus.denominator == 1, "concentration surplus off grid")
    t = int(surplus)

    def next_num(i: int, kind: str) -> int:
        if kind == "both":
            return 2 * n
        if kind == "customer":
            cash_num = n + t - i
            return 2 * n if cash_num >= n else 2 * cash_num
        if kind == "cash":
            return 2 * (n - i)
        return 2 * min(n + t - i, n - i)

    outcomes = (("both", 4), ("customer", 1), ("cash", 1), ("neither", 4))
    # Weights sum to 10 and interpolation returns twice the potential, so the residual factor is 20.
    h = [i * (scale // n) for i in range(n + 1)]
    for _ in range(steps):
        residual = []
        for i in range(n + 1):
            expected = 0
            for kind, weight in outcomes:
                z = next_num(i, kind)
                expected += weight * (h[z // 2] + h[(z + 1) // 2])
            residual.append(20 * i * (scale // n) + expected - 20 * h[i])
        anchor = residual[-1]
        h = [h[i] + (residual[i] - anchor) // 20 for i in range(n + 1)]
    values = []
    for i in range(n + 1):
        total = 20 * (i * (scale // n) - h[i])
        for kind, weight in outcomes:
            z = next_num(i, kind)
            total += weight * (h[z // 2] + h[(z + 1) // 2])
        values.append(total)
    return F(min(values), 20 * scale), F(max(values), 20 * scale)


def frontier(smoke: bool):
    n = 200 if smoke else 400
    steps = 24 if smoke else 36
    scale = 10**8 if smoke else 10**9
    capitals = [F(1), F(6, 5), F(7, 5)] if smoke else [F(100 + 5 * i, 100) for i in range(0, 9)]
    rows = []
    for K in capitals:
        low, high = prior_residual(K, n, steps, scale)
        conc_low, conc_high = concentration_residual(K, n, steps, scale)
        diagnostic = concentration_diagnostic(float(K), 40 if smoke else 80, 20 if smoke else 40)
        rows.append({
            "K": show(K),
            "prior_lower": show(low),
            "prior_upper": show(high),
            "prior_lower_float": float(low),
            "prior_upper_float": float(high),
            "informed_concentration_lower": show(conc_low),
            "informed_concentration_upper": show(conc_high),
            "informed_concentration_lower_float": float(conc_low),
            "informed_concentration_diagnostic": diagnostic,
            "grid": n,
            "status": "prior residual enclosure; concentration residual is a lower bound on informed throughput",
        })
    if not smoke:
        check(abs(rows[0]["informed_concentration_lower_float"] - 0.625) < 1e-6, "concentration rate at capital one")
    return rows


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    desks = [(4, 3, 3), (3, 3, 3), (5, 3, 3), (4, 4, 2)]
    if not SMOKE:
        desks += [(2, 3, 4), (4, 3, 4), (6, 4, 3)]
    reductions = []
    for K, H, horizon in desks:
        for informed in (True, False):
            pair = pair_value(K, H, horizon, informed)
            reduced = r_value(K, H, horizon, informed)
            check(pair == reduced, f"state reduction failed {K} {H} {horizon} {informed}")
            reductions.append({
                "K": K, "H": H, "T": horizon, "informed": informed,
                "pair": show(pair), "smaller_balance": show(reduced),
            })

    prior_policy = []
    for K, H, horizon in ((3, 3, 3), (4, 3, 3), (4, 4, 3)):
        optimal = pair_value(K, H, horizon, False)
        restricted = pair_value(K, H, horizon, False, "equal-full")
        check(optimal == restricted, f"prior policy mismatch {K} {H} {horizon}")
        prior_policy.append({"K": K, "H": H, "T": horizon, "value": show(optimal)})

    # Three-window counterexample. Opening (2,1) and the continuation at free balances (2,2).
    opening = pair_value(4, 3, 3, True)
    split = continuation_after(4, 3, 2, 2, 2, 1)
    concentrate = continuation_after(4, 3, 2, 2, 2, 0)
    heuristic = pair_value(4, 3, 3, True, "current-hedge")
    check(opening == F(667, 100), f"opening value {opening}")
    check(split == F(99, 25), f"split continuation {split}")
    check(concentrate == F(39, 10), f"concentration continuation {concentrate}")
    check(heuristic == F(16629, 2500), f"heuristic {heuristic}")
    check(split > concentrate, "split must beat concentration at the free balance")

    bound = imbalance_bound_holds()
    # One-step funding bound, both assignments, including y > z/2.
    step_checks = 0
    for K in (F(9, 10), F(4, 5), F(1, 2)):
        s = 1 - K
        for z_i in range(0, 9):
            z = K * F(z_i, 8)
            for y_i in range(0, 9):
                y = z * F(y_i, 8)
                for swap in (False, True):
                    nxt = expected_next(K, z, y, swap)
                    limit = K - F(3, 5) * z + F(7, 25) * s
                    check(nxt <= limit, f"funding bound {K} {z} {y} {swap}")
                    step_checks += 1

    # Arithmetic of the long-run implication.
    implications = []
    for s in (F(1, 100), F(1, 10), F(1, 2)):
        K = 1 - s
        rate = (K + F(7, 25) * s) / F(8, 5)
        check(rate < F(5, 8), "rate bound")
        implications.append({"K": show(K), "bound": show(rate)})

    rows = frontier(SMOKE)
    report = {
        "smoke": SMOKE,
        "state_reduction": reductions,
        "prior_equal_split_full_deployment": prior_policy,
        "three_window": {
            "opening_value": show(opening),
            "free_balances": [2, 2],
            "split_last_two_windows": show(split),
            "concentrate_last_two_windows": show(concentrate),
            "repeated_current_rule": show(heuristic),
            "failing_decision": "At free balances (2,2) with two windows left, the current-balance rule sends both units to A. Splitting one unit to each path funds 99/25 rather than 39/10.",
        },
        "imbalance_bound": bound,
        "funding_bound_checks": step_checks,
        "long_run_implications": implications,
        "frontier": rows,
        "informed_rate_at_capital_one": "5/8",
        "frontier_limit": "Concentration is feasible, so its residual lower bound is a lower bound on informed throughput. It is not proved optimal for K>1. The grid rollout is retained only as a diagnostic.",
        "claude_long_run_script_supplied": False,
    }
    path = OUT / ("longrun-smoke.json" if SMOKE else "longrun.json")
    path.write_text(json.dumps(report, indent=2) + "\n")
    print("long-run checks passed")
    print("wrote", path)


if __name__ == "__main__":
    main()
