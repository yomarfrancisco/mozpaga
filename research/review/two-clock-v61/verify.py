#!/usr/bin/env python3
"""Standalone smoke verification for the Version 6.1 checkpoint."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCRIPTS = [
    ROOT / "two-clock-v61-dependent.py",
    ROOT / "two-clock-v61-longrun.py",
    ROOT / "two-clock-v61-certificate.py",
]


def main() -> None:
    for script in SCRIPTS:
        result = subprocess.run([sys.executable, str(script), "--smoke"], cwd=ROOT)
        if result.returncode != 0:
            raise SystemExit(result.returncode)
    print("PASS")


if __name__ == "__main__":
    main()
