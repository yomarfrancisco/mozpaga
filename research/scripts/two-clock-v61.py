#!/usr/bin/env python3
"""Version 6.1 research checkpoint runner.

    python3 research/scripts/two-clock-v61.py
    python3 research/scripts/two-clock-v61.py --smoke
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SMOKE = ["--smoke"] if "--smoke" in sys.argv else []
SCRIPTS = [
    "research/scripts/two-clock-v61-dependent.py",
    "research/scripts/two-clock-v61-longrun.py",
    "research/scripts/two-clock-v61-certificate.py",
    "research/scripts/two-clock-v61-figures.py",
]


def main() -> None:
    for script in SCRIPTS:
        result = subprocess.run([sys.executable, script, *SMOKE], cwd=ROOT)
        if result.returncode != 0:
            raise SystemExit(result.returncode)


if __name__ == "__main__":
    main()
