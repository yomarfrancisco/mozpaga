import { buildDeskOpenApi } from '../desk/deskOpenApi'
import { buildOpenApiDocument, VAULT_REST_PUBLIC } from '../vault/vaultAgentTransport'
import { describeDocsField } from './fieldDescriptions'
import { assertValidJsonSchema } from './validateJsonSchema'

type Schema = Record<string, unknown>
type Operation = Record<string, unknown>

function asSchema(value: unknown): Schema | null {
  return value && typeof value === 'object' ? (value as Schema) : null
}

function escapeMarkdownTableCell(value: string): string {
  return value.replace(/\|/g, '\\|')
}

function schemaType(schema: Schema | null): string {
  if (!schema) return 'object'
  if (Array.isArray(schema.type)) return escapeMarkdownTableCell(schema.type.join(' | '))
  if (typeof schema.type === 'string') return schema.type
  if (schema.oneOf) return 'object'
  if (schema.items) return 'array'
  return 'object'
}

function splitMarkdownTableRow(row: string): string[] {
  const trimmed = row.trim()
  if (!trimmed.startsWith('|')) return []
  const inner = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  const cells: string[] = []
  let current = ''
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i]
    if (ch === '\\' && inner[i + 1] === '|') {
      current += '|'
      i += 1
      continue
    }
    if (ch === '|') {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  cells.push(current.trim())
  return cells
}

function flattenSchema(schema: Schema | null): Schema | null {
  if (!schema) return null
  if (Array.isArray(schema.oneOf) && schema.oneOf.length) {
    const success = schema.oneOf
      .map((item) => asSchema(item))
      .find((item) => item && !(item.properties as Schema | undefined)?.needsSiws)
    return success || asSchema(schema.oneOf[0])
  }
  return schema
}

function fieldRows(schema: Schema | null, requiredHint?: string[], withDescription = false): string[] {
  const flat = flattenSchema(schema)
  const properties = asSchema(flat?.properties)
  if (!properties) return []
  const required = new Set(
    Array.isArray(flat?.required) ? (flat?.required as string[]) : requiredHint || [],
  )
  return Object.entries(properties).map(([name, raw]) => {
    const field = asSchema(raw) || {}
    const req = required.has(name) ? 'required' : 'optional'
    if (!withDescription) return `| \`${name}\` | ${schemaType(field)} | ${req} |`
    const description = escapeMarkdownTableCell(
      String(field.description || describeDocsField(name, name) || '—'),
    )
    return `| \`${name}\` | ${schemaType(field)} | ${req} | ${description} |`
  })
}

function nestedFieldSections(schema: Schema | null): string[] {
  const flat = flattenSchema(schema)
  const properties = asSchema(flat?.properties)
  if (!properties) return []
  const lines: string[] = []
  for (const [name, raw] of Object.entries(properties)) {
    const field = flattenSchema(asSchema(raw))
    const nested = asSchema(field?.properties) || asSchema(asSchema(field?.items)?.properties)
    if (!nested) continue
    lines.push('', `##### \`${name}\``, '', '| Field | Type | Description |', '|---|---|---|')
    for (const [child, childRaw] of Object.entries(nested)) {
      const childField = asSchema(childRaw) || {}
      const description = escapeMarkdownTableCell(
        String(childField.description || describeDocsField(child, `${name}.${child}`) || '—'),
      )
      lines.push(`| \`${child}\` | ${schemaType(asSchema(childRaw))} | ${description} |`)
    }
  }
  return lines
}

function jsonBlock(value: unknown): string {
  return ['```json', JSON.stringify(value, null, 2), '```'].join('\n')
}

function curlExample(params: {
  method: string
  url: string
  body?: unknown
  auth: boolean
  idempotency: boolean
}): string {
  const parts = [`curl -sS${params.method === 'GET' ? '' : ` -X ${params.method}`} ${params.url}`]
  if (params.auth) parts.push(`  -H "authorization: Bearer $PAGA_API_KEY"`)
  if (params.body !== undefined) parts.push(`  -H 'content-type: application/json'`)
  if (params.idempotency) parts.push(`  -H 'idempotency-key: example-1'`)
  if (params.body !== undefined) parts.push(`  -d '${JSON.stringify(params.body)}'`)
  return ['```bash', "export PAGA_API_KEY='paga_…'", '', parts.join(' \\\n'), '```'].join('\n')
}

function requestSchema(op: Operation): Schema | null {
  const body = asSchema(op.requestBody)
  const content = asSchema(body?.content)
  const json = asSchema(content?.['application/json'])
  return asSchema(json?.schema)
}

function requestExample(op: Operation): unknown {
  const body = asSchema(op.requestBody)
  const content = asSchema(body?.content)
  const json = asSchema(content?.['application/json'])
  return json?.example
}

function responseContent(op: Operation, code: string): Schema | null {
  const responses = asSchema(op.responses)
  const response = asSchema(responses?.[code])
  const content = asSchema(response?.content)
  return asSchema(content?.['application/json'])
}

