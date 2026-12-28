'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DocsExperienceGroup } from '@/lib/docs/docsExperienceNav'
import type { DocsSearchDoc } from '@/lib/docs/gitbookNav'
import { docsWebHref } from '@/lib/docs/docsPaths'
import {
  ArrowIcon,
  CloseIcon,
  ExternalIcon,
  MenuIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
} from './DocsIcons'
import { DocsLamp } from './DocsLamp'
import styles from './docs.module.css'

const THEME_KEY = 'paga.docs.theme'

function currentPath(pathname: string): string {
  if (pathname === '/docs' || pathname === '/docs/') return '/docs'
  if (pathname.startsWith('/docs/')) return pathname.replace(/\/$/, '')
  if (pathname === '/') return '/docs'
  return `/docs${pathname.replace(/\/$/, '')}`
}

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.dataset.docsTheme = theme
}

export function DocsChrome({
  groups,
  searchIndex,
  children,
}: {
  groups: DocsExperienceGroup[]
  searchIndex: DocsSearchDoc[]
  children: React.ReactNode
}) {
  const pathname = currentPath(usePathname() || '/docs')
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_KEY)
    const next = stored === 'light' || stored === 'dark' ? stored : 'light'
    setTheme(next)
    applyTheme(next)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
    setSearchOpen(false)
  }, [pathname])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const key = event.key?.toLowerCase()
      if ((event.metaKey || event.ctrlKey) && (key === 'k' || event.code === 'KeyK')) {
        event.preventDefault()
        setSearchOpen(true)
        setMenuOpen(false)
      }
      if (event.key === 'Escape') {
        setSearchOpen(false)
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus()
  }, [searchOpen])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return searchIndex.slice(0, 8)
    const tokens = q.split(/[^a-z0-9]+/).filter(Boolean)
    return searchIndex
      .map((doc) => {
        const hay = `${doc.title} ${doc.group} ${doc.headings.join(' ')} ${doc.text}`
          .toLowerCase()
          .replace(/[.\-_]/g, ' ')
        const title = doc.title.toLowerCase()
        const matched = tokens.length > 0 && tokens.every((token) => hay.includes(token))
        const score = matched ? (tokens.every((token) => title.includes(token)) ? 2 : 1) : 0
        return { doc, score }
      })
      .filter((row) => row.score)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((row) => row.doc)
  }, [query, searchIndex])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next)
    window.localStorage.setItem(THEME_KEY, next)
  }

  const nav = (
    <nav className={styles.nav} aria-label="Docs">
      {groups.map((group) => (
        <div key={group.title || 'root'} className={styles.navGroup}>
          {group.title ? <p>{group.title}</p> : null}
          <ul>
            {group.items.map((item) => {
              if (item.external) {
                return (
                  <li key={item.href}>
                    <a href={item.href} target="_blank" rel="noreferrer">
                      {item.title} ↗
                    </a>
                  </li>
                )
              }
              const href = docsWebHref(item.href)
              const active = pathname === href
              return (
                <li key={href}>
                  <Link href={href} className={active ? styles.navActive : undefined}>
                    {item.title}
                  </Link>
                  {item.children?.length &&
                  (pathname === href || pathname.startsWith(`${href}/`)) ? (
                    <ul>
                      {item.children.map((child) => {
                        const childHref = docsWebHref(child.href)
                        return (
                          <li key={childHref}>
                            <Link
                              href={childHref}
                              className={pathname === childHref ? styles.navActive : undefined}
                            >
                              {child.title}
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )

  return (
    <div className={`${styles.shell} ${menuOpen ? styles.shellMenu : ''}`}>
      <header className={styles.header}>
        <Link href="/docs" className={styles.brand}>
          <DocsLamp className={styles.brandMark} />
          <strong>PAGA</strong>
          <span>Docs</span>
        </Link>
        <button
          type="button"
          className={styles.searchBtn}
          onClick={() => setSearchOpen(true)}
        >
          <SearchIcon />
          <span>Search the docs</span>
          <kbd>⌘K</kbd>
        </button>
        <div className={styles.headerActions}>
          <a href="/docs/quickstart/sandbox" className={styles.githubLink}>
            Sandbox
          </a>
          <a href="https://github.com/yomarfrancisco/mozpaga" className={styles.githubLink}>
            GitHub
            <ExternalIcon />
          </a>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <a href="https://www.mozpaga.xyz" className={styles.openApp}>
            Open app
            <ArrowIcon />
          </a>
          <button
            type="button"
            className={styles.phoneSearch}
            aria-label="Search the docs"
            onClick={() => setSearchOpen(true)}
          >
            <SearchIcon size={18} />
          </button>
          <button
            type="button"
            className={styles.menuBtn}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </header>

      {menuOpen ? (
        <div className={styles.phoneMenu}>
          <button
            type="button"
            className={styles.phoneMenuSearch}
            onClick={() => {
              setMenuOpen(false)
              setSearchOpen(true)
            }}
          >
            <SearchIcon size={18} />
            Search the docs
          </button>
          <div className={styles.phoneMenuNav}>{nav}</div>
          <div className={styles.phoneMenuBottom}>
            <a href="https://www.mozpaga.xyz" className={styles.openApp}>
              Open app
              <ArrowIcon size={17} />
            </a>
            <button type="button" className={styles.iconBtn} onClick={toggleTheme} aria-label="Toggle colour theme">
              {theme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.frame}>
          <aside className={styles.sidebar}>{nav}</aside>
          <main className={styles.main}>
            {children}
            <footer className={styles.footer}>
              <Link href="/docs" className={styles.brand}>
                <DocsLamp size={24} className={styles.brandMark} />
                <strong>PAGA</strong>
              </Link>
              <div>
                <a href="https://www.mozpaga.xyz">App</a>
                <a href="https://github.com/yomarfrancisco/mozpaga">GitHub</a>
                <a href="https://zenodo.org/records/24773733">Research paper</a>
                <Link href="/docs/changelog">Changelog</Link>
                <Link href="/docs/support">Support</Link>
              </div>
            </footer>
          </main>
        </div>
      )}

      {searchOpen ? (
        <div className={styles.searchOverlay} onClick={() => setSearchOpen(false)}>
          <div className={styles.searchPanel} onClick={(event) => event.stopPropagation()}>
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search the docs"
              aria-label="Search the docs"
            />
            <ul>
              {results.map((doc) => (
                <li key={doc.href || 'home'}>
                  <Link href={docsWebHref(doc.href)} onClick={() => setSearchOpen(false)}>
                    <strong>{doc.title}</strong>
                    <span>{doc.group}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  )
}
