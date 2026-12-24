import { stampTiles } from './stampTiles.js'

// Build the white relief of a year seal. The holes reveal the black plaque
// underneath. Digit counters (e.g. both centres of 8) remain white islands.
export function yearStamp(year) {
  const text = String(year)
  if (!/^[1-9][0-9]{3}$/.test(text)) throw new Error('请填写四位年份')

  const v = [], f = []
  const vertices = new Map()
  const boundary = new Map()
  const unit = 10000
  let offset = 0
  function vertex([x,y]) {
    // The adjacent top tiles share both ends of their common border.
    // Join on exact integer coordinates before converting to millimetres.
    const key = (offset+x)*1000000 + y
    if (!vertices.has(key)) {
      vertices.set(key,v.length)
      v.push([(offset+x)/unit,y/unit,1.6],[(offset+x)/unit,y/unit,2.2])
    }
    return vertices.get(key)
  }
  function edge(a,b) {
    // Opposite edges cancel, including the joints between digit tiles.
    if (!boundary.delete(b+','+a)) boundary.set(a+','+b,[a,b])
  }
  for (const tile of [10,...text,11]) {
    const [points,triangles] = stampTiles[tile]
    const ids = points.map(vertex)
    for (const [i,j,k] of triangles) {
      const a=ids[i], b=ids[j], c=ids[k]
      f.push([a+1,b+1,c+1],[c,b,a])
      edge(a,b)
      edge(b,c)
      edge(c,a)
    }
    offset += Math.max(...points.map(([x]) => x))
  }
  for (const [a,b] of boundary.values()) {
    f.push([a,b,b+1],[a,b+1,a+1])
  }
  return {v,f}
}
