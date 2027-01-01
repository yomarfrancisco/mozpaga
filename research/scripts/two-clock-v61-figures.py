#!/usr/bin/env python3
"""Publication figures for the Version 6.1 checkpoint.

Research only. Every curve is read from the recorded JSON or from a CSV written
in this pass. Latin Modern is not installed in this environment, so the figures
use Times New Roman, the available serif face.

    python3 research/scripts/two-clock-v61-figures.py
    python3 research/scripts/two-clock-v61-figures.py --smoke
"""
from __future__ import annotations

import csv
import json
import sys
from fractions import Fraction as F
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "research" / "results" / "two-clock" / "v61"
FIG = ROOT / "research" / "figures" / "two-clock-v61"
SMOKE = "--smoke" in sys.argv
SUFFIX = "-smoke" if SMOKE else ""


def load(name: str):
    return json.loads((DATA / f"{name}{SUFFIX}.json").read_text())


def write_csv(name: str, rows: list[dict]) -> Path:
    path = DATA / f"{name}{SUFFIX}.csv"
    with path.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    return path


def style(ax, xlabel, ylabel):
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.tick_params(labelsize=8)
    ax.xaxis.label.set_size(9)
    ax.yaxis.label.set_size(9)


def fraction(text: str) -> float:
    return float(F(text))


def main() -> None:
    FIG.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({
        "font.family": "Times New Roman",
        "axes.linewidth": 0.6,
        "pdf.fonttype": 42,
        "mathtext.fontset": "cm",
    })

    dependent = load("dependent")
    premium_rows = []
    for law in ("independent-40-10", "chatgpt-40-10"):
        for row in dependent["records"]:
            if row["law"] == law and row["H"] == "1":
                premium_rows.append({
                    "law": law,
                    "K_over_H": row["K"],
                    "premium": row["premium"],
                })
    write_csv("figure-a", premium_rows)

    fig, ax = plt.subplots(figsize=(5.4, 3.2))
    for law, ls in (("independent-40-10", "-"), ("chatgpt-40-10", "--")):
        sub = [row for row in premium_rows if row["law"] == law]
        sub = sorted(sub, key=lambda row: fraction(row["K_over_H"]))
        ax.plot(
            [fraction(row["K_over_H"]) for row in sub],
            [fraction(row["premium"]) for row in sub],
            color="black",
            lw=1.3,
            ls=ls,
            label=law.replace("-", " "),
        )
    ax.axvspan(0, 2 / 3, color="0.92", zorder=0)
    ax.axvspan(1.5, 2.0, color="0.92", zorder=0)
    for x, label in ((2 / 3, "2/3"), (1, "1"), (1.5, "3/2")):
        ax.axvline(x, color="0.7", lw=0.6)
        ax.text(x, 0.112, label, ha="center", va="bottom", fontsize=7, color="0.3")
    style(ax, "K/H", "information premium / H")
    ax.set_xlim(0, 2)
    ax.set_ylim(0, 0.12)
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / f"figure-a{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure-a{SUFFIX}.png", dpi=160)
    plt.close()

    longrun = load("longrun")
    frontier_rows = []
    for row in longrun["frontier"]:
        frontier_rows.append({
            "K": row["K"],
            "prior_lower": row["prior_lower"],
            "prior_upper": row["prior_upper"],
            "informed_concentration_lower": row["informed_concentration_lower"],
        })
    write_csv("figure-b", frontier_rows)
    fig, ax = plt.subplots(figsize=(5.4, 3.2))
    prior_q = [(row["prior_lower_float"] + row["prior_upper_float"]) / 2 for row in longrun["frontier"]]
    prior_k = [fraction(row["K"]) for row in longrun["frontier"]]
    conc_q = [row["informed_concentration_lower_float"] for row in longrun["frontier"]]
    ax.plot(prior_q, prior_k, color="0.45", lw=1.2, label="prior desk")
    ax.plot(conc_q, prior_k, color="black", lw=1.2, ls="--", label="concentration upper bound on informed capital")
    ax.scatter([0.625], [1.0], color="black", s=16, zorder=3)
    if not SMOKE:
        ax.plot([0.625, 0.625], [1.19867, 1.19868], color="black", lw=1.0)
    style(ax, "expected throughput per window", "opening float K/H")
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / f"figure-b{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure-b{SUFFIX}.png", dpi=160)
    plt.close()

    saving_rows = [
        {"comparison": "two-window 40/10 at Q=7H/5", "saving_percent": "22.4489795918", "denominator": "uninformed float"},
        {"comparison": "long-run 40/10 at Q=5/8", "saving_percent": "16.57", "denominator": "rounded certified saving; interval (16.574203, 16.574899]"},
    ]
    write_csv("figure-c", saving_rows)
    fig, ax = plt.subplots(figsize=(5.4, 3.2))
    ax.bar(
        [0, 1],
        [22.4489795918, 16.57],
        color=["0.2", "0.55"],
        width=0.55,
    )
    ax.set_xticks([0, 1])
    ax.set_xticklabels(["two-window\nQ = 7H/5", "long-run\nQ = 5/8"], fontsize=8)
    style(ax, "", "capital saving relative to the prior desk, percent")
    fig.tight_layout()
    fig.savefig(FIG / f"figure-c{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure-c{SUFFIX}.png", dpi=160)
    plt.close()

    filled = dependent["tie"]["curve"]
    write_csv("figure-d", filled)
    fig, ax = plt.subplots(figsize=(5.4, 3.2))
    ax.plot([int(row["y"]) for row in filled], [fraction(row["shortfall"]) for row in filled], color="black", lw=1.3)
    ax.axvspan(25, 50, color="0.92", zorder=0)
    ax.scatter([40, 50], [0, 0], color="black", s=16, zorder=3)
    style(ax, "volume on B", "informed shortfall")
    ax.set_xlim(0, 100)
    fig.tight_layout()
    fig.savefig(FIG / f"figure-d{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure-d{SUFFIX}.png", dpi=160)
    plt.close()
    print("wrote", FIG)


if __name__ == "__main__":
    main()
