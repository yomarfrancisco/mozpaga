import { listDocsApiOperations } from './apiCatalog'

export type DocsPackNavItem = {
  title: string
  href: string
  external?: boolean
}

export type DocsPackNavGroup = {
  title: string
  items: DocsPackNavItem[]
  endpoints?: boolean
}

export function loadDocsPackNav(): DocsPackNavGroup[] {
  const desk = listDocsApiOperations('desk')
  const vault = listDocsApiOperations('vault')
  return [
    {
      title: 'Build',
      items: [
        { title: 'Introduction', href: '' },
        { title: 'Try the sandbox', href: 'quickstart/sandbox' },
        { title: 'Monitor a payment', href: 'guides/monitor-settlement' },
        { title: 'Verify settlement', href: 'concepts/proof-of-payment' },
        { title: 'Routing replay', href: 'guides/routing-replay' },
        { title: 'Allocate USDC', href: 'vault-and-capital' },
        { title: 'Go to production', href: 'quickstart/rest' },
      ],
    },
    {
      title: 'For agents',
      items: [
        { title: 'Build with an AI agent', href: 'quickstart/cursor' },
        { title: 'MCP overview', href: 'mcp/overview' },
        { title: 'MCP tools', href: 'mcp/tools' },
        { title: 'Pairing and scopes', href: 'pairing-and-scopes' },
        { title: 'Mandate', href: 'concepts/mandate' },
      ],
    },
    {
      title: 'Understand',
      items: [
        { title: 'How settlement works', href: 'concepts/how-settlement-works' },
        { title: 'Pay-in and reference', href: 'concepts/pay-in' },
        { title: 'Parts, windows and routes', href: 'concepts/parts-windows-routes' },
        { title: 'Rates and fees', href: 'concepts/rates-and-fees' },
        { title: 'Payments and guarantees', href: 'payments-and-guarantees' },
        { title: 'Vault and cycle', href: 'concepts/vault-and-cycle' },
        { title: 'PAG rewards', href: 'concepts/pag-rewards' },
        { title: 'FAQ', href: 'faq' },
      ],
    },
    {
      title: 'Reference',
      items: [
        { title: 'REST overview', href: 'rest/overview' },
        { title: 'Desk API', href: 'rest/desk' },
        { title: 'Vault API', href: 'rest/vault' },
        { title: 'Errors, limits and versioning', href: 'errors-and-ops' },
      ],
    },
    {
      title: 'Guides',
      items: [
        { title: 'Build a settlement capital agent', href: 'guides/build-capital-agent' },
        { title: 'Replay a settlement cycle', href: 'guides/replay-settlement-cycle' },
      ],
    },
    {
      title: 'Research',
      items: [
        { title: 'Research overview', href: 'research' },
        { title: 'How PAGA learns', href: 'research/how-paga-learns' },
        { title: 'Hidden liquidity', href: 'research/hidden-liquidity' },
        { title: 'Within-bank path intelligence', href: 'research/within-bank-paths' },
        { title: 'Capital recycling', href: 'research/capital-recycling' },
        { title: 'Settlement commitments', href: 'research/settlement-commitments' },
        { title: 'Reproducible experiments', href: 'research/reproducible-experiments' },
        { title: 'Publications', href: 'research/publications' },
      ],
    },
    {
      title: 'Resources',
      items: [
        { title: 'Security and compliance', href: 'security-and-compliance' },
        { title: 'Changelog', href: 'changelog' },
        { title: 'Support', href: 'support' },
        { title: 'Research paper ↗', href: 'https://zenodo.org/records/24773733', external: true },
        { title: 'GitHub ↗', href: 'https://github.com/yomarfrancisco/mozpaga', external: true },
      ],
    },
    {
      title: 'Endpoints',
      endpoints: true,
      items: [
        ...desk.map((op) => ({ title: op.tool, href: op.href })),
        ...vault.map((op) => ({
          title: op.tool === 'pair' || op.tool === 'get_mandate' ? `${op.tool} (vault)` : op.tool,
          href: op.href,
        })),
      ],
    },
  ]
}

export function docsPackNavHrefs(groups = loadDocsPackNav()): string[] {
  return groups.flatMap((group) =>
    group.items.filter((item) => !item.external).map((item) => item.href),
  )
}
