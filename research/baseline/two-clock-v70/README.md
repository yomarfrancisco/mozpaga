# Two Clocks, One Float 7.0
How Much Cash Can Payment-Path Information Replace?
Ygor Francisco, January 2027. Private review. All release laws are synthetic.

Read `Two_Clocks_One_Float_v7_0.pdf` (12 pages, no separate supplement).

    python3 verify.py                                 all checks, about a minute (Python 3.10+, NumPy)
    pdflatex -halt-on-error two_clocks.tex            run twice

| Program | What it covers | Kind of evidence |
|---|---|---|
| exact.py | Theorems 1 to 3 by enumeration, tables, Figures 1 and 2, the learning bound at small sizes, Appendices B and C | exact rational arithmetic |
| longrun.py | the 1.19867 to 1.19868 enclosure in Theorem 5 | integer certificate |
| switching.py | Figure 3 between its end points | numerical estimate, no certified error |

## Questions for a referee
1. Theorem 1: is sign symmetry of the joint imbalance law enough for the belief equivalence?
2. Theorem 4: does the bound hold at unequal limits as argued, with full deployment from Lemma 1?
3. Theorem 5: does the bracket cover every ranking process independent of shocks and routing?
4. Which published result is closest to Theorem 1 or Theorem 3(e)?

## Changes from 6.1
New: value of partial belief (Theorem 1), general cash formula (Theorem 2), records priced in cash (Theorem 3),
learning at unequal limits (Theorem 4), cash under any pattern of change (Theorem 5), Figure 3, Sections 7 and 8.
Removed: the exact two-unit learning policy, the sharp bounds on c, the closed form at equal limits, and references
the argument does not use. They remain in the 6.1 archive.
The results new in 7.0 are not in the research repository.