function responseSchema(op: Operation, code: string): { schema: Schema | null; example: unknown } {
  const json = responseContent(op, code)
  return { schema: asSchema(json?.schema), example: json?.example }
}

function exampleBody(schema: Schema | null, path: string): unknown {
  if (!schema) return undefined
  const properties = asSchema(schema.properties) || {}
  if (path === '/pair') return { code: 'ABCD-EFGH', name: 'Cursor' }
  if (path === '/get_proof') return { paymentReference: 'EXAMPLE-REF' }
  if (path === '/split_payout') {
    return { legs: [{ amountZar: 1000, linkedBankId: 'LINKED_BANK_ID' }] }
  }
  if ('amountUsdc' in properties && 'idempotencyKey' in properties) {
    return { amountUsdc: 100, idempotencyKey: 'example-1' }
  }
  if ('amountUsdc' in properties) return { amountUsdc: 100 }
  if ('address' in properties) return { address: 'AGENT_SOLANA_ADDRESS' }
  if ('api_key' in properties) return {}
  return {}
}

function renderOperation(params: {
  method: string
  path: string
  base: string
  op: Operation
  vault: boolean
}): string {
  const { method, path, base, op, vault } = params
  const url = `${base}${path === '/withdrawals/{id}' ? '/withdrawals/WITHDRAWAL_ID' : path}`
  const scope = String(op['x-paga-scope'] || (path === '/pair' ? 'none' : 'authenticated'))
  const auth = path !== '/pair'
  const idempotency = vault && method === 'POST' && path !== '/pair'
  const req = requestSchema(op)
  const okCode = op.deprecated ? '403' : '200'
  const ok = responseSchema(op, okCode)
  const lines = [
    `## ${method} ${path}`,
    '',
    String(op.summary || ''),
    '',
    `- **Method and URL:** \`${method} ${base}${path}\``,
    `- **Scope:** \`${scope}\``,
    `- **Authentication:** ${auth ? 'Bearer `api_key`' : 'none'}`,
  ]
  if (idempotency) lines.push('- **Idempotency:** send `Idempotency-Key` on retries')
  if (op.deprecated) {
    lines.push('- **Availability:** unavailable to agent keys')
  }
  if (op.description && String(op.description) !== `${String(op.summary || '')}. Scope: ${scope}.`) {
    lines.push('', String(op.description))
  }

  const parameters = Array.isArray(op.parameters) ? op.parameters : []
  const visibleParams = parameters.filter((item) => {
    const param = asSchema(item)
    return param && !param.$ref
  })
  if (visibleParams.length) {
    lines.push('', '#### Parameters', '', '| Name | In | Type | Required | Description |', '|---|---|---|---|---|')
    for (const item of visibleParams) {
      const param = asSchema(item) || {}
      const schema = asSchema(param.schema)
      const name = String(param.name)
      const description = escapeMarkdownTableCell(
        String(param.description || describeDocsField(name, name) || '—'),
      )
      lines.push(
        `| \`${name}\` | ${String(param.in)} | ${schemaType(schema)} | ${param.required ? 'required' : 'optional'} | ${description} |`,
      )
    }
  }

  if (req) {
    const rows = fieldRows(req, undefined, true)
    lines.push('', '#### Request', '')
    if (rows.length) {
      lines.push('| Field | Type | Required | Description |', '|---|---|---|---|', ...fieldRows(req, undefined, true))
    } else {
      lines.push('Empty JSON object, or omit the body on GET.')
    }
  }

  const body = method === 'GET' ? undefined : requestExample(op) ?? exampleBody(req, path)
  if (body !== undefined && req) {
    assertValidJsonSchema(body, req, `${method} ${path} request example`)
  }
  lines.push('', '#### Example request', '', curlExample({ method, url, body, auth, idempotency }))
  if (body !== undefined) {
    lines.push('', '#### Example request body', '', jsonBlock(body))
  }

  lines.push('', '#### Example response', '')
  if (ok.example) {
    lines.push(
      'Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.',
      '',
      jsonBlock(ok.example),
    )
  } else if (ok.schema) {
    const rows = fieldRows(ok.schema, undefined, true)
    if (rows.length) {
      lines.push('| Field | Type | Description |', '|---|---|---|')
      for (const row of rows) {
        const cells = splitMarkdownTableRow(row)
        lines.push(`| ${cells[0]} | ${cells[1]} | ${cells[3] || '—'} |`)
      }
    } else {
      lines.push('JSON object. See the OpenAPI schema for this route.')
    }
  }

  if (ok.schema) {
    const rows = fieldRows(ok.schema, undefined, true)
    if (rows.length) {
      lines.push('', '#### Response fields', '', '| Field | Type | Required | Description |', '|---|---|---|---|', ...rows)
      lines.push(...nestedFieldSections(ok.schema))
    }
  }

  const siws = responseContent(op, '200')
  const siwsExample = asSchema(siws?.examples)?.needsSiws
  const siwsValue = asSchema(siwsExample)?.value
  if (siwsValue) {
    lines.push(
      '',
      '#### Owner signature required',
      '',
      'HTTP 200 with `ok: false` and `needsSiws: true`. This is an owner-intervention state, not an authentication failure. The owner signs `challenge.message` in the PAGA app with Phantom. Retry the same tool with `address`, `message` and `signature` from that signed challenge.',
      '',
      jsonBlock(siwsValue),
    )
  }

  const responses = asSchema(op.responses) || {}
  const errorCodes = Object.keys(responses).filter((code) => code !== '200')
  if (errorCodes.length) {
    lines.push('', '#### Errors', '', '| Status | Meaning |', '|---|---|')
    for (const code of errorCodes) {
      const response = asSchema(responses[code])
      lines.push(`| ${code} | ${String(response?.description || 'Error')} |`)
    }
    for (const code of errorCodes) {
      const err = responseSchema(op, code)
      if (!err.example) continue
      lines.push('', `##### ${code}`, '', jsonBlock(err.example))
    }
  }

  if (
    vault &&
    (path === '/commit' || path === '/cancel-offer' || path === '/withdrawals' || path === '/wallet/register') &&
    method === 'POST'
  ) {
    lines.push(
      '',
      '#### State transitions',
      '',
      'A write may return HTTP 200 with `needsSiws`. The owner signs in the PAGA app. REST returns that JSON body directly. MCP wraps the same body in a JSON-RPC result; `isError` stays false when the HTTP status is 200.',
    )
  }

  return lines.join('\n')
}

