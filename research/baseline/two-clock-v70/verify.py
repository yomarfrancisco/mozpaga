"""Run every check.   python3 verify.py      (Python 3.10+, NumPy; assertions on; about three minutes)"""
import subprocess, sys
from pathlib import Path
here = Path(__file__).resolve().parent / "replication"
for f in ("exact.py", "longrun.py", "switching.py"):
    print("==", f, flush=True)
    subprocess.run([sys.executable, "-B", str(here / f)], check=True)
print("All checks passed.")
