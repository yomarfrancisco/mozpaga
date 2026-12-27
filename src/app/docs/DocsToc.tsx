'use client'

import { useEffect, useState } from 'react'
import type { DocsHeading } from '@/lib/docs/gitbookNav'
import styles from './docs.module.css'

export function DocsToc({
  headings,
  editHref,
  rawHref,
}: {
  headings: DocsHeading[]
  editHref: string
  rawHref: string
}) {
  const [active, setActive] = useState(headings[0]?.id || '')

  useEffect(() => {
    const nodes = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((node): node is HTMLElement => Boolean(node))
    if (!nodes.length) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (visible?.target.id) setActive(visible.target.id)
      },
      { rootMargin: '-20% 0px -70% 0px', threshold: [0, 1] },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [headings])

  return (
    <aside className={styles.toc}>
      {headings.length ? (
        <>
          <p>On this page</p>
          <ul>
            {headings.map((heading) => (
              <li key={heading.id} className={heading.level === 3 ? styles.tocSub : undefined}>
                <a
                  href={`#${heading.id}`}
                  className={active === heading.id ? styles.tocActive : undefined}
                >
                  {heading.text}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className={styles.tocMeta}>
        <a href={editHref}>Edit this page on GitHub ↗</a>
        <a href={rawHref}>Open as Markdown ↗</a>
      </div>
    </aside>
  )
}
