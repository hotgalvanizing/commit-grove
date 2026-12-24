const day = 86400000

// Every Sunday starts a column, and every Saturday faces the nameplate.
export function calendar(year, entries, through = '') {
  const first = Date.UTC(year, 0, 1)
  const length = (Date.UTC(year + 1, 0, 1) - first) / day
  const offset = new Date(first).getUTCDay()
  const width = Math.ceil((length + offset) / 7)
  const byDate = new Map(entries.map(entry => [entry.date, entry]))
  const rawHeights = entries[0]?.height_mm !== undefined
  const points = []
  for (let i = 0; i < length; ++i) {
    const date = new Date(first + day*i).toISOString().slice(0, 10)
    const entry = byDate.get(date)
    const k = offset + i
    const value = through && date > through ? null : (rawHeights ? entry?.height_mm : entry?.count) ?? null
    points.push({date, col: Math.floor(k/7), row: 6-k%7, value})
  }
  return describe(points, width, rawHeights)
}

// The original model is not necessarily a full calendar. Retain every grid
// coordinate, even if the export does not correspond to an ISO date.
export function fromMesh(rows, year) {
  const width = rows[0].length
  const first = Date.UTC(year,0,1)
  const offset = new Date(first).getUTCDay()
  const points = []
  for (let col = 0; col < width; col++) {
    for (let row = 6; row >= 0; row--) {
      const date = new Date(first + day*(col*7+6-row-offset)).toISOString().slice(0,10)
      const value = rows[row][col]
      if (date.startsWith(year + '-') || value !== null)
        points.push({date: date.startsWith(year + '-') ? date : null, value, col, row})
    }
  }
  return describe(points, width, true)
}

function describe(points, width, rawHeights) {
  const values = points.map(p => p.value).filter(v => v !== null)
  const max = Math.max(0, ...values)
  if (!values.length) throw new Error('所选年份没有可用数据，请检查日期。')
  return {
    points, width, rawHeights, max, total: values.reduce((a,b) => a+b,0),
    active: values.filter(n => n > 0).length
  }
}

export function heights(data, peak) {
  const rows = Array.from({length: 7}, () => Array(data.width).fill(null))
  for (const p of data.points) {
    if (p.value === null) continue
    // An untouched imported model must round-trip the original heights.
    const h = data.rawHeights ? p.value * peak / data.max :
      p.value === 0 ? 0.4 : 0.4 + Math.sqrt(p.value / data.max) * (peak - 0.4)
    rows[p.row][p.col] = data.rawHeights ? Math.max(0.2, Math.round(h*1e6)/1e6) : Math.round(h*5)/5
  }
  return rows
}

// Synthetic demo for the landing page. Never associate it with a live lookup.
export function example(year) {
  let seed = 514
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const entries = []
  for (let t = Date.UTC(year,0,1), i = 0; t < Date.UTC(year+1,0,1); t+=day, ++i) {
    const weekday = new Date(t).getUTCDay()
    const wave = Math.sin(i/38 + 0.4)**2
    const busy = Math.sin(i/14 + 0.2)**2
    let count = Math.floor((1 + 12*wave + 13*busy) * (rand()**2 + 0.12))
    if (rand() < (weekday === 0 || weekday === 6 ? .57 : .12)) count = 0
    if (i === 118 || i === 199 || i === 283 || i === 325) count += 22
    entries.push({date: new Date(t).toISOString().slice(0,10), count})
  }
  return calendar(year, entries)
}
