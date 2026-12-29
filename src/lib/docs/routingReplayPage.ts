import { sandboxRoutingScenario } from '../sandbox/scenario'
import { sandboxWideScenario } from '../sandbox/wideScenario'

type SplitChance = { allocation: ReadonlyArray<{ route: string; amountZar: number }>; chance: number }

function rand(amount: number): string {
  return `R${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}`
}

function pct(chance: number): string {
  return `${Math.round(chance * 100)}%`
}

function pct1(chance: number): string {
  return `${(Math.round(chance * 1000) / 10).toFixed(1)}%`
}

function northAmount(split: SplitChance): number {
  return split.allocation.find((row) => row.route === 'ROUTE_NORTH')?.amountZar || 0
}

function oddsBars(splits: readonly SplitChance[], chosenNorth: number, step: number) {
  const shown = splits.filter((split) => northAmount(split) % step === 0)
  const max = Math.max(...shown.map((split) => split.chance), 0.0001)
  return shown
    .map((split) => {
      const on = northAmount(split) === chosenNorth
      const height = ((split.chance / max) * 82).toFixed(1)
      return `<div class="${on ? 'on' : ''}">${pct(split.chance)}<i style="height:${height}%"></i></div>`
    })
    .join('')
}

function axis(from: number, to: number, step: number) {
  const labels: string[] = []
  for (let value = from; value <= to; value += step) labels.push(`<span>${value}</span>`)
  return labels.join('')
}

function stage(id: string) {
  const row = sandboxRoutingScenario.stages.find((item) => item.id === id)
  if (!row) throw new Error(`missing sandbox stage ${id}`)
  return row as Record<string, unknown>
}

