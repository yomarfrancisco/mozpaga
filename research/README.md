# PAGA research package

This directory is the reproducible research record for the current milestone.

The production engine remains in `functions/src/engine/`. Research simulators sit beside the existing corridor simulator. They are excluded from the Functions production compile.

The shared router `correlatedRouter.ts` is compiled. It still defaults to last-path remainder. Experimental residual modes remain in that compiled module. The live desk and `runLiveDeskEngine` do not select them.

All numerical findings in this package are exploratory. They use development seeds. Evaluation seeds 7000–7099 stay closed.

## Commands

```bash
pnpm install
pnpm --dir functions install

pnpm research:smoke
pnpm research:demo
pnpm research:reproduce
pnpm research:figures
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
| `pnpm compare` | Historical unpaired 20.7% table |

`pnpm research:reproduce` writes the raw files. A fresh checkout does not need pre-existing output files.

Routine CI runs `pnpm test`, including the research regression tests. The longer experiments stay outside CI.

## Runtime and environment

Recorded on this release branch:

- Node.js 22 is the CI runtime. Local reproduction also succeeded on Node.js 23.3.0.
- pnpm 10.16.0
- `pnpm research:smoke`: a few seconds
- `pnpm research:within-bank`: about 40 seconds
- `pnpm research:admission`: about 10 seconds
- `pnpm compare` and `pnpm compare:paired`: about 10 seconds together on this machine
- `pnpm research:reproduce`: typically under two minutes after install

No production credentials are required.

## Record

- [Inventory](INVENTORY.md)
- [Methodology](METHODOLOGY.md)
- [Results register](RESULTS_REGISTER.md)
- [Technical report](report/value-of-information.md)
- [Publication manifest](PUBLICATION_MANIFEST.md)
- [Seed manifest](seeds/manifest.json)
- [Release configuration](configs/release.json)
- Machine-readable results: `results/within-bank.json`, `results/recycling.json`, `results/corridor.json`, `results/headlines.json`
- Original `76fa67aa` raw output: `results/raw/original-76fa67aa/`

Historical experiments remain labelled as historical. Corrected experiments are identified as superseding records. Original numbers are not rewritten.

The eventual research release should cite an immutable commit SHA from this branch.
