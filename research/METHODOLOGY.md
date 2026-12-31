# Methodology

This milestone records exploratory simulation research. It does not report live production performance.

## Environments

Two synthetic environments are used.

The corridor simulator is the historical three-path world: bank-a, bank-b and rail. It supports the original controller comparison, paired re-evaluation, allocation diagnostics and continuous-demand experiments.

The within-bank world uses two banks and two paths per bank by default. Bank liquidity is shared. Paths can differ in access, customer time, recovery time and queue treatment. Hidden capacities and clocks stay inside the episode runner.

Manuscript specifications are `archived`, `manuscript-v2` and `manuscript-v2-ledger`. Version 3 recommends `manuscript-v2-ledger`. Definitions, estimators and source locations are in [PAPER_METHODOLOGY.md](PAPER_METHODOLOGY.md).

## Clocks

Customer delivery time is the time from acceptance to beneficiary payment.

Capital recovery time is the time from funding to returned working capital.

The customer deadline used in the current within-bank experiments is acceptance plus 18 hours. The deadline does not reset on delay or reroute.

These clocks can diverge. A path can pay the customer quickly and recover capital slowly, or the reverse.

## Capital and obligations

Opening working capital is proprietary settlement cash.

Deployed capital is cash that has left the liquid balance and has not yet recovered.

Outstanding customer obligations are accepted invoices that are not yet fully paid.

Capital recovery and customer fulfilment are distinct events. In the current simulator, recovery is final. Refunds, failed post-recovery settlement and contingent reroute capital are absent.

## Admission

Accept-all admits every arriving invoice.

Commitment-safe is the historical capital-coverage rule. It counts funded unrecovered amounts whose acceptance time plus 12 hours falls inside the new invoice window.

Exposure-cap limits the sum of outstanding customer obligations.

Exposure-defer and recycle-safe are later experimental alternatives. They are recorded as negative or incomplete reliability results where they miss the 99% requirement.

## Information

Learned policies observe settlement outcomes and estimated clocks.

Clairvoyant-current policies observe current hidden path state.

Oracle flags grant perfect knowledge of one component at a time: customer clocks, recovery clocks or capacity.

Physical feasibility references are planning bounds. They are not deployable policies.

## Seeds

Development corridor seeds are 1000–1199.

Development within-bank seeds are 1000–1039.

Evaluation seeds 7000–7099 stay closed.

## Reliability

The primary commercial requirement is 99% for both accepted amount and accepted invoice count.

Thresholds use unrounded values.

Aggregate amount-weighted reliability is total on-time amount divided by total accepted amount.

Aggregate invoice-count reliability is total on-time invoices divided by total accepted invoices.

Mean episode reliability is the average of episode-level ratios. It is a separate measure.

Aggregate lower bounds resample complete episodes and recompute the aggregate numerator and denominator in each bootstrap draw. Pairing is preserved for policy differences. Dependence within an episode is preserved.

A zero-failure sample can produce a bootstrap lower bound of 1. That sample does not establish population reliability of 1.

Observed feasibility on 40 development episodes is distinct from statistically established reliability.

The `76fa67aa` release reported aggregate point estimates beside mean-episode bootstrap lower bounds. The original raw file is retained. Current lower bounds use the aggregate estimand.

## Historical and corrected records

`pnpm compare` reproduces the historical unpaired table.

`pnpm compare:paired` is the corrected paired comparison.

The historical 20.7% figure is preserved with its limitations. It is not silently replaced.
