import fs from 'node:fs'
import path from 'node:path'
import {
  renderDeskApiReference,
  renderVaultApiReference,
} from '../src/lib/docs/renderApiReference'

const root = path.join(process.cwd(), 'docs', 'gitbook', 'rest')
fs.writeFileSync(path.join(root, 'desk.md'), renderDeskApiReference())
fs.writeFileSync(path.join(root, 'vault.md'), renderVaultApiReference())
