import {
  loadDocsNav,
  readDocsMarkdown,
  resolveDocsPage,
} from './gitbookNav'
import { listDocsApiOperations, resolveDocsApiOperation, type DocsApiField } from './apiCatalog'

function markdownFields(field: DocsApiField, indent = ''): string[] {
  const line = `${indent}- \`${field.name}\` (${field.type}${field.required ? ', required' : ''})${
    field.description ? ` — ${field.description}` : ''
  }`
  const nested = (field.children || []).flatMap((child) => markdownFields(child, `${indent}  `))
  return [line, ...nested]
}

export function markdownForDocsPath(slug: string[] | undefined): string | null {
  const parts = slug || []
  const key = parts.join('/')
  if (parts[0] === 'rest' && (parts[1] === 'desk' || parts[1] === 'vault') && parts[2] && !parts[3]) {
    const op = resolveDocsApiOperation(parts[1], parts[2])
    if (!op) return null
    return [
      `# ${op.tool}`,
      '',
      `${op.method} \`${op.path}\``,
      '',
      op.description || op.summary,
      '',
      `- Scope: \`${op.scope}\``,
      `- Authentication: ${op.authentication}`,
      `- MCP tool: ${op.mcpTool || 'none'}`,
      `- Sandbox: ${op.sandboxNote}`,
      '',
      '## Request',
      '',
      ...(op.params.length
        ? op.params.flatMap((field) => markdownFields(field))
        : ['No request fields.']),
      '',
      '## Response',
      '',
      ...(op.response.length
        ? op.response.flatMap((field) => markdownFields(field))
        : ['JSON object from the handler.']),
      '',
      '## Errors',
      '',
      ...op.errors.map((item) => `- ${item.status}: ${item.meaning}`),
      '',
      `Canonical HTML: https://docs.mozpaga.xyz/${op.href}`,
      '',
    ].join('\n')
  }
  const page = resolveDocsPage(parts)
  if (!page) return null
  return readDocsMarkdown(page.filePath)
}

export function allPublishedMarkdown(): Array<{ href: string; title: string; markdown: string }> {
  return loadDocsNav().map((item) => ({
    href: item.href,
    title: item.title,
    markdown: readDocsMarkdown(item.filePath),
  }))
}

export function extraDocsSearchDocs() {
  return [
    {
      title: 'Routing replay',
      href: 'guides/routing-replay',
      group: 'Build',
      headings: ['Stages'],
      text: 'Synthetic routing replay SANDBOX-REF adaptive allocation',
    },
    ...listDocsApiOperations().map((op) => ({
      title: op.tool,
      href: op.href,
      group: op.surface === 'desk' ? 'Desk API' : 'Vault API',
      headings: ['Request', 'Response', 'Errors'],
      text: `${op.summary} ${op.description} ${op.path}`,
    })),
  ]
}
