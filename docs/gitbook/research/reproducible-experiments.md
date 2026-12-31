---
description: "Commands to reproduce the synthetic research findings without production credentials."
---

# Reproducible experiments

Clone the repository, install dependencies and run the research commands. No production credentials or live PAGA systems are required.

```bash
pnpm install
pnpm --dir functions install
pnpm research:smoke
pnpm research:reproduce
```

| Command | Purpose |
|---|---|
| `pnpm research:smoke` | Short demonstration and boundary tests |
| `pnpm research:reproduce` | Headline results, machine-readable records and figures |
| `pnpm research:demo` | Short demonstration on two development seeds |
| `pnpm compare` | Historical unpaired table |
| `pnpm research:within-bank` | Within-bank path, clone, diversity and interaction experiments |
| `pnpm research:admission` | Admission, recovery and recycling experiments |
| `pnpm research:figures` | Figures from recorded machine-readable results |

Development corridor seeds are 1000–1199. Development within-bank seeds are 1000–1039. Evaluation seeds 7000–7099 stay closed.

Routine CI runs the deterministic research tests. Longer experiments stay outside CI.

The full record is in [`research/`](https://github.com/yomarfrancisco/mozpaga/tree/research/value-of-information-release/research).
