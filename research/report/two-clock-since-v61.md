# Results since Version 6.1

The Version 7.0 archive says that the results new in 7.0 are not in the research repository. That sentence is preserved in `research/baseline/two-clock-v70/README.md`, because the archive is immutable. It described the repository at the Version 6.1 checkpoint. It is still true of `main`.

Those results are now on branch `research/two-clock-v71`.

## What Version 6.1 already held

Branch `research/two-clock-v61`, commit `3edc26891bdfb3237f515d87db99d76a34c157ec`, holds the dependent-path and long-run capital checkpoint. It does not hold the Version 7.0 manuscript results.

## What this branch adds

- Immutable Version 7.0 archive: `research/baseline/two-clock-v70/`
- Archive tables and programs: `exact.py`, `longrun.py`, `switching.py`, and the printed CSV files
- Independent Version 7.1 checks: `research/scripts/two-clock-v71.py`
- Machine-readable results: `research/results/two-clock/v71/`
- Verification notes: `research/report/two-clock-v71.md` and the accompanying registers
- Follow-up on observation, the minimum informative size, the residual digits, Theorem 4, and Figure 3: `research/report/two-clock-v71-followup.md`

The Version 7.0 manuscript was not edited. The new 7.0 claims are the partial-belief theorem, the general cash formula, records priced in cash, learning at unequal limits, cash under changing rankings, and Figure 3.

## Reproduce

```bash
pnpm research:two-clock:v71:smoke
pnpm research:two-clock:v71
python3 research/scripts/two-clock-v71-followup.py
```

The follow-up script records the later diagnostics. It does not replace the archive programs.
