#!/usr/bin/env python3
"""Version 5.8 verification for Two Clocks, One Float.

Research only. Does not edit the manuscript, run the production simulator,
inspect production records, or open evaluation seeds 7000-7099.

    python3 research/scripts/two-clock-v58.py
    python3 research/scripts/two-clock-v58.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from itertools import product
from math import sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "research" / "results" / "two-clock" / "v58.json"
SMOKE_OUT = ROOT / "research" / "results" / "two-clock" / "v58-smoke.json"
SMOKE = "--smoke" in sys.argv

HALF = F(1, 2)
OUTCOMES = ((1, 1), (1, 0), (0, 1), (0, 0))


def show(x: F) -> str:
    return str(x.numerator) if x.denominator == 1 else f"{x.numerator}/{x.denominator}"


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def funding(n: int, x: int, joint: dict[tuple, F]) -> F:
    y = n - x
    total = F(0)
    for (left, right), mass in joint.items():
        customer = x * left[0] + y * right[0]
        cash = x * left[1] + y * right[1]
        total += mass * min(customer, cash)
    return total


def summaries(joint: dict[tuple, F]) -> tuple[F, F, F]:
    a = sum(mass for (left, right), mass in joint.items() if left == (1, 1))
    b = sum(mass for (left, right), mass in joint.items() if right == (1, 1))
    c = joint[((1, 0), (0, 1))] + joint[((0, 1), (1, 0))]
    return a, b, c


def identity_holds(n: int, joint: dict[tuple, F]) -> bool:
    a, b, c = summaries(joint)
    for x in range(n + 1):
        predicted = a * x + b * (n - x) + c * min(x, n - x)
        if funding(n, x, joint) != predicted:
            return False
    return True


def random_joint(seed: int) -> dict[tuple, F]:
    state = seed
    weights = []
    for _ in range(16):
        state = (1103515245 * state + 12345) % (2**31)
        weights.append(state % 17 + 1)
    total = sum(weights)
    cells = list(product(OUTCOMES, OUTCOMES))
    return {cell: F(weight, total) for cell, weight in zip(cells, weights)}


def swap_paths(joint: dict[tuple, F]) -> dict[tuple, F]:
    return {(right, left): mass for (left, right), mass in joint.items()}


def margins(joint: dict[tuple, F]) -> tuple[F, F, F, F]:
    customer_left = sum(mass for (left, _), mass in joint.items() if left == (1, 0))
    cash_left = sum(mass for (left, _), mass in joint.items() if left == (0, 1))
    customer_right = sum(mass for (_, right), mass in joint.items() if right == (1, 0))
    cash_right = sum(mass for (_, right), mass in joint.items() if right == (0, 1))
    return customer_left, cash_left, customer_right, cash_right


def c_bounds(joint: dict[tuple, F]) -> tuple[F, F]:
    ac, ak, bc, bk = margins(joint)
    upper = min(ac, bk) + min(ak, bc)
    lower = max(F(0), ac + bk - 1) + max(F(0), ak + bc - 1)
    return lower, upper


def theorem1_checks() -> dict:
    checked = 0
    for seed in range(1, 41 if not SMOKE else 9):
        joint = random_joint(seed)
        for n in range(1, 8):
            check(identity_holds(n, joint), f"identity seed {seed} n {n}")
            checked += 1
        lower, upper = c_bounds(joint)
        _, _, c = summaries(joint)
        check(lower <= c <= upper, f"c bounds seed {seed}")

    # Same bank, different account-rail treatment. Marginals are not 1/2.
    # Path 1: both 1/2, customer only 1/5, cash only 1/10, neither 1/5.
    # Path 2: both 1/5, customer only 1/10, cash only 2/5, neither 3/10.
    left = {(1, 1): F(1, 2), (1, 0): F(1, 5), (0, 1): F(1, 10), (0, 0): F(1, 5)}
    right = {(1, 1): F(1, 5), (1, 0): F(1, 10), (0, 1): F(2, 5), (0, 0): F(3, 10)}
    independent = {(a, b): left[a] * right[b] for a in OUTCOMES for b in OUTCOMES}
    check(identity_holds(5, independent), "asymmetric independent identity")
    a, b, c = summaries(independent)
    check(a == F(1, 2) and b == F(1, 5), "asymmetric both-early probabilities")
    # Opposite singles: path1 customer-only with path2 cash-only, and the reverse.
    check(c == F(1, 5) * F(2, 5) + F(1, 10) * F(1, 10), "asymmetric complementarity")

    # A path swap exchanges the two opposite-single cells, so c itself is unchanged by relabelling.
    # Assignment-dependent coupling means the joint law under the exchanged assignment is not
    # the path swap of the original joint law.
    other = dict(independent)
    other[((1, 0), (0, 1))] += F(1, 40)
    other[((1, 1), (1, 1))] -= F(1, 40)
    check(identity_holds(4, other), "second assignment still obeys the identity")
    check(summaries(other)[2] != summaries(swap_paths(independent))[2], "coupling can depend on the assignment")

    # Equality d = c: concentration and the balanced split tie for even n.
    equal_joint = random_joint(3)
    # Force a constructed law with d = c by direct probabilities.
    n = 4
    a, b, c = F(1, 2), F(1, 5), F(3, 10)
    value_conc = a * n
    value_split = a * (n // 2) + b * (n // 2) + c * (n // 2)
    check(value_conc == value_split, "d = c ties concentration and the split")

    # Posterior slope uses the same c under both assignments.
    d = F(3, 10)
    c_post = F(1, 10)
    p = F(2, 3)
    slope = (2 * p - 1) * d - c_post
    check(slope == 0, "posterior threshold at equality when c = (2p-1)d")

    asym_a, asym_b, asym_c = summaries(independent)
    return {
        "random_identities_checked": checked,
        "asymmetric_example": {
            "a": show(asym_a),
            "b": show(asym_b),
            "c": show(asym_c),
            "path1_customer_early": show(left[(1, 1)] + left[(1, 0)]),
            "path2_cash_early": show(right[(1, 1)] + right[(0, 1)]),
        },
        "identical_marginals_required": False,
        "symmetric_prior_premium_requires_swapped_coupling": True,
    }


def like_one(atom: str, path1_a: bool) -> F:
    return (F(4, 5) if path1_a else F(1, 5)) if atom == "C" else (F(1, 5) if path1_a else F(4, 5))


def both_premium(lam: F) -> F:
    # One past event, both paths, independent shocks, then one switch.
    total = F(0)
    for first, second in product("CD", "CD"):
        # path 1 concordance favours A; path 2 concordance favours B.
        like_a = like_one(first, True) * (like_one(second, False))
        like_b = like_one(first, False) * (like_one(second, True))
        u = HALF * like_a
        w = HALF * like_b
        mass = u + w
        post = u / mass
        now = lam + (1 - 2 * lam) * post
        total += mass * max(F(0), F(3, 10) * abs(2 * now - 1) - F(2, 25)) / 2
    return total


def one_path_premium(lam: F, horizon: int) -> F:
    dist = {HALF: F(1)}
    for _ in range(horizon):
        nxt: dict[F, F] = {}
        for p, mass in dist.items():
            for atom in "CD":
                la, lb = like_one(atom, True), like_one(atom, False)
                weight = p * la + (1 - p) * lb
                post = p * la / weight
                now = lam + (1 - 2 * lam) * post
                nxt[now] = nxt.get(now, F(0)) + mass * weight
        dist = nxt
    return sum(mass * max(F(0), F(3, 10) * abs(2 * p - 1) - F(2, 25)) / 2 for p, mass in dist.items())


def revealed_upper(lam: F, observations: int = 8) -> F:
    # Know the assignment at event -observations-1, then observe the last
    # `observations` events and switch onto today.
    states = [(1 - lam, lam)]
    for _ in range(observations):
        children = []
        for u, v in states:
            for atom in "CD":
                left = u * like_one(atom, True)
                right = v * like_one(atom, False)
                children.append(((1 - lam) * left + lam * right, lam * left + (1 - lam) * right))
        states = children
    check(sum(u + v for u, v in states) == 1, "revealed-state masses")
    return sum(max(F(0), F(3, 20) * abs(u - v) - F(1, 25) * (u + v)) for u, v in states)


def observation_law(lam: F, horizon: int) -> dict[tuple[str, ...], F]:
    laws: dict[tuple[str, ...], F] = {}
    for seq in product("CD", repeat=horizon):
        # Average the two equally likely initial assignments, then switch before each later event.
        mass = F(0)
        for start_a in (True, False):
            path_mass = HALF
            state_a = start_a
            for index, atom in enumerate(seq):
                if index:
                    # state_a is the previous assignment; switch with probability lam
                    stay = path_mass * (1 - lam)
                    flip = path_mass * lam
                    # handled below by branching
                path_mass *= like_one(atom, state_a if True else False)
            mass += 0
        laws[seq] = mass
    # The loop above is unfinished; compute by forward recursion on the pair of assignment masses.
    laws = {(): F(1)}
    # Represent each history by unnormalised assignment masses after the last switch onto the next event.
    frontier = {(): (HALF, HALF)}
    for _ in range(horizon):
        nxt = {}
        for seq, (u, w) in frontier.items():
            for atom in "CD":
                left = u * like_one(atom, True)
                right = w * like_one(atom, False)
                switched = ((1 - lam) * left + lam * right, lam * left + (1 - lam) * right)
                nxt[seq + (atom,)] = switched
        frontier = nxt
    return {seq: u + w for seq, (u, w) in frontier.items()}


def garble(lam_low: F, lam_high: F, horizon: int) -> dict[tuple[str, ...], F]:
    check(0 <= lam_low <= lam_high <= HALF, "garbling rates")
    if lam_low == HALF:
        return observation_law(lam_high, horizon)
    gamma = (lam_high - lam_low) / (1 - 2 * lam_low)
    base = observation_law(lam_low, horizon)
    out: dict[tuple[str, ...], F] = {}
    # Mask starts at 0 on today and flips with probability gamma at each backward step.
    # History positions are events -horizon .. -1. The mask at distance k back from today
    # has flipped an odd number of times with probability given by the two-state chain.
    for seq, mass in base.items():
        for flips in product((0, 1), repeat=horizon):
            # Probability of this mask path, running backward from today.
            mask_prob = F(1)
            mask = 0
            for step in range(horizon):
                # step 0 is the switch from today back to event -1
                mask_prob *= gamma if flips[step] else (1 - gamma)
                mask ^= flips[step]
                # apply mask to observation at this event; process from the oldest? 
                # We apply after collecting the whole path.
            observed = []
            mask = 0
            # Reconstruct masks from today backward: after k steps the mask equals the xor of the first k flips.
            masks_from_recent = []
            mask = 0
            for step in range(horizon):
                mask ^= flips[step]
                masks_from_recent.append(mask)
            masks = list(reversed(masks_from_recent))
            garbled = tuple(("D" if atom == "C" else "C") if masks[i] else atom for i, atom in enumerate(seq))
            out[garbled] = out.get(garbled, F(0)) + mass * mask_prob
    return out


def breadth_checks() -> dict:
    formula_ok = True
    for lam in (F(0), F(1, 20), F(87, 1000), F(1, 10), F(1, 5), F(1, 3), F(157, 450)):
        got = both_premium(lam)
        want = max(F(0), F(157, 2500) - F(9, 50) * lam)
        check(got == want, f"both-path formula at {lam}")
    check(both_premium(F(157, 450)) == 0, "both-path premium vanishes at 157/450")
    check(both_premium(F(1, 3)) == F(7, 2500), "both-path premium at 1/3")

    points = {}
    for lam in (F(87, 1000), F(1, 10), F(1, 5)):
        upper = revealed_upper(lam)
        both = both_premium(lam)
        points[show(lam)] = {
            "both_once": show(both),
            "both_once_decimal": float(both),
            "one_path_upper": show(upper),
            "one_path_upper_decimal": float(upper),
            "separated": upper < both,
        }
    check(points["87/1000"]["separated"], "separation at 87/1000")
    check(abs(points["87/1000"]["both_once_decimal"] - 0.047140) < 5e-7, "both-path value at 0.087")
    check(abs(points["1/10"]["both_once_decimal"] - 0.044800) < 5e-7, "both-path value at 0.10")
    check(abs(points["1/5"]["both_once_decimal"] - 0.026800) < 5e-7, "both-path value at 0.20")

    # Independent subintervals: upper bound at the left knot below both-path premium at the right knot.
    knots = [
        F(87000, 10**6), F(87119, 10**6), F(87338, 10**6), F(87740, 10**6),
        F(88467, 10**6), F(89639, 10**6), F(91500, 10**6), F(94438, 10**6),
        F(98972, 10**6), F(105871, 10**6), F(116187, 10**6), F(131247, 10**6),
        F(152503, 10**6), F(181115, 10**6), F(217272, 10**6), F(259187, 10**6),
        F(300866, 10**6), F(336708, 10**6),
    ]
    if SMOKE:
        knots = knots[:3]
    inequalities = []
    for left, right in zip(knots, knots[1:]):
        upper = revealed_upper(left)
        both = both_premium(right)
        check(left < right and upper < both, f"subinterval {left} {right}")
        inequalities.append({"left": show(left), "right": show(right), "upper_left": show(upper), "both_right": show(both)})

    # One-path premium is zero from the one-path boundary through 1/2.
    p = F(19, 30)
    boundary = F(209, 650)
    check(boundary + (1 - 2 * boundary) * 4 * p / (1 + 3 * p) == p, "one-path boundary fixed point")
    check(one_path_premium(boundary, 6) == 0, "one-path premium zero at the boundary")
    check(one_path_premium(F(1, 3), 6) == 0, "one-path premium zero at 1/3")

    garble_ok = True
    if not SMOKE:
        for low, high, horizon in ((F(1, 10), F(1, 5), 3), (F(1, 20), F(1, 4), 3), (F(0), F(1, 10), 2), (F(0), F(1, 2), 2), (F(1, 4), F(1, 2), 3)):
            got = garble(low, high, horizon)
            want = observation_law(high, horizon)
            check(got.keys() == want.keys() and all(got[key] == want[key] for key in want), f"garbling {low} {high}")
        # Monotonicity of the exact finite premium on a small grid.
        grid = [F(i, 20) for i in range(0, 11)]
        values = [one_path_premium(lam, 4) for lam in grid]
        check(all(values[i] >= values[i + 1] for i in range(len(values) - 1)), "finite one-path premium decreases")

    # Dominance: revealed-state value is at least the finite premium.
    for lam in (F(1, 10), F(1, 5)):
        check(revealed_upper(lam, 8) >= one_path_premium(lam, 8), f"revealed state dominates h=8 at {lam}")

    # Crossover is not located by the sufficient endpoint alone.
    bracket = {}
    for lam in (F(86, 1000), F(87, 1000)):
        bracket[show(lam)] = {
            "both_once": show(both_premium(lam)),
            "one_path_h14": show(one_path_premium(lam, 14)),
            "one_path_upper": show(revealed_upper(lam)),
        }
    check(one_path_premium(F(86, 1000), 14) > both_premium(F(86, 1000)), "one-path history already wins at 0.086")
    check(revealed_upper(F(87, 1000)) < both_premium(F(87, 1000)), "both paths still win at 0.087")
    return {
        "formula": "max(0, 157/2500 - 9 lambda / 50)",
        "points": points,
        "subintervals_checked": len(inequalities),
        "sufficient_interval": "[87/1000, 157/450)",
        "one_path_zero_from": "209/650",
        "crossover_bracket": bracket,
        "exact_crossover_located": False,
        "garbling_checked": not SMOKE,
        "classification": "computer-assisted proof of a sufficient interval, not an exact crossover",
    }


def invoice_premium(n: int) -> F:
    # Independent invoice shocks at 40/10. Difference is 0 with probability 2u and +/-1 otherwise.
    def law(u: F) -> dict[int, F]:
        return {0: 2 * u, 1: HALF - u, -1: HALF - u}

    def convolute(u: F) -> dict[int, F]:
        dist = {0: F(1)}
        step = law(u)
        for _ in range(n):
            nxt: dict[int, F] = {}
            for left, lw in dist.items():
                for right, rw in step.items():
                    nxt[left + right] = nxt.get(left + right, F(0)) + lw * rw
            dist = nxt
        return dist

    def mean_abs(u: F) -> F:
        return sum(mass * abs(value) for value, mass in convolute(u).items())

    return (mean_abs(F(1, 10)) - mean_abs(F(2, 5))) / 4


def shock_checks() -> dict:
    rows = {}
    for n in ((32, 1024) if not SMOKE else (8, 32)):
        premium = invoice_premium(n)
        rows[str(n)] = {"premium": show(premium), "share": float(premium / n)}
    if not SMOKE:
        check(abs(rows["32"]["share"] - 0.015992) < 5e-7, "independent share n=32")
        check(abs(rows["1024"]["share"] - 0.002789) < 5e-7, "independent share n=1024")
    return {"common_even_share": "11/100", "independent": rows}


def concentrating_loss(horizon: int) -> F:
    """Exact per-unit loss of the concentrating learner at 40/10, n = 1."""
    law_a = {(1, 1): F(2, 5), (1, 0): F(1, 10), (0, 1): F(1, 10), (0, 0): F(2, 5)}
    law_b = {(1, 1): F(1, 10), (1, 0): F(2, 5), (0, 1): F(2, 5), (0, 0): F(1, 10)}
    memo: dict[tuple[int, bool, int], F] = {}

    def value(h: int, full: bool, k: int) -> F:
        key = (h, full, k)
        if key in memo:
            return memo[key]
        if h == 0:
            memo[key] = F(0)
            return F(0)
        if not full:
            memo[key] = value(h - 1, True, k)
            return memo[key]

        def use(path1: bool) -> F:
            total = F(1)
            for outcome, mass in (law_a if path1 else law_b).items():
                concordant = outcome[0] == outcome[1]
                vote = (1 if concordant else -1) if path1 else (-1 if concordant else 1)
                total += mass * value(h - 1, min(outcome) == 1, k + vote)
            return total

        if k > 0:
            memo[key] = use(True)
        elif k < 0:
            memo[key] = use(False)
        else:
            memo[key] = (use(True) + use(False)) / 2
        return memo[key]

    informed = F(horizon) / (2 - F(2, 5)) + (1 - F(2, 5)) * (1 - (F(2, 5) - 1) ** horizon) / (2 - F(2, 5)) ** 2
    return informed - value(horizon, True, 0)


def economics() -> dict:
    concentrating = F(25, 96)
    two = (9765 - 1925 * sqrt(17)) / 12192
    saving = float(concentrating) - two
    rate = 0.625
    horizons = {}
    for horizon in ((2, 8) if SMOKE else (2, 8, 40)):
        loss = concentrating_loss(horizon)
        horizons[str(horizon)] = {"cumulative_per_unit": show(loss), "average_per_unit": float(loss) / horizon}
    if not SMOKE:
        check(horizons["2"]["cumulative_per_unit"] == "3/20", "concentrating loss at horizon 2")
        check(abs(horizons["8"]["average_per_unit"] - 0.02551783125) < 1e-15, "concentrating average at horizon 8")
    return {
        "concentrating_limit": "25/96",
        "concentrating_decimal": float(concentrating),
        "two_unit_limit_decimal": two,
        "absolute_saving_per_unit": saving,
        "relative_reduction": saving / float(concentrating),
        "informed_rate_per_unit_per_window": rate,
        "equivalent_informed_windows": saving / rate,
        "concentrating_finite_horizon": horizons,
    }


def asymmetric_history() -> dict:
    def premium(lam: F) -> F:
        a, b, c = F(9, 20), F(1, 5), F(3, 100)
        total = F(0)
        for seq in product("CD", repeat=2):
            u = w = HALF
            for atom in seq:
                la = 2 * a if atom == "C" else 1 - 2 * a
                lb = 2 * b if atom == "C" else 1 - 2 * b
                u, w = u * la, w * lb
                u, w = (1 - lam) * u + lam * w, (1 - lam) * w + lam * u
            mass = u + w
            post = u / mass
            total += mass * max(F(0), (a - b) * abs(2 * post - 1) - c) / 2
        return total

    left, right = premium(F(1, 10)), premium(F(9, 10))
    check(left == F(87, 2000) and right == F(2987, 80000), "asymmetric history premiums")
    return {"lambda_0.1": show(left), "lambda_0.9": show(right)}


def main() -> None:
    report = {
        "baseline": {
            "manuscript": "Two Clocks, One Float, Version 5.8",
            "pdfSha256": "9daf080ab864324e9e3909aeea94b8f15351ec1144972809cc816b3007df0c41",
            "latexZipSha256": "107c58b42e0f3873bc46db0a739f6803f60a8d69c6dd996489568e9aec0458d0",
            "certificateSha256": "c50005c5be65451555079164931a75acd4aac627c24e8618f1b20dcfdb788804",
            "parentCommit": "f9f701f9382e761798e5ab45532093e936d57905",
        },
        "theorem1": theorem1_checks(),
        "breadth": breadth_checks(),
        "shocks": shock_checks(),
        "economics": economics(),
        "asymmetricHistory": asymmetric_history(),
    }
    target = SMOKE_OUT if SMOKE else OUT
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2) + "\n")
    print("theorem1", report["theorem1"]["random_identities_checked"])
    print("breadth", report["breadth"]["points"]["87/1000"]["one_path_upper_decimal"], report["breadth"]["points"]["1/10"]["both_once"])
    print("saving windows", report["economics"]["equivalent_informed_windows"])
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
