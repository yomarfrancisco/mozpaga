import type { MetadataRoute } from 'next'
import { loadDocsNav } from '@/lib/docs/gitbookNav'
import { listDocsApiOperations } from '@/lib/docs/apiCatalog'

const SITE = 'https://www.mozpaga.xyz'
const DOCS = 'https://docs.mozpaga.xyz'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    {
      url: `${SITE}/privacy`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${SITE}/terms`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
  ]

  for (const item of loadDocsNav()) {
    const path = item.href ? `/${item.href}` : '/'
    pages.push({
      url: `${DOCS}${path === '/' ? '/' : path}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: item.href ? 0.7 : 0.8,
    })
  }

  pages.push({
    url: `${DOCS}/llms.txt`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.6,
  })
  for (const op of listDocsApiOperations()) {
    pages.push({
      url: `${DOCS}/${op.href}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    })
  }

  return pages
}
