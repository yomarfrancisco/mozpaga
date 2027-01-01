#!/usr/bin/env python3
"""Version 5.7 consolidation checks for the two-clock manuscript.

Research only. Does not edit the manuscript, run the production simulator,
or open evaluation seeds 7000-7099.

    python3 research/scripts/two-clock-v57.py
    python3 research/scripts/two-clock-v57.py --smoke
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from itertools import product
from math import log
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "research" / "results" / "two-clock" / "v57.json"
SMOKE_OUT = ROOT / "research" / "results" / "two-clock" / "v57-smoke.json"
SMOKE = "--smoke" in sys.argv

HALF = F(1, 2)
A40, B40 = F(2, 5), F(1, 10)
C40 = F(2, 25)
D40 = F(3, 10)


def like_one(atom: str, path1_a: bool, a: F, b: F) -> F:
    pc = 2 * a if path1_a else 2 * b
    return pc if atom == "C" else 1 - pc


def like_two(atom: tuple[str, str], path1_a: bool, a: F, b: F) -> F:
    def pc(is_a: bool) -> F:
        return 2 * a if is_a else 2 * b

    o1, o2 = atom
    p1 = pc(path1_a) if o1 == "C" else 1 - pc(path1_a)
    p2 = pc(not path1_a) if o2 == "C" else 1 - pc(not path1_a)
    return p1 * p2


def histories(a: F, b: F, lam: F, h: int, paths: int):
    c = 2 * (HALF - a) * (HALF - b)
    d = a - b
    atoms = ["C", "D"] if paths == 1 else list(product("CD", "CD"))
    rows = []
    for seq in product(atoms, repeat=h):
        u = w = HALF
        for atom in seq:
            if paths == 1:
                lu, lw = like_one(atom, True, a, b), like_one(atom, False, a, b)
            else:
                lu, lw = like_two(atom, True, a, b), like_two(atom, False, a, b)
            u, w = u * lu, w * lw
            u, w = (1 - lam) * u + lam * w, (1 - lam) * w + lam * u
        mass = u + w
        post = u / mass
        payoff = max(F(0), d * abs(2 * post - 1) - c) / 2
        rows.append((seq, mass, post, payoff, mass * payoff))
    if sum(row[1] for row in rows) != 1:
        raise AssertionError("history probabilities do not sum to 1")
    return rows


def premium(a: F, b: F, lam: F, h: int, paths: int = 1) -> F:
    return sum(row[4] for row in histories(a, b, lam, h, paths))


def show(x: F) -> str:
    return str(x.numerator) if x.denominator == 1 else f"{x.numerator}/{x.denominator}"


def threshold(likelihood: F | None) -> F:
    p = F(19, 30)
    q = F(1) if likelihood is None else likelihood * p / (1 - p + likelihood * p)
    return (q - p) / (2 * q - 1)


def maximal_step(p: F, likelihood: F, lam: F) -> F:
    q = likelihood * p / (1 - p + likelihood * p)
    return lam + (1 - 2 * lam) * q


def exact_filter(lam: F, horizon: int):
    dist = {HALF: F(1)}
    seq = [F(0)]
    for _ in range(horizon):
        new: dict[F, F] = {}
        for p, mass in dist.items():
            for atom in "CD":
                weight = p * like_one(atom, True, A40, B40) + (1 - p) * like_one(atom, False, A40, B40)
                nxt = lam + (1 - 2 * lam) * (p * like_one(atom, True, A40, B40) / weight)
                new[nxt] = new.get(nxt, F(0)) + mass * weight
        dist = new
        seq.append(sum(mass * max(F(0), D40 * abs(2 * p - 1) - C40) / 2 for p, mass in dist.items()))
    return seq


def float_filter(lam: float, horizon: int):
    dist = {0.5: 1.0}
    seq = [0.0]
    for _ in range(horizon):
        new: dict[float, float] = {}
        for p, mass in dist.items():
            for atom in "CD":
                la = 0.8 if atom == "C" else 0.2
                lb = 0.2 if atom == "C" else 0.8
                weight = p * la + (1 - p) * lb
                nxt = round(lam + (1 - 2 * lam) * (p * la / weight), 12)
                new[nxt] = new.get(nxt, 0.0) + mass * weight
        dist = new
        seq.append(sum(mass * max(0.0, 0.3 * abs(2 * p - 1) - 0.08) / 2 for p, mass in dist.items()))
    return seq


def grid_unlimited(lam: float, bins: int, steps: int) -> float:
    pay = [max(0.0, 0.3 * abs(2 * i / (bins - 1) - 1) - 0.08) / 2 for i in range(bins)]
    dist = {(bins - 1) // 2: 1.0}
    last = 0.0
    for _ in range(steps):
        new: dict[int, float] = {}
        for i, mass in dist.items():
            p = i / (bins - 1)
            for la, lb in ((0.8, 0.2), (0.2, 0.8)):
                weight = p * la + (1 - p) * lb
                x = (lam + (1 - 2 * lam) * (p * la / weight)) * (bins - 1)
                j = min(int(x), bins - 2)
                frac = x - j
                new[j] = new.get(j, 0.0) + mass * weight * (1 - frac)
                new[j + 1] = new.get(j + 1, 0.0) + mass * weight * frac
        dist = new
        last = sum(mass * pay[i] for i, mass in dist.items())
    return last


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def counterexample():
    rows = {}
    for lam in (F(1, 10), F(9, 10)):
        detail = []
        for seq, mass, post, payoff, contrib in histories(F(9, 20), F(1, 5), lam, 2, 1):
            detail.append(
                {
                    "history": "".join(seq),
                    "probability": show(mass),
                    "posterior": show(post),
                    "payoff": show(payoff),
                    "contribution": show(contrib),
                    "contribution_over_80000": show(contrib * 80000),
                }
            )
        rows[show(lam)] = {
            "premium": show(premium(F(9, 20), F(1, 5), lam, 2, 1)),
            "decimal": float(premium(F(9, 20), F(1, 5), lam, 2, 1)),
            "histories": detail,
        }
    check(premium(F(9, 20), F(1, 5), F(1, 10), 2) == F(87, 2000), "lambda 0.1 premium")
    check(premium(F(9, 20), F(1, 5), F(9, 10), 2) == F(2987, 80000), "lambda 0.9 premium")
    expected = {
        F(1, 10): {"CC": F(1773), "CD": F(527), "DC": F(127), "DD": F(1053)},
        F(9, 10): {"CC": F(0), "CD": F(1527), "DC": F(1407), "DD": F(53)},
    }
    for lam, table in expected.items():
        got = {item["history"]: F(item["contribution_over_80000"]) for item in rows[show(lam)]["histories"]}
        check(got == table, f"contribution table {lam}")
    return rows


def symmetry_checks():
    for h in range(0, 7):
        for lam in (F(1, 10), F(1, 5), F(1, 3), F(209, 650)):
            check(premium(A40, B40, lam, h) == premium(A40, B40, 1 - lam, h), f"40/10 symmetry h={h}")
    for lam in (F(1, 12), F(1, 10), F(1, 5), F(1, 3)):
        check(
            premium(F(9, 20), F(1, 5), lam, 1) == premium(F(9, 20), F(1, 5), 1 - lam, 1),
            "h=1 symmetry survives asymmetric laws",
        )
    failures = []
    for h in (2, 3, 4):
        left = premium(F(9, 20), F(1, 5), F(1, 10), h)
        right = premium(F(9, 20), F(1, 5), F(9, 10), h)
        check(left != right, f"asymmetric failure h={h}")
        failures.append({"h": h, "lambda_0.1": show(left), "lambda_0.9": show(right)})
    two_path_ok = True
    for h in range(0, 4):
        for lam in (F(1, 10), F(1, 5), F(1, 3)):
            if premium(F(9, 20), F(1, 5), lam, h, 2) != premium(F(9, 20), F(1, 5), 1 - lam, h, 2):
                two_path_ok = False
    check(two_path_ok, "two-path symmetry on the scanned asymmetric cases")
    return {"asymmetric_failures": failures, "two_path_symmetry_scanned": two_path_ok}


def breadth_checks():
    one = threshold(F(4))
    two = threshold(F(16))
    perfect = threshold(None)
    check(one == F(209, 650), "one-path threshold")
    check(two == F(209, 586), "two-path threshold")
    check(perfect == F(11, 30), "perfect-knowledge threshold")
    p = HALF
    for _ in range(24):
        p = maximal_step(p, F(4), F(1, 3))
        check(p < F(19, 30), "one path at 1/3 stays below the decision threshold")
    check(premium(A40, B40, F(1, 3), 6) == 0, "one-path premium at 1/3")
    both = premium(A40, B40, F(1, 3), 1, 2)
    check(both == F(7, 2500), "two-path premium at 1/3")
    crossed = HALF
    hit = None
    for step in range(1, 12):
        crossed = maximal_step(crossed, F(4), F(8, 25))
        if crossed > F(19, 30):
            hit = step
            break
    check(hit == 3, "favourable one-path records cross below the boundary")
    edge = HALF
    for _ in range(20):
        edge = maximal_step(edge, F(4), F(209, 650))
        check(edge < F(19, 30), "boundary iterates stay strictly below 19/30")
    return {
        "one_path": show(one),
        "two_paths": show(two),
        "perfect_previous_assignment": show(perfect),
        "lambda_one_third_one_path_premium_through_6": "0",
        "lambda_one_third_two_path_one_event": show(both),
        "lambda_8_25_first_crossing": hit,
        "boundary_iterate_20": show(edge),
    }


def table4(smoke: bool):
    printed = {
        "0": ["0.0500", "0.0628", "0.0849", "0.1018", "0.1100", "0.3500"],
        "0.05": ["0.0410", "0.0505", "0.0602", "0.0632", "0.0634", "0.1121"],
        "0.1": ["0.0320", "0.0390", "0.0430", "0.0435", "0.0435", "0.0610"],
        "0.2": ["0.0140", "0.0189", "0.0196", "0.0196", "0.0196", "0.0265"],
        "0.3": ["0.0000", "0.0023", "0.0023", "0.0023", "0.0023", "0.0046"],
    }
    rows = []
    for lam in (F(0), F(1, 20), F(1, 10), F(1, 5), F(3, 10)):
        seq = exact_filter(lam, 8)
        exact = {f"h{h}": show(seq[h]) for h in (1, 2, 4, 8)}
        rounded = {f"h{h}": f"{float(seq[h]):.4f}" for h in (1, 2, 4, 8)}
        key = "0" if lam == 0 else ("0.05" if lam == F(1, 20) else ("0.1" if lam == F(1, 10) else ("0.2" if lam == F(1, 5) else "0.3")))
        check(rounded["h1"] == printed[key][0], f"table h1 {lam}")
        check(rounded["h2"] == printed[key][1], f"table h2 {lam}")
        check(rounded["h4"] == printed[key][2], f"table h4 {lam}")
        check(rounded["h8"] == printed[key][3], f"table h8 {lam}")
        rows.append({"lambda": show(lam), "exact": exact, "rounded": rounded, "printed": printed[key]})
    persistent = exact_filter(F(0), 12 if smoke else 60)
    partial = sum(F(11, 100) - value for value in persistent)
    beta = F(4, 5)
    tail = (D40 / 2) * beta ** (len(persistent)) / (1 - beta)
    if not smoke:
        check(round(float(partial), 4) == 0.35 and round(float(partial + tail), 4) == 0.35, "persistent head start")
    numerical = {}
    if not smoke:
        for lam, horizon in ((0.05, 22), (0.10, 18), (0.20, 16), (0.30, 12)):
            seq = float_filter(lam, horizon)
            numerical[str(lam)] = {
                "horizon": horizon,
                "premium": seq[-1],
                "head_start": sum(seq[-1] - value for value in seq),
                "grids": {str(bins): grid_unlimited(lam, bins, 36) for bins in (501, 1001, 4001)},
            }
        check(abs(numerical["0.1"]["premium"] - 0.04345824) < 5e-7, "lambda 0.1 unlimited estimate")
        check(round(numerical["0.1"]["head_start"], 4) == 0.0610, "lambda 0.1 head-start estimate")
        check(round(numerical["0.05"]["head_start"], 4) == 0.1121, "lambda 0.05 head-start estimate")
    return {
        "finite_rows": rows,
        "persistent_head_start_partial": show(partial),
        "persistent_head_start_tail_bound": show(tail),
        "persistent_head_start_interval": [float(partial), float(partial + tail)],
        "numerical": numerical,
    }


def main() -> None:
    report = {
        "baseline": {
            "manuscript": "Two Clocks, One Float, Version 5.6",
            "pdfSha256": "03f019bfca07b35b7c91c047328ba3e99ca56f4a8720bc0bd973f5c319d181e7",
            "preservedCommits": {
                "learningLimit": "e8a5b7ac59670a5a1de2b15944d730fc2d2be52e",
                "twoUnit": "f980fcfbacd0433dfd8df3faa69a3718b481f650",
            },
        },
        "counterexample": counterexample(),
        "symmetry": symmetry_checks(),
        "breadth": breadth_checks(),
        "table4": table4(SMOKE),
        "classification": {
            "theorem3a": "Proved under a fixed physical path, reset two-window events, and switching independent of release shocks.",
            "theorem3b": "Proved as a cap. The equality |1-2 lambda| = c/d is a sufficient zero-value condition, not the one-path boundary.",
            "theorem3c": "False for general fixed-path laws. Sufficient if a+b=1/2. Also true for every law at h<=1, and for the scanned two-path experiments.",
            "theorem3d": "Proved as an upper bound, not an exact decay rate.",
            "theorem3e": "Proved for lambda in {0,1} after the deterministic-reversal reduction.",
            "twoUnit": "The committed two-unit checkpoint remains the verified infinite unweighted solution.",
        },
    }
    target = SMOKE_OUT if SMOKE else OUT
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2) + "\n")
    print("counterexample", report["counterexample"]["1/10"]["premium"], report["counterexample"]["9/10"]["premium"])
    print("thresholds", report["breadth"]["one_path"], report["breadth"]["two_paths"], report["breadth"]["perfect_previous_assignment"])
    print("persistent head-start interval", report["table4"]["persistent_head_start_interval"])
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
