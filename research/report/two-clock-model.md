# Two-clock, two-resource settlement model

Version 5 checkpoint. Formal model for Sections 2–4. Private research record.

## 1. Resources

The desk has two reusable resources, measured in invoice units unless a later note introduces amounts.

- \(K\): working capital available to fund payments.
- \(H\): maximum outstanding customer settlement exposure.

An accepted and funded unit occupies one unit of capital and one unit of exposure.

Payment-linked exposure, recovery-linked exposure and a cumulative acceptance allowance remain distinct.

- Payment-linked exposure releases when the customer obligation is discharged.
- Recovery-linked exposure releases when working capital returns.
- A cumulative acceptance allowance does not reset.

Payment-linked exposure reduces to a per-window demand cap only when customer holding time ends before the next decision epoch. That reduction is an assumption, not a default.

## 2. Two clocks

For deployment \(i\) on path \(p\):

- \(C_i\): time until the beneficiary is paid.
- \(R_i\): time until working capital is reusable.

Capital releases at \(R_i\). Exposure releases at \(C_i\). The pair \((C_i,R_i)\) may be dependent. Neither clock is assumed to precede the other. The equality \(C_i=R_i\) is a special case, not the maintained model.

A new deployment requires one free unit of each resource.

## 3. Timing conventions

The checkpoint theorems use the restricted operating model:

1. Equal unit invoices.
2. Immediate acceptance and funding, or refusal.
3. Sufficient customer deadline slack.
4. Exogenous demand.
5. Exogenous joint duration draws, independent of the policy.

The general operating model is recorded separately and is not used by the checkpoint theorems.

In the general model:

- Customer exposure begins at acceptance.
- Working capital is consumed when committed or deployed, according to the accounting definition in force.
- Bank instruction may occur later.
- The commercial deadline is measured from the specified acceptance event and is not reset by rerouting or splitting.
- Customer exposure remains outstanding until the obligation is discharged.
- Uncommitted capital may remain idle and roll forward.

## 4. State, actions and conservation

At a decision epoch the physical state contains:

- free capital and free exposure;
- the remaining clocks of every outstanding deployment;
- residual demand;
- any remaining cumulative allowance.

Physical availability is the true free inventory. Observed availability is the inventory implied by the decision maker’s filtration. The two coincide only when every relevant release has been observed.

A feasible action funds \(x\) units only if \(x\) does not exceed residual demand, free capital, free exposure and any remaining allowance.

Conservation after a funding of \(x\) units:

\[
K^{\mathrm{free}}\leftarrow K^{\mathrm{free}}-x,\qquad
H^{\mathrm{free}}\leftarrow H^{\mathrm{free}}-x.
\]

When a deployment’s capital clock expires, \(K^{\mathrm{free}}\) increases by one. When its customer clock expires, \(H^{\mathrm{free}}\) increases by one. The two updates are separate.

## 5. Filtration and objective

The observation filtration contains demand, physical releases that have occurred, and the information structure attached to the agent. A bank-level agent need not observe path identity. A path-marginal agent observes path identity and marginal laws. A joint-clock agent observes path identity and the joint law of \((C,R)\).

The checkpoint objective is expected funded throughput. On-time settlement, refusal, idle capital and the 99% research reliability target remain distinct and are not collapsed into this objective.

Refused demand is an opportunity cost. An accepted obligation is a commitment.

## 6. Dependence levels

Dependence is defined at five levels, which are not interchangeable.

1. Within one invoice: the joint law of \((C_i,R_i)\).
2. Between invoices: independence or correlation of successive pairs.
3. Within one account.
4. Across sibling paths of the same bank.
5. Across a shared bank liquidity regime.

The checkpoint theorems use levels 1 and 2, and a common shock that makes every invoice in a window share one pair.

## 7. Information structures

The central comparison is path-level marginal information against path-level joint information, on the same physical network.

A marginal-informed agent is not denied feedback that the physical system would reveal. The known-parameter comparison withholds the latent assignment before any paired outcome is observed. If the assignment is renewed on every deployment, that comparison gives rate \(4/7\) against \(2/3\). If the assignment is persistent and paired outcomes are observed, a rational agent can learn, and a non-learning restriction is not the optimal policy. The learnability checkpoint records that later comparison.

## 8. Reduction to Version 4

If \(C_i=R_i\) almost surely, exposure and capital release together. Payment-linked exposure that ends inside the funding window then ceases to carry across windows, and the Version 4 capital recursion is recovered when exposure is non-binding. If \(C_i\neq R_i\), that reduction fails. The Version 4 fluid peak formula is not imposed on the two-clock model.
