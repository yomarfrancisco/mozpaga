import {
  CORRIDOR_TOOLS,
  UNIFIED_MCP_URL,
  VAULT_ALLOCATE_TOOLS,
  toolsForScopes,
  type McpToolDef,
} from '../paga/unifiedMcpCatalog'
import { MCP_TOOL_TO_EXAMPLE, deskExamples, needsSiwsExample, vaultExamples } from './agentApiFixtures'
import { assertValidJsonSchema } from './validateJsonSchema'

function jsonBlock(value: unknown): string {
  return ['```json', JSON.stringify(value, null, 2), '```'].join('\n')
}

function mcpCall(name: string, args: Record<string, unknown>, auth: boolean): string {
  const body = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: args },
  }
  const lines = [
    '```bash',
    auth ? "export PAGA_API_KEY='paga_…'" : null,
    auth ? '' : null,
    `curl -sS -X POST ${UNIFIED_MCP_URL} \\`,
    auth ? '  -H "authorization: Bearer $PAGA_API_KEY" \\' : null,
    "  -H 'content-type: application/json' \\",
    `  -d '${JSON.stringify(body)}'`,
    '```',
  ]
  return lines.filter((line) => line !== null).join('\n')
}

function exampleArgs(tool: McpToolDef): Record<string, unknown> {
  const properties = (tool.inputSchema.properties || {}) as Record<string, unknown>
  if (tool.name === 'pair') return { code: 'ABCD-EFGH', name: 'Cursor' }
  if (tool.name === 'get_proof') return { paymentReference: 'EXAMPLE-REF' }
  if (tool.name === 'get_events') return {}
  if (tool.name === 'get_calendar') return {}
  if ('id' in properties) return { id: 'WITHDRAWAL_ID' }
  if ('amountUsdc' in properties && 'idempotencyKey' in properties) {
    return { amountUsdc: 100, idempotencyKey: 'example-1' }
  }
  if ('amountUsdc' in properties) return { amountUsdc: 100 }
  if ('address' in properties) return { address: 'AGENT_SOLANA_ADDRESS' }
  if ('limit' in properties) return { limit: 14 }
  if ('publicKeyHex' in properties) {
    return {
      publicKeyHex: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
    }
  }
  if ('cycleDay' in properties) return { cycleDay: '2026-12-21' }
  return {}
}

function envelope(result: unknown, isError: boolean, httpStatus: number, scopes: string[]) {
  return {
    jsonrpc: '2.0',
    id: 1,
    result: {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      isError,
      structuredContent: result,
      _meta: { httpStatus, scopes },
    },
  }
}

function renderTool(tool: McpToolDef): string {
  const example = MCP_TOOL_TO_EXAMPLE[tool.name]
  const args = exampleArgs(tool)
  assertValidJsonSchema(args, tool.inputSchema, `${tool.name} MCP example arguments`)
  const lines = [
    `## ${tool.name}`,
    '',
    tool.description,
    '',
    `- **Scope:** \`${tool.scope || 'none'}\``,
    `- **REST equivalent:** ${restTwin(tool.name)}`,
    '',
    '#### Input',
    '',
    jsonBlock(tool.inputSchema),
    '',
    '#### Example MCP call',
    '',
    mcpCall(tool.name, args, tool.name !== 'pair'),
  ]
  if (example) {
    lines.push(
      '',
      '#### Example MCP result',
      '',
      'The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.',
      '',
      jsonBlock(envelope(example, false, 200, tool.scope === 'vault.allocate' ? ['corridor.read', 'vault.allocate'] : ['corridor.read'])),
    )
  }
  if (tool.name === 'register_agent_wallet' || tool.name === 'commit_to_cycle' || tool.name === 'cancel_offer' || tool.name === 'request_withdrawal') {
    lines.push(
      '',
      '#### Owner signature required',
      '',
      'HTTP 200, MCP `isError: false`, handler body `needsSiws: true`. This is not an authentication failure.',
      '',
      jsonBlock(envelope(needsSiwsExample, false, 200, tool.scope === 'vault.allocate' ? ['corridor.read', 'vault.allocate'] : ['corridor.read'])),
    )
  }
  return lines.join('\n')
}

