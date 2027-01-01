#!/usr/bin/env python3
"""Independent two-window float and capital-equivalence checks.

Research only. Does not edit the manuscript, run the production simulator,
inspect production records, or open evaluation seeds 7000-7099.

The proposed reviewer formulae are treated as claims. Every identity below is
recomputed from the sixteen shared-shock outcomes.

    python3 research/scripts/two-clock-capital.py
    python3 research/scripts/two-clock-capital.py --smoke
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

A40, B40 = F(2, 5), F(1, 10)
A30, B30 = F(3, 10), F(1, 5)
# d = 3c/2 for a = 2/5
A32, B32 = F(2, 5), F(5, 14)
ADC, BDC = F(1, 3), F(1, 4)


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def show(value: F) -> str:
    return str(value.numerator) if value.denominator == 1 else f"{value.numerator}/{value.denominator}"


def law(u: F):
    gap = F(1, 2) - u
    return (((1, 1), u), ((1, 0), gap), ((0, 1), gap), ((0, 0), u))


def releases(x: F, y: F, left, right) -> tuple[F, F]:
    customer = (x * left[0] if left else 0) + (y * right[0] if right else 0)
    cash = (x * left[1] if left else 0) + (y * right[1] if right else 0)
    return customer, cash


def second_window(K: F, H: F, x: F, y: F, customer: F, cash: F) -> F:
    deploy = x + y
    return min(H, K - deploy + cash, H - deploy + customer)


def expected_second(K: F, H: F, x: F, y: F, law_x: F, law_y: F) -> F:
    total = F(0)
    for (left, p_left), (right, p_right) in product(law(law_x), law(law_y)):
        customer, cash = releases(x, y, left, right)
        total += p_left * p_right * second_window(K, H, x, y, customer, cash)
    return total


def reviewer_shortfall(K: F, H: F, x: F, y: F, a: F, b: F) -> F:
    """Reviewer formula, written for the larger allocation on the first law."""
    law_x, law_y = a, b
    if y > x:
        x, y = y, x
        law_x, law_y = b, a
    m = min(K, H)
    s = abs(K - H)
    alpha = F(1, 2) - law_x
    beta = F(1, 2) - law_y
    return (
        alpha * beta * max(m - s, 0)
        + alpha * beta * max(x - y - s, 0)
        + 2 * law_y * alpha * max(x - s, 0)
        + 2 * law_x * beta * max(y - s, 0)
    )


def imbalance_shortfall(K: F, H: F, x: F, y: F, law_x: F, law_y: F) -> F:
    """E[(X_C - X_R - s)+] if K>=H, else E[(X_R - X_C - s)+]."""
    s = abs(K - H)
    total = F(0)
    for (left, p_left), (right, p_right) in product(law(law_x), law(law_y)):
        customer, cash = releases(x, y, left, right)
        gap = (customer - cash - s) if K >= H else (cash - customer - s)
        total += p_left * p_right * max(gap, 0)
    return total


def proposed_y(K: F, H: F, a: F, b: F) -> F:
    m = min(K, H)
    if m == 0:
        return F(0)
    s = abs(K - H)
    d = a - b
    c = 2 * (F(1, 2) - a) * (F(1, 2) - b)
    if s / m >= F(1, 2):
        return m / 2
    if d >= c:
        return s
    if s <= m / 3:
        return (m - s) / 2
    return s


def informed_value(K: F, H: F, a: F, b: F, y: F | None = None) -> F:
    m = min(K, H)
    if m == 0:
        return F(0)
    if y is None:
        y = proposed_y(K, H, a, b)
    return m + expected_second(K, H, m - y, y, a, b)


def uninformed_value(K: F, H: F, a: F, b: F, y: F | None = None) -> F:
    m = min(K, H)
    if m == 0:
        return F(0)
    if y is None:
        y = m / 2
    left = expected_second(K, H, m - y, y, a, b)
    right = expected_second(K, H, m - y, y, b, a)
    return m + (left + right) / 2


def premium_g(sig: F, d: F, c: F) -> F:
    if sig >= F(1, 2):
        return F(0)
    if sig >= F(1, 3):
        return d * (F(1, 2) - sig)
    return (d * sig + max(d - c, 0) * (1 - 3 * sig)) / 2


def grid_optima(K: F, H: F, a: F, b: F, informed: bool, steps: int):
    m = min(K, H)
    best = None
    winners = []
    partial = None
    allocations = []
    for i in range(steps + 1):
        deploy = F(i, steps) * m
        for j in range(steps + 1):
            allocations.append((deploy, F(j, steps) * deploy))
    if m:
        for y in candidate_ys(K, H):
            allocations.append((m, y))
    for deploy, y in allocations:
        x = deploy - y
        if informed:
            value = deploy + expected_second(K, H, x, y, a, b)
        else:
            value = deploy + (
                expected_second(K, H, x, y, a, b) + expected_second(K, H, x, y, b, a)
            ) / 2
        if best is None or value > best:
            best = value
            winners = [(deploy, y)]
        elif value == best:
            winners.append((deploy, y))
        if deploy < m and (partial is None or value > partial):
            partial = value
    return best, winners, partial


def candidate_ys(K: F, H: F) -> list[F]:
    m = min(K, H)
    s = abs(K - H)
    raw = {F(0), m, m / 2, s, m - s, (m - s) / 2, (m + s) / 2, m / 3, 2 * m / 3}
    return sorted(y for y in raw if 0 <= y <= m)


def exact_informed_set(K: F, H: F, a: F, b: F) -> tuple[F, list[F]]:
    """Evaluate the piecewise-linear objective on its resource breakpoints."""
    m = min(K, H)
    ys = candidate_ys(K, H)
    values = [(informed_value(K, H, a, b, y), y) for y in ys]
    best = max(value for value, _ in values)
    return best, [y for value, y in values if value == best]


def capital_curve(a: F, b: F, H: F, informed: bool, points: int):
    rows = []
    for i in range(points + 1):
        K = F(i, points) * 2 * H
        value = informed_value(K, H, a, b) if informed else uninformed_value(K, H, a, b)
        rows.append((K, value))
    return rows


def invert_monotone(curve, target: F):
    """Smallest grid capital reaching the target, then a linear solve on that segment."""
    if target <= 0:
        return F(0)
    if target > curve[-1][1]:
        return None
    for (k0, v0), (k1, v1) in zip(curve, curve[1:]):
        if v1 >= target:
            if v1 == v0:
                return k1
            return k0 + (target - v0) * (k1 - k0) / (v1 - v0)
    return curve[-1][0]


def integer_best(K: int, H: int, a: F, b: F, informed: bool):
    m = min(K, H)
    best = None
    winners = []
    for deploy in range(m + 1):
        for y in range(deploy + 1):
            x = deploy - y
            if informed:
                value = deploy + expected_second(F(K), F(H), F(x), F(y), a, b)
            else:
                value = deploy + (
                    expected_second(F(K), F(H), F(x), F(y), a, b)
                    + expected_second(F(K), F(H), F(x), F(y), b, a)
                ) / 2
            if best is None or value > best:
                best = value
                winners = [(deploy, x, y)]
            elif value == best:
                winners.append((deploy, x, y))
    return best, winners


def dependent_second(K: F, H: F, x: F, y: F, a: F, b: F, rho: F) -> F:
    """Common customer-release event with probability rho, else independent paths."""
    independent = expected_second(K, H, x, y, a, b)
    # Common customer indicator, cash drawn from the same type margins.
    total = F(0)
    deploy = x + y
    for customer_early, p_c in ((1, F(1, 2)), (0, F(1, 2))):
        for cash_a, p_a in ((1, F(1, 2)), (0, F(1, 2))):
            for cash_b, p_b in ((1, F(1, 2)), (0, F(1, 2))):
                # Symmetric margins: cash early probability 1/2, independent of the common customer shock
                # only as a boundary coupling used to test the 2/3 and 3/2 claims.
                weight = p_c * p_a * p_b
                customer = deploy * customer_early
                cash = x * cash_a + y * cash_b
                total += weight * second_window(K, H, x, y, customer, cash)
    return (1 - rho) * independent + rho * total


def unequal_law(both: F, customer_only: F, cash_only: F):
    neither = 1 - both - customer_only - cash_only
    check(neither >= 0, "unequal law")
    return (((1, 1), both), ((1, 0), customer_only), ((0, 1), cash_only), ((0, 0), neither))


def expected_second_laws(K: F, H: F, x: F, y: F, law_x, law_y) -> F:
    total = F(0)
    for (left, p_left), (right, p_right) in product(law_x, law_y):
        customer, cash = releases(x, y, left, right)
        total += p_left * p_right * second_window(K, H, x, y, customer, cash)
    return total


def run() -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    laws = [(A40, B40), (A30, B30), (ADC, BDC), (A32, B32), (F(1, 2), F(1, 10)), (F(2, 5), F(0)), (F(1, 4), F(1, 4)), (F(0), F(0))]
    ratios = [F(0), F(1, 2), F(2, 3), F(3, 4), F(5, 6), F(1), F(7, 6), F(4, 3), F(3, 2), F(5, 3), F(2)]
    if SMOKE:
        laws = [(A40, B40), (A30, B30)]
        ratios = [F(2, 3), F(3, 4), F(1), F(4, 3), F(3, 2)]

    identity_checks = 0
    shortfall_checks = 0
    premium_checks = 0
    full_deploy_checks = 0
    correspondence = []

    for a, b in laws:
        d = a - b
        c = 2 * (F(1, 2) - a) * (F(1, 2) - b)
        H = F(6)
        for ratio in ratios:
            K = ratio * H
            m = min(K, H)
            # Funding identity under full deployment, including the demand cap.
            if m > 0:
                for y in candidate_ys(K, H):
                    x = m - y
                    enumerated = expected_second(K, H, x, y, a, b)
                    if K >= H:
                        alt = F(0)
                        for (left, p_left), (right, p_right) in product(law(a), law(b)):
                            customer, cash = releases(x, y, left, right)
                            alt += p_left * p_right * min(customer, (K - H) + cash)
                        check(enumerated == alt, "K>=H funding identity")
                    else:
                        alt = F(0)
                        for (left, p_left), (right, p_right) in product(law(a), law(b)):
                            customer, cash = releases(x, y, left, right)
                            alt += p_left * p_right * min(cash, (H - K) + customer)
                        check(enumerated == alt, "K<=H funding identity")
                    identity_checks += 1
                    short = m / 2 - enumerated
                    check(short == reviewer_shortfall(K, H, x, y, a, b), "reviewer shortfall")
                    check(short == imbalance_shortfall(K, H, x, y, a, b), "imbalance shortfall")
                    shortfall_checks += 1

            vi = informed_value(K, H, a, b)
            vu = uninformed_value(K, H, a, b)
            if m == 0:
                predicted = F(0)
            else:
                predicted = m * premium_g(abs(K - H) / m, d, c)
            check(vi - vu == predicted, f"premium {a} {b} {K}")
            premium_checks += 1

            steps = 8 if SMOKE else 12
            best_i, winners_i, partial_i = grid_optima(K, H, a, b, True, steps)
            best_u, winners_u, partial_u = grid_optima(K, H, a, b, False, steps)
            check(best_i == vi, "proposed informed value matches grid")
            check(best_u == vu, "equal split matches uninformed grid")
            if m > 0:
                check(partial_i is None or best_i > partial_i, "informed full deployment strict")
                check(partial_u is None or best_u > partial_u, "uninformed full deployment strict")
                check(any(deploy == m for deploy, _ in winners_u), "uninformed optimum deploys m")
                check(any(y == m / 2 and deploy == m for deploy, y in winners_u), "equal split optimal")
                full_deploy_checks += 1
            y_star = proposed_y(K, H, a, b) if m else F(0)
            check(any(deploy == m and y == y_star for deploy, y in winners_i) or m == 0, "proposed y optimal")
            informed_ys = sorted({y for deploy, y in winners_i if deploy == m})
            uninformed_ys = sorted({y for deploy, y in winners_u if deploy == m})
            correspondence.append(
                {
                    "a": show(a),
                    "b": show(b),
                    "K_over_H": show(ratio),
                    "proposed_y": show(y_star),
                    "informed_grid_y": [show(y) for y in informed_ys],
                    "uninformed_grid_y": [show(y) for y in uninformed_ys],
                    "VI": show(vi),
                    "VU": show(vu),
                    "G": show(vi - vu),
                }
            )

    # Boundary desks.
    check(informed_value(F(0), F(5), A40, B40) == 0, "K=0")
    check(informed_value(F(5), F(0), A40, B40) == 0, "H=0")
    check(informed_value(F(0), F(0), A40, B40) == 0, "both zero")

    # Proposed 40/10 capital examples, including a smaller capital that misses the target.
    H = F(1)
    check(informed_value(H, H, A40, B40) == F(7, 5), "VI at balance")
    check(uninformed_value(H, H, A40, B40) == F(129, 100), "VU at balance")
    check(uninformed_value(F(49, 38), H, A40, B40) == F(7, 5), "uninformed reaches 1.40")
    check(uninformed_value(F(49, 38) - F(1, 1000), H, A40, B40) < F(7, 5), "smaller uninformed capital misses 1.40")
    check(informed_value(F(109, 120), H, A40, B40) == F(129, 100), "informed reaches 1.29")
    check(informed_value(F(109, 120) - F(1, 1000), H, A40, B40) < F(129, 100), "smaller informed capital misses 1.29")
    check(informed_value(H, H, A40, B40) >= F(7, 5), "informed reaches 1.40 at H")
    check(uninformed_value(H, H, A40, B40) >= F(129, 100), "uninformed reaches 1.29 at H")

    # Plateau at d = 3c/2.
    plateau = []
    for K in (F(1), F(13, 12), F(7, 6), F(5, 4), F(4, 3)):
        gap = informed_value(K, H, A32, B32) - uninformed_value(K, H, A32, B32)
        plateau.append(gap)
        check(gap == F(1, 140), "d=3c/2 plateau")
    check(informed_value(F(3, 4), H, A32, B32) - uninformed_value(F(3, 4), H, A32, B32) < F(1, 140), "plateau not at 3/4")
    check(informed_value(F(3, 2), H, A32, B32) - uninformed_value(F(3, 2), H, A32, B32) == 0, "zero at 3/2")

    # Relative maximisers on a rational grid, refined later by the piecewise curves.
    relative = {}
    for name, a, b in (("40/10", A40, B40), ("30/20", A30, B30), ("3c/2", A32, B32)):
        best = {"G": None, "G_over_K": None, "G_over_H": None, "G_over_VU": None}
        steps = 24 if SMOKE else 48
        for i in range(1, 2 * steps + 1):
            K = F(i, steps) * H
            gap = informed_value(K, H, a, b) - uninformed_value(K, H, a, b)
            vu = uninformed_value(K, H, a, b)
            items = {
                "G": gap,
                "G_over_K": gap / K,
                "G_over_H": gap / H,
                "G_over_VU": gap / vu,
            }
            for key, value in items.items():
                if best[key] is None or value > best[key][0]:
                    best[key] = (value, [K])
                elif value == best[key][0]:
                    best[key][1].append(K)
        relative[name] = {
            key: {"value": show(val), "K_over_H": [show(K) for K in ks]}
            for key, (val, ks) in best.items()
        }

    # Capital curves and savings.
    points = 24 if SMOKE else 48
    curves = {}
    savings = {}
    for name, a, b in (("40/10", A40, B40), ("30/20", A30, B30)):
        informed = capital_curve(a, b, H, True, points)
        uninformed = capital_curve(a, b, H, False, points)
        curves[name] = {
            "informed": [{"K_over_H": show(K), "V_over_H": show(V)} for K, V in informed],
            "uninformed": [{"K_over_H": show(K), "V_over_H": show(V)} for K, V in uninformed],
        }
        best_abs = None
        best_pct = None
        targets = [F(i, 20) * F(3, 2) for i in range(1, 21)]
        if name == "40/10":
            targets += [F(129, 100), F(7, 5)]
        rows = []
        for target in targets:
            ki = invert_monotone(informed, target)
            ku = invert_monotone(uninformed, target)
            if ki is None or ku is None or ki == 0:
                rows.append({"Q_over_H": show(target), "attainable": False})
                continue
            delta = ku - ki
            pct = 1 - ki / ku
            rows.append(
                {
                    "Q_over_H": show(target),
                    "K_I": show(ki),
                    "K_U": show(ku),
                    "delta_K": show(delta),
                    "saving_fraction": show(pct),
                    "attainable": True,
                }
            )
            if best_abs is None or delta > best_abs[0]:
                best_abs = (delta, target, ki, ku, pct)
            if best_pct is None or pct > best_pct[0]:
                best_pct = (pct, target, ki, ku, delta)
        savings[name] = {
            "rows": rows,
            "max_absolute": None
            if best_abs is None
            else {
                "delta_K": show(best_abs[0]),
                "Q_over_H": show(best_abs[1]),
                "K_I": show(best_abs[2]),
                "K_U": show(best_abs[3]),
                "saving_fraction": show(best_abs[4]),
            },
            "max_percentage": None
            if best_pct is None
            else {
                "saving_fraction": show(best_pct[0]),
                "Q_over_H": show(best_pct[1]),
                "K_I": show(best_pct[2]),
                "K_U": show(best_pct[3]),
                "delta_K": show(best_pct[4]),
            },
        }

    # Exact inverse checks using the verified linear pieces, not the coarse grid.
    # Uninformed 40/10 slope on [H, 3H/2] is 19/50.
    check(uninformed_value(F(3, 2), H, A40, B40) - uninformed_value(H, H, A40, B40) == F(19, 50) * F(1, 2), "U slope")
    # Informed 40/10 on [3H/4, H]: V(3/4)=11/10, V(1)=7/5, slope 6/5.
    check(informed_value(F(3, 4), H, A40, B40) == F(11, 10), "VI at 3/4")
    slope = (F(7, 5) - F(11, 10)) / F(1, 4)
    check(slope == F(6, 5), "I slope")
    check(F(3, 4) + (F(129, 100) - F(11, 10)) / slope == F(109, 120), "inverse 109/120")
    check(H + (F(7, 5) - F(129, 100)) / F(19, 50) == F(49, 38), "inverse 49/38")

    # Integer invoices.
    integer_rows = []
    for H_i, K_i in ((2, 2), (3, 3), (3, 2), (4, 3), (4, 4), (5, 4), (6, 4), (6, 6), (6, 8), (6, 9)):
        best_i, win_i = integer_best(K_i, H_i, A40, B40, True)
        best_u, win_u = integer_best(K_i, H_i, A40, B40, False)
        div_i = informed_value(F(K_i), F(H_i), A40, B40)
        div_u = uninformed_value(F(K_i), F(H_i), A40, B40)
        integer_rows.append(
            {
                "K": K_i,
                "H": H_i,
                "integer_VI": show(best_i),
                "integer_VU": show(best_u),
                "divisible_VI": show(div_i),
                "divisible_VU": show(div_u),
                "informed_loss": show(div_i - best_i),
                "uninformed_loss": show(div_u - best_u),
                "informed_actions": win_i[:6],
                "uninformed_actions": win_u[:6],
            }
        )
        check(best_i <= div_i, "integer cannot beat divisible informed")
        check(best_u <= div_u, "integer cannot beat divisible uninformed")

    # Generality probes. These are counterexample searches, not a new theorem.
    generality = []
    # Dependent symmetric margins: common customer shock.
    for rho in (F(0), F(1, 6), F(1, 2), F(1)):
        H = F(1)
        rows = []
        for K in (F(2, 3), F(3, 4), F(1), F(4, 3), F(3, 2)):
            m = min(K, H)
            best = None
            best_y = None
            for j in range(0, 13):
                y = F(j, 12) * m
                value = m + dependent_second(K, H, m - y, y, A30, B30, rho)
                if best is None or value > best:
                    best = value
                    best_y = y
            equal = m + dependent_second(K, H, m / 2, m / 2, A30, B30, rho)
            rows.append({"K_over_H": show(K), "best_y": show(best_y), "best": show(best), "equal": show(equal)})
        generality.append({"case": "dependent_common_customer", "rho": show(rho), "law": "30/20", "rows": rows})

    # Unequal margins, independent paths.
    law_a = unequal_law(F(2, 5), F(1, 5), F(1, 10))
    law_b = unequal_law(F(1, 10), F(1, 5), F(3, 10))
    unequal_rows = []
    for K in (F(2, 3), F(1), F(3, 2), F(2)):
        H = F(1)
        m = min(K, H)
        best = None
        winners = []
        for j in range(0, 13):
            y = F(j, 12) * m
            value = m + expected_second_laws(K, H, m - y, y, law_a, law_b)
            if best is None or value > best:
                best = value
                winners = [y]
            elif value == best:
                winners.append(y)
        # Uninformed average of the two assignments.
        best_u = None
        winners_u = []
        for j in range(0, 13):
            y = F(j, 12) * m
            value = m + (
                expected_second_laws(K, H, m - y, y, law_a, law_b)
                + expected_second_laws(K, H, m - y, y, law_b, law_a)
            ) / 2
            if best_u is None or value > best_u:
                best_u = value
                winners_u = [y]
            elif value == best_u:
                winners_u.append(y)
        unequal_rows.append(
            {
                "K_over_H": show(K),
                "informed_y": [show(y) for y in winners],
                "uninformed_y": [show(y) for y in winners_u],
                "VI": show(best),
                "VU": show(best_u),
                "G": show(best - best_u),
            }
        )
    generality.append({"case": "unequal_margins", "rows": unequal_rows})

    # Arbitrary joint law: perfect complementarity, c high, independent margins broken.
    # Path A always customer-only, path B always cash-only. Then a=b=0 and matching requires a split.
    joint_rows = []
    for K in (F(1), F(3, 2), F(2)):
        H = F(1)
        m = min(K, H)
        # Deterministic opposite releases: enumerate the single atom.
        def det_value(y):
            x = m - y
            customer = x  # A releases customer only
            cash = y      # B releases cash only
            return m + second_window(K, H, x, y, customer, cash)

        values = [(det_value(F(j, 12) * m), F(j, 12) * m) for j in range(13)]
        best = max(v for v, _ in values)
        joint_rows.append(
            {
                "K_over_H": show(K),
                "best": show(best),
                "best_y": [show(y) for v, y in values if v == best],
                "equal": show(det_value(m / 2)),
                "concentrate": show(det_value(0)),
            }
        )
    generality.append({"case": "deterministic_opposite_releases", "rows": joint_rows})

    # Exact capital inverse on the throughput values attained at the capital breakpoints.
    exact_capital = {}
    knot_k = [F(0), F(1, 2), F(2, 3), F(3, 4), F(1), F(4, 3), F(3, 2), F(2)]

    def invert_knots(a: F, b: F, informed: bool, target: F):
        if target <= 0:
            return F(0)
        values = [
            (K, informed_value(K, H, a, b) if informed else uninformed_value(K, H, a, b))
            for K in knot_k
        ]
        if target > values[-1][1]:
            return None
        for (k0, v0), (k1, v1) in zip(values, values[1:]):
            if v1 >= target:
                if v1 == v0:
                    return k1
                return k0 + (target - v0) * (k1 - k0) / (v1 - v0)
        return values[-1][0]

    for name, a, b in (("40/10", A40, B40), ("30/20", A30, B30)):
        targets = sorted(
            {
                informed_value(K, H, a, b)
                for K in knot_k
                if K > 0
            }
            | {
                uninformed_value(K, H, a, b)
                for K in knot_k
                if K > 0
            }
        )
        rows = []
        best_abs = None
        best_pct = None
        for target in targets:
            ki = invert_knots(a, b, True, target)
            ku = invert_knots(a, b, False, target)
            delta = ku - ki
            pct = F(0) if ku == 0 else 1 - ki / ku
            rows.append(
                {
                    "Q_over_H": show(target),
                    "K_I": show(ki),
                    "K_U": show(ku),
                    "delta_K": show(delta),
                    "saving_fraction": show(pct),
                }
            )
            if best_abs is None or delta > best_abs[0]:
                best_abs = (delta, target, ki, ku, pct)
            if best_pct is None or pct > best_pct[0]:
                best_pct = (pct, target, ki, ku, delta)
        exact_capital[name] = {
            "rows": rows,
            "max_absolute": {
                "delta_K": show(best_abs[0]),
                "Q_over_H": show(best_abs[1]),
                "K_I": show(best_abs[2]),
                "K_U": show(best_abs[3]),
                "saving_fraction": show(best_abs[4]),
            },
            "max_percentage": {
                "saving_fraction": show(best_pct[0]),
                "Q_over_H": show(best_pct[1]),
                "K_I": show(best_pct[2]),
                "K_U": show(best_pct[3]),
                "delta_K": show(best_pct[4]),
            },
        }
    check(exact_capital["40/10"]["max_absolute"]["Q_over_H"] == "7/5", "40/10 absolute capital peak")
    check(exact_capital["40/10"]["max_percentage"]["saving_fraction"] == "11/49", "40/10 percentage capital peak")
    check(exact_capital["30/20"]["max_absolute"]["delta_K"] == "5/96", "30/20 absolute capital peak")
    check(exact_capital["30/20"]["max_percentage"]["Q_over_H"] == "43/30", "30/20 percentage capital peak")

    # Figure source data.
    figure_a = []
    figure_c = []
    steps = 24 if SMOKE else 48
    for i in range(0, 2 * steps + 1):
        ratio = F(i, steps)
        K = ratio * H
        row = {"K_over_H": float(ratio)}
        crow = {"K_over_H": float(ratio)}
        for name, a, b in (("40_10", A40, B40), ("30_20", A30, B30)):
            gap = informed_value(K, H, a, b) - uninformed_value(K, H, a, b)
            row[name] = float(gap / H)
            m = min(K, H)
            y = proposed_y(K, H, a, b) if m else F(0)
            crow[name] = float(y / m) if m else 0.0
        figure_a.append(row)
        figure_c.append(crow)

    figure_b = []
    for name, a, b in (("40_10", A40, B40), ("30_20", A30, B30)):
        informed = capital_curve(a, b, H, True, steps)
        uninformed = capital_curve(a, b, H, False, steps)
        for target_i in range(0, steps + 1):
            target = F(target_i, steps) * F(3, 2)
            ki = invert_monotone(informed, target)
            ku = invert_monotone(uninformed, target)
            figure_b.append(
                {
                    "law": name,
                    "Q_over_H": float(target),
                    "K_I_over_H": None if ki is None else float(ki / H),
                    "K_U_over_H": None if ku is None else float(ku / H),
                }
            )

    result = {
        "baseline": {
            "manuscript": "Two Clocks, One Float, Version 5.9",
            "parentCommit": "9263c6cb5c50106d1b3746f0a8bd548c415742ef",
            "pdfDownloadsSha256": "6ceb29c3338fcc91a2ddf996fd344ddb2372b4f9a76920327d5ee9e43d50912f",
            "pdfPackSha256": "1db3e55127a607cf3e6a26d1de78c06b1cc3de4ec529f7ebd5272ed067d0c9d8",
            "reviewPackSha256": "e84f24840fd200a7de3999a74f8ea5713c64b497364d4a16dd49c988cff61c3e",
            "reviewerCheckerSupplied": False,
        },
        "checks": {
            "funding_identities": identity_checks,
            "shortfall_identities": shortfall_checks,
            "premium_identities": premium_checks,
            "full_deployment": full_deploy_checks,
        },
        "capital_examples_40_10": {
            "VI_balance": "7/5",
            "VU_balance": "129/100",
            "Q_1_40": {"K_I": "1", "K_U": "49/38", "uninformed_extra": "11/38", "informed_saving": "11/49"},
            "Q_1_29": {"K_U": "1", "K_I": "109/120", "informed_saving": "11/120"},
        },
        "relative_maximisers_grid": relative,
        "plateau_d_equals_3c_over_2": [show(v) for v in plateau],
        "savings": savings,
        "integer": integer_rows,
        "generality": generality,
        "correspondence": correspondence,
        "curves": curves,
        "exact_capital": exact_capital,
        "classification": {
            "two_window_symmetric": "proved from the funding identity, imbalance shortfall and slope comparison",
            "capital_examples": "proved from the piecewise throughput curves and the breakpoint inverse",
            "continuous_recycling": "see recycle record",
        },
    }

    suffix = "-smoke" if SMOKE else ""
    (OUT / f"two-window{suffix}.json").write_text(json.dumps(result, indent=2) + "\n")
    write_csv(OUT / f"figure-a{suffix}.csv", figure_a)
    write_csv(OUT / f"figure-b{suffix}.csv", figure_b)
    write_csv(OUT / f"figure-c{suffix}.csv", figure_c)
    print("identity", identity_checks, "shortfall", shortfall_checks, "premium", premium_checks)
    print("40/10 capital", "49/38", "109/120")
    print("relative", json.dumps(relative))
    print("wrote", OUT / f"two-window{suffix}.json")
    return result


def write_csv(path: Path, rows: list[dict]) -> None:
    if not rows:
        path.write_text("")
        return
    keys = list(rows[0].keys())
    lines = [",".join(keys)]
    for row in rows:
        lines.append(",".join("" if row[key] is None else str(row[key]) for key in keys))
    path.write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    run()
