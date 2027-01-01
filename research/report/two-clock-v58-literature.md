# Two clocks: Version 5.8 literature and originality register

Private research record. Full text was used only where this pass actually opened it. An abstract is not treated as a theorem comparison.

## Claim matrix

| Claim | Assessment |
|---|---|
| A. General allocation identity and concentration threshold | Not found in the accessed literature. Elementary once the shared-shock outcome table is written. Economically specific to pooled cash and exposure. |
| B. Assignment-information premium | Not found as this formula. It is the informed-minus-prior gap from claim A under a symmetric prior and swap-invariant \(c\). |
| C. Adaptive affinity bound | Affinity and classification-error bounds are established methods. The stated bound is an application to this concentrating learner, and it uses the symmetric signal law. |
| D. Exact two-unit optimal learning solution | Not found. Feldman gives the one-unit posterior-leader rule for a different bandit. The two-unit split, pooled releases and recycling state are additional. |
| E. Value of fixed-path history under switching | Blackwell comparison and filtering of a two-state chain are established. The premium formula is an application of claim A to that filter. |
| F. Observation-breadth interval | The economic comparison was not found. The certificate uses Markov dominance, Blackwell garbling and finite rational arithmetic. |
| G. Independent-type probing threshold | Value of a second observation is a familiar experimentation trade-off. The displayed threshold uses this model's allocation cost. It is not a new general probing theorem. |

Strongest defensible original contribution: the observation-breadth comparison under switching, stated as a sufficient certified interval, together with the allocation identity that prices dependence through \(c\). The identity is mathematically elementary and was not located as a prior result. The two-unit closed form is the most specialised exact learning result, but it is tied to one pair of laws.

## Sources

### Feldman (1962)

- Reference: D. Feldman, Contributions to the two-armed bandit problem, *Annals of Mathematical Statistics* 33(3):847–856, 1962. https://doi.org/10.1214/aoms/1177704454
- Full text: yes, the publisher page extract, including the summary and the finite-horizon argument.
- Relevant result: for the generalised two-armed bandit with known laws up to assignment, the rule that selects the arm with posterior probability at least \(1/2\) of being correct is optimal. One experiment is observed at each stage.
- Overlap: the one-unit persistent desk is this identification problem.
- Relation: the one-unit myopic rule follows the Feldman problem. Split capital, pooled cash and exposure, and the breadth comparison do not.
- Priority: no unresolved conflict for claims A, B, D, F or G. Claim C and the one-unit learner are applications.

### Lai and Robbins (1984, 1985)

- References: T. L. Lai and H. Robbins, Optimal sequential sampling from two populations, *PNAS* 81(4):1284–1286, 1984, https://doi.org/10.1073/pnas.81.4.1284. T. L. Lai and H. Robbins, Asymptotically efficient adaptive allocation rules, *Advances in Applied Mathematics* 6:4–22, 1985, https://doi.org/10.1016/0196-8858(85)90002-8. A related 1984 chapter is Asymptotically optimal allocation of treatments in sequential experiments, in *Design of Experiments, Ranking and Selection*, Marcel Dekker, 127–142.
- Full text: not accessed in this pass. The PNAS page returned the abstract only, and the PDF fetch was refused. The 1985 pages returned bibliographic records, not the paper body. The Dekker chapter was not opened.
- What remains unknown: the exact bounded-regret statements in the 1984 chapter, which Bubeck, Perchet and Rigollet cite for the permutation case.
- Relation: the accessed abstracts concern unknown arm means and logarithmic regret, or a known average of two normal means. They do not state claims A–G.
- Priority: unresolved only in the limited sense that the 1984 chapter was not read. No accessed statement undermines the paper's results.

### Bubeck, Perchet and Rigollet (2013)

