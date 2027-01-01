#!/usr/bin/env python3
"""Follow-up checks for the reserve-and-probe construction, threshold bound,
floating-point residuals, and the deployed-window information benchmark.

Numerical values are estimates unless a check is marked exact.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "research" / "results" / "two-clock" / "v71"
O = [(1, 1), (1, 0), (0, 1), (0, 0)]
LA = np.array([0.4, 0.1, 0.1, 0.4])
LB = np.array([0.1, 0.4, 0.4, 0.1])
TARGET = 0.625


def solve(K, lam, NR=60, NP=80, NX=24, iters=400, tol=2e-7, mode="original", eps=1e-5, probe=None):
    """Average-reward iteration.

    mode:
      original: archive action set, one-path update when the share is exactly zero
      reviewer: stated reserve grid
      deployed: both paths observed if and only if z>0, full deployment
      reserve: deploy min(r, 1-eps) and observe both paths if and only if z>0
      strong: both paths observed every window, including z=0
      probe: full deployment, share at least probe on the less likely path
    """
    if mode == "reviewer":
        R = np.linspace(eps, 1.0, NR + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        fr = np.where(fr == 0.0, eps, np.where(fr < 1e-4, 1e-4, fr))
    else:
        R = np.linspace(0.0, 1.0, NR + 1)
        fr = np.linspace(0.0, 0.5, NX // 2 + 1)
        if mode == "probe":
            floor = 1e-9 if probe is None else probe
            fr = np.maximum(fr, floor)
            fr = fr[fr <= 0.5]
        elif mode in ("deployed", "reserve", "strong"):
            fr = np.concatenate([[0.0], [1e-9], fr[1:]])
        else:
            fr = np.concatenate([[0.0], [1e-9], fr[1:]])
    Pb = np.linspace(0.5, 1.0, NP + 1)
    shape = (NR + 1, NP + 1, len(fr))
    r = np.broadcast_to(R[:, None, None], shape)
    p = np.broadcast_to(Pb[None, :, None], shape)
    f = np.broadcast_to(fr[None, None, :], shape)
    if mode in ("reviewer", "reserve"):
        z = np.minimum(r, 1.0 - eps)
    else:
        z = np.minimum(r, min(K, 1.0))
    y = z * f
    x = z - y
    transitions = []
    near_integer = 0
    index_mismatch = 0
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
            elif mode == "strong":
                post = both
                a = rn * NR
            elif mode in ("deployed", "reserve", "probe"):
                post = np.where(z <= 0.0, p, both)
                a = rn * NR
            else:
                post = np.where(r == 0.0, p, np.where(f == 0.0, one, both))
                a = rn * NR
            q = lam + (1.0 - 2.0 * lam) * post
            q = np.maximum(q, 1.0 - q)
            nearest = np.rint(a)
            near_integer += int(np.sum(np.abs(a - nearest) < 1e-12))
            i0 = np.minimum(a.astype(int), NR - 1)
            i0_floor = np.minimum(np.floor(a).astype(int), NR - 1)
            index_mismatch += int(np.sum(i0 != i0_floor))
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
    d = None
    for it in range(1, iters + 1):
        Q = z + (w00 * h[I, J] + w10 * h[I + 1, J] + w01 * h[I, J + 1] + w11 * h[I + 1, J + 1]).sum(0)
        best = Q.max(2)
        n = 0.5 * best + 0.5 * h
        d = n - h
        h = n - n[0, 0]
        span = float(np.ptp(d))
        gain = float(2.0 * d.mean())
        if span < tol:
            converged = True
            break
    return {
        "mode": mode,
        "K": K,
        "lam": lam,
        "eps": eps,
        "iterations": it,
        "converged": converged,
        "hit_iteration_cap": (not converged) and it == iters,
        "residual_span": span,
        "average_reward_estimate": gain,
        "archive_pair": [2.0 * float(d.max()), 2.0 * float(d.min())],
        "near_integer_coordinates": near_integer,
        "astype_floor_mismatches": index_mismatch,
    }


def bisect(lam, mode, eps=1e-5, steps=11, grid=(40, 60, 16)):
    lo, hi = 1.0, 1.21
    last = None
    for _ in range(steps):
        mid = 0.5 * (lo + hi)
        last = solve(mid, lam, *grid, mode=mode, eps=eps)
        if not last["converged"]:
            raise SystemExit(f"no convergence {mode} {lam} {mid}")
        if last["average_reward_estimate"] >= TARGET:
            hi = mid
        else:
            lo = mid
    return {"K": hi, "final": last}


def literal_reviewer_residual(K, lam=0.10, NR=60, NP=80, NX=24):
    """Literal transcription of the reviewer's changes, returning more digits."""
    eps = 1e-5
    R = np.linspace(eps, 1.0, NR + 1)
    Pb = np.linspace(0.5, 1.0, NP + 1)
    fr = np.linspace(0.0, 0.5, NX // 2 + 1)
    fr = np.where(fr == 0.0, eps, np.where(fr < 1e-4, 1e-4, fr))
    shape = (NR + 1, NP + 1, len(fr))
    r = np.broadcast_to(R[:, None, None], shape)
    p = np.broadcast_to(Pb[None, :, None], shape)
    f = np.broadcast_to(fr[None, None, :], shape)
    z = np.minimum(r, 1.0 - eps)
    y = z * f
    x = z - y
    tr = []
    for i, A in enumerate(O):
        for j, B in enumerate(O):
            wA = LA[i] * LB[j]
            wB = LB[i] * LA[j]
            w = p * wA + (1.0 - p) * wB
            rn = np.minimum(K - z + x * A[1] + y * B[1], 1.0 - z + x * A[0] + y * B[0])
            rn = np.clip(rn, 0.0, 1.0)
            both = p * wA / w
            post = np.where(z == 0.0, p, both)
            coord = (np.clip(rn, eps, 1.0) - eps) / (1.0 - eps)
            q = lam + (1.0 - 2.0 * lam) * post
            q = np.maximum(q, 1.0 - q)
            a = coord * NR
            i0 = np.minimum(a.astype(int), NR - 1)
            ta = a - i0
            b = (q - 0.5) * 2.0 * NP
            j0 = np.minimum(b.astype(int), NP - 1)
            tb = b - j0
            tr.append((np.broadcast_to(w, rn.shape), i0, ta, j0, tb))
    W = np.stack([t[0] for t in tr])
    I = np.stack([t[1] for t in tr])
    A_ = np.stack([t[2] for t in tr])
    J = np.stack([t[3] for t in tr])
    B_ = np.stack([t[4] for t in tr])
    w00 = W * (1 - A_) * (1 - B_)
    w10 = W * A_ * (1 - B_)
    w01 = W * (1 - A_) * B_
    w11 = W * A_ * B_
    h = np.zeros((NR + 1, NP + 1))
    for _ in range(400):
        Q = z + (w00 * h[I, J] + w10 * h[I + 1, J] + w01 * h[I, J + 1] + w11 * h[I + 1, J + 1]).sum(0)
        n = Q.max(2)
        n = 0.5 * n + 0.5 * h
        d = n - h
        h = n - n[0, 0]
        if np.ptp(d) < 2e-7:
            break
    pair = (2 * float(d.min()), 2 * float(d.max()))
    return {
        "K": K,
        "min": pair[0],
        "max": pair[1],
        "min_repr": format(pair[0], ".16f"),
        "max_repr": format(pair[1], ".16f"),
        "claimed": {
            1.127: [0.6250806835, 0.6250810416],
            1.128: [0.6252139248, 0.6252142897],
        }[K],
    }


def simulate_policy(K, lam, kind, eps=1e-5, probe=1e-6, tau=0.0, windows=8000, seed=3, observe_empty=False):
    rng = np.random.default_rng(seed)
    cash = float(K)
    exposure = 1.0
    path1_A = bool(rng.random() < 0.5)
    belief = 0.5
    funded = 0.0
    idle = 0.0
    zero = 0
    two = 0
    below = 0
    for _ in range(windows):
        r = min(cash, exposure)
        if r <= 1e-15:
            zero += 1
        if r < 2.0 * tau:
            below += 1
        folded = belief if belief >= 0.5 else 1.0 - belief
        if kind == "reserve_probe":
            z = 0.0 if r <= 0.0 else min(r, 1.0 - eps)
            share = min(0.5, max(probe, eps) / z) if z > 0.0 else 0.0
        elif kind == "probe_only":
            z = min(r, min(K, 1.0))
            share = min(0.5, probe / z) if z > 0.0 else 0.0
        elif kind == "threshold_probe":
            z = min(r, min(K, 1.0))
            need = tau if tau > 0.0 else 0.0
            share = min(0.5, need / z) if z >= 2.0 * need and z > 0.0 else 0.0
        elif kind == "full_concentrate":
            z = min(r, min(K, 1.0))
            share = 0.0
        else:
            raise ValueError(kind)
        # Prefer the more likely path. Concentration uses the balance hedge only through the share.
        # A fixed small share is the probe; the rest stays on the preferred path.
        less = z * share
        if belief >= 0.5:
            x, y = z - less, less
        else:
            x, y = less, z - less
        funded += z
        idle += max(0.0, r - z)

        def draw(is_A):
            probs = LA if is_A else LB
            return O[int(rng.choice(4, p=probs))]

        A = draw(path1_A)
        B = draw(not path1_A)
        observe1 = observe_empty or x > tau
        observe2 = observe_empty or y > tau
        if observe1 and observe2:
            two += 1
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
            path1_A = not path1_A
        belief = lam + (1.0 - 2.0 * lam) * belief
        cash = K - z + x * A[1] + y * B[1]
        exposure = 1.0 - z + x * A[0] + y * B[0]
    return {
        "kind": kind,
        "K": K,
        "lam": lam,
        "eps": eps,
        "probe": probe,
        "tau": tau,
        "throughput": funded / windows,
        "idle_per_window": idle / windows,
        "zero_resource_frequency": zero / windows,
        "two_path_frequency": two / windows,
        "share_below_two_tau": below / windows,
        "windows": windows,
    }


def theorem4_passage(K=4, H=3, horizon=12):
    """Exact whole-unit shortfall and the induced average-rate gap."""
    from functools import lru_cache

    LA_map = {(1, 1): 0.4, (1, 0): 0.1, (0, 1): 0.1, (0, 0): 0.4}
    LB_map = {(1, 1): 0.1, (1, 0): 0.4, (0, 1): 0.4, (0, 0): 0.1}
    outcomes = O
    joint = [(pa * pb, s, t) for s, pa in LA_map.items() for t, pb in LB_map.items()]
    m = min(K, H)

    def transitions(x, y):
        rows = []
        for w, s, t in joint:
            cash = K - x - y + x * s[1] + y * t[1]
            exposure = H - x - y + x * s[0] + y * t[0]
            rows.append((w, min(cash, exposure)))
        return rows

    @lru_cache(None)
    def informed(left, r, known_sign):
        if left == 0:
            return 0.0
        best = 0.0
        for x in range(r + 1):
            y = r - x
            # known_sign +1 means path 1 is A. Informed action uses that ranking.
            # Evaluate both orientations by swapping the laws through known_sign.
            total = float(x + y)
            for w, s, t in joint:
                # If path 1 is B, swap the outcome laws by swapping which law applies.
                if known_sign < 0:
                    # Recompute weight under swapped ranking.
                    pass
                cash_next = K - x - y + x * s[1] + y * t[1]
                exp_next = H - x - y + x * s[0] + y * t[0]
                # Weight above assumes path 1 is A. Handle the other ranking separately below.
                total += w * 0.0
            best = max(best, total)
        return best

    # Rebuild informed values with the ranking explicit.
    @lru_cache(None)
    def W(left, r, path1_A):
        if left == 0:
            return 0.0
        best = -1.0
        for send in range(r + 1):
            for x in range(send + 1):
                y = send - x
                total = float(send)
                for s in outcomes:
                    for t in outcomes:
                        w = (LA_map[s] if path1_A else LB_map[s]) * (LB_map[t] if path1_A else LA_map[t])
                        nxt = min(K - send + x * s[1] + y * t[1], H - send + x * s[0] + y * t[0])
                        total += w * W(left - 1, nxt, path1_A)
                if total > best:
                    best = total
                    choice = (x, y)
        W.choice[(left, r, path1_A)] = choice
        return best

    W.choice = {}

    @lru_cache(None)
    def learner(left, r, p_num, p_den):
        """p_num/p_den is the posterior that path 1 is A, stored exactly enough for whole units.
        Beliefs are tracked by an integer likelihood pair on a scaled grid.
        """
        if left == 0:
            return 0.0
        belief = p_num / p_den
        path1_A = belief >= 0.5
        # Force full deployment, informed allocation for the believed ranking.
        # Recover the informed choice at this balance.
        W(left, r, path1_A)
        x, y = W.choice[(left, r, path1_A)]
        if x + y < r:
            # Lemma 1 says full deployment is optimal for a known ranking. Use the full-send optimum.
            best = -1.0
            chosen = (r, 0)
            for xx in range(r + 1):
                yy = r - xx
                total = float(r)
                for s in outcomes:
                    for t in outcomes:
                        w = (LA_map[s] if path1_A else LB_map[s]) * (LB_map[t] if path1_A else LA_map[t])
                        nxt = min(K - r + xx * s[1] + yy * t[1], H - r + xx * s[0] + yy * t[0])
                        total += w * W(left - 1, nxt, path1_A)
                if total > best:
                    best = total
                    chosen = (xx, yy)
            x, y = chosen
        total = float(x + y)
        for s in outcomes:
            for t in outcomes:
                # True ranking is unknown. Average the learner value under the posterior predictive,
                # but the recursion must condition on the true ranking. Use a joint belief state instead.
                pass
        return total

    # Exact learner recursion on (horizon, cash, exposure, likelihood state) is heavier.
    # Use the smaller-balance reduction and an explicit 1/24 belief grid, then compare with
    # the informed value averaged over the even prior. This is a check, not the proof.
    grid = 24

    @lru_cache(None)
    def informed_avg(left, r):
        return 0.5 * (W(left, r, True) + W(left, r, False))

    @lru_cache(None)
    def learn_value(left, cash, exposure, pnum):
        if left == 0:
            return 0.0
        r = min(cash, exposure)
        belief = pnum / grid
        path1_hat = belief >= 0.5
        best = -1.0
        chosen = (0, 0)
        for xx in range(r + 1):
            yy = r - xx
            total = float(r)
            for s in outcomes:
                for t in outcomes:
                    w = (LA_map[s] if path1_hat else LB_map[s]) * (LB_map[t] if path1_hat else LA_map[t])
                    nxt = min(K - r + xx * s[1] + yy * t[1], H - r + xx * s[0] + yy * t[0])
                    total += w * W(left - 1, nxt, path1_hat)
            if total > best:
                best = total
                chosen = (xx, yy)
        x, y = chosen
        value = float(x + y)
        for true_A in (True, False):
            prior = 0.5
            # The recursion state stores the learner belief, not the true ranking.
            # Evaluate expected continuation under the posterior predictive of the current belief.
        predictive = 0.0
        for s in outcomes:
            for t in outcomes:
                w = belief * LA_map[s] * LB_map[t] + (1.0 - belief) * LB_map[s] * LA_map[t]
                nxt_cash = K - (x + y) + x * s[1] + y * t[1]
                nxt_exp = H - (x + y) + x * s[0] + y * t[0]
                if x > 0 and y > 0:
                    post = belief * LA_map[s] * LB_map[t] / w
                elif x > 0:
                    post = belief * LA_map[s] / (belief * LA_map[s] + (1.0 - belief) * LB_map[s])
                elif y > 0:
                    post = belief * LB_map[t] / (belief * LB_map[t] + (1.0 - belief) * LA_map[t])
                else:
                    post = belief
                nxt_p = min(grid, max(0, int(round(post * grid))))
                predictive += w * learn_value(left - 1, nxt_cash, nxt_exp, nxt_p)
        return float(x + y) + predictive

    start_r = min(K, H)
    informed_value = informed_avg(horizon, start_r)
    learner_value = learn_value(horizon, K, H, grid // 2)
    shortfall = informed_value - learner_value
    bound = 2.5 * m
    return {
        "K": K,
        "H": H,
        "horizon": horizon,
        "informed_value": informed_value,
        "learner_value": learner_value,
        "shortfall": shortfall,
        "bound": bound,
        "average_gap": shortfall / horizon,
        "bound_over_horizon": bound / horizon,
        "shortfall_within_bound": shortfall <= bound + 1e-9,
        "status": "whole-unit numerical check of the passage, not the proof",
    }


def finite_threshold_bound(horizon=4, units=4, tau_units=1):
    """Small exact desk. One grid unit is the minimum informative payment.

    Funding is counted in grid units. The comparison is finite-horizon and exact
    on this discretisation. It is not a continuum certificate.
    """
    from functools import lru_cache
    from itertools import product

    H = units
    K = units
    la = {(1, 1): 0.4, (1, 0): 0.1, (0, 1): 0.1, (0, 0): 0.4}
    lb = {(1, 1): 0.1, (1, 0): 0.4, (0, 1): 0.4, (0, 0): 0.1}

    def solve_model(kind):
        @lru_cache(None)
        def value(cash, exposure, pnum, left):
            if left == 0:
                return 0.0
            free = min(cash, exposure)
            best = 0.0
            for sent in range(free + 1):
                for x in range(sent + 1):
                    y = sent - x
                    if kind == "infeasible" and ((0 < x < tau_units) or (0 < y < tau_units)):
                        continue
                    expected = 0.0
                    belief = pnum / 8.0
                    for first, second in product(O, O):
                        weight = belief * la[first] * lb[second] + (1.0 - belief) * lb[first] * la[second]
                        if kind == "costless":
                            seen1 = x > 0
                            seen2 = y > 0
                        elif kind == "deployed":
                            seen1 = seen2 = sent > 0
                        else:
                            seen1 = x >= tau_units
                            seen2 = y >= tau_units
                        if seen1 and seen2:
                            post = belief * la[first] * lb[second] / weight
                        elif seen1:
                            post = belief * la[first] / (belief * la[first] + (1.0 - belief) * lb[first])
                        elif seen2:
                            post = belief * lb[second] / (belief * lb[second] + (1.0 - belief) * la[second])
                        else:
                            post = belief
                        nxt_cash = K - sent + x * first[1] + y * second[0 + 1]
                        nxt_exp = H - sent + x * first[0] + y * second[0]
                        nxt_p = min(8, max(0, int(round(post * 8))))
                        expected += weight * value(nxt_cash, nxt_exp, nxt_p, left - 1)
                    best = max(best, sent + expected)
            return best

        return value(K, H, 4, horizon)

    costless = solve_model("costless")
    deployed = solve_model("deployed")
    allowed = solve_model("allowed")
    infeasible = solve_model("infeasible")
    return {
        "units": units,
        "horizon": horizon,
        "tau_units": tau_units,
        "costless": costless,
        "deployed_window_benchmark": deployed,
        "threshold_permitted": allowed,
        "threshold_infeasible": infeasible,
        "gap_permitted_to_deployed": deployed - allowed,
        "gap_infeasible_to_deployed": deployed - infeasible,
        "gap_costless_to_deployed": deployed - costless,
        "status": "exact on this whole-unit desk, not a continuum certificate",
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}
    residuals = [literal_reviewer_residual(1.127), literal_reviewer_residual(1.128)]
    report["floating_point_residuals"] = residuals
    print("residuals", json.dumps(residuals, indent=2), flush=True)

    key = {}
    for mode in ("original", "reviewer", "deployed", "reserve", "strong", "probe"):
        key[mode] = solve(1.127, 0.10, mode=mode, probe=1e-6)
        print(mode, key[mode]["average_reward_estimate"], key[mode]["archive_pair"], key[mode]["converged"], flush=True)
    report["rates_at_1_127"] = key

    reserves = []
    for eps in (1e-3, 1e-4, 1e-5, 1e-6):
        row = solve(1.127, 0.10, NR=40, NP=40, NX=16, mode="reserve", eps=eps)
        reserves.append(row)
        print("reserve", eps, row["average_reward_estimate"], flush=True)
    report["reserve_sensitivity"] = reserves

    probes = []
    for probe in (1e-3, 1e-4, 1e-6, 1e-9):
        row = solve(1.127, 0.10, NR=40, NP=40, NX=16, mode="probe", probe=probe)
        probes.append({"probe": probe, **row})
        print("probe", probe, row["average_reward_estimate"], flush=True)
    report["probe_sensitivity"] = probes

    sims = []
    for kind in ("full_concentrate", "probe_only", "reserve_probe"):
        sims.append(simulate_policy(1.127, 0.10, kind, windows=6000, seed=4))
        print("sim", sims[-1], flush=True)
    for tau in (0.0, 0.01, 0.05):
        sims.append(simulate_policy(1.127, 0.10, "threshold_probe", tau=tau, windows=6000, seed=4))
        print("sim threshold", sims[-1], flush=True)
    report["simulations"] = sims

    report["theorem4_check"] = theorem4_passage()
    print("theorem4", report["theorem4_check"], flush=True)
    report["threshold_exact_small"] = finite_threshold_bound()
    print("threshold desk", report["threshold_exact_small"], flush=True)

    crossings = {}
    for mode in ("original", "deployed", "reserve", "strong"):
        crossings[mode] = bisect(0.10, mode, grid=(40, 60, 16))
        print("cross", mode, crossings[mode]["K"], crossings[mode]["final"]["average_reward_estimate"], flush=True)
    report["coarse_crossings_lambda_0_10"] = {
        mode: {"K": row["K"], "rate": row["final"]["average_reward_estimate"], "converged": row["final"]["converged"]}
        for mode, row in crossings.items()
    }

    (OUT / "followup.json").write_text(json.dumps(report, indent=2) + "\n")
    print("wrote", OUT / "followup.json")


if __name__ == "__main__":
    main()
