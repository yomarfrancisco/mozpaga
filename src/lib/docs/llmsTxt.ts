import { loadDocsNav } from './gitbookNav'
import { listDocsApiOperations } from './apiCatalog'
import { allPublishedMarkdown, markdownForDocsPath } from './docsMarkdown'

export function renderLlmsTxt(): string {
  const pages = loadDocsNav()
  const ops = listDocsApiOperations()
  return [
    '# PAGA',
    '',
    '> PAGA routes cross-border payments through banks with hidden and shifting dollar liquidity. Monitor payments, verify settlement and allocate USDC through REST and MCP.',
    '',
    'Start here if you are a coding agent. Use the public sandbox first. Production pairing needs the account owner. Agents cannot move customer payouts.',
    '',
    '## Docs',
    '',
    ...pages.map((page) => {
      const path = page.href ? `/${page.href}` : '/'
      return `- [${page.title}](https://docs.mozpaga.xyz${path}): ${page.group}`
    }),
    '',
    '## Markdown',
    '',
    '- [Homepage Markdown](https://docs.mozpaga.xyz/index.md)',
    ...pages
      .filter((page) => page.href)
      .map((page) => `- [${page.title}](https://docs.mozpaga.xyz/${page.href}.md)`),
    '',
    '## APIs',
    '',
    '- [Desk OpenAPI](https://www.mozpaga.xyz/api/desk/openapi)',
    '- [Vault OpenAPI](https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json)',
    '- [Production MCP](https://www.mozpaga.xyz/api/paga/mcp)',
    '- [Sandbox MCP](https://www.mozpaga.xyz/api/sandbox/mcp)',
    '- [Sandbox scenario](https://www.mozpaga.xyz/api/sandbox/scenario)',
    '- [Sandbox wide scenario](https://www.mozpaga.xyz/api/sandbox/scenario?payment=SANDBOX-WIDE)',
    '- [Sandbox pair](https://www.mozpaga.xyz/api/sandbox/pair)',
    '',
    '## Operations',
    '',
    ...ops.map((op) => `- [${op.tool}](https://docs.mozpaga.xyz/${op.href}): ${op.method} ${op.path}`),
    '',
    '## Optional',
    '',
    '- [Full Markdown dump](https://docs.mozpaga.xyz/llms-full.txt)',
    '- [Status](https://status.mozpaga.xyz)',
    '',
  ].join('\n')
}

export function renderLlmsFullTxt(): string {
  const pages = allPublishedMarkdown().map(
    (page) => `# ${page.title}\n\nURL: https://docs.mozpaga.xyz/${page.href}\n\n${page.markdown}`,
  )
  const ops = listDocsApiOperations().map((op) => {
    const markdown = markdownForDocsPath(op.href.split('/')) || ''
    return `# ${op.tool}\n\nURL: https://docs.mozpaga.xyz/${op.href}\n\n${markdown}`
  })
  return [...pages, ...ops].join('\n\n---\n\n')
}
