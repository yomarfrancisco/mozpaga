import { buildDeskOpenApi } from '../desk/deskOpenApi'
import { UNIFIED_MCP_URL } from '../paga/unifiedMcpCatalog'
import { CORRIDOR_TOOLS, VAULT_ALLOCATE_TOOLS } from '../paga/unifiedMcpCatalog'
import { sandboxVault } from '../sandbox/fixtures'
import {
  buildOpenApiDocument,
  VAULT_REST_OPERATIONS,
  VAULT_REST_PUBLIC,
} from '../vault/vaultAgentTransport'
import { sandboxProofLookup } from '../sandbox/fixtures'
import { deskExamples, vaultExamples } from './agentApiFixtures'
import { applyFieldDescriptions } from './fieldDescriptions'

type Schema = Record<string, unknown>
type Operation = Record<string, unknown>

export type DocsApiField = {
  name: string
  type: string
  required: boolean
  description: string
  children?: DocsApiField[]
}

export type DocsApiError = {
  status: string
  meaning: string
  example?: unknown
}

export type DocsApiOperation = {
  surface: 'desk' | 'vault'
  tool: string
  href: string
  method: string
  path: string
  restUrl: string
  sandboxUrl: string | null
  summary: string
  description: string
  scope: string
  authentication: string
  mcpTool: string | null
  sandbox: boolean
  sandboxNote: string
  params: DocsApiField[]
  response: DocsApiField[]
  statusValues: string[]
  errors: DocsApiError[]
  exampleRequest: unknown
  exampleResponse: unknown
  productionExampleOnly: boolean
}

const MCP_TOOLS = new Set([...CORRIDOR_TOOLS, ...VAULT_ALLOCATE_TOOLS].map((tool) => tool.name))

const DESK_SANDBOX = new Set([
  'pair',
  'get_rates',
  'get_calendar',
  'get_payments',
  'get_events',
  'get_proof',
  'get_linked_banks',
  'get_mandate',
  'split_payout',
])

const VAULT_SANDBOX_PATHS = new Set([
  '/pair',
  '/mandate',
  '/capacity',
  '/position',
  '/terms',
  '/cycle-risk',
  '/cycles',
  '/opportunity',
])

function asSchema(value: unknown): Schema | null {
  return value && typeof value === 'object' ? (value as Schema) : null
}

