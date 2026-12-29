import { buildDeskOpenApi } from '../desk/deskOpenApi'
import { buildOpenApiDocument } from '../vault/vaultAgentTransport'
import {
  docsApiMcpUrl,
  type DocsApiField,
  type DocsApiOperation,
} from './apiCatalog'
import { applyFieldDescriptions } from './fieldDescriptions'

type Schema = Record<string, unknown>

function asSchema(value: unknown): Schema | null {
  return value && typeof value === 'object' ? (value as Schema) : null
}

function exampleType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number'
  return typeof value
}

function objectSample(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) {
    const hit = value.find((item) => item && typeof item === 'object' && !Array.isArray(item))
    return hit ? (hit as Record<string, unknown>) : null
  }
  if (value && typeof value === 'object') return value as Record<string, unknown>
  return null
}

function fieldsFromExample(value: unknown, depth = 0): DocsApiField[] {
  const sample = objectSample(value)
  if (!sample || depth > 4) return []
  return Object.entries(sample).map(([name, child]) => {
    const nested = fieldsFromExample(child, depth + 1)
    return {
      name,
      type: exampleType(child),
      required: false,
      description: '',
      children: nested.length ? nested : undefined,
    }
  })
}

function mergeFields(base: DocsApiField[], extra: DocsApiField[]): DocsApiField[] {
  const seen = new Set(base.map((field) => field.name))
  return [...base, ...extra.filter((field) => !seen.has(field.name))]
}

export function fillFieldsFromExample(fields: DocsApiField[], example: unknown): DocsApiField[] {
  const root = objectSample(example)
  return applyFieldDescriptions(fields.map((field) => fillField(field, root ? root[field.name] : undefined)))
}

function fillField(field: DocsApiField, value: unknown): DocsApiField {
  const fromExample = fieldsFromExample(value)
  if (field.children?.length) {
    const sample = objectSample(value)
    return {
      ...field,
      children: mergeFields(
        field.children.map((child) => fillField(child, sample ? sample[child.name] : undefined)),
        fromExample,
      ),
    }
  }
  return fromExample.length ? { ...field, children: fromExample } : field
}

function openApiOperation(op: DocsApiOperation): Schema | null {
  if (op.surface === 'desk') {
    const doc = buildDeskOpenApi() as { paths: Record<string, Record<string, unknown>> }
    const path = op.path.replace(/^\/api\/desk/, '') || '/'
    return asSchema(doc.paths[path]?.[op.method.toLowerCase()])
  }
  const doc = buildOpenApiDocument() as { paths: Record<string, Record<string, unknown>> }
  const path = op.path.replace(/^\/api\/vault\/rest\/v1/, '') || '/'
  return asSchema(doc.paths[path]?.[op.method.toLowerCase()])
}

export function docsApiHtmlParams(op: DocsApiOperation): DocsApiField[] {
  const listed = openApiOperation(op)
  const parameters = Array.isArray(listed?.parameters) ? listed!.parameters : []
  const extra: DocsApiField[] = []
  for (const raw of parameters) {
    const param = asSchema(raw)
    if (!param || param.$ref) continue
    const where = String(param.in || '')
    if (where !== 'query' && where !== 'path') continue
    const name = String(param.name || '')
    if (!name || name === 'api_key') continue
    if (op.params.some((field) => field.name === name) || extra.some((field) => field.name === name)) {
      continue
    }
    const schema = asSchema(param.schema)
    extra.push({
      name,
      type: String(schema?.type || 'string'),
      required: Boolean(param.required),
      description: String(param.description || ''),
      children: undefined,
    })
  }
  return applyFieldDescriptions([...op.params, ...extra])
}

export function docsApiQueryNames(op: DocsApiOperation): string[] {
  const listed = openApiOperation(op)
  const parameters = Array.isArray(listed?.parameters) ? listed!.parameters : []
  return parameters
    .map((raw) => asSchema(raw))
    .filter((param): param is Schema => Boolean(param && param.in === 'query' && param.name))
    .map((param) => String(param.name))
}

export function docsApiPathNames(op: DocsApiOperation): string[] {
  const listed = openApiOperation(op)
  const parameters = Array.isArray(listed?.parameters) ? listed!.parameters : []
  return parameters
    .map((raw) => asSchema(raw))
    .filter((param): param is Schema => Boolean(param && param.in === 'path' && param.name))
    .map((param) => String(param.name))
}

export function docsApiNeedsIdempotency(op: DocsApiOperation): boolean {
  return op.surface === 'vault' && op.method === 'POST' && op.tool !== 'pair'
}

export type DocsApiRunField = {
  name: string
  type: string
  production: string
  sandbox: string
}

function stringifyDefault(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  return JSON.stringify(value)
}

export function docsApiRunFields(op: DocsApiOperation): DocsApiRunField[] {
  const example = objectSample(op.exampleRequest) || {}
  return docsApiHtmlParams(op).map((field) => {
    const fromExample = stringifyDefault(example[field.name])
    let production = fromExample
    let sandbox = fromExample
    if (field.name === 'paymentReference') {
      production = production || 'EXAMPLE-REF'
      sandbox = 'SANDBOX-REF'
    }
    if (field.name === 'code') {
      production = production || 'ABCD-EFGH'
      sandbox = 'SANDBOX'
    }
    if (field.name === 'name') {
      production = production || 'Cursor'
      sandbox = sandbox || 'My agent'
    }
    if (field.name === 'id') {
      production = production || 'WITHDRAWAL_ID'
    }
    return { name: field.name, type: field.type, production, sandbox }
  })
}

export function docsApiExamplePair(op: DocsApiOperation): {
  production: [number, unknown]
  sandbox: [number, unknown]
} {
  const sandboxBody = op.exampleResponse ?? { ok: true }
  return {
    production: [200, sandboxBody],
    sandbox: [200, sandboxBody],
  }
}

export { docsApiMcpUrl }
