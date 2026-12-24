// Printable parts use X across, Y toward the rear, and Z up. All distances are mm.
import { stand, rim, plaque, mark } from './parts.js'
import { letters, digits } from './glyphs.js'

const center = 83.7012865
const floor = 12.2
const deck = 2
const round = n => Math.round(1e6 * n) / 1e6

function transform(mesh, fn) {
  return { v: mesh.v.map(fn), f: mesh.f }
}

// Add one closed relief to the same material as the other letters.
function append(mesh, part, shift = 0) {
  const offset = mesh.v.length
  for (const [x,y,z] of part.v) mesh.v.push([round(x + shift),y,z])
  for (const [a,b,c] of part.f) mesh.f.push([offset+a,offset+b,offset+c])
}

function label(username, year) {
  const ink = { v: [], f: [] }
  append(ink, mark)
  let shift = 0
  for (const digit of [...String(year)].reverse()) {
    const part = digits[digit]
    append(ink, part, shift)
    const x = part.v.map(p => p[0])
    shift -= Math.max(...x) - Math.min(...x) + 1.35
  }

  const left = 24 - (center - 78.05)
  const right = 150.648714 + shift + 1.35 - 5
  const available = right - left
  const glyphs = [...username].map(char => {
    const [points, rings, faces] = letters[char]
    return { points, rings, faces, width: Math.max(...points.map(p => p[0])) }
  })
  const ys = glyphs.flatMap(g => g.points.map(p => p[1]))
  const top = Math.max(...ys), bottom = Math.min(...ys)
  const width = line => line.reduce((sum, g) => sum + g.width, 0)
  const gap = 0.84
  let lines = [glyphs]

  // Avoid reducing long usernames to hairline strokes on a 0.4 mm nozzle.
  // Balance their lines by actual printed width and leave the year unobstructed.
  if (width(glyphs) * 0.06 + (glyphs.length - 1) * 0.58 > available) {
    let best = Infinity
    for (let i = 1; i < glyphs.length; ++i) {
      const a = glyphs.slice(0,i), b = glyphs.slice(i)
      const delta = Math.abs(width(a) + a.length * 10 - width(b) - b.length * 10)
      if (delta < best) {
        lines = [a,b]
        best = delta
      }
    }
  }
  const sy = Math.min(lines.length === 1 ? 0.11 : 0.072,
                      (lines.length === 1 ? 7.36 : 4.80) / (top - bottom))
  const spacing = Math.min(gap, sy * 10.95)
  const sx = Math.min(sy, ...lines.map(line =>
    (available - spacing * (line.length - 1)) / width(line)))

  lines.forEach((line, lineNumber) => {
    let x0 = left
    const y0 = 6.1 + ((lines.length - 1) / 2 - lineNumber) * 5.8 - sy * (top + bottom) / 2
    for (const { points, rings, faces, width } of line) {
      const lo = ink.v.length, hi = lo + points.length
      for (const z of [1.6,2.2]) {
        for (const [x,y] of points) ink.v.push([round(x0+x*sx),round(y0+y*sy),z])
      }
      for (const [a,b,c] of faces) ink.f.push([lo+c,lo+b,lo+a],[hi+a,hi+b,hi+c])
      let cursor = 0
      for (const count of rings) {
        for (let i = 0; i < count; ++i) {
          const a = cursor + i, b = cursor + (i+1)%count
          ink.f.push([lo+a,lo+b,hi+b],[lo+a,hi+b,hi+a])
        }
        cursor += count
      }
      x0 += width * sx + spacing
    }
  })
  return ink
}

