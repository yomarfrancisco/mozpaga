#!/usr/bin/env python3
"""Regression checks for the Version 7.1 checkpoint."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main() -> None:
    result = subprocess.run([sys.executable, "research/scripts/two-clock-v71.py", "--smoke"], cwd=ROOT)
    if result.returncode != 0:
        raise SystemExit(result.returncode)
    math = json.loads((ROOT / "research/results/two-clock/v71/math-smoke.json").read_text())
    switch = json.loads((ROOT / "research/results/two-clock/v71/switch-smoke.json").read_text())
    assert math["theorem1"]["failures"] == []
    assert math["theorem1"]["blocker_example"]["second_exposure"] == 40
    assert math["theorem2"]["formula"] == "49/38"
    assert math["theorem3"]["one_observation_stable_cash"] == 118.75
    assert math["theorem3"]["record_second_piece"]["second_match"] is True
    assert math["theorem4"]["two_unit_matches_printed"] is True
    assert switch["discrete_learning"]["idle_raised_unknown_value"] is False
    reviewer = switch["reviewer"]["1.127"]["archive_pair"]
    assert abs(reviewer[0] - 0.6250810415) < 1e-9
    assert abs(reviewer[1] - 0.6250806834) < 1e-9
    print("regression checks passed")


if __name__ == "__main__":
    main()
