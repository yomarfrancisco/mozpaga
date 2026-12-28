'use client'

import { useState } from 'react'
import styles from './docsV2.module.css'

export function DocsCopyPage({
  markdown,
  pageUrl,
}: {
  markdown: string
  pageUrl: string
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState('')

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
      window.setTimeout(() => setCopied(''), 1400)
    } catch {
      setCopied('')
    }
    setOpen(false)
  }

  return (
    <div className={styles.copyPage}>
      <button type="button" className={styles.copySoft} onClick={() => setOpen((value) => !value)}>
        {copied || 'Copy page'}
      </button>
      {open ? (
        <div className={styles.copyMenu}>
          <button type="button" onClick={() => copy('Copied Markdown', markdown)}>
            Copy Markdown
          </button>
          <button type="button" onClick={() => copy('Copied URL', pageUrl)}>
            Copy page URL
          </button>
        </div>
      ) : null}
    </div>
  )
}