function renderIndex(
  title: string,
  intro: string[],
  rows: Array<{ method: string; path: string; scope: string; notes: string }>,
): string {
  return [
    `# ${title}`,
    '',
    ...intro,
    '',
    '| Method | Path | Scope | Notes |',
    '|---|---|---|---|',
    ...rows.map((row) => `| ${row.method} | \`${row.path}\` | ${row.scope} | ${row.notes} |`),
    '',
  ].join('\n')
}

function operationsFromDoc(doc: { paths: Record<string, Record<string, unknown>> }) {
  const out: Array<{ method: string; path: string; op: Operation }> = []
  for (const [path, methods] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      if (!op || typeof op !== 'object') continue
      out.push({ method: method.toUpperCase(), path, op: op as Operation })
    }
  }
  return out
}

export function renderDeskApiReference(): string {
  const doc = buildDeskOpenApi()
  const ops = operationsFromDoc(doc)
  const index = renderIndex(
    'Desk REST',
    [
      'Base: `https://www.mozpaga.xyz/api/desk`  ',
      'OpenAPI: `https://www.mozpaga.xyz/api/desk/openapi`',
      '',
      'All desk tools are **POST**. Prefer `Authorization: Bearer`. ChatGPT Actions may pass `api_key` in the JSON body.',
      '',
      'REST returns the handler JSON directly. MCP wraps the same JSON in a JSON-RPC result. See [MCP tools](../mcp/tools.md).',
      '',
      'Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).',
    ],
    ops.map(({ method, path, op }) => ({
      method,
      path,
      scope: String(op['x-paga-scope'] || ''),
      notes: String(op.summary || ''),
    })),
  )
  return [
    index,
    ...ops.map(({ method, path, op }) =>
      renderOperation({
        method,
        path,
        base: 'https://www.mozpaga.xyz/api/desk',
        op,
        vault: false,
      }),
    ),
    '',
  ].join('\n\n')
}

export function renderVaultApiReference(): string {
  const doc = buildOpenApiDocument()
  const ops = operationsFromDoc(doc as { paths: Record<string, Record<string, unknown>> })
  const index = renderIndex(
    'Vault REST',
    [
      `Base: \`${VAULT_REST_PUBLIC}\`  `,
      `OpenAPI: \`${VAULT_REST_PUBLIC}/openapi.json\``,
      '',
      'After pair, `GET /mandate` and `POST /wallet/register` are available. Other vault routes require `vault.allocate`. Use `Idempotency-Key` on POST writes.',
      '',
      'REST returns the handler JSON directly. MCP wraps the same JSON in a JSON-RPC result. See [MCP tools](../mcp/tools.md).',
      '',
      'Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).',
      '',
      'Cycle statement verification is not a Vault REST result. The current production catalog has no statement-download route. Use the public demonstration at `https://www.mozpaga.xyz/proofs/cycle?demo=true` and [Cycle statement verification](../concepts/cycle-statement-verification.md). Authenticated statement download APIs are forthcoming.',
    ],
    ops.map(({ method, path, op }) => ({
      method,
      path,
      scope: String(op['x-paga-scope'] || ''),
      notes: String(op.summary || ''),
    })),
  )
  return [
    index,
    ...ops.map(({ method, path, op }) =>
      renderOperation({
        method,
        path,
        base: VAULT_REST_PUBLIC,
        op,
        vault: true,
      }),
    ),
    '',
  ].join('\n\n')
}
