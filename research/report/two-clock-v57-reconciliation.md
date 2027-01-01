# Version 5.6 claims to amend in Version 5.7

Private research record. Version 5.6 itself was not edited.

Source: packed `two_clocks.tex`, SHA-256 `ecd6908bac552cb86589bef1dd7c247abca334ab7a777e3b7f2abf016ac0181e`.

## Abstract

- Lines 54–58: keep the history premium formula and the cap. Replace “history is worthless when \(\lvert 1-2\lambda\rvert\le c/d\)” by a sufficient condition, and state the exact \(40/10\) one-path boundary \(209/650\).
- Line 58: replace “the value of older records decays by the factor \(\lvert 1-2\lambda\rvert\)” by the upper bound in Theorem 3(d).

## Introduction and persistent learning

- Proposition 3, proof lines 381–384: the sentence that successive votes are independent given the assignment, whichever path produced them, is false when \(a+b\neq 1/2\). Replace it by the affinity argument already recorded in the learning-limit checkpoint.
- Lines 387–392: the \(40/10\) learner losses can stay, because signed votes and the posterior learner coincide at \(40/10\). Replace “its exact value is open” by the two-unit infinite unweighted solution, and keep finite-horizon optimality unclaimed.
- Figure 2, lines 394–408: label the redraw curve as the optimal reassigned desk and the dashed curve as the concentrating learner. Do not present the figure as a comparison of two optimal values.
- `replication/audit.py` `learner_loss`: the signed-vote update remains a historical comparison. A general audit needs the posterior learner.

## Section 6

- Lines 472–477: replace “a used path” by a designated physical path fixed before the history is observed. State that switching is independent of the release shocks, and that a path chosen from earlier evidence can itself inform the posterior.
- Theorem 3(a): keep the formula. State the reset-event assumptions.
- Theorem 3(b): keep the cap. Call \(\lvert 1-2\lambda\rvert\le c/d\) sufficient.
- Theorem 3(c): the unrestricted equality is false. Replace it by symmetry under one fixed path when \(a+b=1/2\), and record the \(45/20\) counterexample or omit the general claim.
- Theorem 3(d): keep the inequality as an upper bound.
- Theorem 3(e): add the deterministic-reversal reduction for \(\lambda=1\), and handle zero-likelihood outcomes directly.
- Lines 514–517: the \(40/10\) sentence that records are worthless on \([11/30,19/30]\) is a sufficient dead zone. The exact one-path boundary is \(209/650\).
- Line 517, Table 4 caption, and the reproducibility appendix: finite-history entries are exact. Unlimited-history entries and head starts come from a belief grid, except where a separate certificate is given. The no-switching head start \(0.3500\) and the \(\lambda=0.30\) figures can keep four decimals. The \(\lambda=0.05\), \(0.10\) and \(0.20\) unlimited figures should be labelled numerical estimates.
- Figure 4: the plotted \(40/10\) curves may remain symmetric. Do not cite the figure as a proof of general symmetry.
- Lines 553–568: “Old records are worth little” may stay as a reading of the bound and the numerical table. Do not say the contribution shrinks by exactly \(\lvert 1-2\lambda\rvert\).
- Lines 570–572: observing both paths can change the information threshold. It does not leave a general symmetry claim unaffected, and it does not by itself make splitting optimal. Continuous recycling with switching remains open.

## Later sections

- Section 7: keep the probe threshold \(n>D/I\) in the independent-type model. Do not identify it with the exogenous history premium.
- Implications and conclusion: keep exclusive access and the incumbent head start distinct. Do not transfer the synthetic thresholds to live routing.
- Status paragraph: the assemble-to-order priority check remains open for unread texts. Zhao–Simchi-Levi 2006 and Zhang–Cheung can be described from the texts that were read.

## What Version 5.7 can carry forward unchanged

- Theorem 1 and the even-batch assignment value.
- The redraw premium as a reassignment result.
- The learning bound as a statement, once the proof is repaired.
- The \(40/10\) finite-history table after the exact/numerical distinction is written down.
- The distinction between shared path shocks and per-invoice shocks.