- Reference: S. Bubeck, V. Perchet and P. Rigollet, Bounded regret in stochastic multi-armed bandits, COLT 2013, PMLR 30:122–134. https://proceedings.mlr.press/v30/Bubeck13.pdf
- Full text: yes.
- Relevant results: Theorem 1 gives bounded regret when the optimal mean and the gap are known, equivalently when two arm laws are known up to permutation. Theorems 5 and 6 give matching lower bounds. The authors state that the proof of Theorem 8 is incorrect.
- Overlap: bounded regret when the two laws are known and only the labels are hidden.
- Relation: claim C is consistent with that literature. The paper's affinity bound is not a new bandit lower-bound theory. Claims A, D and F do not follow from these theorems.
- Priority: no conflict. Do not cite Theorem 8 as established.

### Keller and Rady (1999)

- Reference: G. Keller and S. Rady, Optimal experimentation in a changing environment, *Review of Economic Studies* 66(3):475–507, 1999. https://doi.org/10.1111/1467-937X.00095
- Full text: the Bonn working-paper PDF was retrieved, but the extracted text was not reliably readable. The published RESTUD PDF was not accessed. The abstract was readable.
- What the abstract establishes: continuous-time experimentation with a switching demand curve, and two regimes depending on discounting and switching intensity.
- Overlap: switching hidden states and the value of continued experimentation.
- Relation: claims E and F do not follow from the abstract. A theorem-level comparison with the working paper remains incomplete because the extracted text could not be checked line by line.
- Priority: unresolved at theorem level for the switching comparison. No accessed sentence states the breadth interval.

### Ahmad, Liu, Javidi, Zhao and Krishnamachari (2009)

- Reference: S. H. A. Ahmad, M. Liu, T. Javidi, Q. Zhao and B. Krishnamachari, Optimality of myopic sensing in multichannel opportunistic access, *IEEE Transactions on Information Theory* 55(9):4040–4050, 2009. https://arxiv.org/pdf/0811.0637
- Full text: yes, arXiv version.
- Relevant result: Theorem 1. Myopic sensing is optimal for independent positively correlated two-state channels when one channel is sensed in each slot. A counterexample is given for four negatively correlated channels.
- Overlap: choosing what to observe when channel states persist or switch.
- Relation: the paper observes a used path in order to settle invoices, and claim F compares one path with both paths. Ahmad et al. do not pool two complementary resources and do not price both-path observation against unlimited one-path history.
- Priority: no direct priority conflict.

### Agrawal, Ding, Saberi and Ye (2012)

- Reference: S. Agrawal, Y. Ding, A. Saberi and Y. Ye, Price of correlations in stochastic optimization, *Operations Research* 60(1):150–162, 2012. https://web.stanford.edu/~yyye/priceofcorrelation.pdf
- Full text: yes, author PDF.
- Relevant result: Theorems 1 and 2 bound the loss from replacing a joint law by the product of its margins, for classes of cost functions.
- Overlap: the cost of ignoring dependence.
- Relation: claim A prices knowledge of a hidden assignment when margins are held fixed. That is a different comparison from the price of replacing a joint law by an independent law.
- Priority: no direct conflict.

### Li and Xu (2000)

- Reference: H. Li and S. H. Xu, On the dependence structure and bounds of correlated parallel queues and their applications to synchronized stochastic systems, *Journal of Applied Probability* 37(4):1020–1043, 2000. https://doi.org/10.1017/S0021900200018209
- Full text: no. Abstract and bibliographic record only.
- What remains unknown: the exact orthant and supermodular theorems, and whether any bound specialises to two complementary release clocks.
- Relation: the abstract studies correlated parallel queues, not hidden path assignment.
- Priority: unresolved because the theorems were not read.

### Xu (2002)

- Reference: S. H. Xu, Dependence analysis of assemble-to-order systems, in J.-S. Song and D. D. Yao, eds., *Supply Chain Structures*, Kluwer, 2002, 359–414. https://doi.org/10.1007/978-1-4757-6635-6_11
- Full text: no.
- What remains unknown: every theorem in the chapter.
- Priority: unresolved. The manuscript already records this.

