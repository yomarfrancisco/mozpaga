#!/usr/bin/env python3
"""Publication figures from the capital-equivalence records.

Research only. Reads machine-readable CSV written by the verification scripts.
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "research" / "results" / "two-clock" / "capital"
FIG = ROOT / "research" / "figures" / "two-clock-capital"
SMOKE = "--smoke" in sys.argv
SUFFIX = "-smoke" if SMOKE else ""


def read_csv(name: str) -> list[dict]:
    with (DATA / name).open() as handle:
        return list(csv.DictReader(handle))


def style(ax, xlabel, ylabel):
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.tick_params(labelsize=8)
    ax.xaxis.label.set_size(9)
    ax.yaxis.label.set_size(9)


def main() -> None:
    FIG.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({"font.family": "serif", "axes.linewidth": 0.6, "pdf.fonttype": 42})

    rows = read_csv(f"figure-a{SUFFIX}.csv")
    fig, ax = plt.subplots(figsize=(5.4, 3.2))
    ax.plot([float(r["K_over_H"]) for r in rows], [float(r["40_10"]) for r in rows], color="black", lw=1.4, label="40/10")
    ax.plot([float(r["K_over_H"]) for r in rows], [float(r["30_20"]) for r in rows], color="black", lw=1.0, ls="--", label="30/20")
    marked = {0.0, 2 / 3, 0.75, 1.0, 4 / 3, 1.5, 2.0}
    marks = [r for r in rows if any(abs(float(r["K_over_H"]) - x) < 1e-9 for x in marked)]
    ax.scatter([float(r["K_over_H"]) for r in marks], [float(r["40_10"]) for r in marks], color="black", s=12, zorder=3)
    ax.scatter([float(r["K_over_H"]) for r in marks], [float(r["30_20"]) for r in marks], facecolors="none", edgecolors="black", s=16, zorder=3)
    for x, label in ((2 / 3, "2/3"), (1, "1"), (4 / 3, "4/3"), (3 / 2, "3/2")):
        ax.axvline(x, color="0.7", lw=0.6)
        ax.text(x, ax.get_ylim()[1] if ax.get_ylim()[1] else 0.12, label, ha="center", va="bottom", fontsize=7, color="0.3")
    style(ax, "K/H", "information premium / H")
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / f"figure-a{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure-a{SUFFIX}.png", dpi=160)
    plt.close()

    rows = read_csv(f"figure-b{SUFFIX}.csv")
    fig, ax = plt.subplots(figsize=(5.4, 3.2))
    for law, ls in (("40_10", "-"), ("30_20", "--")):
        sub = [r for r in rows if r["law"] == law and r["K_I_over_H"] and r["K_U_over_H"]]
        ax.plot([float(r["Q_over_H"]) for r in sub], [float(r["K_I_over_H"]) for r in sub], color="black", lw=1.3, ls=ls, label=f"{law.replace('_', '/')} informed")
        ax.plot([float(r["Q_over_H"]) for r in sub], [float(r["K_U_over_H"]) for r in sub], color="0.45", lw=1.1, ls=ls, label=f"{law.replace('_', '/')} uninformed")
    ax.axvline(1.29, color="0.7", lw=0.6)
    ax.axvline(1.40, color="0.7", lw=0.6)
    style(ax, "throughput target Q/H", "minimum float K*/H")
    ax.legend(frameon=False, fontsize=7)
    fig.tight_layout()
    fig.savefig(FIG / f"figure-b{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure-b{SUFFIX}.png", dpi=160)
    plt.close()

    rows = read_csv(f"figure-c{SUFFIX}.csv")
    fig, ax = plt.subplots(figsize=(5.4, 3.2))
    ax.plot([float(r["K_over_H"]) for r in rows], [float(r["40_10"]) for r in rows], color="black", lw=1.4, label="40/10")
    ax.plot([float(r["K_over_H"]) for r in rows], [float(r["30_20"]) for r in rows], color="black", lw=1.0, ls="--", label="30/20")
    for x in (2 / 3, 1, 4 / 3, 3 / 2):
        ax.axvline(x, color="0.7", lw=0.6)
    ax.axvspan(0, 2 / 3 - 1e-6, color="0.92", zorder=0)
    ax.axvspan(3 / 2 + 1e-6, 2, color="0.92", zorder=0)
    style(ax, "K/H", "selected share on the lower path")
    ax.set_ylim(-0.02, 0.62)
    ax.text(0.33, 0.56, "all splits tie", ha="center", fontsize=7, color="0.3")
    ax.text(1.75, 0.56, "all splits tie", ha="center", fontsize=7, color="0.3")
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / f"figure-c{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure-c{SUFFIX}.png", dpi=160)
    plt.close()
    print("wrote", FIG)


if __name__ == "__main__":
    main()
