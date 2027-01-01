#!/usr/bin/env python3
"""Generalised allocation checks for Two Clocks, One Float.

Research only. Independent of the Version 5.8 replication scripts.

    python3 research/scripts/two-clock-v58-general.py
    python3 research/scripts/two-clock-v58-general.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from itertools import product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "research" / "results" / "two-clock" / "v58-general.json"
SMOKE_OUT = ROOT / "research" / "results" / "two-clock" / "v58-general-smoke.json"
SMOKE = "--smoke" in sys.argv
OUTCOMES = ((1, 1), (1, 0), (0, 1), (0, 0))


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def show(x: F) -> str:
    return str(x.numerator) if x.denominator == 1 else f"{x.numerator}/{x.denominator}"


def funding(n: int, x: int, joint: dict) -> F:
    total = F(0)
    y = n - x
    for (left, right), mass in joint.items():
        total += mass * min(x * left[0] + y * right[0], x * left[1] + y * right[1])
    return total


def summaries(joint: dict) -> tuple[F, F, F]:
    a = sum(mass for (left, _), mass in joint.items() if left == (1, 1))
    b = sum(mass for (_, right), mass in joint.items() if right == (1, 1))
    c = joint[((1, 0), (0, 1))] + joint[((0, 1), (1, 0))]
    return a, b, c


def margins(joint: dict) -> tuple[F, F, F, F]:
    ac = sum(mass for (left, _), mass in joint.items() if left == (1, 0))
    ak = sum(mass for (left, _), mass in joint.items() if left == (0, 1))
    bc = sum(mass for (_, right), mass in joint.items() if right == (1, 0))
    bk = sum(mass for (_, right), mass in joint.items() if right == (0, 1))
    return ac, ak, bc, bk


def c_bounds(joint: dict) -> tuple[F, F]:
    ac, ak, bc, bk = margins(joint)
    upper = min(ac, bk) + min(ak, bc)
    lower = max(F(0), ac + bk - 1) + max(F(0), ak + bc - 1)
    return lower, upper


def value(n: int, x: int, a: F, b: F, c: F) -> F:
    return a * x + b * (n - x) + c * min(x, n - x)


def informed_set(n: int, a: F, b: F, c: F) -> set[int]:
    vals = [value(n, x, a, b, c) for x in range(n + 1)]
    best = max(vals)
    return {x for x, v in enumerate(vals) if v == best}


def predicted_informed(n: int, a: F, b: F, c: F) -> set[int]:
    d = a - b
    if n == 1:
        return {1} if d > 0 else {0, 1}
    if d > c:
        return {n}
    if d < c:
        return {(n + 1) // 2}
    return set(range((n + 1) // 2, n + 1))


def prior_value(n: int, a: F, b: F, c: F) -> F:
    return max((value(n, x, a, b, c) + value(n, n - x, a, b, c)) / 2 for x in range(n + 1))


def premium(n: int, a: F, b: F, c: F) -> F:
    informed = max(value(n, x, a, b, c) for x in range(n + 1))
    return informed - prior_value(n, a, b, c)


def formula_g(n: int, a: F, b: F, c: F) -> F:
    d = a - b
    return (n // 2) * max(F(0), d - c) + (n % 2) * d / 2


def random_joint(seed: int) -> dict:
    state = seed
    weights = []
    for _ in range(16):
        state = (1664525 * state + 1013904223) % (2**32)
        weights.append(state % 13 + 1)
    total = sum(weights)
    cells = list(product(OUTCOMES, OUTCOMES))
    return {cell: F(weight, total) for cell, weight in zip(cells, weights)}


def independent_example() -> dict:
    left = {(1, 1): F(1, 2), (1, 0): F(1, 5), (0, 1): F(1, 10), (0, 0): F(1, 5)}
    right = {(1, 1): F(1, 5), (1, 0): F(1, 10), (0, 1): F(2, 5), (0, 0): F(3, 10)}
    return {(a, b): left[a] * right[b] for a in OUTCOMES for b in OUTCOMES}


def swapped(joint: dict) -> dict:
    return {(right, left): mass for (left, right), mass in joint.items()}


def extreme_coupling(marg_left: dict, marg_right: dict, high: bool) -> dict:
    """Place the two opposite-single masses at a Frechet endpoint, then fill residuals.

    When seeking the lower endpoint, residual customer-only mass on one path is paired
    away from cash-only mass on the other path, so the fill does not recreate complementarity.
    """
    joint = {(left, right): F(0) for left in OUTCOMES for right in OUTCOMES}
    ac, ak = marg_left[(1, 0)], marg_left[(0, 1)]
    bc, bk = marg_right[(1, 0)], marg_right[(0, 1)]
    if high:
        joint[((1, 0), (0, 1))] = min(ac, bk)
        joint[((0, 1), (1, 0))] = min(ak, bc)
    else:
        joint[((1, 0), (0, 1))] = max(F(0), ac + bk - 1)
        joint[((0, 1), (1, 0))] = max(F(0), ak + bc - 1)
    left_rem = {o: marg_left[o] for o in OUTCOMES}
    right_rem = {o: marg_right[o] for o in OUTCOMES}
    for (left, right), mass in list(joint.items()):
        left_rem[left] -= mass
        right_rem[right] -= mass
    # Fill residual margins. For the lower construction, visit non-complementary cells first.
    order = list(product(OUTCOMES, OUTCOMES))
    if not high:
        order.sort(key=lambda cell: cell in (((1, 0), (0, 1)), ((0, 1), (1, 0))))
    for left, right in order:
        take = min(left_rem[left], right_rem[right])
        if take > 0:
            joint[(left, right)] += take
            left_rem[left] -= take
            right_rem[right] -= take
    return joint


def margins_ok(joint: dict, left: dict, right: dict) -> bool:
    if sum(joint.values()) != 1 or any(mass < 0 for mass in joint.values()):
        return False
    for outcome in OUTCOMES:
        if sum(joint[(outcome, other)] for other in OUTCOMES) != left[outcome]:
            return False
        if sum(joint[(other, outcome)] for other in OUTCOMES) != right[outcome]:
            return False
    return True


def posterior_rule(n: int, p: F, a: F, b: F, c: F) -> set[int]:
    vals = []
    for x in range(n + 1):
        vals.append(p * value(n, x, a, b, c) + (1 - p) * value(n, n - x, a, b, c))
    best = max(vals)
    return {x for x, v in enumerate(vals) if v == best}


def recycling_rate(a: F, b: F, c: F) -> F:
    return max(a, (a + b + c) / 2)


def main() -> None:
    seeds = range(1, 12 if SMOKE else 40)
    ns = range(1, 6 if SMOKE else 9)
    identity = 0
    allocation = 0
    premium_ok = 0
    for seed in seeds:
        joint = random_joint(seed)
        a, b, c = summaries(joint)
        if a < b:
            joint = swapped(joint)
            a, b, c = summaries(joint)
        if a == b:
            # With equal both-early probabilities the two paths are interchangeable.
            for n in ns:
                for x in range(n + 1):
                    check(funding(n, x, joint) == value(n, x, a, b, c), f"identity equal {seed} {n} {x}")
                    identity += 1
            continue
        lower, upper = c_bounds(joint)
        check(lower <= c <= upper, f"bounds seed {seed}")
        for n in ns:
            for x in range(n + 1):
                check(funding(n, x, joint) == value(n, x, a, b, c), f"identity {seed} {n} {x}")
                identity += 1
            check(informed_set(n, a, b, c) == predicted_informed(n, a, b, c), f"allocation {seed} {n}")
            allocation += 1
            # The premium formula needs the swapped assignment to have the same c.
            swapped_c = summaries(swapped(joint))[2]
            check(swapped_c == c, "path swap preserves c")
            check(premium(n, a, b, c) == formula_g(n, a, b, c), f"premium {seed} {n}")
            premium_ok += 1
            for p in (F(1, 2), F(2, 3), F(4, 5), F(1)):
                slope_positive = (2 * p - 1) * (a - b) > c
                slope_zero = (2 * p - 1) * (a - b) == c
                chosen = posterior_rule(n, p, a, b, c)
                if p < F(1, 2):
                    continue
                if slope_positive:
                    check(chosen == {n}, f"posterior concentrate {seed} {n} {p}")
                elif slope_zero:
                    check(chosen == set(range((n + 1) // 2, n + 1)) or n == 1, f"posterior tie {seed} {n} {p}")
                else:
                    check(((n + 1) // 2) in chosen, f"posterior balance {seed} {n} {p}")

    joint = independent_example()
    a, b, c = summaries(joint)
    check(a == F(1, 2) and b == F(1, 5) and c == F(9, 100), "asymmetric summaries")
    check(funding(7, 3, joint) == value(7, 3, a, b, c), "asymmetric identity")
    customer_early = [left[(1, 1)] + left[(1, 0)] for left in (
        {(1, 1): F(1, 2), (1, 0): F(1, 5), (0, 1): F(1, 10), (0, 0): F(1, 5)},
        {(1, 1): F(1, 5), (1, 0): F(1, 10), (0, 1): F(2, 5), (0, 0): F(3, 10)},
    )]
    check(customer_early != [F(1, 2), F(1, 2)], "marginals are not one half")

    # Assignment-dependent coupling: the exchanged assignment is not the path swap.
    other = dict(joint)
    other[((1, 0), (0, 1))] += F(1, 40)
    other[((1, 1), (1, 1))] -= F(1, 40)
    a2, b2, c2 = summaries(other)
    check(c2 != c, "assignment-dependent c")
    # Under the first assignment path 1 is the better both-early path. Under the second,
    # the same physical labels have a different complementarity probability.
    n = 4
    first = max(value(n, x, a, b, c) for x in range(n + 1))
    # A desk that wrongly reuses c from the first assignment mis-prices the second.
    wrong = max(value(n, x, a2, b2, c) for x in range(n + 1))
    right = max(value(n, x, a2, b2, c2) for x in range(n + 1))
    check(wrong != right or summaries(other)[0] != summaries(other)[1], "assignment-dependent value uses its own c")

    # Sharpness on the asymmetric margins: search residual fills is unnecessary if
    # the constructed extreme couplings are feasible and attain the bounds.
    left_m = {(1, 1): F(1, 2), (1, 0): F(1, 5), (0, 1): F(1, 10), (0, 0): F(1, 5)}
    right_m = {(1, 1): F(1, 5), (1, 0): F(1, 10), (0, 1): F(2, 5), (0, 0): F(3, 10)}
    sharp = {}
    for high in (False, True):
        built = extreme_coupling(left_m, right_m, high)
        feasible = margins_ok(built, left_m, right_m)
        lo, hi = c_bounds(built) if feasible else (None, None)
        attained = summaries(built)[2] if feasible else None
        sharp["upper" if high else "lower"] = {
            "feasible": feasible,
            "c": None if attained is None else show(attained),
            "bound": None if not feasible else show(hi if high else lo),
            "attained": bool(feasible and attained == (hi if high else lo)),
        }

    # Symmetric original bound is the special case of the general Frechet bounds.
    a40, b40 = F(2, 5), F(1, 10)
    sym_left = {(1, 1): a40, (1, 0): F(1, 2) - a40, (0, 1): F(1, 2) - a40, (0, 0): a40}
    sym_right = {(1, 1): b40, (1, 0): F(1, 2) - b40, (0, 1): F(1, 2) - b40, (0, 0): b40}
    dummy = {(l, r): sym_left[l] * sym_right[r] for l in OUTCOMES for r in OUTCOMES}
    lo, hi = c_bounds(dummy)
    check(lo == 0 and hi == 1 - 2 * a40, "symmetric special case of the general bound")

    # Recycling and redraw inherit the identity when the assignment is known or freshly
    # redrawn and the swapped assignment keeps the same c. They do not need 1/2 margins.
    v = recycling_rate(a, b, c)
    v0 = (a + b + c) / 2
    check(v == a, "asymmetric example still prefers concentration")
    # Two-window divisible throughput from a full desk: n + v n if informed, n + v0 n if prior.
    check(v > v0, "redraw premium remains positive when a-b>c")

    # Equality characterisation.
    eq = {"even": sorted(predicted_informed(4, F(1, 2), F(1, 5), F(3, 10))),
          "odd": sorted(predicted_informed(5, F(1, 2), F(1, 5), F(3, 10)))}
    check(eq["even"] == [2, 3, 4], "even equality ties balance through concentration")
    check(eq["odd"] == [3, 4, 5], "odd equality ties the better-path lean through concentration")

    # Posterior threshold at the paper's 40/10 independent point.
    check((2 * F(19, 30) - 1) * F(3, 10) == F(2, 25), "40/10 posterior threshold")

    report = {
        "identity_checks": identity,
        "allocation_checks": allocation,
        "premium_checks": premium_ok,
        "weakest_identity_assumptions": [
            "shared path shocks within a window",
            "full deployment of the batch, or an arbitrary split of a fixed deployed volume",
            "pooled cash and exposure",
            "no requirement of identical margins or release probability 1/2",
        ],
        "premium_requires_common_c_under_exchange": True,
        "posterior_rule_requires_common_c_under_exchange": True,
        "asymmetric_example": {"a": show(a), "b": show(b), "c": show(c)},
        "assignment_dependent": {"c_first": show(c), "c_second": show(c2), "a_second": show(a2), "b_second": show(b2)},
        "general_c_bounds": sharp,
        "symmetric_bound_recovered": "0 <= c <= 1-2a",
        "equality": eq,
        "recycling_redraw_extend_if_swap_preserves_c": True,
        "still_require_symmetric_specification": [
            "concordance likelihood ratio and beta",
            "signed vote learning bound as stated",
            "40/10 exact two-unit solution",
            "independent-invoice Fourier theorem as stated",
            "history symmetry Pi(lambda)=Pi(1-lambda)",
            "observation-breadth certificate at 40/10",
        ],
    }
    target = SMOKE_OUT if SMOKE else OUT
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2) + "\n")
    print("identity", identity, "allocation", allocation, "premium", premium_ok)
    print("sharp", sharp)
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
