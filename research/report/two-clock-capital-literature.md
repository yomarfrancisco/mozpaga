# Two clocks: capital-equivalence literature note

Private research record. An abstract is not treated as a theorem comparison. No accessed source states the piecewise float premium or the inverse capital requirement.

## Synthesis for a replacement related-work paragraph

The settlement problem sits between liquidity timing and complementary reusable capacity. Intraday liquidity models price the cash needed to complete payments, but they do not hide which of two paths jointly releases cash and customer exposure. Assemble-to-order and dependence papers study whether several inputs arrive in time for one order. That complementarity is the right analogy for cash and exposure. Those papers take the component laws as known and do not price a hidden assignment, a capital surplus, or the float required for a throughput target. Bandit and experimentation papers explain why a hidden label can be learned, and why bounded regret is possible when the two laws are known up to assignment. They do not allocate a common float across two paths, and they do not convert an information premium into a capital saving. Reusable-resource allocation treats random occupancy times, usually with known or adversarially learned demand. The new comparison is narrower: under a symmetric shared-shock law, knowing the assignment changes both the split and the minimum float that sustains a given expected throughput. Priority against the unread assemble-to-order dependence texts remains incomplete.

## Sources

### Li and Xu (2000)

- H. Li and S. H. Xu, Journal of Applied Probability 37(4):1020–1043, 2000. https://doi.org/10.1017/S0021900200018209
- Full text: not accessed. Cambridge and JSTOR records give the abstract only. The Columbia URL `https://www.columbia.edu/~ww2040/dependence.pdf` was fetched again in this pass and is still Fendick, Saksena and Whitt, not Li and Xu.
- What remains unknown: the orthant and supermodular theorems, and whether any bound specialises to two complementary release clocks with unequal stocks.
- The float theorem does not follow from the accessed abstract.

### Xu (2002)

- S. H. Xu, Dependence analysis of assemble-to-order systems, in Song and Yao, eds., Supply Chain Structures, Kluwer, 2002. https://doi.org/10.1007/978-1-4757-6635-6_11
- Full text: not accessed. The chapter remains an unresolved priority item.

### Song, Xu and Liu (1999); Lu, Song and Yao (2003)

- Song, Xu and Liu, Operations Research 47(1):131–149, 1999. https://doi.org/10.1287/opre.47.1.131
- Lu, Song and Yao, Operations Research 51(2):292–308, 2003. https://doi.org/10.1287/opre.51.2.292.12781
- Full text: not accessed. Publisher pages give the abstracts only.
- The abstracts evaluate fill rates and dependence in assemble-to-order systems. They do not state a hidden-assignment capital requirement.

### Zhao and Simchi-Levi (2006)

- Y. Zhao and D. Simchi-Levi, Operations Research 54(4):706–724, 2006. http://zhao.rutgers.edu/ATO6-Final-OR.pdf
- Full text: yes. Proposition 3.1 compares dependent component delays with an independent-delay fill-rate calculation.
- Overlap: dependence among inputs that must be assembled. The dependence comes from shared demand timing, not from a hidden path assignment or a cash-exposure surplus.
- The capital-equivalence formulae do not follow from that proposition.

### Feldman (1962)

- D. Feldman, Annals of Mathematical Statistics 33(3):847–856, 1962. https://doi.org/10.1214/aoms/1177704454
- Full text: the publisher page gives the abstract and the statement that the posterior-leader rule is optimal for the finite two-armed design. The proof pages were not re-read in this pass.
- Overlap: one-unit identification. The unequal-float allocation and the capital inverse do not follow.

### Bubeck, Perchet and Rigollet (2013)

- S. Bubeck, V. Perchet and P. Rigollet, COLT 2013, PMLR 30:122–134. https://proceedings.mlr.press/v30/Bubeck13.pdf
- Full text: yes. Theorem 1 gives bounded regret when the optimal mean and the gap are known. Theorem 5 gives a matching lower bound of order `1/Δ`. The authors state that the proof of Theorem 8 is incorrect.
- Overlap: known laws up to permutation. This does not determine a split of float or a minimum capital stock.

### Keller and Rady (1999)

- G. Keller and S. Rady, Review of Economic Studies 66(3):475–507, 1999. https://doi.org/10.1111/1467-937X.00095
- Full text: the 1998 working-paper PDF was read. Theorem 4.1 and Propositions 4.1 and 4.2 separate extreme and moderate experimentation in a switching demand model. The published journal PDF was not separately opened.
- Overlap: switching hidden states. The paper does not size working capital for two complementary release clocks.

### Zhang and Cheung

- X. Zhang and W. C. Cheung, Online resource allocation for reusable resources, arXiv:2212.02855. https://arxiv.org/abs/2212.02855
- Full text: yes. The main result is a near-optimal online policy when usage durations are random and arrivals are unknown.
- Overlap: reusable capacity. The unknown object is the arrival mix, not which path jointly releases cash and exposure. The capital inverse does not follow.

### Agrawal, Ding, Saberi and Ye (2012)

- S. Agrawal, Y. Ding, A. Saberi and Y. Ye, Operations Research 60(1):150–162, 2012. https://web.stanford.edu/~yyye/priceofcorrelation.pdf
- Full text: yes. Theorems 1 and 2 bound the loss from replacing a joint law by its margins.
- Overlap: the cost of ignoring dependence. The float theorem prices knowledge of a hidden assignment. That is a different comparison.

## Additional searches

Working-capital pooling, cash retention and payment-term coordination papers were located only at abstract or survey level in this pass. They concern financing constraints across firms, not the minimum float of one desk that must recycle cash and exposure. Van Mieghem and Rudi's newsvendor-network paper was retrieved and discusses complementary inputs and capacity investment; it does not contain the hidden-assignment float theorem. Dayanik, Song and Xu on capacitated assemble-to-order bounds was retrieved as a related fill-rate paper, not as a substitute for Xu (2002).

## Claim comparison

| Result | Literature status |
|---|---|
| Piecewise two-window float premium | Not found in the accessed literature |
| Inverse capital requirement | Not found in the accessed literature |
| Zero-premium capital boundaries | Not found; they use this model's surplus |
| Recycling capital equivalent | Not established here, and not located as a prior theorem |
| Assemble-to-order complementarity | Established analogy; unread chapters remain open |
| Posterior-leader identification | Established in prior bandit literature |

Strongest defensible contribution for Version 6.0: the two-window capital value of assignment information, including the inverse float requirement, under the symmetric shared-shock law. The recycling extension is not yet a theorem.
