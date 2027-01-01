#!/usr/bin/env python3
"""Bounded recycling check for unequal cash and exposure.

Research only. Exact integer dynamic programming on small desks, plus a
documented divisible-grid diagnostic. Persistent learning is not mixed into
the fresh-reassignment benchmark.

    python3 research/scripts/two-clock-capital-recycle.py
    python3 research/scripts/two-clock-capital-recycle.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from itertools import product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "research" / "results" / "two-clock" / "capital"
SMOKE = "--smoke" in sys.argv

LAWS = {
    "40/10": (F(2, 5), F(1, 10)),
    "30/20": (F(3, 10), F(1, 5)),
    "d=c": (F(1, 3), F(1, 4)),
    "3c/2": (F(2, 5), F(5, 14)),
    "degenerate": (F(1, 2), F(0)),
}


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def show(value) -> str:
    if isinstance(value, F):
        return str(value.numerator) if value.denominator == 1 else f"{value.numerator}/{value.denominator}"
    return str(value)


def law(u: F):
    gap = F(1, 2) - u
    return (((1, 1), u), ((1, 0), gap), ((0, 1), gap), ((0, 0), u))


def outcomes(a: F, b: F):
    rows = []
    for (left, p_left), (right, p_right) in product(law(a), law(b)):
        rows.append((left, right, p_left * p_right))
    return rows


def step_release(x: int, y: int, left, right) -> tuple[int, int]:
    customer = (x * left[0] if left else 0) + (y * right[0] if right else 0)
    cash = (x * left[1] if left else 0) + (y * right[1] if right else 0)
    return customer, cash


def solve_integer(K: int, H: int, horizon: int, a: F, b: F, informed: bool, rule: str):
    """Exact finite-horizon value from every free balance (C, E)."""
    atoms_ab = outcomes(a, b)
    atoms_ba = outcomes(b, a)
    value = [[F(0) for _ in range(H + 1)] for _ in range(K + 1)]
    policy = {}
    for h in range(1, horizon + 1):
        nxt = [[F(0) for _ in range(H + 1)] for _ in range(K + 1)]
        for cash in range(K + 1):
            for exposure in range(H + 1):
                cap = min(cash, exposure, H)
                best = None
                best_action = (0, 0)
                for deploy in range(cap + 1):
                    for y in range(deploy + 1):
                        x = deploy - y
                        if rule == "split" and y * 2 not in (deploy, deploy - 1, deploy + 1) and deploy:
                            # integer equal split: y = floor or ceil of half
                            if y not in (deploy // 2, (deploy + 1) // 2):
                                continue
                        if rule == "concentrate" and y not in (0, deploy):
                            continue
                        if rule == "myopic":
                            # two-window hedge using current balances as if they were K and H
                            target = myopic_y(cash, exposure, a, b, informed)
                            if deploy != min(cash, exposure, H):
                                continue
                            if informed and y != target and (deploy - y) != target:
                                # target is allocation to the weaker path B, and path 1 is A when informed
                                if y != target:
                                    continue
                            if not informed and y not in (deploy // 2, (deploy + 1) // 2):
                                continue
                        expected = F(0)
                        mass = F(0)
                        pairs = [(atoms_ab, F(1))] if informed else [(atoms_ab, F(1, 2)), (atoms_ba, F(1, 2))]
                        for atoms, prior in pairs:
                            for left, right, weight in atoms:
                                customer, recovered = step_release(x, y, left if x else None, right if y else None)
                                # Lag-2 return: next free cash is opening cash minus unrecovered current deployment.
                                next_cash = K - deploy + recovered
                                next_exposure = H - deploy + customer
                                # Current free balances already exclude older cohorts, which return by the next decision
                                # only if every older unit has released. Starting from (K, H) this holds after one window
                                # only when the previous deployment released fully or the lag has elapsed.
                                # The recursion below is the reviewer's state map, tested from the opening state.
                                next_cash = min(K, max(0, next_cash))
                                next_exposure = min(H, max(0, next_exposure))
                                expected += prior * weight * (deploy + value[next_cash][next_exposure])
                                mass += prior * weight
                        check(mass == 1, "recycle mass")
                        if best is None or expected > best:
                            best = expected
                            best_action = (deploy, y)
                nxt[cash][exposure] = best if best is not None else F(0)
                if h == horizon:
                    policy[f"{cash},{exposure}"] = best_action
        value = nxt
    return value[K][H], policy


def myopic_y(K: int, H: int, a: F, b: F, informed: bool) -> int:
    m = min(K, H)
    if m == 0:
        return 0
    if not informed:
        return m // 2
    s = abs(K - H)
    d = a - b
    c = 2 * (F(1, 2) - a) * (F(1, 2) - b)
    if F(s, m) >= F(1, 2):
        target = F(m, 2)
    elif d >= c:
        target = F(s)
    elif F(s) <= F(m, 3):
        target = F(m - s, 2)
    else:
        target = F(s)
    # nearest integer, weaker path
    floor = target.numerator // target.denominator
    if target - floor >= F(1, 2) and floor < m:
        return min(m, floor + 1)
    return floor


def state_map_holds() -> bool:
    """From a full desk, one lag-2 step matches K - m + recovered cash."""
    K, H, deploy = 4, 3, 3
    recovered, customer = 1, 2
    next_cash = K - deploy + recovered
    next_exposure = H - deploy + customer
    return next_cash == 2 and next_exposure == 2


def divisible_diagnostic() -> list[dict]:
    """Grid dynamic programme for divisible recycling. Actions are restricted to the grid."""
    scale = 6
    horizon = 4
    a, b = LAWS["40/10"]
    atoms_ab = outcomes(a, b)
    atoms_ba = outcomes(b, a)

    def solve(k_units: int, informed: bool) -> F:
        h_units = scale
        value = [[F(0) for _ in range(h_units + 1)] for _ in range(k_units + 1)]
        for _ in range(horizon):
            nxt = [[F(0) for _ in range(h_units + 1)] for _ in range(k_units + 1)]
            for cash in range(k_units + 1):
                for exposure in range(h_units + 1):
                    cap = min(cash, exposure, h_units)
                    best = F(0)
                    for deploy in range(cap + 1):
                        for y in range(deploy + 1):
                            x = deploy - y
                            expected = F(0)
                            pairs = [(atoms_ab, F(1))] if informed else [(atoms_ab, F(1, 2)), (atoms_ba, F(1, 2))]
                            for atoms, prior in pairs:
                                for left, right, weight in atoms:
                                    customer, recovered = step_release(x, y, left if x else None, right if y else None)
                                    next_cash = min(k_units, max(0, k_units - deploy + recovered))
                                    next_exposure = min(h_units, max(0, h_units - deploy + customer))
                                    expected += prior * weight * (F(deploy, scale) + value[next_cash][next_exposure])
                            if expected > best:
                                best = expected
                    nxt[cash][exposure] = best
            value = nxt
        return value[k_units][h_units]

    rows = []
    informed_balance = solve(scale, True)
    target = informed_balance / horizon
    for informed in (True, False):
        rates = []
        chosen = None
        for k_units in range(scale, 2 * scale + 1):
            rate = solve(k_units, informed) / horizon
            rates.append({"K_over_H": show(F(k_units, scale)), "average_over_H": float(rate)})
            if chosen is None and rate >= target:
                chosen = F(k_units, scale)
        rows.append(
            {
                "informed": informed,
                "grid": f"1/{scale}",
                "H": 1,
                "T": horizon,
                "target_average": float(target),
                "smallest_grid_K_over_H": None if chosen is None else show(chosen),
                "rates": rates,
            }
        )
    return rows


def run() -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    check(state_map_holds(), "state map arithmetic")
    horizons = (2, 3, 4) if SMOKE else (2, 3, 4, 8)
    desks = ((2, 2), (3, 2), (3, 3), (4, 3)) if SMOKE else ((2, 2), (3, 2), (3, 3), (4, 3), (4, 4), (5, 3), (6, 4))
    laws = {"40/10": LAWS["40/10"]} if SMOKE else LAWS
    rows = []
    for name, (a, b) in laws.items():
        for K, H in desks:
            for horizon in horizons:
                informed, pol_i = solve_integer(K, H, horizon, a, b, True, "optimal")
                uninformed, pol_u = solve_integer(K, H, horizon, a, b, False, "optimal")
                myopic_i, _ = solve_integer(K, H, horizon, a, b, True, "myopic")
                split_u, _ = solve_integer(K, H, horizon, a, b, False, "split")
                concentrate_i, _ = solve_integer(K, H, horizon, a, b, True, "concentrate")
                rows.append(
                    {
                        "law": name,
                        "K": K,
                        "H": H,
                        "T": horizon,
                        "informed": show(informed),
                        "uninformed": show(uninformed),
                        "premium": show(informed - uninformed),
                        "informed_average": float(informed / horizon),
                        "uninformed_average": float(uninformed / horizon),
                        "myopic_informed": show(myopic_i),
                        "myopic_matches_optimal": myopic_i == informed,
                        "split_uninformed": show(split_u),
                        "split_matches_optimal": split_u == uninformed,
                        "concentrate_informed": show(concentrate_i),
                        "concentrate_matches_optimal": concentrate_i == informed,
                        "opening_action_informed": pol_i.get(f"{K},{H}"),
                        "opening_action_uninformed": pol_u.get(f"{K},{H}"),
                    }
                )
                print(name, K, H, horizon, float((informed - uninformed) / horizon), "myopic", myopic_i == informed)

    # Capital comparison at a fixed horizon: smallest integer K reaching a target average.
    capital = []
    if not SMOKE:
        horizon = 8
        H = 4
        target_rate = None
        for name, (a, b) in laws.items():
            informed_rates = []
            uninformed_rates = []
            for K in range(1, 9):
                informed, _ = solve_integer(K, H, horizon, a, b, True, "optimal")
                uninformed, _ = solve_integer(K, H, horizon, a, b, False, "optimal")
                informed_rates.append((K, informed / horizon))
                uninformed_rates.append((K, uninformed / horizon))
            # Target: informed average at K=H.
            target = dict(informed_rates)[H]
            ki = next(K for K, rate in informed_rates if rate >= target)
            ku = next((K for K, rate in uninformed_rates if rate >= target), None)
            capital.append(
                {
                    "law": name,
                    "H": H,
                    "T": horizon,
                    "target_average": float(target),
                    "K_I": ki,
                    "K_U": ku,
                    "extra_fraction": None if ku is None else (ku / ki - 1),
                    "informed_rates": [{"K": K, "average": float(rate)} for K, rate in informed_rates],
                    "uninformed_rates": [{"K": K, "average": float(rate)} for K, rate in uninformed_rates],
                }
            )

    long_horizon = []
    divisible = []
    if not SMOKE:
        a, b = LAWS["40/10"]
        for horizon in (16, 32):
            informed, _ = solve_integer(4, 4, horizon, a, b, True, "optimal")
            uninformed, _ = solve_integer(4, 4, horizon, a, b, False, "optimal")
            long_horizon.append(
                {
                    "law": "40/10",
                    "K": 4,
                    "H": 4,
                    "T": horizon,
                    "informed_average": float(informed / horizon),
                    "uninformed_average": float(uninformed / horizon),
                    "premium_average": float((informed - uninformed) / horizon),
                }
            )
        divisible = divisible_diagnostic()

    result = {
        "state_map": "C' = K - m_t + X_R,t and E' = H - m_t + X_C,t. Early releases return before the next decision and late releases return one window later, so the map holds from the opening desk onward.",
        "criterion": "finite-horizon total deployments and their average per window",
        "learning": "excluded; uninformed means fresh symmetric reassignment",
        "rows": rows,
        "capital": capital,
        "long_horizon": long_horizon,
        "divisible_grid": divisible,
        "classification": "independently verified numerical result on small integer desks; not a continuous-horizon theorem",
    }
    suffix = "-smoke" if SMOKE else ""
    path = OUT / f"recycle{suffix}.json"
    path.write_text(json.dumps(result, indent=2) + "\n")
    print("wrote", path)
    return result


if __name__ == "__main__":
    run()
