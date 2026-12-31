# PAGA research package

This directory is the reproducible research record for the current milestone.

The production engine remains in `functions/src/engine/`. Research simulators sit beside the existing corridor simulator. They are excluded from the Functions production compile. Live payment assignment does not import them.

All numerical findings in this package are exploratory. They use development seeds. Evaluation seeds 7000–7099 stay closed.

## Commands

```bash
pnpm install
pnpm --dir functions install

pnpm research:demo
pnpm research:paired
pnpm research:allocation
pnpm research:within-bank
pnpm research:admission
pnpm research:figures
pnpm compare
```

| Command | Purpose |
|---|---|
| `pnpm research:demo` | Short deterministic demonstration on two development seeds |
| `pnpm research:paired` | Paired corridor comparison and historical table |
| `pnpm research:allocation` | Remainder, certificate and hybrid allocation checks |
| `pnpm research:within-bank` | Within-bank path experiments |
| `pnpm research:admission` | Admission, recovery and capital-recycling experiments |
| `pnpm research:figures` | Rebuild figures from recorded results |
| `pnpm compare` | Historical unpaired 20.7% table |

Routine CI runs `pnpm test`, including the research regression tests. The longer experiments stay outside CI.

## Record

- [Inventory](INVENTORY.md)
- [Methodology](METHODOLOGY.md)
- [Results register](RESULTS_REGISTER.md)
- [Technical report](report/value-of-information.md)
- [Seed manifest](seeds/manifest.json)
- [Release configuration](configs/release.json)

Historical experiments remain labelled as historical. Corrected experiments are identified as superseding records. Original numbers are not rewritten.
