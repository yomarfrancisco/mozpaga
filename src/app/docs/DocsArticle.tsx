import Link from 'next/link'
import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  docsPager,
  extractDocsHeadings,
  githubDocsRawUrl,
  githubDocsUrl,
  type DocsNavItem,
} from '@/lib/docs/gitbookNav'
import { docsWebHref } from '@/lib/docs/docsPaths'
import { DocsCodeBlock } from './DocsCodeBlock'
import { DocsLamp } from './DocsLamp'
import { DocsToc } from './DocsToc'
import { ChevronIcon } from './DocsIcons'
import { SandboxRoutingReplay } from './SandboxRoutingReplay'
import { DocsCopyPage } from './DocsCopyPage'
import styles from './docs.module.css'

const ROUTING_REPLAY_MARK = '<!-- routing-replay -->'

function textFrom(node: unknown): string {
  if (node == null) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textFrom).join('')
  if (typeof node === 'object' && node !== null && 'props' in node) {
    return textFrom((node as { props?: { children?: unknown } }).props?.children)
  }
  return ''
}

export function DocsArticle({
  page,
  markdown,
}: {
  page: DocsNavItem
  markdown: string
}) {
  const headings = extractDocsHeadings(markdown)
  const pager = docsPager(page.href)
  const headingIds = headings.map((heading) => heading.id)
  let headingIndex = 0
  const markdownParts = markdown.split(ROUTING_REPLAY_MARK)
  const markdownComponents = {
    h2: ({ children }: { children?: ReactNode }) => {
      const id = headingIds[headingIndex] || undefined
      headingIndex += 1
      return <h2 id={id}>{children}</h2>
    },
    h3: ({ children }: { children?: ReactNode }) => {
      const id = headingIds[headingIndex] || undefined
      headingIndex += 1
      return <h3 id={id}>{children}</h3>
    },
    a: ({ href, children }: { href?: string; children?: ReactNode }) => {
      const target = href || ''
      if (target.startsWith('/docs') || target.startsWith('#')) {
        return <Link href={target}>{children}</Link>
      }
      return (
        <a href={target} rel={target.startsWith('http') ? 'noreferrer' : undefined}>
          {children}
        </a>
      )
    },
    pre: ({ children }: { children?: ReactNode }) => {
      const child = Array.isArray(children) ? children[0] : children
      const props =
        child && typeof child === 'object' && 'props' in child
          ? (child as { props?: { className?: string; children?: unknown } }).props
          : undefined
      const language = props?.className?.replace('language-', '') || 'text'
      const code = textFrom(props?.children).replace(/\n$/, '')
      return <DocsCodeBlock language={language} code={code} />
    },
    blockquote: ({ children }: { children?: ReactNode }) => (
      <aside className={styles.callout}>
        <DocsLamp size={26} className={styles.brandMark} />
        <div>{children}</div>
      </aside>
    ),
  }

  return (
    <div className={styles.articleLayout}>
      <article className={styles.article}>
        <div className={styles.articleHead}>
          <p className={styles.trail}>
            {page.group ? <span>{page.group}</span> : null}
            {page.group ? <ChevronIcon size={13} /> : null}
            <span>{page.title}</span>
          </p>
          <DocsCopyPage
            markdown={markdown}
            pageUrl={`https://docs.mozpaga.xyz/${page.href || 'index'}`}
          />
        </div>
        {markdownParts.map((part, index) => (
          <div key={index}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {part}
            </ReactMarkdown>
            {index < markdownParts.length - 1 ? <SandboxRoutingReplay /> : null}
          </div>
        ))}
        <div className={styles.pager}>
          {pager.prev ? (
            <Link href={docsWebHref(pager.prev.href)} className={styles.pagerLink}>
              <span>Previous</span>
              <strong>{pager.prev.title}</strong>
            </Link>
          ) : (
            <span />
          )}
          {pager.next ? (
            <Link
              href={docsWebHref(pager.next.href)}
              className={`${styles.pagerLink} ${styles.pagerNext}`}
            >
              <span>Next</span>
              <strong>{pager.next.title}</strong>
            </Link>
          ) : null}
        </div>
      </article>
      <DocsToc
        headings={headings}
        editHref={githubDocsUrl(page.filePath)}
        rawHref={githubDocsRawUrl(page.filePath)}
      />
    </div>
  )
}
