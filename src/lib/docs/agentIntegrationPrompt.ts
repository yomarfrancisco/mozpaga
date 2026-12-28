export const SANDBOX_DOCS_URL = 'https://docs.mozpaga.xyz/quickstart/sandbox'
export const SANDBOX_MARKDOWN_URL = 'https://docs.mozpaga.xyz/quickstart/sandbox.md'

export function agentIntegrationPrompt(agent = 'a coding agent'): string {
  return [
    `Read ${SANDBOX_DOCS_URL} and ${SANDBOX_MARKDOWN_URL}.`,
    `Build a working settlement monitoring agent on the public PAGA sandbox.`,
    `Use ${agent} only against synthetic sandbox data.`,
    '',
    '1. Discover the sandbox from https://docs.mozpaga.xyz/llms.txt and the sandbox quickstart.',
    '2. Pair: POST https://www.mozpaga.xyz/api/sandbox/pair with {"code":"SANDBOX","name":"Cursor"}.',
    '3. Retrieve SANDBOX-REF with get_payments. Identify funded, settled and outstanding amounts.',
    '4. Fetch https://www.mozpaga.xyz/api/sandbox/scenario. Explain how the new liquidity evidence changes allocation of the outstanding amount.',
    '5. Retrieve the published payment proof with get_proof for SANDBOX-REF.',
    '6. Validate the result against the published expected values and report: payment reference, funded, settled, outstanding, reallocated amount and proof id.',
    '',
    'Use synthetic sandbox data only. If a step needs the account owner, a live pairing, or a customer payout, stop and say so.',
  ].join('\n')
}
