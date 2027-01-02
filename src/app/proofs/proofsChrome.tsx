import type { ReactNode } from 'react'
import styles from './proofs.module.css'

export function PagaMark() {
  return (
    <svg className={styles.mark} width="36" height="36" viewBox="0 0 48 48" role="img" aria-label="PAGA">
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

export function ProofsChrome({ children }: { children: ReactNode }) {
  return (
    <div className={`${styles.shell} proofsShell`}>
      <header className={styles.header}>
        <a className={styles.logo} href="/" aria-label="PAGA">
          <PagaMark />
        </a>
        <a className={styles.docsBtn} href="https://docs.mozpaga.xyz/">
          Docs
        </a>
        <a className={styles.appBtn} href="/">
          Open app
        </a>
      </header>
      {children}
      <footer className={styles.footer}>
        <a href="/">App</a>
        <a href="https://docs.mozpaga.xyz/">Docs</a>
        <a href="https://github.com/yomarfrancisco/mozpaga">GitHub</a>
        <a href="https://zenodo.org/records/24773733">Research paper</a>
      </footer>
    </div>
  )
}