function schemaType(schema: Schema | null): string {
  if (!schema) return 'object'
  if (Array.isArray(schema.type)) return schema.type.join(' | ')
  if (typeof schema.type === 'string') return schema.type
  if (schema.items) return 'array'
  return 'object'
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

function fieldsFrom(schema: Schema | null, depth = 0): DocsApiField[] {
  const flat = flattenSchema(schema)
  const properties = asSchema(flat?.properties)
  if (!properties) return []
  const required = new Set(Array.isArray(flat?.required) ? (flat?.required as string[]) : [])
  return Object.entries(properties).map(([name, raw]) => {
    const field = flattenSchema(asSchema(raw)) || {}
    const nested =
      depth < 2
        ? fieldsFrom(field.items ? flattenSchema(asSchema(field.items)) : field, depth + 1)
        : []
    return {
      name,
      type: schemaType(field),
      required: required.has(name),
      description: String(field.description || ''),
      children: nested.length ? nested : undefined,
    }
  })
}

function requestSchema(op: Operation): Schema | null {
  const body = asSchema(op.requestBody)
  const content = asSchema(body?.content)
  const json = asSchema(content?.['application/json'])
  return flattenSchema(asSchema(json?.schema))
}

function responseContent(op: Operation, code: string) {
  const responses = asSchema(op.responses)
  const response = asSchema(responses?.[code])
  const content = asSchema(response?.content)
  return asSchema(content?.['application/json'])
}

function requestExample(op: Operation): unknown {
  const body = asSchema(op.requestBody)
  const content = asSchema(body?.content)
  const json = asSchema(content?.['application/json'])
  if (json?.example !== undefined) return json.example
  const examples = asSchema(json?.examples)
  const first = examples ? Object.values(examples)[0] : null
  return asSchema(first)?.value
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

function statusValues(schema: Schema | null): string[] {
  const flat = flattenSchema(schema)
  const properties = asSchema(flat?.properties)
  const status = flattenSchema(asSchema(properties?.status))
  return Array.isArray(status?.enum) ? status!.enum.map(String) : []
}

function errorsFrom(op: Operation): DocsApiError[] {
  const responses = asSchema(op.responses) || {}
  return Object.keys(responses)
    .filter((code) => code !== '200')
    .map((status) => {
      const response = asSchema(responses[status])
      const content = asSchema(asSchema(response?.content)?.['application/json'])
      return {
        status,
        meaning: String(response?.description || 'Error'),
        example: content?.example,
      }
    })
}

function vaultSandboxAvailable(path: string): boolean {
  if (VAULT_SANDBOX_PATHS.has(path)) return true
  const key = path.replace(/^\//, '')
  return Boolean(key && key in sandboxVault)
}

function deskToolFromPath(path: string): string {
  return path.replace(/^\//, '')
}

export function listDocsApiOperations(surface?: 'desk' | 'vault'): DocsApiOperation[] {
  const desk = operationsFromDoc(buildDeskOpenApi()).map(({ method, path, op }) => {
    const tool = deskToolFromPath(path)
    const sandbox = DESK_SANDBOX.has(tool)
    const ok = responseContent(op, '200')
    return {
      surface: 'desk' as const,
      tool,
      href: `rest/desk/${tool}`,
      method,
      path: `/api/desk${path}`,
      restUrl: `https://www.mozpaga.xyz/api/desk${path}`,
      sandboxUrl: sandbox ? `https://www.mozpaga.xyz/api/sandbox/desk/${tool}` : null,
      summary: String(op.summary || tool),
      description: String(op.description || op.summary || ''),
      scope: String(op['x-paga-scope'] || (tool === 'pair' ? 'none' : 'corridor.read')),
      authentication: tool === 'pair' ? 'Pairing code' : 'Bearer api_key',
      mcpTool: MCP_TOOLS.has(tool) ? tool : null,
      sandbox,
      sandboxNote: sandbox
        ? tool === 'split_payout'
          ? 'Sandbox returns the same mandate refusal as production. Agents cannot split payouts.'
          : 'Available on the public sandbox.'
        : 'Not available on the public sandbox.',
      params: applyFieldDescriptions(
        fieldsFrom(requestSchema(op)).filter((field) => field.name !== 'api_key'),
      ),
      response: applyFieldDescriptions(fieldsFrom(flattenSchema(asSchema(ok?.schema)))),
      statusValues: statusValues(flattenSchema(asSchema(ok?.schema))),
      errors: errorsFrom(op),
      exampleRequest: requestExample(op) ?? (tool === 'get_proof' ? { paymentReference: 'SANDBOX-REF' } : {}),
      exampleResponse:
        tool === 'get_proof'
          ? sandboxProofLookup('SANDBOX-REF', null)
          : ok?.example ?? (deskExamples as Record<string, unknown>)[tool] ?? null,
      productionExampleOnly: true,
    }
  })

  const vaultDoc = buildOpenApiDocument() as { paths: Record<string, Record<string, unknown>> }
  const vault = VAULT_REST_OPERATIONS.map((listed) => {
    const methods = vaultDoc.paths[listed.path] || {}
    const op = (methods[listed.method.toLowerCase()] || {}) as Operation
    const sandbox = vaultSandboxAvailable(listed.path)
    const ok = responseContent(op, '200')
    return {
      surface: 'vault' as const,
      tool: listed.tool,
      href: `rest/vault/${listed.tool}`,
      method: listed.method,
      path: `/api/vault/rest/v1${listed.path}`,
      restUrl: `${VAULT_REST_PUBLIC}${listed.path}`,
      sandboxUrl: sandbox
        ? listed.path === '/pair'
          ? 'https://www.mozpaga.xyz/api/sandbox/pair'
          : `https://www.mozpaga.xyz/api/sandbox/vault/rest/v1${listed.path}`
        : null,
      summary: String(op.summary || listed.summary),
      description: String(op.description || op.summary || listed.summary),
      scope: String(op['x-paga-scope'] || 'vault.allocate'),
      authentication: listed.tool === 'pair' ? 'Pairing code' : 'Bearer api_key',
      mcpTool: MCP_TOOLS.has(listed.tool) ? listed.tool : null,
      sandbox,
      sandboxNote: sandbox
        ? 'Available on the public sandbox as a synthetic read or pairing call.'
        : 'Not executed from the public sandbox. Production examples are copy-only.',
      params: applyFieldDescriptions(
        fieldsFrom(requestSchema(op)).filter((field) => field.name !== 'api_key'),
      ),
      response: applyFieldDescriptions(fieldsFrom(flattenSchema(asSchema(ok?.schema)))),
      statusValues: statusValues(flattenSchema(asSchema(ok?.schema))),
      errors: errorsFrom(op),
      exampleRequest: requestExample(op) ?? {},
      exampleResponse: ok?.example ?? vaultExample(listed.tool),
      productionExampleOnly: true,
    }
  })

  const all = [...desk, ...vault]
  return surface ? all.filter((op) => op.surface === surface) : all
}

export function resolveDocsApiOperation(surface: 'desk' | 'vault', tool: string): DocsApiOperation | null {
  return listDocsApiOperations(surface).find((op) => op.tool === tool) || null
}

export function docsApiMcpUrl(sandbox: boolean): string {
  return sandbox ? 'https://www.mozpaga.xyz/api/sandbox/mcp' : UNIFIED_MCP_URL
}

export function vaultExample(tool: string): unknown {
  return (vaultExamples as Record<string, unknown>)[tool] ?? null
}
