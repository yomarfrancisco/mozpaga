# PAGA research package

This directory is the reproducible research record for the current milestone.

The production engine remains in `functions/src/engine/`. Research simulators sit beside the existing corridor simulator. They are excluded from the Functions production compile.

The shared router `correlatedRouter.ts` is compiled. It still defaults to last-path remainder. Experimental residual modes remain in that compiled module. The live desk and `runLiveDeskEngine` do not select them.

All numerical findings in this package are exploratory. They use development seeds. Evaluation seeds 7000–7099 stay closed.

Version 3 manuscript work uses `manuscript-v2-ledger`. The archived default and `manuscript-v2` remain available and are not rewritten.

## Commands

```bash
pnpm install
pnpm --dir functions install

pnpm research:smoke
pnpm research:demo
pnpm research:reproduce
pnpm research:figures
pnpm research:paper
```

| Command | Purpose |
|---|---|
| `pnpm research:smoke` | Short demonstration and boundary tests |
| `pnpm research:demo` | Two-seed demonstration |
| `pnpm research:reproduce` | Regenerate headline raw results, machine-readable records and figures |
| `pnpm research:paired` | Historical table and paired comparison |
| `pnpm research:allocation` | Remainder, certificate and hybrid allocation checks |
| `pnpm research:within-bank` | Within-bank path, clone, diversity and interaction experiments |
| `pnpm research:admission` | Admission, recovery and capital-recycling experiments |
| `pnpm research:figures` | Rebuild figures from `research/results/*.json` |
| `pnpm research:paper` | Manuscript reproduction for Two Clocks, One Float |
| `pnpm research:paper:smoke` | Two-seed smoke of the manuscript runner |
| `pnpm research:phase1` | Phase 1 identification repairs on development seeds |
| `pnpm research:identify` | Bounded identification checkpoint after Phase 1 |
| `pnpm research:identify:smoke` | Two-seed smoke of the identification checkpoint |
| `pnpm research:theory` | Exact many-window solver and correction checks |
| `pnpm research:theory:extension` | Fluid, safety-capital and service-criterion verification |
| `pnpm research:two-clock` | Exact two-clock dependence and information checkpoint |
| `pnpm research:two-clock:learn` | Exact learnability, overlapping-distribution and regret checkpoint |
| `pnpm research:two-clock:limit` | Learning-limit checkpoint after the Version 5.5 review |
| `pnpm research:two-clock:limit:smoke` | Short smoke of the learning-limit checkpoint |
| `pnpm research:two-clock:two-unit` | Exact two-unit optimal-regret checkpoint |
| `pnpm research:two-clock:two-unit:smoke` | Short smoke of the two-unit checkpoint |
| `pnpm research:two-clock:v57` | Version 5.7 consolidation of history, breadth and persistent-learning checks |
| `pnpm research:two-clock:v57:smoke` | Short smoke of the Version 5.7 consolidation |
| `pnpm research:two-clock:v58` | Version 5.8 verification of the generalised allocation rule, breadth certificate and larger desks |
| `pnpm research:two-clock:v58:smoke` | Short smoke of the Version 5.8 verification |
| `pnpm research:two-clock:capital` | Two-window float theorem, capital equivalence and bounded recycling check |
| `pnpm research:two-clock:capital:smoke` | Short smoke of the capital-equivalence checkpoint |
| `pnpm research:two-clock:v61` | Version 6.1 dependent-path, long-run capital and certificate checkpoint |
| `pnpm research:two-clock:v61:smoke` | Short smoke of the Version 6.1 checkpoint |
| `pnpm research:two-clock:v71` | Version 7.0 archive check and Version 7.1 independent verification |
| `pnpm research:two-clock:v71:smoke` | Short smoke of the Version 7.1 verification |
| `pnpm compare` | Historical unpaired 20.7% table |

`pnpm research:reproduce` writes the raw files. A fresh checkout does not need pre-existing output files.

Routine CI runs `pnpm test`, including the research regression tests. The longer experiments stay outside CI.

## Runtime and environment

Recorded on this release branch:

- Node.js 22 is the canonical CI runtime (`.github/workflows/test.yml`).
- pnpm 10.16.0
- `tsx` 4.21.0
- `pnpm research:smoke`: a few seconds
- `pnpm research:within-bank`: about 40 seconds
- `pnpm research:admission`: about 10 seconds
- `pnpm compare` and `pnpm compare:paired`: about 10 seconds together on this machine
- `pnpm research:reproduce`: typically under two minutes after install
- `pnpm research:paper`: about 12 minutes on this machine

No production credentials are required.

## Record

- [Inventory](INVENTORY.md)
- [Methodology](METHODOLOGY.md)
- [Results register](RESULTS_REGISTER.md)
- [Technical report](report/value-of-information.md)
- [Two-clock checkpoint](report/two-clock-checkpoint.md)
- [Two-clock learnability checkpoint](report/two-clock-learnability.md)
- [Two-clock learning-limit checkpoint](report/two-clock-learning-limit.md)
- [Two-clock two-unit checkpoint](report/two-clock-two-unit.md)
- [Two-clock Version 5.7 consolidation](report/two-clock-v57.md)
- [Two-clock Version 5.7 evidence register](report/two-clock-v57-evidence.md)
- [Two-clock Version 5.7 manuscript reconciliation](report/two-clock-v57-reconciliation.md)
- [Two-clock Version 5.8 verification](report/two-clock-v58.md)
- [Two-clock Version 5.8 evidence register](report/two-clock-v58-evidence.md)
- [Two-clock Version 5.8 literature register](report/two-clock-v58-literature.md)
- [Two-clock Version 5.8 manuscript reconciliation](report/two-clock-v58-reconciliation.md)
- [Two-clock Version 6.1 checkpoint](report/two-clock-v61.md)
- [Two-clock Version 6.1 literature register](report/two-clock-v61-literature.md)
- [Two-clock Version 6.1 manuscript reconciliation](report/two-clock-v61-reconciliation.md)
- [Results since Version 6.1](report/two-clock-since-v61.md)
- [Two-clock Version 7.1 verification](report/two-clock-v71.md)
- [Two-clock Version 7.1 theorem register](report/two-clock-v71-theorems.md)
- [Two-clock Version 7.1 Figure 3 diagnosis](report/two-clock-v71-figure3.md)
- [Two-clock Version 7.1 follow-up](report/two-clock-v71-followup.md)
- [Pre-review replication report](report/pre-review-replication.md)
- [Paper methodology](PAPER_METHODOLOGY.md)
- [Manuscript evidence register](MANUSCRIPT_EVIDENCE_REGISTER.md)
- [Publication manifest](PUBLICATION_MANIFEST.md)
- Paper outputs: `results/paper/`
- Paper figures: `figures/paper/`
- [Seed manifest](seeds/manifest.json)
- [Release configuration](configs/release.json)
- Machine-readable results: `results/within-bank.json`, `results/recycling.json`, `results/corridor.json`, `results/headlines.json`
- Original `76fa67aa` raw output: `results/raw/original-76fa67aa/`

Historical experiments remain labelled as historical. Corrected experiments are identified as superseding records. Original numbers are not rewritten.

The eventual research release should cite an immutable commit SHA from this branch.
