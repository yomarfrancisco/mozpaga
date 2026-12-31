# Learnability literature and originality matrix

Private research record. Full theorem text is cited only where it was actually read.

## 1. Priority assemble-to-order sources

| Source | Verified bibliographic record | Access | Relevance |
|---|---|---|---|
| Song, Xu and Liu (1999) | Jing-Sheng Song, Susan H. Xu and Bin Liu, “Order-Fulfillment Performance Measures in an Assemble-to-Order System with Stochastic Leadtimes,” *Operations Research* 47(1):131–149. DOI [10.1287/opre.47.1.131](https://doi.org/10.1287/opre.47.1.131). | Publisher abstract and bibliographic pages. Full text not accessed. Semantic Scholar marks the PDF closed. | Closest originality risk for complementary stochastic lead times. The abstract studies order-fulfilment probabilities in a capacitated ATO system. It does not, on the accessed record, state the settlement information comparison or the learnability scaling. |
| Xu (2002) | Susan H. Xu, “Dependence Analysis of Assemble-to-Order Systems,” in Song and Yao, eds., *Supply Chain Structures*, Springer, 2002, pp. 359–414. DOI [10.1007/978-1-4757-6635-6_11](https://doi.org/10.1007/978-1-4757-6635-6_11). | Bibliographic record only. The chapter PDF was not accessed. A guessed author URL returned HTTP 500. | Dependence analysis of ATO systems is the nearest dependence-ordering literature. Theorem content cannot be inferred from the title. |
| Lu, Song and Yao (2003) | Yingdong Lu, Jing-Sheng Song and David D. Yao, “Order Fill Rate, Leadtime Variability, and Advance Demand Information in an Assemble-to-Order System,” *Operations Research* 51(2):292–308. DOI [10.1287/opre.51.2.292.12781](https://doi.org/10.1287/opre.51.2.292.12781). | Publisher abstract. A guessed Columbia PDF URL returned a different paper, Liu, Liu and Yao (2004). Full text of the 2003 fill-rate paper was not accessed. | The abstract derives joint queue-length moments and covariances under common demand and stochastic lead times, and studies advance demand information. That is close to dependence and information, but the accessed abstract does not state identical-marginal path learning or shock-concentration scaling. |

Related accessed texts:

- Dayanik, Song and Xu, author manuscript “The Effectiveness of Several Performance Bounds for Capacitated Assemble-to-Order Systems,” later *Manufacturing & Service Operations Management* 5(3), 2003. Read as a bounds paper that cites Song, Xu and Liu (1999). It does not contain the settlement learnability theorem.
- Lu, Song and Yao, “Backorder Minimization in Multiproduct Assemble-to-Order Systems,” author manuscript, February 2003. Read. It studies backorders under stochastic replenishment lead times and cites the 2003 fill-rate paper as a companion. It does not compare hidden path dependence or learning rates.

## 2. Matrix

| Paper | Physical mismatch | Dependence ordering | Identical-marginal information comparison | Shock concentration versus learning rate | Economic regret versus reusable-resource scale | Direct implication of our theorem |
|---|---|---|---|---|---|---|
| Song, Xu and Liu (1999) | Not verified; full text unread | Not verified | Not found in the abstract | No | No | Cannot be claimed |
| Xu (2002) | Not verified; full text unread | Title indicates dependence analysis; theorem unread | Not verified | No | No | Cannot be claimed |
| Lu, Song and Yao (2003) | Not verified; full text unread | Abstract mentions covariances of component queues | Abstract mentions advance demand information, not identical path marginals | No | No | Cannot be claimed |
| Tchen (1980) | No | Yes, concordance | No | No | No | Implies the single-unit concordance ranking only |
| Blackwell (1953) | No | No | Finer information cannot hurt | No | No | Implies non-negative value of joint information, not its size |
| Joulani, György and Szepesvári (2013) | No | No | No | Delayed feedback raises regret | Bandit regret, not settlement throughput | Does not imply the two-clock premium |
| Clustered-feedback bandit papers, including the dependent-arms literature | No | No | No | Yes, information can scale with clusters rather than arms | Classification or arm regret | Closest learning analogy; different reward and resource model |
| Batched and delayed bandits | No | No | No | Batch size reduces decision frequency | Arm regret | Analogy only |

## 3. Closest prior theorem

The closest accessed theorem remains Blackwell comparison: joint observations are a finer experiment than marginal observations, so an optimal policy cannot be harmed by seeing the joint. That theorem does not compute \(0.11n\), does not order mismatch by cluster size, and does not connect shock concentration to the number of independent settlement observations.

The closest unread risk remains Xu (2002) and the Song–Xu–Liu / Lu–Song–Yao ATO papers. Until those full texts are read, Version 5 should not claim that the dependence or information results are absent from assemble-to-order theory.

## 4. Originality rule

No originality is claimed from payment terminology. The candidate contribution is the restricted settlement comparison: identical marginal clocks, hidden dependence, complementary reusable resources, and the joint scaling of information value and observation count. That candidate remains subject to the unread ATO texts.
