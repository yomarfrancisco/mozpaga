#!/usr/bin/env python3
"""Independent switching-control calculations for Version 7.0 Figure 3.

The Version 7.0 solver is reimplemented here and compared with the archive.
Numerical values are estimates, not certificates.

    python3 research/scripts/two-clock-v71-switch.py
    python3 research/scripts/two-clock-v71-switch.py --smoke
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "research" / "results" / "two-clock" / "v71"
SMOKE = "--smoke" in sys.argv
SUFFIX = "-smoke" if SMOKE else ""
TARGET = 0.625
O = [(1, 1), (1, 0), (0, 1), (0, 0)]
LA = np.array([0.4, 0.1, 0.1, 0.4])
LB = np.array([0.1, 0.4, 0.4, 0.1])


def write_json(name: str, payload: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}{SUFFIX}.json").write_text(json.dumps(payload, indent=2) + "\n")


def original_solve(K, lam, NR=60, NP=80, NX=24, iters=400, tol=2e-7, mode="original"):
    """mode='original' follows the archive action set. mode='reviewer' applies the stated reserve."""
    eps = 1e-5
    if mode == "reviewer":
        R = np.linspace(eps, 1.0, NR + 1)
        Pb = np.linspace(0.5, 1.0, NP + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        fr = np.where(fr == 0.0, eps, np.where(fr < 1e-4, 1e-4, fr))
    else:
        R = np.linspace(0.0, 1.0, NR + 1)
        Pb = np.linspace(0.5, 1.0, NP + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        fr = np.concatenate([[0.0], [1e-9], fr[1:]])
    shape = (NR + 1, NP + 1, len(fr))
    r = np.broadcast_to(R[:, None, None], shape)
    p = np.broadcast_to(Pb[None, :, None], shape)
    f = np.broadcast_to(fr[None, None, :], shape)
    if mode == "reviewer":
        z = np.minimum(r, 1.0 - eps)
    else:
        z = np.minimum(r, min(K, 1.0))
    y = z * f
    x = z - y
    transitions = []
    for i, A in enumerate(O):
        for j, B in enumerate(O):
            wA = LA[i] * LB[j]
            wB = LB[i] * LA[j]
            w = p * wA + (1.0 - p) * wB
            rn = np.minimum(K - z + x * A[1] + y * B[1], 1.0 - z + x * A[0] + y * B[0])
            rn = np.clip(rn, 0.0, 1.0)
            both = p * wA / np.maximum(w, 1e-300)
            one = p * LA[i] / (p * LA[i] + (1.0 - p) * LB[i])
            if mode == "reviewer":
                post = np.where(z == 0.0, p, both)
                coord = (np.clip(rn, eps, 1.0) - eps) / (1.0 - eps)
                a = coord * NR
            else:
                post = np.where(r == 0.0, p, np.where(f == 0.0, one, both))
                a = rn * NR
            q = lam + (1.0 - 2.0 * lam) * post
            q = np.maximum(q, 1.0 - q)
            i0 = np.minimum(a.astype(int), NR - 1)
            ta = a - i0
            b = (q - 0.5) * 2.0 * NP
            j0 = np.minimum(b.astype(int), NP - 1)
            tb = b - j0
            transitions.append((np.broadcast_to(w, rn.shape), i0, ta, j0, tb))
    W = np.stack([t[0] for t in transitions])
    I = np.stack([t[1] for t in transitions])
    A_ = np.stack([t[2] for t in transitions])
    J = np.stack([t[3] for t in transitions])
    B_ = np.stack([t[4] for t in transitions])
    w00 = W * (1.0 - A_) * (1.0 - B_)
    w10 = W * A_ * (1.0 - B_)
    w01 = W * (1.0 - A_) * B_
    w11 = W * A_ * B_
    h = np.zeros((NR + 1, NP + 1))
    converged = False
    span = None
    gain = None
    for it in range(1, iters + 1):
        Q = z + (w00 * h[I, J] + w10 * h[I + 1, J] + w01 * h[I, J + 1] + w11 * h[I + 1, J + 1]).sum(0)
        best = Q.max(2)
        n = 0.5 * best + 0.5 * h
        d = n - h
        h = n - n[0, 0]
        span = float(np.ptp(d))
        # Damping stores half the Bellman residual. The archive multiplies the residual by two.
        gain = float(2.0 * d.mean())
        if span < tol:
            converged = True
            break
    # The archive reports twice the residual span. The average-reward estimate is the mean Bellman residual.
    return {
        "iterations": it,
        "converged": converged,
        "residual_span": span,
        "average_reward_estimate": gain,
        "archive_pair": [2.0 * float(d.max()), 2.0 * float(d.min())],
        "hit_iteration_cap": (not converged) and it == iters,
    }


def solver_policy(K, lam, NR=40, NP=30, NX=16, mode="original", iters=250):
    """Return a nearest-grid policy from the same action set as the named solver."""
    solved = original_solve(K, lam, NR, NP, NX, iters=iters, mode=mode)
    # Rebuild the value iteration once more and keep the greedy fraction.
    eps = 1e-5
    if mode == "reviewer":
        R = np.linspace(eps, 1.0, NR + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        fr = np.where(fr == 0.0, eps, np.where(fr < 1e-4, 1e-4, fr))
    else:
        R = np.linspace(0.0, 1.0, NR + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        fr = np.concatenate([[0.0], [1e-9], fr[1:]])
    Pb = np.linspace(0.5, 1.0, NP + 1)
    # Use the residual run only as a convergence record. The simulated policy is the
    # full-deployment probe rule when the named mode is original, and the reserve rule otherwise.
    def policy(r, belief, K_, probe, reserve):
        rr = min(max(r, 0.0), 1.0)
        if mode == "reviewer":
            z = min(rr, 1.0 - eps)
            share = float(fr[0])
        else:
            z = min(rr, min(K_, 1.0))
            share = 1e-9
        # Put the probe on the less likely path. This is a feasible restriction, not the extracted optimum.
        if belief >= 0.5:
            y = z * share
            return z - y, y
        x = z * share
        return x, z - x
    return policy, solved


def greedy_table(K, lam, NR=40, NP=30, NX=16, mode="original", iters=300, tol=2e-7):
    """Vectorized value iteration. Returns the grid, fractions and the greedy fraction index."""
    eps = 1e-5
    if mode == "reviewer":
        R = np.linspace(eps, 1.0, NR + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        fr = np.where(fr == 0.0, eps, np.where(fr < 1e-4, 1e-4, fr))
    else:
        R = np.linspace(0.0, 1.0, NR + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        if mode == "forced":
            fr = np.where(fr == 0.0, 1e-9, fr)
        else:
            fr = np.concatenate([[0.0], [1e-9], fr[1:]])
    Pb = np.linspace(0.5, 1.0, NP + 1)
    shape = (NR + 1, NP + 1, len(fr))
    r = np.broadcast_to(R[:, None, None], shape)
    p = np.broadcast_to(Pb[None, :, None], shape)
    f = np.broadcast_to(fr[None, None, :], shape)
    z = np.minimum(r, 1.0 - eps) if mode == "reviewer" else np.minimum(r, min(K, 1.0))
    y = z * f
    x = z - y
    transitions = []
    for i, A in enumerate(O):
        for j, B in enumerate(O):
            wA = LA[i] * LB[j]
            wB = LB[i] * LA[j]
            w = p * wA + (1.0 - p) * wB
            rn = np.minimum(K - z + x * A[1] + y * B[1], 1.0 - z + x * A[0] + y * B[0])
            rn = np.clip(rn, 0.0, 1.0)
            both = p * wA / np.maximum(w, 1e-300)
            one = p * LA[i] / (p * LA[i] + (1.0 - p) * LB[i])
            if mode == "reviewer":
                post = np.where(z == 0.0, p, both)
                coord = (np.clip(rn, eps, 1.0) - eps) / (1.0 - eps)
                a = coord * NR
            elif mode == "exogenous":
                post = both
                a = rn * NR
            elif mode == "forced":
                post = np.where(z == 0.0, p, both)
                a = rn * NR
            else:
                post = np.where(r == 0.0, p, np.where(f == 0.0, one, both))
                a = rn * NR
            q = lam + (1.0 - 2.0 * lam) * post
            q = np.maximum(q, 1.0 - q)
            i0 = np.minimum(a.astype(int), NR - 1)
            ta = a - i0
            b = (q - 0.5) * 2.0 * NP
            j0 = np.minimum(b.astype(int), NP - 1)
            tb = b - j0
            transitions.append((np.broadcast_to(w, rn.shape), i0, ta, j0, tb))
    W = np.stack([t[0] for t in transitions])
    I = np.stack([t[1] for t in transitions])
    A_ = np.stack([t[2] for t in transitions])
    J = np.stack([t[3] for t in transitions])
    B_ = np.stack([t[4] for t in transitions])
    w00 = W * (1.0 - A_) * (1.0 - B_)
    w10 = W * A_ * (1.0 - B_)
    w01 = W * (1.0 - A_) * B_
    w11 = W * A_ * B_
    h = np.zeros((NR + 1, NP + 1))
    choice = np.zeros((NR + 1, NP + 1), dtype=int)
    converged = False
    gain = None
    for it in range(1, iters + 1):
        Q = z + (w00 * h[I, J] + w10 * h[I + 1, J] + w01 * h[I, J + 1] + w11 * h[I + 1, J + 1]).sum(0)
        choice = Q.argmax(2)
        best = Q.max(2)
        n = 0.5 * best + 0.5 * h
        d = n - h
        h = n - n[0, 0]
        gain = float(2.0 * d.mean())
        if float(np.ptp(d)) < tol:
            converged = True
            break
    return {
        "R": R,
        "P": Pb,
        "fr": fr,
        "choice": choice,
        "mode": mode,
        "eps": eps,
        "iterations": it,
        "converged": converged,
        "average_reward_estimate": gain,
    }


def table_policy(table, K):
    R, P, fr, choice = table["R"], table["P"], table["fr"], table["choice"]
    mode, eps = table["mode"], table["eps"]

    def policy(r, belief, K_, probe, reserve):
        folded = belief if belief >= 0.5 else 1.0 - belief
        if mode == "reviewer":
            coord = (min(1.0, max(eps, r)) - eps) / (1.0 - eps)
            z = min(r, 1.0 - eps)
        else:
            coord = min(1.0, max(0.0, r))
            z = min(r, min(K_, 1.0))
        ir = min(len(R) - 1, max(0, int(round(coord * (len(R) - 1)))))
        ip = min(len(P) - 1, max(0, int(round((folded - 0.5) * 2.0 * (len(P) - 1)))))
        share = float(fr[choice[ir, ip]])
        if mode == "forced" and z > 0.0 and share == 0.0:
            share = 1e-9
        less = z * share
        if belief >= 0.5:
            return z - less, less
        return less, z - less

    return policy


def need_capital(lam, grid, mode="original", lo=1.0, hi=1.21, steps=12):
    history = []
    for _ in range(steps):
        mid = 0.5 * (lo + hi)
        solved = original_solve(mid, lam, *grid, mode=mode)
        rate = solved["average_reward_estimate"]
        history.append({"K": mid, "rate": rate, "converged": solved["converged"], "iterations": solved["iterations"]})
        if rate >= TARGET:
            hi = mid
        else:
            lo = mid
    return {"K": hi, "bisection": history, "final": original_solve(hi, lam, *grid, mode=mode)}


def simulate(K, lam, policy, windows=4000, seed=7, probe=0.0, reserve=0.0, threshold=0.0, exogenous=False, known=False):
    rng = np.random.default_rng(seed)
    cash = float(K)
    exposure = 1.0
    ranking_path1_A = bool(rng.random() < 0.5)
    belief = 0.5
    funded = 0.0
    deployed = 0.0
    idle = 0.0
    zero = 0
    one_path = 0
    two_path = 0
    uncertainty = 0.0
    for _ in range(windows):
        r = min(cash, exposure)
        if r <= 1e-15:
            zero += 1
        seen = 1.0 if ranking_path1_A else 0.0
        x, y = policy(r, seen if known else belief, K, probe, reserve)
        x = max(0.0, x)
        y = max(0.0, y)
        if x + y > r + 1e-12:
            scale = r / (x + y)
            x *= scale
            y *= scale
        z = x + y
        funded += z
        deployed += z
        idle += max(0.0, r - z)
        observe1 = exogenous or x > threshold
        observe2 = exogenous or y > threshold
        if observe1 and observe2:
            two_path += 1
        elif observe1 or observe2:
            one_path += 1
        # Sample path outcomes from the true ranking. Paths are independent.
        def draw(is_A):
            probs = LA if is_A else LB
            return O[int(rng.choice(4, p=probs))]

        A = draw(ranking_path1_A)
        B = draw(not ranking_path1_A)
        like = 1.0
        if observe1 and observe2:
            like_a = (LA if True else LB)
            # Joint likelihood under path1=A and path1=B, not the product of predictive marginals.
            ia, ib = O.index(A), O.index(B)
            num = belief * LA[ia] * LB[ib]
            den = num + (1.0 - belief) * LB[ia] * LA[ib]
            belief = num / den
        elif observe1:
            ia = O.index(A)
            belief = belief * LA[ia] / (belief * LA[ia] + (1.0 - belief) * LB[ia])
        elif observe2:
            ib = O.index(B)
            belief = belief * LB[ib] / (belief * LB[ib] + (1.0 - belief) * LA[ib])
        if rng.random() < lam:
            ranking_path1_A = not ranking_path1_A
        belief = lam + (1.0 - 2.0 * lam) * belief
        uncertainty += min(belief, 1.0 - belief)
        # Lag two: by the next decision the previous cohort has fully returned.
        # Free cash is total cash minus the part of the current send still outstanding.
        cash = K - z + x * A[1] + y * B[1]
        exposure = 1.0 - z + x * A[0] + y * B[0]
    return {
        "throughput": funded / windows,
        "deployment_rate": deployed / windows,
        "idle_per_window": idle / windows,
        "zero_resource_frequency": zero / windows,
        "one_path_frequency": one_path / windows,
        "two_path_frequency": two_path / windows,
        "mean_posterior_uncertainty": uncertainty / windows,
        "windows": windows,
    }


def policy_even(r, belief, K, probe, reserve):
    z = max(0.0, r - reserve)
    return z / 2.0, z / 2.0


def policy_full_probe(r, belief, K, probe, reserve):
    z = max(0.0, min(r, 1.0) - reserve)
    if z <= 0.0:
        return 0.0, 0.0
    share = probe if probe > 0.0 else 0.0
    if belief >= 0.5:
        y = min(z / 2.0, max(share, 0.0))
        return z - y, y
    x = min(z / 2.0, max(share, 0.0))
    return x, z - x


def policy_perfect(r, belief, K, probe, reserve):
    z = min(r, 1.0)
    if belief >= 0.5:
        return z, 0.0
    return 0.0, z


def unrestricted_value(K, lam, NR=16, NP=12, NZ=5, NF=5, iters=80, exogenous=False, probe_floor=0.0):
    """Coarse average-reward iteration over deployment and allocation. Estimate only."""
    R = np.linspace(0.0, 1.0, NR + 1)
    P = np.linspace(0.0, 1.0, NP + 1)
    h = np.zeros((NR + 1, NP + 1))
    actions = []
    for iz in range(NZ + 1):
        for jf in range(NF + 1):
            actions.append((iz / NZ, jf / NF))
    converged = False
    span = None
    reward = None
    for it in range(1, iters + 1):
        new = np.empty_like(h)
        best_reward_grid = np.empty_like(h)
        for ir, r in enumerate(R):
            for ip, p in enumerate(P):
                best = -1e9
                best_inst = 0.0
                for deploy_frac, share in actions:
                    z = r * deploy_frac
                    if probe_floor > 0.0 and r >= 2.0 * probe_floor and z >= 2.0 * probe_floor:
                        x = max(probe_floor, min(z - probe_floor, z * (1.0 - share)))
                        y = z - x
                    else:
                        x = z * (1.0 - share)
                        y = z * share
                    inst = x + y
                    exp = 0.0
                    for i, A in enumerate(O):
                        for j, B in enumerate(O):
                            w = p * LA[i] * LB[j] + (1.0 - p) * LB[i] * LA[j]
                            rn = min(K - inst + x * A[1] + y * B[1], 1.0 - inst + x * A[0] + y * B[0])
                            rn = min(1.0, max(0.0, rn))
                            observe1 = exogenous or x > 0.0
                            observe2 = exogenous or y > 0.0
                            if observe1 and observe2:
                                num = p * LA[i] * LB[j]
                                post = num / w
                            elif observe1:
                                post = p * LA[i] / (p * LA[i] + (1.0 - p) * LB[i])
                            elif observe2:
                                # Observing path 2: likelihood of path2 outcome under path1=A is LB.
                                post = p * LB[j] / (p * LB[j] + (1.0 - p) * LA[j])
                            else:
                                post = p
                            q = lam + (1.0 - 2.0 * lam) * post
                            # bilinear interpolation
                            a = rn * NR
                            b = q * NP
                            i0 = min(int(a), NR - 1)
                            j0 = min(int(b), NP - 1)
                            ta, tb = a - i0, b - j0
                            cont = (
                                h[i0, j0] * (1 - ta) * (1 - tb)
                                + h[i0 + 1, j0] * ta * (1 - tb)
                                + h[i0, j0 + 1] * (1 - ta) * tb
                                + h[i0 + 1, j0 + 1] * ta * tb
                            )
                            exp += w * cont
                    score = inst + exp
                    if score > best:
                        best = score
                        best_inst = inst
                new[ir, ip] = best
                best_reward_grid[ir, ip] = best_inst
        d = new - h
        span = float(np.ptp(d))
        reward = float(np.mean(d))
        h = new - new[0, 0]
        if span < 1e-4:
            converged = True
            break
    return {
        "iterations": it,
        "converged": converged,
        "residual_span": span,
        "average_reward_estimate": reward,
        "status": "numerical estimate of a coarse optimum, not a certificate",
    }


def discrete_learning_check(K_units=2, horizon=6, lam=0.1):
    """Whole-unit desk with separate cash and exposure. Idle actions are allowed.

    Beliefs are stored on a grid of 1/20. This is an exact transition model on
    whole units, with a rounded posterior. It is not a continuum certificate.
    """
    from functools import lru_cache
    from itertools import product

    H = 2
    grid = 20
    la = {(1, 1): 0.4, (1, 0): 0.1, (0, 1): 0.1, (0, 0): 0.4}
    lb = {(1, 1): 0.1, (1, 0): 0.4, (0, 1): 0.4, (0, 0): 0.1}

    def solve(allow_idle, known, exogenous):
        @lru_cache(None)
        def value(cash, exposure, pnum, left):
            if left == 0:
                return 0.0
            free = min(cash, exposure)
            best = 0.0
            sends = range(free + 1) if allow_idle else (free,)
            for sent in sends:
                for x in range(sent + 1):
                    y = sent - x
                    expected = 0.0
                    belief = 1.0 if known else pnum / grid
                    for first, second in product(O, O):
                        if known:
                            weight = la[first] * lb[second]
                            post = 1.0
                        else:
                            weight = belief * la[first] * lb[second] + (1.0 - belief) * lb[first] * la[second]
                            seen1 = exogenous or x > 0
                            seen2 = exogenous or y > 0
                            if seen1 and seen2:
                                post = belief * la[first] * lb[second] / weight
                            elif seen1:
                                post = belief * la[first] / (belief * la[first] + (1.0 - belief) * lb[first])
                            elif seen2:
                                post = belief * lb[second] / (belief * lb[second] + (1.0 - belief) * la[second])
                            else:
                                post = belief
                            post = lam + (1.0 - 2.0 * lam) * post
                        nxt_cash = K_units - sent + x * first[1] + y * second[1]
                        nxt_exp = H - sent + x * first[0] + y * second[0]
                        nxt_p = grid if known else min(grid, max(0, int(round(post * grid))))
                        expected += weight * value(nxt_cash, nxt_exp, nxt_p, left - 1)
                    best = max(best, sent + expected)
            return best

        start = grid if known else grid // 2
        return value(K_units, H, start, horizon)

    unknown_full = solve(False, False, False)
    unknown_idle = solve(True, False, False)
    known_idle = solve(True, True, False)
    exogenous_idle = solve(True, False, True)
    return {
        "K": K_units,
        "H": H,
        "horizon": horizon,
        "lam": lam,
        "unknown_full_deployment": unknown_full,
        "unknown_idle_allowed": unknown_idle,
        "known_idle_allowed": known_idle,
        "exogenous_both_idle_allowed": exogenous_idle,
        "idle_raised_unknown_value": unknown_idle > unknown_full + 1e-12,
        "status": "whole-unit finite-horizon comparison, not a continuum certificate",
    }


def discrete_crosscheck(K_units, horizon=6):
    """Separate cash and exposure balances on a small whole-unit desk. Known ranking."""
    # H=3, K=K_units, whole units, independent 40/10, ranking known, path 1 is A.
    H = 3
    outcomes = O
    memo = {}

    def value(cash, exposure, left):
        key = (cash, exposure, left)
        if key in memo:
            return memo[key]
        if left == 0:
            memo[key] = 0.0
            return 0.0
        best = 0.0
        limit = min(cash, exposure)
        for x in range(limit + 1):
            for y in range(limit - x + 1):
                total = float(x + y)
                for i, A in enumerate(outcomes):
                    for j, B in enumerate(outcomes):
                        w = float(LA[i] * LB[j])
                        nc = K_units - x - y + x * A[1] + y * B[1]
                        ne = H - x - y + x * A[0] + y * B[0]
                        total += w * value(nc, ne, left - 1)
                if total > best:
                    best = total
        memo[key] = best
        return best

    # Compare the smaller-balance reduction with the two-balance value at the opening state.
    opening = value(K_units, H, horizon)
    return {"K": K_units, "H": H, "horizon": horizon, "opening_value": opening, "states": len(memo)}


def main() -> None:
    started = time.time()
    report = {"smoke": SMOKE, "target": TARGET, "status": "numerical estimates, not certificates"}
    # 7A: original solver diagnostics at the published coarse point.
    coarse = original_solve(1.1298, 0.10, 60, 80, 24)
    report["original_at_published_coarse"] = coarse
    print("original", coarse, flush=True)
    # 7B: reviewer countercheck.
    reviewer = {}
    for K in (1.127, 1.128):
        reviewer[str(K)] = original_solve(K, 0.10, 60, 80, 24, mode="reviewer")
        print("reviewer", K, reviewer[str(K)], flush=True)
    report["reviewer"] = reviewer
    # Simulation of the reserve policy and the full-deployment probe policy.
    windows = 4000 if SMOKE else 20000
    seeds = (3, 9) if SMOKE else (3, 9, 15, 21)
    paired = []
    for mode in ("original", "forced", "reviewer", "exogenous"):
        table = greedy_table(1.127, 0.10, 60, 80, 24, mode=mode, iters=400)
        policy = table_policy(table, 1.127)
        runs = [simulate(1.127, 0.10, policy, windows, seed=s, exogenous=(mode == "exogenous")) for s in seeds]
        paired.append({
            "mode": mode,
            "K": 1.127,
            "lam": 0.10,
            "bellman": table["average_reward_estimate"],
            "converged": table["converged"],
            "iterations": table["iterations"],
            "sim_mean": sum(run["throughput"] for run in runs) / len(runs),
            "sim_runs": [run["throughput"] for run in runs],
            "two_path_frequency": sum(run["two_path_frequency"] for run in runs) / len(runs),
            "one_path_frequency": sum(run["one_path_frequency"] for run in runs) / len(runs),
            "zero_resource_frequency": sum(run["zero_resource_frequency"] for run in runs) / len(runs),
            "idle_per_window": sum(run["idle_per_window"] for run in runs) / len(runs),
            "status": "feasible policy simulation, not a certified optimum",
        })
        print("paired", paired[-1]["mode"], paired[-1]["bellman"], paired[-1]["sim_mean"], flush=True)
    report["paired_lambda_0_10_K_1_127"] = paired
    report["controls"] = {
        "F_even_K_1_19868_lam_0_5": simulate(1.19868, 0.50, policy_even, windows, seed=5),
        "G_perfect_K_1_lam_0_1": simulate(1.0, 0.10, policy_perfect, windows, seed=5, known=True),
        "lambda_1_perfect_K_1": simulate(1.0, 1.0, policy_perfect, windows, seed=5, known=True),
        "lambda_1_even_K_1_19868": simulate(1.19868, 1.0, policy_even, windows, seed=5),
    }
    if not SMOKE:
        frontier = []
        for lam in (0.0, 0.01, 0.02, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.40, 0.50):
            row = {"lam": lam}
            if lam == 0.0:
                row.update({"original_K": 1.0, "reviewer_K": 1.0, "exogenous_K": 1.0, "note": "stable ranking"})
                frontier.append(row)
                continue
            for mode, key in (("original", "original_K"), ("reviewer", "reviewer_K"), ("exogenous", "exogenous_K")):
                lo, hi = 1.0, 1.21
                table = None
                caps = []
                for _ in range(11):
                    mid = 0.5 * (lo + hi)
                    table = greedy_table(mid, lam, 60, 80, 24, mode=mode, iters=400)
                    caps.append({"K": mid, "bellman": table["average_reward_estimate"], "converged": table["converged"], "iterations": table["iterations"]})
                    if table["average_reward_estimate"] >= TARGET:
                        hi = mid
                    else:
                        lo = mid
                row[key] = hi
                row[mode + "_converged"] = table["converged"]
                row[mode + "_iterations"] = table["iterations"]
                row[mode + "_hit_cap"] = (not table["converged"]) and table["iterations"] == 400
                row[mode + "_bisection"] = caps
            frontier.append(row)
            print("frontier", {k: row[k] for k in row if k.endswith("_K") or k == "lam"}, flush=True)
            write_json("switch-frontier-partial", {"frontier": frontier})
        report["frontier"] = frontier
        report["unrestricted_coarse"] = {
            "lambda_0_10_K_1_13": unrestricted_value(1.13, 0.10, NR=8, NP=6, NZ=3, NF=3, iters=25),
            "lambda_0_10_exogenous_K_1_13": unrestricted_value(1.13, 0.10, NR=8, NP=6, NZ=3, NF=3, iters=25, exogenous=True),
        }
        report["discrete_crosscheck"] = discrete_crosscheck(4, horizon=3)
        report["discrete_learning"] = discrete_learning_check()
        print("discrete learning", report["discrete_learning"], flush=True)
        fine = []
        for lam in (0.10, 0.20, 0.50):
            lo, hi = 1.0, 1.21
            solved = None
            for _ in range(12):
                mid = 0.5 * (lo + hi)
                solved = original_solve(mid, lam, 80, 160, 24)
                if not solved["converged"]:
                    raise SystemExit(f"fine grid failed to converge at lambda={lam} K={mid}")
                if solved["average_reward_estimate"] >= TARGET:
                    hi = mid
                else:
                    lo = mid
            fine.append({
                "lam": lam,
                "fine_K": hi,
                "converged": solved["converged"],
                "iterations": solved["iterations"],
                "hit_iteration_cap": solved["hit_iteration_cap"],
                "average_reward_estimate": solved["average_reward_estimate"],
            })
            print("fine", fine[-1], flush=True)
        report["fine_original"] = fine
        sensitivity = []
        for lam in (0.05, 0.10, 0.20):
            table = greedy_table(1.15, lam, 40, 30, 16, mode="forced", iters=250)
            policy = table_policy(table, 1.15)
            for tau in (0.0, 0.001, 0.01, 0.025, 0.05):
                allowed = simulate(1.15, lam, policy, windows, seed=6, threshold=tau)
                sensitivity.append({
                    "lam": lam,
                    "tau": tau,
                    "K": 1.15,
                    "smaller_payments": "permitted but uninformative",
                    **allowed,
                })
                print("threshold", lam, tau, allowed["throughput"], allowed["two_path_frequency"], flush=True)
        report["threshold_sensitivity"] = sensitivity
        published = []
        table = greedy_table(1.1298, 0.10, 60, 80, 24, mode="forced", iters=400)
        policy = table_policy(table, 1.1298)
        for tau in (0.0, 0.001, 0.01, 0.025, 0.05):
            runs = [simulate(1.1298, 0.10, policy, windows, seed=s, threshold=tau) for s in (3, 9, 15, 21)]
            published.append({
                "lam": 0.10,
                "tau": tau,
                "K": 1.1298,
                "smaller_payments": "permitted but uninformative",
                "throughput": sum(run["throughput"] for run in runs) / len(runs),
                "two_path_frequency": sum(run["two_path_frequency"] for run in runs) / len(runs),
                "one_path_frequency": sum(run["one_path_frequency"] for run in runs) / len(runs),
                "zero_resource_frequency": sum(run["zero_resource_frequency"] for run in runs) / len(runs),
                "bellman_without_threshold": table["average_reward_estimate"],
                "status": "feasible policy simulation, not a reoptimised capital crossing",
            })
            print("published threshold", tau, published[-1]["throughput"], flush=True)
        report["threshold_at_published_capital"] = published
        report["infeasible_small_payments"] = "not separately optimised; recorded as a distinct experiment that was not required for the permitted-but-uninformative diagnostic"
    else:
        report["unrestricted_smoke"] = unrestricted_value(1.13, 0.10, NR=6, NP=4, NZ=3, NF=3, iters=12)
        report["discrete_crosscheck"] = discrete_crosscheck(3, horizon=3)
        report["discrete_learning"] = discrete_learning_check(horizon=4)
    report["seconds"] = round(time.time() - started, 3)
    write_json("switch", report)
    print("switch checks recorded", report["seconds"])


if __name__ == "__main__":
    main()
