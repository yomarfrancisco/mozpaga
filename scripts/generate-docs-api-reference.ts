import fs from 'node:fs'
import path from 'node:path'
import {
  renderDeskApiReference,
  renderVaultApiReference,
} from '../src/lib/docs/renderApiReference'
import { renderMcpToolsReference } from '../src/lib/docs/renderMcpReference'

const rest = path.join(process.cwd(), 'docs', 'gitbook', 'rest')
fs.writeFileSync(path.join(rest, 'desk.md'), renderDeskApiReference())
fs.writeFileSync(path.join(rest, 'vault.md'), renderVaultApiReference())
fs.writeFileSync(
  path.join(process.cwd(), 'docs', 'gitbook', 'mcp', 'tools.md'),
  renderMcpToolsReference(),
)
