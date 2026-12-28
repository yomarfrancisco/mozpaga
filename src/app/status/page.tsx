import { headers } from 'next/headers'
import { assembleStatus } from '@/lib/status/assembleStatus'
import styles from './status.module.css'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'PAGA status',
  description: 'Operational health of PAGA infrastructure.',
  robots: { index: true, follow: true },
}

function label(state: string): string {
  return state.replace(/_/g, ' ')
}

export default async function StatusPage() {
  const host = headers().get('host') || 'www.mozpaga.xyz'
  const origin = host.includes('localhost') ? `http://${host}` : 'https://www.mozpaga.xyz'
  const report = await assembleStatus(origin)
  const checked = new Date(report.checkedAtMs).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.kicker}>PAGA</p>
        <h1>Service status</h1>
        <p className={styles.lead}>
          Infrastructure health for the application, APIs, settlement engine, vault services, proof
          verification and developer documentation.
        </p>
        <p className={`${styles.overall} ${styles[report.overall]}`}>{label(report.overall)}</p>
        <p className={styles.checked}>Checked {checked}</p>
      </header>

      <section className={styles.list} aria-label="Components">
        {report.components.map((component) => (
          <article key={component.id} className={styles.row}>
            <div>
              <h2>{component.name}</h2>
              <p>{component.evidence}</p>
            </div>
            <span className={`${styles.badge} ${styles[component.state]}`}>{label(component.state)}</span>
          </article>
        ))}
      </section>

      <section className={styles.notes}>
        <h2>What this page does not measure</h2>
        {report.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </section>

      <section className={styles.history}>
        <h2>Recorded checks</h2>
        {report.history.length === 0 ? (
          <p>No historical snapshots are stored yet. Measurement begins from this deployment.</p>
        ) : (
          <ol>
            {report.history.map((row) => (
              <li key={row.atMs}>
                <span>{new Date(row.atMs).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')}</span>
                <span>{label(row.overall)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  )
}
