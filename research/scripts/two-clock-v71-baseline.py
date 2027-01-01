#!/usr/bin/env python3
"""Reproduce the immutable Version 7.0 archive checks and record the audit.

    python3 research/scripts/two-clock-v71-baseline.py
    python3 research/scripts/two-clock-v71-baseline.py --smoke
"""
from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "research" / "baseline" / "two-clock-v70"
OUT = ROOT / "research" / "results" / "two-clock" / "v71"
SMOKE = "--smoke" in sys.argv
SUFFIX = "-smoke" if SMOKE else ""


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    started = time.time()
    sums = {}
    for line in (BASE / "SHA256SUMS.txt").read_text().splitlines():
        expected, name = line.split()
        actual = digest(BASE / name)
        sums[name] = {"expected": expected, "actual": actual, "ok": expected == actual}
        if expected != actual:
            raise SystemExit(f"checksum mismatch {name}")
    zip_hash = digest(BASE / "Two_Clocks_One_Float_v7_0_Review.zip")
    pdf_hash = digest(BASE / "Two_Clocks_One_Float_v7_0.pdf")
    supplement_hash = digest(BASE / "Two_Clocks_One_Float_v6_1_Supplement.pdf")
    if zip_hash != "81e21a837e1ca7ab76ca6c2ae724fac3b109efec0d1b92a63feb4e7aca4ad44d":
        raise SystemExit("review zip hash mismatch")
    if pdf_hash != "b514612161886a118e7467a3b32f399295ac256b4fc48aea81060ab38dd06dda":
        raise SystemExit("manuscript pdf hash mismatch")
    runs = {}
    commands = [("verify", [sys.executable, "-B", "verify.py"])]
    if SMOKE:
        commands = [
            ("exact", [sys.executable, "-B", "replication/exact.py"]),
            ("switching-smoke", [sys.executable, "-B", "replication/switching.py"]),
        ]
    for name, cmd in commands:
        t0 = time.time()
        proc = subprocess.run(cmd, cwd=BASE, capture_output=True, text=True)
        runs[name] = {
            "seconds": round(time.time() - t0, 3),
            "returncode": proc.returncode,
            "stdout_tail": proc.stdout[-1500:],
            "stderr_tail": proc.stderr[-500:],
        }
        if proc.returncode != 0:
            raise SystemExit(proc.stdout + proc.stderr)
    latex = {"compiler": None, "compiled_twice": False, "note": ""}
    tectonic = shutil.which("tectonic")
    pdflatex = shutil.which("pdflatex")
    compiler = pdflatex or tectonic
    if compiler and not SMOKE:
        work = OUT / "latex"
        work.mkdir(parents=True, exist_ok=True)
        for item in ("two_clocks.tex", "replication"):
            src = BASE / item
            dest = work / item
            if src.is_dir():
                if dest.exists():
                    shutil.rmtree(dest)
                shutil.copytree(src, dest)
            else:
                shutil.copy2(src, dest)
        logs = []
        for pass_no in (1, 2):
            if pdflatex:
                cmd = [pdflatex, "-halt-on-error", "two_clocks.tex"]
            else:
                cmd = [tectonic, "two_clocks.tex"]
            proc = subprocess.run(cmd, cwd=work, capture_output=True, text=True)
            logs.append({"pass": pass_no, "returncode": proc.returncode, "tail": (proc.stdout + proc.stderr)[-800:]})
            if proc.returncode != 0:
                latex = {"compiler": compiler, "compiled_twice": False, "logs": logs, "note": "compilation failed"}
                break
        else:
            pdf = work / "two_clocks.pdf"
            latex = {
                "compiler": compiler,
                "compiled_twice": True,
                "pdf_sha256": digest(pdf) if pdf.exists() else None,
                "logs": logs,
            }
    elif not compiler:
        latex["note"] = "No LaTeX compiler was on PATH when the baseline step ran."
    versions = {
        "python": sys.version.split()[0],
        "numpy": __import__("numpy").__version__,
    }
    report = {
        "smoke": SMOKE,
        "checksums": sums,
        "zip_sha256": zip_hash,
        "pdf_sha256": pdf_hash,
        "supplement_sha256": supplement_hash,
        "runs": runs,
        "latex": latex,
        "versions": versions,
        "seconds": round(time.time() - started, 3),
        "discrepancies": [
            "The abstract prints 118.8 where Table 1 prints 118.75.",
            "exact.py checks beliefs 1/2, 3/5, 4/5 and 1 only, and uses integer allocations in the random cases.",
            "The unlimited-history printer accepts a bracket narrower than 0.01 even when the endpoints round differently.",
            "switching.py default verification reruns only lambda 0.1 and 0.5, and does not assert convergence.",
            "README timing and verify.py timing differ; both are recorded from this run.",
        ],
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"baseline{SUFFIX}.json").write_text(json.dumps(report, indent=2) + "\n")
    print("baseline recorded", report["seconds"])


if __name__ == "__main__":
    main()
