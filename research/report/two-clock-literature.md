# Two-clock literature and novelty assessment

Version 5 checkpoint. Private research record. Not a public performance claim.

This note records what was actually read. Where a full paper could not be accessed, the gap is stated. Theorem content is not inferred from an abstract.

## 1. Access record

| Source | Access |
|---|---|
| Little (1961), *Operations Research* 9(3):383–387 | Full text of a reproduction of the paper, including Theorem 1. DOI [10.1287/opre.9.3.383](https://doi.org/10.1287/opre.9.3.383). |
| Blackwell (1953), *Annals of Mathematical Statistics* 24(2):265–272 | Full text, Project Euclid PDF. DOI [10.1214/aoms/1177729032](https://doi.org/10.1214/aoms/1177729032). |
| Zhang and Cheung, arXiv:2212.02855 | Full arXiv text, including the model definition and Theorem 4.1. [https://arxiv.org/abs/2212.02855](https://arxiv.org/abs/2212.02855). |
| Gong, Goyal, Iyengar, Simchi-Levi, Udwani and Wang (2022) | Publisher abstract only. Full theorem text was not accessed. DOI [10.1287/mnsc.2021.4134](https://doi.org/10.1287/mnsc.2021.4134). |
| Goyal, Iyengar and Udwani (2025) | Publisher abstract only. Full theorem text was not accessed. DOI [10.1287/opre.2021.0695](https://doi.org/10.1287/opre.2021.0695). |
| Baek and Ma (2022) | Publisher abstract only. Full theorem text was not accessed. DOI [10.1287/opre.2022.2282](https://doi.org/10.1287/opre.2022.2282). |
| Chen, Levi and Shi (2017) | Author manuscript and publisher abstract, including Theorems 1 and 2. DOI [10.1111/poms.12672](https://doi.org/10.1111/poms.12672). |
| Tchen (1980), *Annals of Probability* 8(4):814–827 | Full text, including Theorem 1. DOI [10.1214/aop/1176994668](https://doi.org/10.1214/aop/1176994668). |
| Kelly (1991), *Annals of Applied Probability* 1(3):319–378 | The 1991 paper PDF was not accessed. Kelly’s lecture notes restating the loss-network product form and Erlang fixed point were accessed: [https://www.statslab.cam.ac.uk/~fpk1/STOCHNET/LNSN/book.pdf](https://www.statslab.cam.ac.uk/~fpk1/STOCHNET/LNSN/book.pdf). |
| Flatto and Hahn (1984) | Publisher abstract only. DOI [10.1137/0144074](https://doi.org/10.1137/0144074). |
| Bech and Garratt (2003) | Full paper not accessed. Publisher page is restricted. The Danmarks Nationalbank working-paper page gave only the abstract. DOI [10.1016/S0022-0531(03)00016-4](https://doi.org/10.1016/S0022-0531(03)00016-4). |
| Martin and McAndrews (2008) | NY Fed Staff Report 282, the working-paper version of the published article. [https://www.newyorkfed.org/research/staff_reports/sr282.html](https://www.newyorkfed.org/research/staff_reports/sr282.html). |
| Joulani, György and Szepesvári (2013) | Full ICML text. [http://proceedings.mlr.press/v28/joulani13.html](http://proceedings.mlr.press/v28/joulani13.html). |

## 2. Literature matrix

### Little (1961)

What it proves. Theorem 1: under strict stationarity, finite means, and metric transitivity of the interarrival process, \(L=\lambda W\) holds with probability 1 as a sample-path identity of the long-run averages.

Overlap. A single-unit desk with continuous demand and holding time \(\max(C,R)\) is a one-server system. The long-run settlement rate \(1/\mathbb E[\max(C,R)]\) is Little’s law with \(L=1\).

Does it imply our results? It implies the single-unit rate formula once the effective holding time is identified as \(\max(C,R)\). It does not compare dependence structures, information structures, or two finite inventories.

Status. Established result. The single-unit rate comparison is a straightforward corollary.

### Blackwell (1953)

What it proves. For experiments with a common parameter set, one experiment is more informative than another if and only if it yields a weakly larger attainable set in every decision problem. Equivalence with the Bohnenblust–Shapley–Sherman comparison is proved, including infinite outcome spaces. Theorem 1 records the standard-measure characterisation.

Overlap. Bank-level, path-marginal and path-joint observations are experiments about latent path laws. A finer experiment cannot reduce the value of an optimal policy.

Does it imply our results? It implies that joint-clock information cannot hurt an optimal policy. It does not compute the settlement value of that information, and it does not say when the value is strictly positive.

Status. Established result. Strict positivity in the settlement problem remains a separate calculation.

### Zhang and Cheung, arXiv:2212.02855

What it proves. The model allows several reusable resource types. For each customer type \(j\) and action \(k\), consumption amounts \(A_{ijk}\) and durations \(D_{ijk}\) may be arbitrarily correlated, and the relevant occupancy is \(v_{ijk}=\mathbb E[A_{ijk}D_{ijk}]\). Theorem 4.1 gives a high-probability guarantee for the iMWU algorithm against an offline benchmark, with approximation factor \(1-3\sqrt{\xi\log(|\mathcal I_c|/\xi)}\) and an additive \(O(\log T/\sqrt T)\) term, under Assumption 4.

Overlap. Two resources, correlated holding times, and online allocation are already inside this model. Introducing a second resource is therefore not a novelty claim.

Does it imply our results? The paper studies near-optimal online allocation when the arrival law is unknown. It does not compare two information structures that know the same marginal duration laws and differ only in the joint law of two release clocks. It does not derive the mismatch identity \(\mathbb E[\min(X_C,X_R)]\), the pooling limit, or the common-shock first-order gap.

Status. Established multi-resource reusable allocation result. Our two-resource accounting is a special case of that modelling language. The information comparison is not implied by Theorem 4.1.

### Gong et al. (2022), Goyal et al. (2025), Baek and Ma (2022)

What the accessed abstracts state. Gong et al. report a myopic \(1/2\)-competitive guarantee when usage depends only on the product, and impossibility of a nontrivial competitive ratio when usage depends on user type. Goyal et al. report a \((1-1/e)\) guarantee for large capacity and known usage laws. Baek and Ma report an approximation ratio \(1/(2(1+L'))\) after bifurcating structured and unstructured reusable constraints.

Overlap. Reusable capacity, online arrivals, known or unknown usage laws.

Does it imply our results? The abstracts do not state a comparison of marginal and joint clock information, nor a two-clock mismatch theorem. Full theorem texts were not accessed, so this assessment is limited to the abstracts and remains open to independent literature review.

Status. Claims requiring independent literature review for any stronger implication.

### Chen, Levi and Shi (2017)

What it proves. For a single reusable resource with advance reservations, the \(\varepsilon\)-CSP policy has a finite revenue-loss bound (Theorem 1) and is asymptotically optimal at a rate arbitrarily close to \(1/\sqrt n\) under linear scaling (Theorem 2). The author manuscript applies Little’s law to mean occupancy.

Overlap. Reusable capacity, admission control, large-system optimality.

Does it imply our results? The model has one resource type. It does not separate customer exposure from capital recovery.

Status. Established single-resource result.

### Tchen (1980)

What it proves. For bivariate laws with fixed marginals, greater concordance is equivalent to pointwise dominance of the joint distribution functions (Theorem 1). Expectations of superadditive functions are monotone in that order.

Overlap. \(\max(c,r)\) is submodular and \(\min(c,r)\) is supermodular. With fixed marginals, greater concordance of \((C,R)\) lowers \(\mathbb E[\max(C,R)]\).

Does it imply our results? It implies the single-unit dependence ranking. It does not by itself give the finite-inventory mismatch formula or the information value.

Status. Established result. The single-unit dependence comparison is a straightforward corollary.

### Kelly loss networks

What the accessed notes prove. A call that simultaneously holds several resources is blocked if any required resource is unavailable. The stationary distribution has product form on the feasible set, and large networks admit an Erlang fixed point.

Overlap. Simultaneous consumption of complementary resources, loss rather than queueing, blocking when any resource is exhausted.

Does it imply our results? Simultaneous holding is already the loss-network primitive. The notes assume a common holding time for the call. They do not separate two release clocks with a general joint law.

Status. Established complementary-resource result. Separate release clocks are an additional modelling step. Independent literature review of the 1991 paper itself is still required, because the paper PDF was not accessed.

### Flatto and Hahn (1984)

What the abstract states. A job places two demands on two independent servers. The paper derives the equilibrium generating function for the joint queue lengths.

Overlap. Fork-join synchronisation: a job completes when both tasks complete.

Does it imply our results? The abstract does not state a dependence comparison with fixed marginal service laws. The full paper was not accessed.

Status. Closest synchronisation model. Independent literature review required.

### Bech and Garratt (2003)

What was accessed. Only the working-paper abstract: banks’ intraday settlement timing depends on the central bank’s credit regime, producing a prisoner’s dilemma or a stag hunt.

Overlap. Intraday liquidity and payment settlement.

Does it imply our results? No theorem from this paper is used. The full text was not accessed.

Status. Institutional background only. Independent literature review required.

### Martin and McAndrews (2008), Staff Report 282

What it proves. In the working paper, participants trade delay cost against intraday borrowing cost. A liquidity-saving mechanism can raise or lower welfare relative to pure RTGS, depending on design and parameters.

Overlap. Payment settlement, delay, scarce intraday liquidity.

Does it imply our results? The model is a strategic settlement game among banks. It does not study path-level joint customer and recovery clocks on a funding desk.

Status. Established payment-system result, different object.

### Joulani, György and Szepesvári (2013)

What it proves. Delayed feedback increases regret multiplicatively in adversarial problems and additively in stochastic problems. Meta-algorithms and delayed UCB variants are given.

Overlap. Settlement clocks are delayed and censored feedback.

Does it imply our results? The paper studies learning regret under delay. It does not compare marginal and joint clock observations for a two-resource desk.

Status. Established delayed-feedback result. Relevant to the later learning stage, not to the present checkpoint theorems.

## 3. What remains unresolved in the literature, relative to this checkpoint

The following statements are not implied by the sources actually read.

1. A settlement desk whose two resources release at possibly different times, with a general joint law.
2. The value of knowing that joint law when every marginal law is already known.
3. The distinction between independent invoice shocks, whose relative mismatch vanishes, and common bank shocks, whose relative mismatch remains first order.
4. The binding-resource conditions under which joint-clock information has zero value.

These are the candidate distinctive claims. They are specialised applications of Little’s law, concordance ordering, complementary resources and Blackwell comparison. They are not a new general theory of reusable resources.

## 4. Originality classification

| Claim | Classification |
|---|---|
| \(L=\lambda W\) | Established |
| Concordance lowers \(\mathbb E[\max(C,R)]\) for fixed marginals | Straightforward corollary of Tchen, using submodularity of \(\max\) |
| Single-unit rates \(2/3\) and \(1/2\) | Straightforward corollary |
| Simultaneous consumption of two resources | Established in loss networks and multi-resource reusable allocation |
| Two-window identity \(\mathbb E[Y]=(\mathbb E X_C+\mathbb E X_R-\mathbb E\|X_C-X_R\|)/2\) | Elementary identity; the settlement interpretation is the application |
| Independent shocks: relative mismatch \(O(n^{-1/2})\) | Standard binomial fluctuation, applied here |
| Common shocks: relative mismatch remains \(1/2\) in the crossed environment | Proved in this checkpoint; not found in the accessed sources |
| Strict value of joint-clock information with identical known marginals | Proved in a finite example; novelty requires independent literature review |
| Binding-clock zero-value conditions | Proved in the two-window model; general many-window form unproved |

## 5. Honest assessment

The strongest safe statement is negative on broad novelty and positive on a narrower comparison. Multi-resource reusable allocation, complementary holding, Little’s law and concordance ordering are established. The remaining candidate contribution is the settlement comparison: identical marginal clocks can hide different joint laws, those joints change complementary availability, pooling removes the relative effect only under independent shocks, and joint-clock information can have strictly positive value over exact marginal information until one resource is slack or both inventories cover the horizon.
