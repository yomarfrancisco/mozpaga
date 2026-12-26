/**
 * LLM bank-liaison: phrases an instruction whose amount and beneficiary are ledger-fixed.
 * The model cannot create a beneficiary, change the amount, or mark settlement.
 */

import { complianceCleared } from './complianceGate'

export type LedgerInstruction = {
  amountZar: number
  amountUsd: number
  beneficiary: string
  invoiceNumber: string
  body: string
  complianceApproved: boolean
}

export type LiaisonDraft = {
  send: boolean
  body: string
  reason: string | null
}

export function instructionLocked(draft: string, instruction: LedgerInstruction): boolean {
  const amount = instruction.amountZar.toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return draft.includes(instruction.beneficiary) && (draft.includes(String(instruction.amountZar)) || draft.includes(amount) || draft.includes(`R ${amount}`))
}

export async function phraseBankInstruction(instruction: LedgerInstruction): Promise<string | null> {
  const { llmApiKey, llmModel } = await import('../../routing/interpretFeedback')
  const key = llmApiKey()
  if (!key) return null
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: llmModel(),
      temperature: 0,
      messages: [
        {
          role: 'system',
          content:
            'Rewrite the bank instruction. Keep the amount, beneficiary, and invoice number exactly. Do not add a new beneficiary. Do not say the payment is settled.',
        },
        { role: 'user', content: instruction.body },
      ],
    }),
  })
  if (!response.ok) return null
  const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
  return json.choices?.[0]?.message?.content || null
}

export function draftBankInstruction(
  instruction: LedgerInstruction,
  llmText?: string | null
): LiaisonDraft {
  if (!complianceCleared(instruction.amountUsd, instruction.complianceApproved)) {
    return { send: false, body: instruction.body, reason: 'compliance approval required' }
  }
  if (llmText && instructionLocked(llmText, instruction)) {
    return { send: true, body: llmText, reason: null }
  }
  return { send: true, body: instruction.body, reason: llmText ? 'llm draft discarded; ledger fields missing' : null }
}
