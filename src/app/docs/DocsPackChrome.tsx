'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { DocsPackNavGroup } from '@/lib/docs/packNav'
import { docsPackHref } from '@/lib/docs/packPages'
import { searchDocsPack, type DocsPackSearchDoc } from '@/lib/docs/packSearch'

function Lamp() {
  return (
    <svg className="lamp" width="36" height="36" viewBox="0 0 48 48" role="img" aria-label="PAGA">
      <rect x="21" y="25" width="6" height="13" />
      <rect x="12" y="36" width="24" height="6.5" rx="3.25" />
      <g transform="rotate(-12 24 27)">
        <path d="M18.5 7H29.5Q32 7 32.9 9.4L38.6 23.2Q40 27 36 27H12Q8 27 9.4 23.2L15.1 9.4Q16 7 18.5 7Z" />
        <ellipse fill="#fff" cx="21.6" cy="18.5" rx="2.2" ry="2.9" />
        <ellipse fill="#fff" cx="29.2" cy="18.5" rx="2.2" ry="2.9" />
      </g>
    </svg>
  )
}

function focusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')).filter(
    (node) => !node.hasAttribute('hidden') && node.offsetParent !== null,
  )
}

function resultHref(href: string, hash: string, docsHost: boolean): string {
  const base = docsPackHref(href, docsHost)
  return hash ? `${base}#${hash}` : base
}

export function DocsPackChrome({
  groups,
  docsHost,
  searchDocs,
  children,
}: {
  groups: DocsPackNavGroup[]
  docsHost: boolean
  searchDocs: DocsPackSearchDoc[]
  children: React.ReactNode
}) {
  const pathname = usePathname() || '/'
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const opener = useRef<HTMLElement | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const searchBtn = useRef<HTMLButtonElement>(null)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const titleId = useId()

  function show(kind: 'search' | 'open', from: HTMLElement) {
    opener.current = from
    setQuery('')
    setOpen(true)
    document.body.style.overflow = 'hidden'
    window.setTimeout(() => {
      if (kind === 'search') searchRef.current?.focus()
      else menuRef.current?.querySelector<HTMLElement>('button, input, a')?.focus()
    }, 0)
  }

  function hide() {
    setOpen(false)
    document.body.style.overflow = ''
    const back = opener.current
    window.setTimeout(() => back?.focus(), 0)
  }

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        hide()
        return
      }
      if (event.key !== 'Tab' || !menuRef.current) return
      const nodes = focusable(menuRef.current)
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    setOpen(false)
    document.body.style.overflow = ''
  }, [pathname])

  const q = query.trim()
  const hits = useMemo(() => (q ? searchDocsPack(q, searchDocs) : []), [q, searchDocs])
  const searching = q.length > 0

  return (
    <div className="docsPack">
      <div className="page">
        <header className="head">
          <a href={docsPackHref('', docsHost)}>
            <Lamp />
          </a>
          <button
            ref={searchBtn}
            className="pill sp"
            type="button"
            onClick={(event) => show('search', event.currentTarget)}
          >
            Search
          </button>
          <button
            ref={menuBtn}
            className="pill"
            type="button"
            onClick={(event) => show('open', event.currentTarget)}
          >
            Menu
          </button>
          <a className="pill k" href="https://www.mozpaga.xyz">
            Open app
          </a>
        </header>
        {children}
        <footer className="foot">
          <a href="https://www.mozpaga.xyz">App</a>
          <a href="https://github.com/yomarfrancisco/mozpaga">GitHub</a>
          <a href="https://zenodo.org/records/24773733">Research paper</a>
          <a href={docsPackHref('changelog', docsHost)}>Changelog</a>
          <a href={docsPackHref('support', docsHost)}>Support</a>
        </footer>
      </div>
      <div
        className="menu"
        hidden={!open}
        ref={menuRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="page">
          <header className="head">
            <Lamp />
            <button className="pill k sp" type="button" onClick={hide}>
              Close
            </button>
          </header>
          <p id={titleId} hidden>
            Docs menu
          </p>
          <input
            ref={searchRef}
            type="search"
            placeholder="Search the docs"
            aria-label="Search the docs"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {searching ? (
            hits.length ? (
              <div className="hits">
                {hits.map((hit) => (
                  <a
                    key={`${hit.href}-${hit.hash}-${hit.section}`}
                    href={resultHref(hit.href, hit.hash, docsHost)}
                    onClick={hide}
                  >
                    <b>{hit.title}</b>
                    <span>{hit.section}</span>
                    <small>{hit.snippet}</small>
                  </a>
                ))}
              </div>
            ) : (
              <p className="none">The docs do not cover “{q}”.</p>
            )
          ) : (
            <div className="cols">
              {groups.map((group) => (
                <div key={group.title} hidden={Boolean(group.endpoints)} {...(group.endpoints ? { 'data-ep': '' } : {})}>
                  <h6>{group.title}</h6>
                  {group.items.map((item) => (
                    <a
                      key={`${group.title}-${item.href}-${item.title}`}
                      href={item.external ? item.href : docsPackHref(item.href, docsHost)}
                    >
                      {item.title}
                    </a>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