function restTwin(name: string): string {
  const map: Record<string, string> = {
    pair: '`POST /api/paga/pair` or `POST /api/desk/pair`',
    get_rates: '`POST /api/desk/get_rates`',
    get_calendar: '`POST /api/desk/get_calendar`',
    get_payments: '`POST /api/desk/get_payments`',
    get_events: '`POST /api/desk/get_events`',
    get_proof: '`POST /api/desk/get_proof`',
    get_linked_banks: '`POST /api/desk/get_linked_banks`',
    get_mandate: '`POST /api/desk/get_mandate` (vault `GET /mandate` is a different payload)',
    register_agent_wallet: '`POST /api/vault/rest/v1/wallet/register`',
    get_capacity: '`GET /api/vault/rest/v1/capacity`',
    get_position: '`GET /api/vault/rest/v1/position`',
    get_terms: '`GET /api/vault/rest/v1/terms`',
    get_risk_disclosure: '`GET /api/vault/rest/v1/risk`',
    get_withdrawal_status: '`GET /api/vault/rest/v1/withdrawals`',
    get_withdrawal: '`GET /api/vault/rest/v1/withdrawals/{id}`',
    get_cycle_history: '`GET /api/vault/rest/v1/cycles`',
    get_cycle_risk: '`GET /api/vault/rest/v1/cycle-risk`',
    get_opportunity: '`GET /api/vault/rest/v1/opportunity`',
    deposit_instructions: '`POST /api/vault/rest/v1/deposit-instructions`',
    commit_to_cycle: '`POST /api/vault/rest/v1/commit`',
    request_withdrawal: '`POST /api/vault/rest/v1/withdrawals`',
    cancel_offer: '`POST /api/vault/rest/v1/cancel-offer`',
  }
  return map[name] || 'See REST reference'
}

export function renderMcpToolsReference(): string {
  const unauth = toolsForScopes(null).map((tool) => tool.name)
  const corridor = toolsForScopes(['corridor.read']).map((tool) => tool.name)
  const allocate = toolsForScopes(['corridor.read', 'vault.allocate']).map((tool) => tool.name)
  const tools = [...CORRIDOR_TOOLS, ...VAULT_ALLOCATE_TOOLS]
  return [
    '# MCP tools',
    '',
    `Endpoint: \`POST ${UNIFIED_MCP_URL}\``,
    '',
    'This page is generated from the unified MCP catalog. Tool results use a JSON-RPC envelope. REST returns the handler JSON directly.',
    '',
    'Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).',
    '',
    '## Discovery by stage',
    '',
    '| Stage | `tools/list` shows |',
    '|---|---|',
    `| No \`api_key\` | ${unauth.map((name) => `\`${name}\``).join(', ')} |`,
    `| After pair, \`corridor.read\` | ${corridor.map((name) => `\`${name}\``).join(', ')} |`,
    `| After wallet + active mandate, \`vault.allocate\` | ${allocate.map((name) => `\`${name}\``).join(', ')} |`,
    '',
    'Re-fetch `tools/list` after pair, after wallet registration, and after the owner activates the capital mandate. The same `api_key` upgrades in place.',
    '',
    '## Protocol errors and tool errors',
    '',
    'A missing `params.name` is a JSON-RPC error (`-32602`). An unknown method is `-32601`. Those responses have `error`, not `result`.',
    '',
    jsonBlock({
      jsonrpc: '2.0',
      id: 1,
      error: { code: -32602, message: 'tools/call requires params.name' },
    }),
    '',
    'Calling a vault tool before `vault.allocate` is a JSON-RPC **result** with `isError: true`. It is not an HTTP 403 envelope.',
    '',
    jsonBlock({
      jsonrpc: '2.0',
      id: 1,
      result: {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: 'Tool not available for this pairing scopes: get_position',
              scopes: ['corridor.read'],
              hint: 'Requires vault.allocate (approved wallet + active capital mandate).',
            }),
          },
        ],
        isError: true,
      },
    }),
    '',
    'A REST 401 becomes an MCP result with `isError: true` and `_meta.httpStatus: 401`.',
    '',
    jsonBlock(envelope(deskExamples.unauthorized, true, 401, ['corridor.read'])),
    '',
    'A vault REST 403 for a missing `vault.allocate` scope, if the tool is listed, is also a tool-level MCP error:',
    '',
    jsonBlock(envelope(vaultExamples.forbidden, true, 403, ['corridor.read'])),
    '',
    ...tools.map(renderTool),
    '',
    '## Cycle statement verification',

    '',
    'The current MCP catalog does not include a tool that returns a cycle-statement verification result. Independent verification is a Solana check, not a PAGA API field. Use the public demonstration at `https://www.mozpaga.xyz/proofs/cycle?demo=true` and the standalone verifier. Authenticated tools for downloading a provider’s own statement are forthcoming. See [Cycle statement verification](../concepts/cycle-statement-verification.md).',

    '',
    '## Not in the unified MCP catalog',
    '',
    'Vault REST also serves `get_data_catalog`, `get_float_series` and `get_market_risk`. Those tools are not listed by `POST /api/paga/mcp`. Use [Vault REST](../rest/vault.md) for them.',
    '',
    '## Explicitly unavailable',
    '',
    '- `split_payout` and any customer payout execution',
    '- `claim_rewards`',
    '',
  ].join('\n')
}
