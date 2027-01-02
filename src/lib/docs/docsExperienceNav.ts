import { loadDocsNav, loadDocsNavGroups, type DocsNavGroup, type DocsNavItem } from './gitbookNav'
import { listDocsApiOperations } from './apiCatalog'

export type DocsExperienceItem = {
  title: string
  href: string
  external?: boolean
  children?: DocsExperienceItem[]
}

export type DocsExperienceGroup = {
  title: string
  items: DocsExperienceItem[]
}

const BUILD: Array<{ title: string; href: string }> = [
  { title: 'Introduction', href: '' },
  { title: 'Try the sandbox', href: 'quickstart/sandbox' },
  { title: 'Monitor a payment', href: 'guides/monitor-settlement' },
  { title: 'Verify settlement', href: 'concepts/proof-of-payment' },
  { title: 'Explore adaptive routing', href: 'guides/routing-replay' },
  { title: 'Allocate USDC', href: 'vault-and-capital' },
  { title: 'Go to production', href: 'quickstart/rest' },
]

const FOR_AGENTS: Array<{ title: string; href: string }> = [
  { title: 'Build with an AI agent', href: 'quickstart/cursor' },
  { title: 'MCP overview', href: 'mcp/overview' },
  { title: 'MCP tools', href: 'mcp/tools' },
  { title: 'Mandates and scopes', href: 'pairing-and-scopes' },
  { title: 'Mandate', href: 'concepts/mandate' },
]

const UNDERSTAND: Array<{ title: string; href: string }> = [
  { title: 'How settlement works', href: 'concepts/how-settlement-works' },
  { title: 'Pay-in and reference', href: 'concepts/pay-in' },
  { title: 'Parts, windows and routes', href: 'concepts/parts-windows-routes' },
  { title: 'Rates and fees', href: 'concepts/rates-and-fees' },
  { title: 'Payments and guarantees', href: 'payments-and-guarantees' },
  { title: 'Vault and cycle', href: 'concepts/vault-and-cycle' },
  { title: 'Cycle statement verification', href: 'concepts/cycle-statement-verification' },
  { title: 'Cycle statement trust boundaries', href: 'concepts/cycle-statement-trust' },
  { title: 'PAG rewards', href: 'concepts/pag-rewards' },
  { title: 'FAQ', href: 'faq' },
]

const RESOURCES: Array<{ title: string; href: string; external?: boolean }> = [
  { title: 'Security and compliance', href: 'security-and-compliance' },
  { title: 'Changelog', href: 'changelog' },
  { title: 'Support', href: 'support' },
  { title: 'Build a settlement capital agent', href: 'guides/build-capital-agent' },
  { title: 'Replay a settlement cycle', href: 'guides/replay-settlement-cycle' },
  { title: 'Research paper', href: 'https://zenodo.org/records/24773733', external: true },
  { title: 'GitHub', href: 'https://github.com/yomarfrancisco/mozpaga', external: true },
]

function itemFromNav(nav: DocsNavItem[], href: string, title: string): DocsExperienceItem | null {
  if (!href) return { title, href: '' }
  const hit = nav.find((item) => item.href === href)
  if (!hit && href !== 'guides/routing-replay') return null
  return { title, href }
}

export function loadDocsExperienceNav(): DocsExperienceGroup[] {
  const nav = loadDocsNav()
  const used = new Set<string>()
  const take = (rows: Array<{ title: string; href: string; external?: boolean }>) =>
    rows
      .map((row) => {
        if (row.external) return { title: row.title, href: row.href, external: true }
        const item = itemFromNav(nav, row.href, row.title)
        if (item) used.add(row.href)
        return item
      })
      .filter((row): row is DocsExperienceItem => Boolean(row))

  const deskOps = listDocsApiOperations('desk').map((op) => ({
    title: op.tool,
    href: op.href,
  }))
  const vaultOps = listDocsApiOperations('vault').map((op) => ({
    title: op.tool,
    href: op.href,
  }))

  const reference: DocsExperienceItem[] = [
    { title: 'REST overview', href: 'rest/overview' },
    { title: 'Desk API', href: 'rest/desk', children: deskOps },
    { title: 'Vault API', href: 'rest/vault', children: vaultOps },
    { title: 'Errors, limits and versioning', href: 'errors-and-ops' },
  ]
  used.add('rest/overview')
  used.add('rest/desk')
  used.add('rest/vault')
  used.add('errors-and-ops')
  used.add('guides/routing-replay')

  const groups: DocsExperienceGroup[] = [
    { title: 'Build', items: take(BUILD) },
    { title: 'For agents', items: take(FOR_AGENTS) },
    { title: 'Understand', items: take(UNDERSTAND) },
    { title: 'Reference', items: reference },
    { title: 'Resources', items: take(RESOURCES) },
  ]
  const leftover = nav
    .filter((item) => !used.has(item.href) && item.href)
    .map((item) => ({ title: item.title, href: item.href }))
  if (leftover.length) groups.push({ title: 'More', items: leftover })
  return groups
}

export function publishedDocsHrefs(): string[] {
  return loadDocsNav().map((item) => item.href)
}

export function experienceNavHrefs(groups = loadDocsExperienceNav()): string[] {
  const hrefs: string[] = []
  for (const group of groups) {
    for (const item of group.items) {
      if (!item.external) hrefs.push(item.href)
      for (const child of item.children || []) hrefs.push(child.href)
    }
  }
  return hrefs
}

export function loadDocsNavGroupsUnchanged(): DocsNavGroup[] {
  return loadDocsNavGroups()
}
