import { loadDocsExperienceNav } from '@/lib/docs/docsExperienceNav'
import { extraDocsSearchDocs } from '@/lib/docs/docsMarkdown'
import { loadDocsSearchIndex } from '@/lib/docs/gitbookNav'
import { DocsChrome } from './DocsChrome'
import styles from './docs.module.css'

export const metadata = {
  metadataBase: new URL('https://docs.mozpaga.xyz'),
  title: {
    default: 'PAGA developer docs',
    template: '%s · PAGA docs',
  },
  description:
    'Build agents and applications for cross-border settlement on Mozambique–South Africa.',
  alternates: {
    canonical: 'https://docs.mozpaga.xyz/',
  },
}

const themeBoot = `
(function(){
  try {
    var stored = localStorage.getItem('paga.docs.theme');
    var theme = stored === 'light' || stored === 'dark' ? stored : 'light';
    document.documentElement.dataset.docsTheme = theme;
  } catch (e) {}
})();
`

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  const groups = loadDocsExperienceNav()
  const searchIndex = [...loadDocsSearchIndex(), ...extraDocsSearchDocs()]

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&display=swap"
      />
      <script className={styles.themeBoot} dangerouslySetInnerHTML={{ __html: themeBoot }} />
      <DocsChrome groups={groups} searchIndex={searchIndex}>
        {children}
      </DocsChrome>
    </>
  )
}
