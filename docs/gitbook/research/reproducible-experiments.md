---
description: "Commands to reproduce the synthetic research findings without production credentials."
---

# Reproducible experiments

Clone the repository, install dependencies and run the research commands. No production credentials or live PAGA systems are required.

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
| `pnpm research:demo` | Short demonstration on two development seeds |
| `pnpm compare` | Historical unpaired table |
| `pnpm research:paired` | Historical table and paired comparison |
| `pnpm research:allocation` | Remainder and certificate checks |
| `pnpm research:within-bank` | Within-bank path experiments |
| `pnpm research:admission` | Admission, recovery and recycling experiments |
| `pnpm research:figures` | Figures from recorded results |

Development corridor seeds are 1000–1199. Development within-bank seeds are 1000–1039. Evaluation seeds 7000–7099 stay closed.

Routine CI runs the deterministic research tests. Longer experiments stay outside CI.

The full record is in [`research/`](https://github.com/yomarfrancisco/mozpaga/tree/main/research).
