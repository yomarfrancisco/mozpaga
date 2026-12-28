import Link from 'next/link'
import type { DocsApiField, DocsApiOperation as Operation } from '@/lib/docs/apiCatalog'
import { DocsApiExplorer } from './DocsApiExplorer'
import { DocsCopyPage } from './DocsCopyPage'
import styles from './docsV2.module.css'

function Fields({ fields }: { fields: DocsApiField[] }) {
  return (
    <>
      {fields.map((field) => (
        <div key={field.name} className={styles.field}>
          <div className={styles.fieldHead}>
            <code>{field.name}</code>
            <small>{field.type}</small>
            {field.required ? <span className={styles.req}>REQUIRED</span> : null}
          </div>
          {field.description ? <p>{field.description}</p> : null}
          {field.children?.length ? (
            <details className={styles.nestedDetails} open>
              <summary>Nested fields</summary>
              <div className={styles.nested}>
                <Fields fields={field.children} />
              </div>
            </details>
          ) : null}
        </div>
      ))}
    </>
  )
}

export function DocsApiOperation({
  op,
  markdown,
}: {
  op: Operation
  markdown: string
}) {
  const pageUrl = `https://docs.mozpaga.xyz/${op.href}`
  return (
    <div className={styles.apiLayout}>
      <article className={styles.apiMain}>
        <div className={styles.sectionHead}>
          <p className={styles.kicker}>
            Reference / {op.surface === 'desk' ? 'Desk API' : 'Vault API'}
          </p>
          <DocsCopyPage markdown={markdown} pageUrl={pageUrl} />
        </div>
        <h1>{op.tool}</h1>
        <div className={styles.methodRow}>
          <span className={styles.method}>{op.method}</span>
          <code>{op.path}</code>
        </div>
        <p className={styles.lede}>{op.description || op.summary}</p>
        <div className={styles.metaGrid}>
          <div>
            <small>SCOPE</small>
            <strong>{op.scope}</strong>
          </div>
          <div>
            <small>AUTHENTICATION</small>
            <strong>{op.authentication}</strong>
          </div>
          <div>
            <small>MCP TOOL</small>
            <strong>{op.mcpTool || 'REST only'}</strong>
          </div>
          <div>
            <small>SANDBOX</small>
            <strong>{op.sandbox ? 'Available' : 'Copy only'}</strong>
          </div>
        </div>
        <p className={styles.lede}>{op.sandboxNote}</p>

        <section className={styles.section}>
          <h2>Request</h2>
          {op.params.length ? <Fields fields={op.params} /> : <p className={styles.lede}>No request fields.</p>}
        </section>

        <section className={styles.section}>
          <h2>Response</h2>
          {op.response.length ? <Fields fields={op.response} /> : <p className={styles.lede}>JSON object from the handler.</p>}
          {op.statusValues.length ? (
            <p className={styles.lede}>Status values: {op.statusValues.join(', ')}</p>
          ) : null}
        </section>

        <section className={styles.section}>
          <h2>Errors</h2>
          <table className={styles.errors}>
            <thead>
              <tr>
                <th>Status</th>
                <th>Meaning</th>
              </tr>
            </thead>
            <tbody>
              {op.errors.map((item) => (
                <tr key={item.status}>
                  <td>{item.status}</td>
                  <td>{item.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <p className={styles.guideLink}>
          <Link href="/docs/guides/monitor-settlement">Guide: Build a settlement monitoring agent →</Link>
        </p>
        <p className={styles.guideLink}>
          <Link href="/docs/concepts/proof-of-payment">Concept: Proof of payment →</Link>
        </p>
        <p className={styles.guideLink}>
          <Link href="/docs/guides/routing-replay">See these parts in the routing replay →</Link>
        </p>
        <p className={styles.guideLink}>
          <Link href={op.surface === 'desk' ? '/docs/rest/desk' : '/docs/rest/vault'}>
            Full generated {op.surface} reference →
          </Link>
        </p>
      </article>
      <DocsApiExplorer op={op} />
    </div>
  )
}
