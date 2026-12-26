/** Paper §4: instructions above US$5,000 need a compliance officer's approval. */
export const COMPLIANCE_APPROVAL_USD = 5000

export function requiresComplianceApproval(amountUsd: number): boolean {
  return Number(amountUsd) > COMPLIANCE_APPROVAL_USD
}

export function complianceCleared(amountUsd: number, approved: boolean): boolean {
  return !requiresComplianceApproval(amountUsd) || approved
}
