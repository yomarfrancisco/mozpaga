# The Value of Information in Payment Networks with Hidden Liquidity and Reusable Capital

Provisional technical working paper.

Status: exploratory research milestone. Development seeds only. Evaluation seeds 7000–7099 remain closed.

## Abstract

PAGA settles invoice-backed payments through banks whose liquidity is hidden. This report asks how much additional reliable settlement a payment network can achieve with unchanged underlying bank liquidity and working capital by learning heterogeneous account-rail path behaviour.

The current evidence is synthetic. Path information has commercial value when paths differ and the allocator can use those differences. Shared bank liquidity, customer deadlines, capital recovery and admission constraints determine whether that information becomes reliable throughput. Extra working capital has high informed value and little learned 99% value until customer and recovery clocks are known well enough to enlarge the reliable book.

## 1. Research question

How much additional reliable settlement can a payment network achieve with unchanged underlying bank liquidity and working capital by learning heterogeneous account-rail path behaviour?

A second question follows from the capital experiments: how much additional reliable settlement can PAGA generate from a marginal increase in working capital, and what prevents recovered capital from being safely redeployed?

## 2. Distinctions

These quantities are economically distinct.

**Shared institutional liquidity.** A bank pool funds every path that draws on that bank. Two paths cannot spend the same pool twice.

**Individual account-rail access.** A path can have a tighter access cap than the bank pool. Executable amount is limited by the path, the shared pool, receiving-account constraints and remaining working capital.

**Customer delivery time.** Time from acceptance to beneficiary payment. The current within-bank deadline is acceptance plus 18 hours.

**Working-capital recovery time.** Time from funding to returned settlement cash. Recovery can precede or follow customer payment.

**Outstanding capital exposure.** Working capital that has been deployed and not yet recovered.

**Outstanding settlement obligations.** Accepted customer invoices that are not yet fully paid.

**Admission and commercially reliable throughput.** Admission decides which invoices become obligations. Reliable throughput is on-time settlement subject to a 99% requirement on accepted amount and accepted invoice count.

Capital recovery does not by itself fulfil the customer commitment. Customer payment does not by itself restore working capital.

## 3. Formal and numerical claims

The following are treated as mathematical or accounting identities in the simulator:

- Shared resources cannot be spent twice.
- The customer clock starts at acceptance and does not reset.
- Aggregate amount reliability equals total on-time amount divided by total accepted amount.

The following are numerical or empirical:

- All settlement totals, reliability ratios and paired intervals in this report.
- Physical day-bounds and offline-day plans.
- Learned clock estimates.

Optimality certificates on the enumerated candidate set are restricted numerical diagnostics. They are not global optimality proofs.

## 4. Environments

The historical corridor world has three paths: bank-a, bank-b and rail.

The within-bank world has two banks. Default pools are 80 and 70. Strong heterogeneity uses path access 55, 35, 50 and 30. Customer hours are 6, 16, 7 and 15. Recovery hours are 14, 6, 13 and 7. Fast customer paths can therefore be slow to recover capital.

Demand arrives in the morning of each banking day. Episodes contain five banking days. Mean presented demand is 308.68.

## 5. Historical controller comparison

The historical command `pnpm compare` reproduces Policy B 0.902 and SAC 1.088, a 20.7% relative difference. Policy 0 scores 0.984 on that same command.

That comparison used one shared random stream and a mixed-currency capital denominator. Policy B is a threshold heuristic. It sets reserves, replenishment and route budgets from the current capacity belief.

The paired re-evaluation uses independent demand, bank shocks and message draws, and reports capital sources separately. On proprietary ZAR plus reserve, Policy B settles 2.741 per unit of working capital and SAC settles 3.257. The paired difference is 0.516 [0.445, 0.586]. Sequential Policy 0 settles 3.779 on the same metric.

The historical 20.7% figure remains a historical simulator result. The paired comparison is the corrected record. Neither result is a live production claim. The two comparisons use different capital denominators and are shown in separate panels.

![Historical and paired corridor comparisons](../figures/08-comparative-policy-performance.svg)

## 6. Allocation

Last-path remainder can depend on path order. Symmetric remainder removes that dependence on tied cases. Hybrid search is experimental. The shared router module is compiled with those experimental modes present, and it defaults to last-path remainder. The live desk and `runLiveDeskEngine` do not select an experimental residual mode. Live routing keeps last-path remainder.

A zero gap on the enumerated candidate set is not a Proposition 2 bound on the full feasible set.

## 7. Path information

![Shared liquidity and heterogeneous path architecture](../figures/01-shared-liquidity-architecture.svg)

![Customer payment and capital recovery timelines](../figures/02-customer-recovery-timelines.svg)

Under accept-all and customer-first allocation, path learning matches bank learning when paths are homogeneous: both settle 191.10. Under weak heterogeneity, path learning settles 210.13 against 163.82 for bank learning, paired difference 46.30 [40.85, 51.75]. Under strong heterogeneity, customer-first path learning settles 107.13 against 105.67, paired difference 1.45 [-3.07, 5.97].

The strong-heterogeneity result is a negative finding for customer-first allocation. Fast customer paths recover capital slowly. Customer-first ranking locks capital into those paths.

The central comparison is the interaction between information granularity and allocation objective. On strong heterogeneity the four combinations without exploration are:

- Bank-level information and customer-first allocation: 105.675
- Path-level information and customer-first allocation: 107.125
- Bank-level information and recovery-aware allocation: 134.875
- Path-level information and recovery-aware allocation: 187.250

