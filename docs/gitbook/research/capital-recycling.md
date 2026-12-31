---
description: "How recovered working capital can be reused, and what currently limits reliable redeployment."
---

# Capital recycling

Working capital can return before or after the beneficiary is paid. Recovered capital is reusable in the current simulator because recovery is final. The simulator has no refunds or post-recovery losses.

The exposure cap counts outstanding customer obligations. It does not count deployed capital. A full obligation book can refuse a new invoice while liquid cash remains.

At opening capital 30, learned customer-first settlement with cap 26 is 131.975 at aggregate amount reliability 0.998487. Cap 30 settles 148.900 at aggregate amount reliability 0.989862. Aggregate lower bounds resample complete episodes. Mean episode reliability is a separate measure.

Settlement near five times the cap follows from five banking days, morning arrivals and immediate refusal. Capital is reused across days. Intraday reuse is limited by the obligation cap and the arrival window.

Informed policies can raise reliable settlement as opening capital rises. Learned 99% settlement stays near 132 until customer and recovery clocks support a larger book.

Reproduce with `pnpm research:admission`.
