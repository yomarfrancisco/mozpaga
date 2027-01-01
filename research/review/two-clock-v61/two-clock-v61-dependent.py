#!/usr/bin/env python3
"""Independent dependent-path checks for the two-window float theorem.

Research only. Rebuilds every joint law from release pairs. Does not import
the reviewer scripts. Claude's theorem2_dependent_paths.py was not among the
supplied files.

    python3 research/scripts/two-clock-v61-dependent.py
    python3 research/scripts/two-clock-v61-dependent.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from itertools import product
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] if HERE.name == "scripts" else HERE
OUT = ROOT / "research" / "results" / "two-clock" / "v61" if HERE.name == "scripts" else HERE / "out"
SMOKE = "--smoke" in sys.argv

PAIRS = ((1, 1), (1, 0), (0, 1), (0, 0))


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def show(value) -> str:
    if isinstance(value, F):
        return str(value.numerator) if value.denominator == 1 else f"{value.numerator}/{value.denominator}"
    if isinstance(value, list):
        return [show(item) for item in value]
    return value


def sign(pair: tuple[int, int]) -> int:
    return pair[0] - pair[1]


def margin(u: F) -> dict[tuple[int, int], F]:
    gap = F(1, 2) - u
    return {(1, 1): u, (1, 0): gap, (0, 1): gap, (0, 0): u}


def independent_law(a: F, b: F):
    law = []
    for left, right in product(PAIRS, repeat=2):
        law.append((left, right, margin(a)[left] * margin(b)[right]))
    return law


def atoms_for_sign(value: int):
    if value == 1:
        return [((1, 0), F(1))]
    if value == -1:
        return [((0, 1), F(1))]
    return [((1, 1), F(1, 2)), ((0, 0), F(1, 2))]


def law_from_imbalance(table: dict[tuple[int, int], F]):
    law = []
    for (da, db), weight in table.items():
        if weight == 0:
            continue
        for left, pa in atoms_for_sign(da):
            for right, pb in atoms_for_sign(db):
                law.append((left, right, weight * pa * pb))
    return law


def imbalance_table(a: F, b: F, p: F, c: F):
    """Return the unique imbalance table fixed by margins and sign-flip symmetry."""
    d = a - b
    r = F(1, 2) - a - p - c / 2
    t = 2 * b - 2 * r
    table = {
        (1, 1): p,
        (1, 0): r,
        (1, -1): c / 2,
        (0, 1): r + d,
        (0, 0): t,
        (0, -1): r + d,
        (-1, 1): c / 2,
        (-1, 0): r,
        (-1, -1): p,
    }
    return table, r, d, t


def feasible(table: dict[tuple[int, int], F]) -> bool:
    return all(weight >= 0 for weight in table.values()) and sum(table.values()) == 1


def path_margin(law, index: int):
    out = {pair: F(0) for pair in PAIRS}
    for left, right, prob in law:
        out[left if index == 0 else right] += prob
    return out


def clock_exchange_symmetric(law) -> bool:
    lookup = {(left, right): prob for left, right, prob in law}
    for left, right, prob in law:
        swapped = ((left[1], left[0]), (right[1], right[0]))
        if lookup.get(swapped, F(0)) != prob:
            return False
    return True


def imbalance_symmetric(law) -> bool:
    mass = {}
    for left, right, prob in law:
        key = (sign(left), sign(right))
        mass[key] = mass.get(key, F(0)) + prob
    return all(mass.get((da, db), F(0)) == mass.get((-da, -db), F(0)) for da, db in mass)


def second_funding(K: F, H: F, x: F, y: F, left, right) -> F:
    deployed = x + y
    customer = x * left[0] + y * right[0]
    recovered = x * left[1] + y * right[1]
    return min(H, K - deployed + recovered, H - deployed + customer)


def expected_value(K: F, H: F, x: F, y: F, law) -> F:
    return x + y + sum(prob * second_funding(K, H, x, y, left, right) for left, right, prob in law)


def shortfall_enum(K: F, H: F, y: F, law) -> F:
    m = min(K, H)
    x = m - y
    second = sum(prob * second_funding(K, H, x, y, left, right) for left, right, prob in law)
    return m / 2 - second


def shortfall_formula(K: F, H: F, y: F, p: F, r: F, c: F, d: F) -> F:
    m = min(K, H)
    s = abs(K - H)
    x = m - y
    return (
        p * max(m - s, F(0))
        + (c / 2) * max(abs(x - y) - s, F(0))
        + r * max(x - s, F(0))
        + (r + d) * max(y - s, F(0))
    )


def breakpoints(m: F, s: F) -> list[F]:
    raw = [F(0), m, m / 2, s, m - s, (m - s) / 2, (m + s) / 2, m / 3, 2 * m / 3]
    return sorted({point for point in raw if 0 <= point <= m})


def allocation_grid(m: F, s: F, smoke: bool) -> list[F]:
    points = set(breakpoints(m, s))
    steps = 8 if smoke else 24
    if m > 0:
        for i in range(steps + 1):
            points.add(m * F(i, steps))
    return sorted(points)


def best_informed(K: F, H: F, law, smoke: bool):
    m = min(K, H)
    s = abs(K - H)
    best = None
    winners = []
    for y in allocation_grid(m, s, smoke):
        value = expected_value(K, H, m - y, y, law)
        if best is None or value > best:
            best = value
            winners = [y]
        elif value == best:
            winners.append(y)
    return best, winners


def best_any_deployment(K: F, H: F, law, smoke: bool):
    m = min(K, H)
    best = None
    full_best = None
    steps = 4 if smoke else 8
    deploy_levels = {F(0), m}
    if m > 0:
        for i in range(steps + 1):
            deploy_levels.add(m * F(i, steps))
    for deployed in sorted(deploy_levels):
        split_steps = 4 if smoke else 8
        shares = {F(0), deployed}
        if deployed > 0:
            for i in range(split_steps + 1):
                shares.add(deployed * F(i, split_steps))
        for y in sorted(shares):
            value = expected_value(K, H, deployed - y, y, law)
            if best is None or value > best:
                best = value
            if deployed == m and (full_best is None or value > full_best):
                full_best = value
    return best, full_best


def prior_value(K: F, H: F, y: F, law) -> F:
    m = min(K, H)
    swapped = [(right, left, prob) for left, right, prob in law]
    return (expected_value(K, H, m - y, y, law) + expected_value(K, H, m - y, y, swapped)) / 2


def premium_formula(K: F, H: F, d: F, c: F) -> F:
    m = min(K, H)
    if m == 0:
        return F(0)
    sigma = abs(K - H) / m
    if sigma >= F(1, 2):
        g = F(0)
    elif sigma >= F(1, 3):
        g = d * (F(1, 2) - sigma)
    else:
        g = (d * sigma + max(d - c, F(0)) * (1 - 3 * sigma)) / 2
    return m * g


def selected_y(K: F, H: F, d: F, c: F) -> F:
    m = min(K, H)
    if m == 0:
        return F(0)
    sigma = abs(K - H) / m
    s = abs(K - H)
    if sigma >= F(1, 2):
        return m / 2
    if sigma < F(1, 3) and d < c:
        return (m - s) / 2
    return s


def unbalanced_margin_law():
    """Customer-early and cash-early probabilities differ on path A."""
    left = {(1, 1): F(1, 5), (1, 0): F(2, 5), (0, 1): F(1, 5), (0, 0): F(1, 5)}
    right = margin(F(1, 10))
    return [(a, b, left[a] * right[b]) for a, b in product(PAIRS, repeat=2)]


def asymmetric_dependence_law():
    """Table 2 margins survive, but simultaneous clock exchange fails."""
    law = {(left, right): prob for left, right, prob in independent_law(F(2, 5), F(1, 10))}
    shift = F(1, 200)
    law[((1, 0), (0, 1))] += shift
    law[((1, 0), (0, 0))] -= shift
    law[((0, 0), (0, 1))] -= shift
    law[((0, 0), (0, 0))] += shift
    check(all(prob >= 0 for prob in law.values()), "asymmetric law stays nonnegative")
    return [(left, right, prob) for (left, right), prob in law.items()]


def case_laws(smoke: bool):
    specs = [
        ("independent-40-10", F(2, 5), F(1, 10), None, None),
        ("chatgpt-40-10", F(2, 5), F(1, 10), F(0), F(1, 5)),
        ("positive-dependence", F(2, 5), F(1, 10), F(1, 20), F(1, 10)),
        ("negative-dependence", F(2, 5), F(1, 10), F(0), F(3, 20)),
        ("zero-p-zero-r", F(2, 5), F(1, 10), F(0), F(1, 5)),
        ("interior-30-20", F(3, 10), F(1, 5), F(1, 50), F(3, 25)),
        ("boundary-d-equals-c", F(1, 3), F(1, 4), F(1, 40), F(1, 12)),
        ("peak-boundary", F(2, 5), F(5, 14), F(0), F(1, 20)),
        ("degenerate-half-zero", F(1, 2), F(0), F(0), F(0)),
        ("equal-types", F(1, 4), F(1, 4), F(1, 20), F(1, 10)),
    ]
    if smoke:
        specs = specs[:4] + specs[-2:]
    laws = []
    for name, a, b, p, c in specs:
        if p is None:
            law = independent_law(a, b)
            table = {}
            for left, right, prob in law:
                key = (sign(left), sign(right))
                table[key] = table.get(key, F(0)) + prob
            r = table[(1, 0)]
            d = a - b
            laws.append((name, a, b, p if p is not None else table[(1, 1)], r, table[(1, -1)] + table[(-1, 1)], d, law))
            continue
        table, r, d, t = imbalance_table(a, b, p, c)
        check(feasible(table), f"{name} infeasible {table} t={t}")
        laws.append((name, a, b, p, r, c, d, law_from_imbalance(table)))
    return laws


def capital_grid(smoke: bool):
    ratios = [F(0), F(1, 2), F(2, 3), F(3, 4), F(1), F(4, 3), F(3, 2), F(2), F(3, 2)]
    if not smoke:
        ratios += [F(5, 6), F(6, 5), F(7, 5), F(5, 4)]
    H = F(1)
    return [(ratio * H, H) for ratio in ratios]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    cases = 0
    discrepancies = []
    formula_failures = 0
    deployment_failures = 0
    premium_failures = 0
    records = []

    for name, a, b, p, r, c, d, law in case_laws(SMOKE):
        check(sum(prob for _, _, prob in law) == 1, f"{name} mass")
        check(path_margin(law, 0) == margin(a), f"{name} margin A")
        check(path_margin(law, 1) == margin(b), f"{name} margin B")
        check(imbalance_symmetric(law), f"{name} imbalance symmetry")
        for K, H in capital_grid(SMOKE):
            m = min(K, H)
            s = abs(K - H)
            for y in allocation_grid(m, s, SMOKE):
                cases += 1
                enum = shortfall_enum(K, H, y, law)
                formula = shortfall_formula(K, H, y, p, r, c, d)
                gap = abs(enum - formula)
                if gap:
                    formula_failures += 1
                    discrepancies.append({"law": name, "K": show(K), "y": show(y), "gap": show(gap)})
            informed, winners = best_informed(K, H, law, SMOKE)
            prior = max(prior_value(K, H, y, law) for y in allocation_grid(m, s, SMOKE))
            selected = selected_y(K, H, d, c)
            selected_value = expected_value(K, H, m - selected, selected, law)
            premium = informed - prior
            predicted = premium_formula(K, H, d, c)
            if selected_value != informed or premium != predicted:
                premium_failures += 1
                discrepancies.append({
                    "law": name,
                    "K": show(K),
                    "selected": show(selected),
                    "selected_value": show(selected_value),
                    "informed": show(informed),
                    "premium": show(premium),
                    "predicted": show(predicted),
                })
            any_best, full_best = best_any_deployment(K, H, law, SMOKE)
            if any_best != full_best:
                deployment_failures += 1
            records.append({
                "law": name,
                "K": show(K),
                "H": show(H),
                "informed": show(informed),
                "prior": show(prior),
                "premium": show(premium),
                "selected_y": show(selected),
                "optimal_y": [show(y) for y in winners],
            })

    # ChatGPT tie, including the wider interval found by enumeration.
    a, b, p, c = F(2, 5), F(1, 10), F(0), F(1, 5)
    table, r, d, t = imbalance_table(a, b, p, c)
    tie_law = law_from_imbalance(table)
    check(path_margin(tie_law, 0) == margin(a) and path_margin(tie_law, 1) == margin(b), "tie margins")
    check(clock_exchange_symmetric(tie_law), "tie clock exchange")
    tie_shortfalls = {y: shortfall_enum(F(150), F(100), y, tie_law) for y in (F(25), F(40), F(50), F(24), F(51))}
    check(tie_shortfalls[F(40)] == tie_shortfalls[F(50)] == 0, "reviewer tie")
    check(tie_shortfalls[F(25)] == 0 and tie_shortfalls[F(24)] > 0 and tie_shortfalls[F(51)] > 0, "tie interval")
    informed_tie, winners_tie = best_informed(F(150), F(100), tie_law, False)
    check(winners_tie[0] == 25 and winners_tie[-1] == 50, f"tie winners {winners_tie}")

    # Independent 40/10 at the same desk keeps a unique equal split.
    independent = independent_law(F(2, 5), F(1, 10))
    _, independent_winners = best_informed(F(150), F(100), independent, False)
    check(independent_winners == [F(50)], f"independent winners {independent_winners}")

    # Outside the assumptions.
    outside = []
    for label, law in (("unequal-margins", unbalanced_margin_law()), ("asymmetric-dependence", asymmetric_dependence_law())):
        K, H, y = F(1), F(1), F(0)
        enum = shortfall_enum(K, H, y, law)
        # Use the independent 40/10 coefficients only as the rejected extension.
        formula = shortfall_formula(K, H, y, F(1, 10) * F(2, 5), F(1, 5), F(2, 25), F(3, 10))
        outside.append({
            "law": label,
            "clock_exchange": clock_exchange_symmetric(law),
            "imbalance_symmetry": imbalance_symmetric(law),
            "margin_A": {str(k): show(v) for k, v in path_margin(law, 0).items()},
            "shortfall_enum": show(enum),
            "independent_formula": show(formula),
            "formula_holds": enum == formula,
        })
        check(enum != formula or not clock_exchange_symmetric(law), f"{label} should leave the theorem")

    report = {
        "smoke": SMOKE,
        "claude_script_supplied": False,
        "cases": cases,
        "formula_failures": formula_failures,
        "premium_or_selection_failures": premium_failures,
        "partial_deployment_strictly_better": deployment_failures,
        "largest_discrepancy": "0" if not discrepancies else discrepancies[0],
        "discrepancies": discrepancies[:12],
        "tie": {
            "K": "150",
            "H": "100",
            "shortfall_25": show(tie_shortfalls[F(25)]),
            "shortfall_40": show(tie_shortfalls[F(40)]),
            "shortfall_50": show(tie_shortfalls[F(50)]),
            "optimal_y_min": "25",
            "optimal_y_max": "50",
            "informed_value": show(informed_tie),
            "reviewer_claim_both_40_and_50": True,
            "complete_informed_interval": "[25,50]",
            "curve": [
                {"y": show(F(y)), "shortfall": show(shortfall_enum(F(150), F(100), F(y), tie_law))}
                for y in range(0, 101, 5)
            ],
        },
        "outside_assumptions": outside,
        "records": records,
    }
    path = OUT / ("dependent-smoke.json" if SMOKE else "dependent.json")
    path.write_text(json.dumps(report, indent=2) + "\n")
    check(formula_failures == 0, "shortfall formula mismatch")
    check(premium_failures == 0, "premium or selected allocation mismatch")
    check(deployment_failures == 0, "partial deployment beat full deployment on the checked grid")
    print(f"dependent cases {cases} discrepancies {formula_failures + premium_failures}")
    print("wrote", path)


if __name__ == "__main__":
    main()
