import Link from 'next/link'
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
import styles from './docs.module.css'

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

  return (
    <div className={styles.articleLayout}>
      <article className={styles.article}>
        <p className={styles.trail}>
          {page.group ? <span>{page.group}</span> : null}
          {page.group ? <span aria-hidden>›</span> : null}
          <span>{page.title}</span>
        </p>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h2: ({ children }) => {
              const id = headingIds[headingIndex] || undefined
              headingIndex += 1
              return <h2 id={id}>{children}</h2>
            },
            h3: ({ children }) => {
              const id = headingIds[headingIndex] || undefined
              headingIndex += 1
              return <h3 id={id}>{children}</h3>
            },
            a: ({ href, children }) => {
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
            pre: ({ children }) => {
              const child = Array.isArray(children) ? children[0] : children
              const props =
                child && typeof child === 'object' && 'props' in child
                  ? (child as { props?: { className?: string; children?: unknown } }).props
                  : undefined
              const language = props?.className?.replace('language-', '') || 'text'
              const code = textFrom(props?.children).replace(/\n$/, '')
              return <DocsCodeBlock language={language} code={code} />
            },
            blockquote: ({ children }) => (
              <aside className={styles.callout}>{children}</aside>
            ),
          }}
        >
          {markdown}
        </ReactMarkdown>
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
      <aside className={styles.toc}>
        {headings.length ? (
          <>
            <p>On this page</p>
            <ul>
              {headings.map((heading) => (
                <li key={heading.id} className={heading.level === 3 ? styles.tocSub : undefined}>
                  <a href={`#${heading.id}`}>{heading.text}</a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className={styles.tocMeta}>
          <a href={githubDocsUrl(page.filePath)}>Edit this page on GitHub</a>
        </p>
        <p className={styles.tocMeta}>
          <a href={githubDocsRawUrl(page.filePath)}>Open as Markdown</a>
        </p>
      </aside>
    </div>
  )
}
