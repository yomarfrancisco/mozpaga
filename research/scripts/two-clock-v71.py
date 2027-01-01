#!/usr/bin/env python3
"""Version 7.1 research checkpoint.

    python3 research/scripts/two-clock-v71.py
    python3 research/scripts/two-clock-v71.py --smoke
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SMOKE = ["--smoke"] if "--smoke" in sys.argv else []
SCRIPTS = [
    "research/scripts/two-clock-v71-baseline.py",
    "research/scripts/two-clock-v71-math.py",
    "research/scripts/two-clock-v71-switch.py",
    "research/scripts/two-clock-v71-figures.py",
]


def main() -> None:
    for script in SCRIPTS:
        result = subprocess.run([sys.executable, script, *SMOKE], cwd=ROOT)
        if result.returncode != 0:
            raise SystemExit(result.returncode)


if __name__ == "__main__":
    main()