### Song, Xu and Liu (1999); Lu, Song and Yao (2003); Song and Yao (2002)

- References: J.-S. Song, S. H. Xu and B. Liu, *Operations Research* 47(1):131–149, 1999, https://doi.org/10.1287/opre.47.1.131. Y. Lu, J.-S. Song and D. D. Yao, *Operations Research* 51(2):292–308, 2003, https://doi.org/10.1287/opre.51.2.292.12781. J.-S. Song and D. D. Yao, *Operations Research* 50(5):889–903, 2002, https://doi.org/10.1287/opre.50.5.889.372.
- Full text: no. Publisher abstracts and bibliographic pages only. Author publication lists confirmed the citations. No open theorem text was retrieved.
- What the abstracts establish: assemble-to-order fill rates, lead-time dependence and inventory bounds when several components must be available together.
- Overlap: a payment needs both cash and exposure, which is formally similar to requiring two inputs.
- Relation: these papers do not hide which path is the better dependent pair, and they do not compare observation breadth.
- Priority: theorem-level overlap remains incompletely checked. The abstracts do not contain claims A–G.

### Zhao and Simchi-Levi (2006)

- Reference: Y. Zhao and D. Simchi-Levi, Performance analysis and evaluation of assemble-to-order systems with stochastic sequential lead times, *Operations Research* 54(4):706–724, 2006. http://zhao.rutgers.edu/ATO6-Final-OR.pdf
- Full text: yes, author PDF.
- Relevant result: Proposition 3.1 and the later association argument. Dependent component delays change delivery lead times relative to an independent-delay comparison.
- Overlap: dependence among inputs that must be assembled.
- Relation: the dependence is induced by shared demand timing, not by a hidden assignment of two release laws. Claims A–G do not follow.
- Priority: no direct conflict.

### Zhang and Cheung

- Reference: X. Zhang and W. C. Cheung, Online resource allocation for reusable resources, arXiv:2212.02855, 2022. https://arxiv.org/abs/2212.02855
- Full text: yes.
- Relevant result: Theorem 1 / Theorem 4.1. A multiplicative-weights policy is near-optimal when usage durations are random and the arrival law is unknown.
- Overlap: reusable capacity and model uncertainty.
- Relation: the unknown object is the arrival mix, not which of two identical-margin paths has the better joint release law.
- Priority: no direct conflict.

## Additional searches

- Anantharam, Varaiya and Walrand, multiple-play bandits, *IEEE Transactions on Automatic Control* 32:968–982, 1987. Part I extract accessed. They require a fixed number of arms to be played and study logarithmic regret with unknown means. The two-clock desk may split a batch, and the laws are known up to assignment.
- Krishnamurthy and Djonin, structured threshold policies for sensor scheduling, author PDF accessed: https://people.ece.ubc.ca/vikramk/KD07.pdf. One sensor is selected to observe a hidden Markov chain. This is controlled sensing, not pooled settlement.
- Drent and coauthors, optimal data pooling for shared learning, arXiv:2308.12670, full text accessed. Theorem 1 pools observations of a shared rate across maintenance systems. The pooled object is not a hidden path assignment.
- Markakis, Martínez-de-Albéniz and Serrano-Mayor, Bayesian demand learning under limited capacity, author PDF accessed. Theorem 1 characterises a one-unit capacity switch between channels. Capacity makes learning costly, but the unknown object is a demand rate.
- Goyal, Iyengar and Udwani, reusable online allocation, cited in the manuscript. Not re-read in full in this pass. The earlier research record treated it as reusable allocation with known or learned request laws, not this information structure. This pass does not upgrade that earlier reading to a new full-text comparison.

No accessed source states the allocation identity, the assignment premium, the exact two-unit regret, or the breadth interval. Several unread assemble-to-order and dependence papers remain open priority items. They should be read before a journal submission claims exhaustive priority.
