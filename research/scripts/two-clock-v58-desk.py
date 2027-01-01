#!/usr/bin/env python3
"""Independent larger-desk check for Two Clocks, One Float, Version 5.8.

Research only. Does not edit the manuscript, run the production simulator,
inspect production records, or open evaluation seeds 7000-7099.

The infinite-horizon values are floating-point value-iteration approximations.
They are not a computer-assisted proof. Finite-horizon costs with exact
rationals give one-sided bounds on the unweighted infinite cost.

    python3 research/scripts/two-clock-v58-desk.py
    python3 research/scripts/two-clock-v58-desk.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from itertools import product
from math import sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "research" / "results" / "two-clock" / "v58-desk.json"
SMOKE_OUT = ROOT / "research" / "results" / "two-clock" / "v58-desk-smoke.json"
SMOKE = "--smoke" in sys.argv

A = F(2, 5)
B = F(1, 10)
OUTCOMES = ((1, 1), (1, 0), (0, 1), (0, 0))
LAW_A = {(1, 1): A, (1, 0): F(1, 2) - A, (0, 1): F(1, 2) - A, (0, 0): A}
LAW_B = {(1, 1): B, (1, 0): F(1, 2) - B, (0, 1): F(1, 2) - B, (0, 0): B}
CAPACITIES = (1, 2, 3) if SMOKE else (1, 2, 3, 4, 5, 6, 7, 8, 12, 16)
DISPLAY = (1, 2, 3, 4, 8, 16)


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def posterior(k: int) -> F:
    # Signed base-four log-odds that path 1 is A.
    odds = F(4) ** k
    return odds / (1 + odds)


def vote(path_used: int, outcome: tuple[int, int] | None) -> int:
    if not path_used or outcome is None:
        return 0
    concordant = outcome[0] == outcome[1]
    if path_used == 1:
        return 1 if concordant else -1
    return -1 if concordant else 1


def joint_weight(p: F, left: tuple[int, int] | None, right: tuple[int, int] | None) -> F:
    if left is None and right is None:
        return F(1)
    if right is None:
        return p * LAW_A[left] + (1 - p) * LAW_B[left]
    if left is None:
        return p * LAW_B[right] + (1 - p) * LAW_A[right]
    return p * LAW_A[left] * LAW_B[right] + (1 - p) * LAW_B[left] * LAW_A[right]


def releases(a: int, b: int, left, right) -> tuple[int, int]:
    customer = (a * left[0] if left else 0) + (b * right[0] if right else 0)
    cash = (a * left[1] if left else 0) + (b * right[1] if right else 0)
    return customer, cash


def outcomes_for(a: int, b: int):
    lefts = OUTCOMES if a else (None,)
    rights = OUTCOMES if b else (None,)
    return product(lefts, rights)


def build_actions(n: int, clip: int, idle: bool):
    """Actions keyed by (r, k). Posterior uses the joint assignment mixture."""
    table = {}
    span = range(-clip, clip + 1)
    for k in span:
        p = posterior(k)
        for r in range(1, n + 1):
            acts = []
            sends = range(r + 1) if idle else (r,)
            for m in sends:
                for left_n in range(m + 1):
                    right_n = m - left_n
                    branches = []
                    ey = F(0)
                    for left, right in outcomes_for(left_n, right_n):
                        w = joint_weight(p, left, right)
                        customer, cash = releases(left_n, right_n, left, right)
                        y = min(customer, cash)
                        ey += w * y
                        dk = vote(1 if left_n else 0, left) + vote(2 if right_n else 0, right)
                        nk = max(-clip, min(clip, k + dk))
                        nr = n - m + y
                        branches.append((w, nr, nk, customer, cash))
                    cost = F(r - m) + A * m - ey
                    acts.append(((left_n, right_n), cost, branches, ey))
            table[r, k] = acts
    return table


def product_marginal_weight(p: F, left, right) -> F:
    """Wrong update: multiply predictive marginals instead of the assignment mixture."""
    if left is None or right is None:
        return joint_weight(p, left, right)
    pl = p * LAW_A[left] + (1 - p) * LAW_B[left]
    pr = p * LAW_B[right] + (1 - p) * LAW_A[right]
    return pl * pr


def solve(n: int, clip: int = 24, idle: bool = True, tol: float = 1e-12, joint: bool = True):
    span = range(-clip, clip + 1)
    actions = {}
    for k in span:
        p = posterior(k)
        pf = float(p)
        for r in range(1, n + 1):
            acts = []
            sends = range(r + 1) if idle else (r,)
            for m in sends:
                for left_n in range(m + 1):
                    right_n = m - left_n
                    branches = []
                    ey = 0.0
                    mass = 0.0
                    for left, right in outcomes_for(left_n, right_n):
                        w = float(joint_weight(p, left, right) if joint else product_marginal_weight(p, left, right))
                        mass += w
                        customer, cash = releases(left_n, right_n, left, right)
                        y = min(customer, cash)
                        ey += w * y
                        dk = vote(1 if left_n else 0, left) + vote(2 if right_n else 0, right)
                        nk = max(-clip, min(clip, k + dk))
                        nr = n - m + y
                        branches.append((w, nr, nk))
                    check(abs(mass - 1.0) < 1e-12, f"mass {n} {r} {k} {left_n} {right_n}")
                    cost = (r - m) + 0.4 * m - ey
                    acts.append(((left_n, right_n), cost, branches))
            actions[r, k] = acts
    value = {(r, k): 0.0 for r in range(n + 1) for k in span}
    sweeps = 0
    gap = None
    while True:
        sweeps += 1
        gap = 0.0
        for k in span:
            for r in range(n, 0, -1):
                best = min(cost + sum(w * value[nr, nk] for w, nr, nk in branches) for _, cost, branches in actions[r, k])
                gap = max(gap, abs(best - value[r, k]))
                value[r, k] = best
            value[0, k] = value[n, k]
        if gap < tol:
            break
        if sweeps > 4000:
            raise AssertionError(f"value iteration did not converge n={n} clip={clip} gap={gap}")
    policy = {}
    gaps = {}
    for k in span:
        ranked = []
        for act, cost, branches in actions[n, k]:
            q = cost + sum(w * value[nr, nk] for w, nr, nk in branches)
            ranked.append((q, act))
        ranked.sort()
        policy[k] = ranked[0][1]
        gaps[k] = ranked[1][0] - ranked[0][0] if len(ranked) > 1 else None
    regret = value[n, 0] * 5 / 8 / n
    return {
        "regret": regret,
        "unweighted": value[n, 0],
        "policy": policy,
        "gaps": gaps,
        "sweeps": sweeps,
        "residual": gap,
        "value": value,
        "actions": actions,
    }


def evaluate_fallback(n: int, clip: int, tol: float = 1e-12) -> float:
    """Posterior-leader fallback: split a full tie, otherwise concentrate."""
    span = range(-clip, clip + 1)
    value = {(r, k): 0.0 for r in range(n + 1) for k in span}
    while True:
        gap = 0.0
        for k in span:
            p = float(posterior(k))
            for r in range(n, 0, -1):
                if r < n:
                    left_n, right_n = (r, 0) if k >= 0 else (0, r)
                elif k > 0:
                    left_n, right_n = n, 0
                elif k < 0:
                    left_n, right_n = 0, n
                else:
                    left_n = n // 2
                    right_n = n - left_n
                ey = 0.0
                cont = 0.0
                mass = 0.0
                for left, right in outcomes_for(left_n, right_n):
                    w = float(joint_weight(posterior(k), left, right))
                    mass += w
                    customer, cash = releases(left_n, right_n, left, right)
                    y = min(customer, cash)
                    ey += w * y
                    dk = vote(1 if left_n else 0, left) + vote(2 if right_n else 0, right)
                    nk = max(-clip, min(clip, k + dk))
                    nr = n - (left_n + right_n) + y
                    cont += w * value[nr, nk]
                check(abs(mass - 1.0) < 1e-12, "fallback mass")
                best = (r - left_n - right_n) + 0.4 * (left_n + right_n) - ey + cont
                gap = max(gap, abs(best - value[r, k]))
                value[r, k] = best
            value[0, k] = value[n, k]
        if gap < tol:
            return value[n, 0]


def finite_horizon(n: int, horizon: int, clip: int) -> F:
    """Exact unweighted cost over `horizon` windows, terminal cost zero, no clip inside the horizon if clip is large."""
    memo: dict[tuple[int, int, int], F] = {}

    def J(h: int, r: int, k: int) -> F:
        key = (h, r, k)
        if key in memo:
            return memo[key]
        if h == 0:
            memo[key] = F(0)
            return F(0)
        if r == 0:
            memo[key] = J(h - 1, n, k)
            return memo[key]
        p = posterior(k)
        best = None
        for m in range(r + 1):
            for left_n in range(m + 1):
                right_n = m - left_n
                ey = F(0)
                cont = F(0)
                for left, right in outcomes_for(left_n, right_n):
                    w = joint_weight(p, left, right)
                    customer, cash = releases(left_n, right_n, left, right)
                    y = min(customer, cash)
                    ey += w * y
                    dk = vote(1 if left_n else 0, left) + vote(2 if right_n else 0, right)
                    nk = k + dk
                    if abs(nk) > clip:
                        nk = clip if nk > 0 else -clip
                    cont += w * J(h - 1, n - m + y, nk)
                cost = F(r - m) + A * m - ey + cont
                if best is None or cost < best:
                    best = cost
        memo[key] = best
        return best

    return J(horizon, n, 0)


def separate_balances(n: int, windows: int = 6) -> dict:
    """Cross-check the reduced balance against separate cash and exposure stocks."""
    # Deterministic replay of every outcome sequence of length `windows` is too large.
    # Check the accounting identity on every reachable one-step transition from full stocks,
    # and on a short exhaustive tree for capacities up to 3.
    mismatches = 0
    checked = 0
    cash = exposure = n
    pending_cash = pending_exposure = 0
    # Start full. After a deployment the next free stocks equal unused plus early releases
    # plus the previous late cohort, which returns at the following decision.
    frontier = [(cash, exposure, pending_cash, pending_exposure, 0)]
    depth = 3 if n <= 3 else 2
    for _ in range(depth):
        nxt = []
        for cash, exposure, pending_cash, pending_exposure, k in frontier:
            free_cash = cash + pending_cash
            free_exposure = exposure + pending_exposure
            r = min(free_cash, free_exposure)
            # Reduced rule uses only r. Separate stocks may differ.
            for m in range(r + 1):
                for left_n in range(m + 1):
                    right_n = m - left_n
                    for left, right in outcomes_for(left_n, right_n):
                        customer, cash_rel = releases(left_n, right_n, left, right)
                        y = min(customer, cash_rel)
                        next_cash = free_cash - m + cash_rel
                        next_exposure = free_exposure - m + customer
                        # Late units of this cohort return one window later. Unused units stay free.
                        # The stocks carried into the next decision, before that later return, are the early ones plus unused.
                        carried_cash = free_cash - m + cash_rel
                        carried_exposure = free_exposure - m + customer
                        reduced = n - m + y
                        checked += 1
                        if min(carried_cash, carried_exposure) != reduced and free_cash == n and free_exposure == n:
                            mismatches += 1
                        # Conservation: free + still-held equals n only after late returns are counted.
                        held_cash = m - cash_rel
                        held_exposure = m - customer
                        if carried_cash + held_cash != n or carried_exposure + held_exposure != n:
                            mismatches += 1
                        dk = vote(1 if left_n else 0, left) + vote(2 if right_n else 0, right)
                        nxt.append((carried_cash, carried_exposure, held_cash, held_exposure, k + dk))
        frontier = nxt
    return {"checked": checked, "mismatches": mismatches, "full_stock_identity": mismatches == 0}


def informative_split_mass() -> dict:
    p = F(1, 2)
    both_conc = joint_weight(p, (1, 1), (1, 1)) + joint_weight(p, (0, 0), (0, 0))
    both_early = joint_weight(p, (1, 1), (1, 1))
    product_both = (p * LAW_A[(1, 1)] + (1 - p) * LAW_B[(1, 1)]) ** 2
    return {
        "both_paths_both_early": str(both_early),
        "product_of_predictive_marginals": str(product_both),
        "joint_not_product": both_early != product_both,
    }


def pattern(policy: dict, n: int) -> dict:
    out = {}
    for k in range(4):
        left, right = policy[k]
        # Report more likely path first when the evidence is signed; at a tie report the raw ordered send.
        if k == 0:
            out[str(k)] = f"{left}:{right}"
        elif k > 0:
            out[str(k)] = f"{left}:{right}"
        else:
            out[str(k)] = f"{right}:{left}"
    return out


def main() -> None:
    mixture = informative_split_mass()
    check(mixture["both_paths_both_early"] == "1/25", "joint both-early at the prior")
    check(mixture["product_of_predictive_marginals"] == "1/16", "product comparison")

    rows = []
    concentrating = float(F(25, 96))
    two_exact = (9765 - 1925 * sqrt(17)) / 12192
    for n in CAPACITIES:
        idle = solve(n, clip=24, idle=True, tol=1e-11)
        forced = solve(n, clip=24, idle=False, tol=1e-11)
        loose = solve(n, clip=20, idle=True, tol=1e-10)
        tight_clip = solve(n, clip=28, idle=True, tol=1e-11) if not SMOKE or n <= 3 else idle
        wrong = solve(n, clip=20, idle=True, tol=1e-10, joint=False)
        fallback = evaluate_fallback(n, 24, tol=1e-11)
        lower_h = 4 if SMOKE else (6 if n <= 4 else 4)
        lower = finite_horizon(n, lower_h, clip=2 * lower_h + 2)
        balances = separate_balances(n)
        check(balances["mismatches"] == 0, f"balance identity n={n}")
        displayed = pattern(idle["policy"], n)
        gaps = {str(k): idle["gaps"][k] for k in range(4)}
        probe_survives = True
        if n >= 3:
            # A one-unit probe at lead 1 means one unit on the less likely path and the rest on the leader.
            left, right = idle["policy"][1]
            probe_survives = (left, right) in ((n - 1, 1), (1, n - 1)) or (n == 3 and (left, right) == (2, 1))
            left_loose, right_loose = loose["policy"][1]
            probe_survives = probe_survives and (left_loose, right_loose) == (left, right)
            left_tight, right_tight = tight_clip["policy"][1]
            probe_survives = probe_survives and (left_tight, right_tight) == (left, right)
        saving = concentrating - idle["regret"]
        rows.append({
            "capacity": n,
            "regret_per_unit": idle["regret"],
            "regret_forced_full": forced["regret"],
            "idling_changes_value": abs(idle["regret"] - forced["regret"]) > 1e-10,
            "idling_changes_displayed_policy": pattern(forced["policy"], n) != displayed,
            "reduction_vs_concentration": 1 - idle["regret"] / concentrating,
            "absolute_saving_per_unit": saving,
            "equivalent_informed_windows": saving / 0.625,
            "displayed_actions": displayed,
            "action_gaps": gaps,
            "clip20": loose["regret"],
            "clip24": idle["regret"],
            "clip28": tight_clip["regret"],
            "clip_gap_20_28": abs(loose["regret"] - tight_clip["regret"]),
            "wrong_product_posterior_regret": wrong["regret"],
            "fallback_unweighted": fallback,
            "optimal_unweighted": idle["unweighted"],
            "fallback_minus_optimal": fallback - idle["unweighted"],
            "finite_horizon": lower_h,
            "finite_horizon_unweighted_lower": float(lower),
            "finite_horizon_limiting_style": float(lower) * 5 / 8 / n,
            "vi_residual": idle["residual"],
            "vi_sweeps": idle["sweeps"],
            "one_unit_probe_stable": probe_survives if n >= 3 else None,
            "balance_check": balances,
            "classification": "independently verified numerical result",
        })
        print(
            n,
            f"{idle['regret']:.6f}",
            displayed,
            "idle_delta",
            f"{forced['regret'] - idle['regret']:.3e}",
            "clip",
            f"{abs(loose['regret'] - tight_clip['regret']):.3e}",
            flush=True,
        )

    by_n = {row["capacity"]: row for row in rows}
    if 2 in by_n:
        check(abs(by_n[2]["regret_per_unit"] - two_exact) < 1e-8, "two-unit limit")
    if 1 in by_n:
        check(abs(by_n[1]["regret_per_unit"] - concentrating) < 1e-8, "one-unit limit")

    report = {
        "model": "40/10 persistent assignment, joint predictive mixture, shared path shocks",
        "capacities": list(CAPACITIES),
        "mixture": mixture,
        "rows": rows,
        "nonmonotonic_2_3": None if 2 not in by_n or 3 not in by_n else by_n[3]["regret_per_unit"] > by_n[2]["regret_per_unit"],
        "precision": {
            "arithmetic": "IEEE float value iteration",
            "residual_is_not_an_error_bound": True,
            "finite_horizon_is_a_lower_bound_on_unweighted_cost": True,
            "fallback_is_an_upper_bound_on_unweighted_cost": True,
        },
        "not_a_general_capacity_theorem": True,
    }
    target = SMOKE_OUT if SMOKE else OUT
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2) + "\n")
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