export function routingReplayHtml(): string {
  const initial = stage('initial_allocation')
  const realloc = stage('reallocation')
  const firstSplits = initial.consideredSplits as SplitChance[]
  const firstChosen = initial.chosenSplit as SplitChance
  const beforeSplits = realloc.consideredSplitsWithoutNewEvidence as SplitChance[]
  const beforeChosen = realloc.chosenSplitWithoutNewEvidence as SplitChance
  const afterSplits = realloc.consideredSplits as SplitChance[]
  const afterChosen = realloc.chosenSplit as SplitChance
  const firstNorth = northAmount(firstChosen)
  const firstSouth = 22000 - firstNorth
  const afterNorth = northAmount(afterChosen)
  const afterSouth = 12000 - afterNorth
  const wide = sandboxWideScenario
  const used = wide.first.short.filter((row) => row.amount > 0).length
  const zeroRoom = wide.first.scored - wide.first.eligible
  const histMax = Math.max(...wide.first.hist, 1)
  const shortScores = wide.first.short.map((row) => row.score)
  const hist = wide.first.hist
    .map((count, index) => {
      const lo = (index / wide.first.hist.length) * wide.first.max
      const hi = ((index + 1) / wide.first.hist.length) * wide.first.max
      const on = shortScores.some((score) => score >= lo && (index === wide.first.hist.length - 1 ? score <= hi : score < hi))
      return `<i class="${on ? 'on' : ''}" style="height:${((count / histMax) * 100).toFixed(1)}%"></i>`
    })
    .join('')
  const shortRows = wide.first.short
    .map((row) => {
      const [from, to] = row.route.split('-')
      const unused = row.amount > 0 ? '' : 'unused'
      const width = Math.round(row.chance * 120)
      return `<tr class="${unused}"><td>${from}<span class="arrow">→</span>${to}</td><td><span class="od"><i style="width:${width}px"></i>${pct(row.chance)}</span></td><td>${rand(row.room)}</td><td>${row.amount ? rand(row.amount) : '–'}</td></tr>`
    })
    .join('')
  const parts = wide.first.byParts
  const partsMax = Math.max(...parts.map((row) => row.p), 0.0001)
  const partBars = parts
    .map((row) => {
      const on = row.parts === used
      return `<div class="${on ? 'on' : ''}">${pct1(row.p)}<i style="height:${((row.p / partsMax) * 82).toFixed(1)}%"></i></div>`
    })
    .join('')
  const partAxis = parts.map((row) => `<span>${row.parts}</span>`).join('')
  const afterShort = wide.withEvidence.short.filter((row) => row.amount > 0)
  const afterTotal = afterShort.reduce((sum, row) => sum + row.amount, 0) || 1
  const afterSplit = afterShort
    .map((row, index) => {
      const share = (row.amount / afterTotal) * 100
      const basis = index === 0 ? `calc(${share.toFixed(3)}% - 3px)` : `${share.toFixed(3)}%`
      const klass = index === 0 ? 'n' : 's'
      const [from, to] = row.route.split('-')
      return `<div class="${klass}" style="flex:0 0 ${basis}"><small>${from} → ${to}</small><b>${rand(row.amount)}</b></div>`
    })
    .join('')
  const bankRows = Object.keys(wide.first.banks)
    .map((bank) => {
      const before = wide.first.banks[bank as keyof typeof wide.first.banks]
      const after = wide.withEvidence.banks[bank as keyof typeof wide.withEvidence.banks]
      return `<tr><td>${bank}</td><td>${pct(before)}</td><td>${pct(after)}</td></tr>`
    })
    .join('')

  return `<div class="top"><div class="crumb">Build</div><h1>Routing replay</h1><p class="lead">Watch the router choose. Two synthetic payments, with the odds behind every decision.</p></div><section class="sec" id="two-banks"><div><div class="num">01</div><div class="lab">Two banks</div></div><div><h2>Pick the split most likely to land</h2><p>A ${rand(22000)} payment can go through two banks, North and South. The router compares ${firstSplits.length} ways to split it and takes the one with the best chance that both parts land.</p><div class="card"><div class="cols" role="img" aria-label="Chance that both parts land, for each split">${oddsBars(firstSplits, firstNorth, 2000)}</div><div class="axis">${axis(0, 22, 2)}</div><div class="cap2">Amount sent through North, in thousands of rand. The rest goes through South.</div><div class="key"><small>Chosen</small><b>${rand(firstNorth)} through North and ${rand(firstSouth)} through South. ${pct(firstChosen.chance)} chance.</b></div></div></div></section><section class="sec" id="new-evidence"><div><div class="num">02</div><div class="lab">New evidence</div><div class="aux">When it lands<a href="/docs/concepts/proof-of-payment">Verify settlement →</a></div></div><div><h2>One decline changes the odds</h2><p>${rand(10000)} lands. North then declines the next amount, so ${rand(12000)} is still outstanding.</p><div class="card"><div class="tog" style="margin-top:0"><button data-show="a" aria-pressed="false">Before the decline</button><button data-show="b" aria-pressed="true">After the decline</button></div><div data-panel="a" hidden><div class="cols" role="img" aria-label="Chance that both parts land, for each split">${oddsBars(beforeSplits, northAmount(beforeChosen), 1000)}</div><div class="axis">${axis(0, 12, 1)}</div><div class="cap2">Amount sent through North, in thousands of rand. The rest goes through South.</div><div class="key"><small>Would have chosen</small><b>All ${rand(12000)} through North. ${pct(beforeChosen.chance)} chance.</b></div></div><div data-panel="b"><div class="cols" role="img" aria-label="Chance that both parts land, for each split">${oddsBars(afterSplits, afterNorth, 1000)}</div><div class="axis">${axis(0, 12, 1)}</div><div class="cap2">Amount sent through North, in thousands of rand. The rest goes through South.</div><div class="key"><small>Chosen</small><b>${rand(afterNorth)} through North and ${rand(afterSouth)} through South. ${pct(afterChosen.chance)} chance.</b></div></div></div><p class="after">Sending all ${rand(12000)} through North now has almost no chance.</p></div></section><section class="sec" id="many-banks"><div><div class="num">03</div><div class="lab">Many banks</div></div><div><h2>A ${rand(600000)} payment across 15 banks</h2><p>Large payments have far more choices. The router scores each path on both banks, the rail, and how much room each account has left today.</p><div class="fun"><div><b>${wide.first.scored.toLocaleString('en-US')}</b><span>paths scored</span></div><div><b>${wide.first.short.length}</b><span>shortlisted</span></div><div><b>${used}</b><span>used</span></div></div><div class="card"><h3 style="margin:0">Scores spread widely</h3><div class="hist" role="img" aria-label="Number of paths at each score, from low to high">${hist}</div><div class="axis"><span style="text-align:left">Lower score</span><span style="text-align:right">Higher score</span></div><div class="cap2">Dark bars hold the eight shortlisted paths.</div></div><p class="after">${zeroRoom.toLocaleString('en-US')} paths score zero because an account has too little room left.</p></div></section><section class="sec" id="shortlist"><div><div class="num">04</div><div class="lab">Shortlist</div></div><div><h2>Eight strong paths, spread across banks</h2><p>The best scores come first, with no more than two paths for any bank. That way one bank running short cannot stop the whole payment.</p><table class="tbl v short"><tr><th>Path</th><th>Chance</th><th>Room today</th><th>Amount</th></tr>${shortRows}</table><p class="after">M is a bank in Mozambique, S a bank in South Africa. Chance is for ${rand(100000)}.</p></div></section><section class="sec" id="split"><div><div class="num">05</div><div class="lab">Split</div></div><div><h2>Four parts, not two and not eight</h2><p>No single path has room for all of it. With too few parts, each is hard for a bank to carry. With too many, there is more to go wrong. The router compared ${wide.first.ok.toLocaleString('en-US')} splits that fit the accounts.</p><div class="card"><div class="cols" role="img" aria-label="Best chance for each number of parts">${partBars}</div><div class="axis">${partAxis}</div><div class="cap2">Number of parts. Best chance found for each that every part lands first time.</div><div class="key"><small>Chosen</small><b>${used === 4 ? 'Four' : String(used)} parts. ${pct(wide.first.p)} chance that all of them land first time.</b></div></div><p class="after">On its own, each part has a chance of about 60% to 75%. What does not land is routed again.</p></div></section><section class="sec" id="decline"><div><div class="num">06</div><div class="lab">Decline</div><div class="aux">Why<a href="/docs/concepts/how-settlement-works">How settlement works →</a></div></div><div><h2>${rand(wide.declined.amount)} finds another way</h2><p>Three parts land. M1 → S8 declines. The chance on that path falls from ${pct(wide.sameRouteBefore)} to ${pct(wide.sameRouteAfter)}, and every path is scored again.</p><div class="card"><div class="split">${afterSplit}</div><div class="key"><small>Chance that both parts land</small><b>${pct(wide.withEvidence.p)}. Sending it down the same path again had ${pct(wide.sameRouteAfter)}.</b></div></div><div style="height:22px"></div><table class="tbl v dual"><tr><th>Mozambican bank</th><th>Before</th><th>After</th></tr>${bankRows}</table><p class="after">One decline lowers the odds at every bank, because banks tend to run short together.</p></div></section><section class="sec" id="run-it"><div><div class="num">07</div><div class="lab">Run it</div><div class="aux">More to try<a href="/docs/quickstart/sandbox">Try the sandbox →</a></div></div><div><h2>Check every number</h2><div class="code"><div class="code-h"><span>curl</span><button data-copy>Copy</button></div><pre># ${rand(22000)}, two banks
curl -sS https://www.mozpaga.xyz/api/sandbox/scenario

# ${rand(600000)}, 15 banks
curl -sS <span class="s">"https://www.mozpaga.xyz/api/sandbox/scenario?payment=SANDBOX-WIDE"</span></pre></div><p class="after">Banks, accounts and history are synthetic. The belief filter and allocator are the live ones. Path scores rank candidates. Chance is the modelled first-attempt delivery probability. Path scoring and the shortlist run in the sandbox. Live payments still use the desk’s eligible bank pairs.</p></div></section><nav class="next"><a href="/docs/concepts/proof-of-payment"><span>Previous</span><b>Verify settlement</b></a><a class="n" href="/docs/vault-and-capital"><span>Next</span><b>Allocate USDC</b></a></nav>`
}