The paired difference-in-differences is 50.92 [40.99, 60.86]. Recovery-aware ranking with exploration settles 182.350 with path learning against 134.875 with bank learning, paired difference 47.48 [39.48, 55.47]. The corresponding difference-in-differences is 46.02 [36.77, 55.28]. Exploration is a separate factor from recovery-aware ranking.

Homogeneous paths remain a null control without exploration. Favouritism switch remains a negative customer-first path-learning result.

![Information granularity and allocation objective](../figures/03-information-allocation-interaction.svg)

`path-clone-3` copies an existing fast-customer path on the same bank pools. `path-diversity-3` adds an economically distinct path on the same pools. `bank-diversity-3` adds a third bank and therefore changes aggregate bank liquidity.

Recovery-aware path learning without exploration settles 187.250 on the strong 2x2 world, 187.225 with a cloned path, 221.000 with a diverse extra path, and 209.100 with an added bank. The clone difference versus strong 2x2 is -0.03 [-6.36, 6.31]. The diversity difference is 33.75 [24.41, 43.09]. With exploration the corresponding path totals are 182.350, 171.475, 227.950 and 217.825.

Customer-first path settlement does not rise when a diverse extra path is added: 103.58 against 107.13.

![Cloned paths, diverse paths, and an added bank](../figures/04-identical-versus-diverse-paths.svg)

Path learning fails when treatment switches. On favouritism switch, path learning settles 116.33 against 123.67 for bank learning. Recent memory of the last 12 observations raises path settlement to 160.13.

These accept-all experiments measure information and allocation. They do not meet the 99% commercial reliability requirement.

## 8. Admission, reliability and reusable capital

The historical commitment-safe rule counts funded unrecovered amounts whose acceptance time plus 12 hours falls inside the new invoice window. For an already accepted invoice that timing test is non-binding. The audit recorded a false-predicate count of 0.00. The estimate starts from acceptance. Unfunded accepted amounts are not counted as recoveries. Overdue unrecovered amounts still count. The same in-flight amount can support several later checks. Recovery uncertainty is absent.

The exposure cap counts outstanding customer obligations. At capital 70 and cap 30, invoices were refused while 40–49 liquid remained.

At capital 30, learned customer-first with cap 26 settles 131.975 at aggregate amount reliability 0.998487 and aggregate count reliability 0.998544. The aligned aggregate amount lower bound is 0.995420. Cap 30 settles 148.900 at aggregate amount reliability 0.989862. The earlier 99% label for cap 30 used rounded mean episode reliability. The `76fa67aa` lower bounds used mean episode ratios; those original values are preserved.

Settlement near five times the cap is structural. There are five banking days, demand arrives in hours 0–7, and refusals are immediate. Cap 30 customer-first had 1.003 intraday turns and 5.014 interday turns. Of 150.43 deployed, 120.42 was redeployed after the opening capital. Reuse across days occurs. The daily obligation ceiling fills during the morning arrival window.

Deferral raised on-time amount and missed 99%. Recycle-safe admission also missed 99%.

![Admission volume versus customer reliability](../figures/07-admission-volume-versus-reliability.svg)

## 9. Marginal value of working capital

![Reliable settlement versus opening capital](../figures/05-reliable-capital-throughput-frontier.svg)

![Learned versus informed capital productivity](../figures/06-learned-versus-informed-productivity.svg)

With a comparable cap grid, the best observed informed customer-first 99% books remain 151.425 at capital 30, 224.625 at 45, 280.725 at 70 and 306.675 at 90. Learned observed 99% settlement stays near 132. Those caps were reselected from the recorded grid. Confidence-bound qualification is stricter: zero-failure informed samples at capital 30 and 45 are observed 99% books, but they do not establish a confidence bound.

The earlier capital-70 plateau near 150 was largely an exposure-cap restriction. After the grid is equalised, the remaining gap is informational. At capital 70 and cap 60, learned settlement is 269.125 at aggregate amount reliability 0.955021. Perfect customer clocks reproduce the informed 280.725. Perfect recovery clocks reach 278.425. Perfect capacity estimates leave the learned result unchanged.

Marginal informed settlement from additional capital is therefore large in this environment. Marginal learned 99% settlement is near zero until clocks support a larger reliable book.

## 10. What is economic and what is experimental

Real constraints in this simulator:

- Shared bank pools and path access caps
- Separate customer and recovery clocks
- The 18-hour customer deadline
- Morning demand arrival and five banking days
- The need to keep accepted obligations reliable

Experimental artefacts identified and corrected or qualified:

- Historical unpaired comparison
- Mixed-currency capital denominator
- Policy B described as look-ahead
- Order-dependent remainder
- Restricted optimality certificates
- Non-binding historical coverage timing test
- Unequal exposure-cap grids
- Rounded reliability classification
- Earlier one-reuse physical ceiling

## 11. Limitations

The environments are synthetic and small. Evaluation seeds remain closed. The simulator has no refunds, no post-recovery losses and no live bank operations. Learned policies in these experiments are research estimators, not production routers. SAC is not retrained here. No live allocation change is proposed as an implemented result.

## 12. Unresolved questions

- Whether path-level live evidence can be joined onto a stable account-rail key
- Whether a commercially reliable learner can enlarge the obligation book as capital rises
- How admission should treat contingent reroute capital once those risks exist in the environment
- Whether the paired corridor ranking survives the closed evaluation set

## 13. Reproduction

See [research/README.md](../README.md), [RESULTS_REGISTER.md](../RESULTS_REGISTER.md) and [PUBLICATION_MANIFEST.md](../PUBLICATION_MANIFEST.md). Headline results can be regenerated with `pnpm research:reproduce`.