// The grid is shared by the surrounding rim and every cell. No overlapping
// box bottoms or internal faces, even when some calendar dates are missing.
function makeTray(rows, shape) {
  const v = rim.v.slice(), f = rim.f.slice()
  const add = (x, y, z = deck) => v.push([round(x),round(y),round(z)]) - 1
  const tri = (a,b,c) => f.push([a,b,c])
  function quad(a,b,c,d) {
    tri(a,b,c)
    tri(a,c,d)
  }
  function band(low, high) {
    for (let i = 0; i < low.length; ++i) {
      const j = (i+1)%low.length
      quad(low[i],low[j],high[j],high[i])
    }
  }
  const count = rows[0].length
  const pitch = Math.min(3, 156/count)
  const grid = Array.from({length: 8}, (_, j) => Array.from({length: count+1},
    (_, i) => add(78.6 + (i-count/2)*pitch, 0.7 + j*3)))

  // The rim's rectangular aperture runs from (0.4, 0.5) to (156.8, 21.9).
  const rimCorner = (x,y) => rim.v.findIndex(p => p[0] === x && p[1] === y && p[2] === deck)
  const border = [rimCorner(0.4,0.5),rimCorner(156.8,0.5),rimCorner(156.8,21.9),rimCorner(0.4,21.9)]
  const edges = [grid[0],grid.map(row => row[count]),[...grid[7]].reverse(),grid.map(row => row[0]).reverse()]
  edges.forEach((edge,i) => {
    const a = border[i]
    tri(a,border[(i+1)%4],edge[edge.length-1])
    for (let k = 1; k < edge.length; ++k) tri(a,edge[k],edge[k-1])
  })

  rows.forEach((row, j) => row.forEach((h,i) => {
    const corners = [grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]]
    if (h === null) return quad(...corners)
    const x = 78.6 + (i+0.5-count/2)*pitch, y = 2.2 + j*3
    const w = pitch - 0.50
    const beveled = h >= 1
    const z = deck + h
    const ring = (inset, height) => {
      if (shape === 'round') {
        const radius = w/2 - inset
        return Array.from({length: 16},(_, k) => {
          const a = Math.PI*k/8
          return add(x+radius*Math.sin(a),y-radius*Math.cos(a),height)
        })
      }
      const a = w/2 - inset, b = 1.25 - inset, r = inset ? 0.22 : 0.38
      return [[r-a,-b],[a-r,-b],[a,r-b],[a,b-r],[a-r,b],[r-a,b],[-a,b-r],[-a,r-b]]
        .map(([dx,dy]) => add(x+dx,y+dy,height))
    }
    const base = ring(0,deck)
    for (let k = 0; k < 4; ++k) {
      const a = corners[k], b = corners[(k+1)%4]
      if (shape === 'round') {
        tri(a,b,base[k*4])
        for (let n = k*4; n < k*4+4; ++n) tri(b,base[(n+1)%16],base[n])
      } else {
        quad(a,b,base[k*2+1],base[k*2])
        tri(a,base[k*2],base[(k*2+7)%8])
      }
    }
    let prev = base
    const loft = (inset, height) => {
      const next = ring(inset,height)
      band(prev,next)
      prev = next
    }
    loft(0, beveled ? z-0.40 : z)
    if (beveled && shape === 'round') {
      loft(0.055,z-0.2)
      loft(0.275,z)
    } else if (beveled) {
      loft(0.33,z)
    }
    for (let k = 1; k < prev.length-1; ++k) tri(prev[0],prev[k],prev[k+1])
  }))
  return {v,f}
}

/** Return four meshes in print orientation. The lettering prints on the plate.
 *  rows[0] is Saturday (nearest the plaque), rows[6] is Sunday, null = no column.
 *  The fixed part arrays and face indices can be shared. Treat them as immutable.
 */
export function buildModel({ rows, username, year, shape = 'chamfer' }) {
  if (typeof username !== 'string' || !/^[a-zA-Z0-9-]{1,39}$/.test(username)) {
    throw new Error('铭牌文字限 1 至 39 个英文字母、数字或连字符')
  }
  if (!/^[1-9][0-9]{3}$/.test(String(year))) throw new Error('请填写四位年份')
  if (!['chamfer','round'].includes(shape)) throw new Error('未知的柱子样式')
  const cols = rows?.[0]?.length
  if (!Array.isArray(rows) || rows.length !== 7 || !(cols >= 1 && cols <= 54) ||
      !rows.every(row => Array.isArray(row) && row.length === cols)) {
    throw new Error('柱高矩阵需要 7 行、1 至 54 列')
  }
  for (const row of rows) for (const h of row) {
    if (h !== null && !(Number.isFinite(h) && h >= 0.2 && h <= 100)) {
      throw new Error('柱高应在 0.2 至 100 毫米之间，缺失日期用 null')
    }
  }
  return { base: stand, tray: makeTray(rows,shape), plate: plaque, ink: label(username,year) }
}

/** Place the same printable parts into the stand. explode=1 lifts the tray
 *  by 11 mm and translates the two aligned plaque materials forward 14 mm.
 */
export function assemble(model, explode = 0) {
  const cos30 = Math.sqrt(3)/2
  const mount = ([x,y,z]) => {
    const s = y + 2.47, d = 1.6 - z
    return [x + center - 78.05, s*0.5 + cos30*d - explode*14, cos30*s - d*0.5]
  }
  return {
    base: model.base,
    tray: transform(model.tray, ([x,y,z]) => [x + center - 78.6, y + 9.9, z + floor + explode*11]),
    plate: transform(model.plate, mount),
    ink: transform(model.ink, mount)
  }
}
