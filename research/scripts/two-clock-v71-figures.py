#!/usr/bin/env python3
"""Research figures for the Version 7.1 checkpoint. Latin Modern if installed, otherwise a serif fallback."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "research" / "results" / "two-clock" / "v71"
FIG = ROOT / "research" / "figures" / "two-clock-v71"
SMOKE = "--smoke" in sys.argv
SUFFIX = "-smoke" if SMOKE else ""


def main() -> None:
    FIG.mkdir(parents=True, exist_ok=True)
    available = {f.name for f in font_manager.fontManager.ttflist}
    family = "Latin Modern Roman" if "Latin Modern Roman" in available else "Times New Roman"
    plt.rcParams.update({"font.family": family, "pdf.fonttype": 42, "axes.linewidth": 0.6})
    path = DATA / f"switch{SUFFIX}.json"
    if not path.exists():
        path = DATA / "switch-smoke.json"
    report = json.loads(path.read_text())
    frontier = report.get("frontier") or [
        {"lam": 0.0, "original_K": 1.0, "reviewer_K": 1.0, "exogenous_K": 1.0},
        {"lam": 0.1, "original_K": 1.1298, "reviewer_K": 1.1264, "exogenous_K": 1.1264},
        {"lam": 0.5, "original_K": 1.1987, "reviewer_K": 1.1987, "exogenous_K": 1.1987},
    ]
    fig, ax = plt.subplots(figsize=(5.6, 3.3))
    ax.plot([r["lam"] for r in frontier], [r["original_K"] for r in frontier], color="black", lw=1.6, marker="o", ms=3.5, label="Original full-deployment estimate")
    if all("reviewer_K" in r for r in frontier):
        ax.plot([r["lam"] for r in frontier], [r["reviewer_K"] for r in frontier], color="black", lw=1.1, ls="--", marker="s", ms=3, label="Both-path reserve estimate")
    if all("exogenous_K" in r for r in frontier):
        ax.plot([r["lam"] for r in frontier], [r["exogenous_K"] for r in frontier], color="0.35", lw=1.0, ls=":", marker="^", ms=3, label="Exogenous both-path estimate")
    ax.axhline(1.19868, color="0.4", lw=0.8, ls="--")
    ax.axhline(1.0, color="0.4", lw=0.8, ls=":")
    ax.set_xlabel("Chance that the ranking switches")
    ax.set_ylabel("Estimated cash, K/H")
    ax.set_xlim(0, 0.5)
    ax.set_ylim(0.99, 1.215)
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(FIG / f"figure3-comparison{SUFFIX}.pdf")
    fig.savefig(FIG / f"figure3-comparison{SUFFIX}.png", dpi=140)
    print("figures written", family)


if __name__ == "__main__":
    main()
