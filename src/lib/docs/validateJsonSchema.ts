/**
 * Small JSON Schema checker for published request examples.
 * Covers type, required, properties, items, enum, and additionalProperties.
 */

type Schema = Record<string, unknown>

function asSchema(value: unknown): Schema | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Schema) : null
}

function typeNames(schema: Schema): string[] {
  if (Array.isArray(schema.type)) return schema.type.map(String)
  if (typeof schema.type === 'string') return [schema.type]
  if (schema.properties || schema.required) return ['object']
  if (schema.items) return ['array']
  return []
}

function matchesType(value: unknown, type: string): boolean {
  if (type === 'null') return value === null
  if (type === 'array') return Array.isArray(value)
  if (type === 'object') return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
  if (type === 'integer') return typeof value === 'number' && Number.isInteger(value)
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value)
  return typeof value === type
}

export function validateJsonSchema(value: unknown, schema: unknown, path = '$'): string[] {
  const spec = asSchema(schema)
  if (!spec) return []
  const errors: string[] = []
  const types = typeNames(spec)
  if (types.length && !types.some((type) => matchesType(value, type))) {
    errors.push(`${path} expected ${types.join(' | ')}`)
    return errors
  }
  if (Array.isArray(spec.enum) && !spec.enum.some((item) => Object.is(item, value))) {
    errors.push(`${path} is not one of the allowed values`)
  }
  if (typeof spec.minimum === 'number' && typeof value === 'number' && value < spec.minimum) {
    errors.push(`${path} is below minimum ${spec.minimum}`)
  }
  if (
    typeof spec.exclusiveMinimum === 'number' &&
    typeof value === 'number' &&
    value <= spec.exclusiveMinimum
  ) {
    errors.push(`${path} is not above exclusiveMinimum ${spec.exclusiveMinimum}`)
  }
  if (typeof spec.maximum === 'number' && typeof value === 'number' && value > spec.maximum) {
    errors.push(`${path} is above maximum ${spec.maximum}`)
  }
  if (typeof spec.minLength === 'number' && typeof value === 'string' && value.length < spec.minLength) {
    errors.push(`${path} is shorter than minLength ${spec.minLength}`)
  }
  if (Array.isArray(value) && spec.items) {
    value.forEach((item, index) => {
      errors.push(...validateJsonSchema(item, spec.items, `${path}[${index}]`))
    })
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    const properties = asSchema(spec.properties) || {}
    const required = Array.isArray(spec.required) ? spec.required.map(String) : []
    for (const key of required) {
      if (!(key in record)) errors.push(`${path}.${key} is required`)
    }
    for (const [key, child] of Object.entries(record)) {
      if (properties[key]) {
        errors.push(...validateJsonSchema(child, properties[key], `${path}.${key}`))
      } else if (spec.additionalProperties === false) {
        errors.push(`${path}.${key} is not allowed`)
      } else if (asSchema(spec.additionalProperties)) {
        errors.push(...validateJsonSchema(child, spec.additionalProperties, `${path}.${key}`))
      }
    }
  }
  return errors
}

export function assertValidJsonSchema(value: unknown, schema: unknown, label: string): void {
  const errors = validateJsonSchema(value, schema)
  if (errors.length) {
    throw new Error(`${label}: ${errors.join('; ')}`)
  }
}
