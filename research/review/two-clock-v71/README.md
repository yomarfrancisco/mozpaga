# Version 7.1 reviewer package

This directory is the reviewer entry point for the Version 7.1 research checkpoint. The Version 7.0 manuscript was not edited.

Evidence commit: [`6edf39ee4e68965604d04e1198c30015e72e4803`](https://github.com/yomarfrancisco/mozpaga/commit/6edf39ee4e68965604d04e1198c30015e72e4803).

## Reproduce

```bash
pnpm research:two-clock:v71:smoke
pnpm research:two-clock:v71
python3 research/scripts/two-clock-v71-test.py
```

The smoke command reruns the archive checks that fit in a short pass, the independent mathematical checks, the reviewer residual comparison, and the figures. The full command adds the adaptive rounding certificates, the switching frontier, the fine-grid crossings, and the observation-threshold diagnostic.

## What to read

- `research/report/two-clock-v71.md` — verification note and the twenty answers
- `research/report/two-clock-v71-theorems.md` — claim register
- `research/report/two-clock-v71-figure3.md` — Figure 3 diagnosis
- `research/report/two-clock-v71-literature.md` — access record
- `research/report/two-clock-v71-reconciliation.md` — recommended manuscript edits
- `research/report/two-clock-v71-followup.md` — observation, threshold, residual, Theorem 4 and Figure 3 follow-up
- `research/report/two-clock-since-v61.md` — where the results since Version 6.1 are stored
- `research/baseline/two-clock-v70/` — immutable Version 7.0 archive
- `research/results/two-clock/v71/` — machine-readable results

## Status

Headline two-window cash figures reproduce. The unlimited-history values round as printed, but the archive width test does not certify the `λ = 0.05` value. Figure 3 reproduces as a full-deployment estimate. The earlier both-path correction is withdrawn in the follow-up note. No production system was changed.
