// All layouts share the same black plate. Only this white, 0.6 mm relief changes.
import { mark } from './parts.js'
import { letters, digits } from './glyphs.js'
import { narrow, mono, yearDigits } from './plateFonts.js'
import { yearStamp } from './stamp.js'

export const plateStyles = {
  classic: {name:'简约', detail:'图标和用户名靠左，年份靠右。'},
  wave: {name:'波形', detail:'每条白线代表一周的平均柱高，缺少记录的周留空。'},
  stamp: {name:'年份章', detail:'整组居中，镂空年份透出黑色底板。'}
}
const round = x => Math.round(x*1e6)/1e6
const empty = () => ({v:[], f:[]})
const mid = 78.05
const cy = 6.1
const right = m => Math.max(...m.v.map(p=>p[0]))
const left = m => Math.min(...m.v.map(p=>p[0]))

function append(mesh, part, shift=0, scale=1) {
  const offset = mesh.v.length
  for (const [x,y,z] of part.v)
    mesh.v.push([round(shift+scale*x),round(cy+scale*(y-cy)),z])
  for (const [a,b,c] of part.f) mesh.f.push([offset+a,offset+b,offset+c])
}

// Extrude counterclockwise front faces and oriented outer/inner loops.
function extrude(mesh, points, rings, faces, x0, y0, sx, sy) {
  const lo = mesh.v.length, hi = lo + points.length
  for (const z of [1.6,2.2]) {
    for (const [x,y] of points) mesh.v.push([round(x0+x*sx),round(y0+y*sy),z])
  }
  for (const [a,b,c] of faces) mesh.f.push([lo+c,lo+b,lo+a],[hi+a,hi+b,hi+c])
  let cursor = 0
  for (const count of rings) {
    for (let i = 0; i < count; ++i) {
      const a = cursor + i, b = cursor + (i+1)%count
      mesh.f.push([lo+a,lo+b,hi+b],[lo+a,hi+b,hi+a])
    }
    cursor += count
  }
}

function lettering(text, font, available, height, gap, x=0, centered=false) {
  const mesh=empty()
  const glyphs = [...text].map(char => {
    const [points, rings, faces] = font[char]
    return { points, rings, faces, width: Math.max(...points.map(p => p[0])) }
  })
  const ys = glyphs.flatMap(g => g.points.map(p => p[1]))
  const top = Math.max(...ys), bottom = Math.min(...ys)
  const width = line => line.reduce((sum, g) => sum + g.width, 0)
  let lines = [glyphs]
  // Balance long names by printed width. Reserve the year and wave first.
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
                      (lines.length === 1 ? height : 4.80) / (top - bottom))
  const spacing = Math.min(gap, sy * 10.95)
  const sx = Math.min(sy, ...lines.map(line =>
    (available - spacing * (line.length - 1)) / width(line)))
  const spans = lines.map(line => width(line)*sx + (line.length-1)*spacing)
  lines.forEach((line, lineNumber) => {
    let x0 = x + (centered ? (Math.max(...spans)-spans[lineNumber])/2 : 0)
    const y0 = cy + ((lines.length - 1) / 2 - lineNumber) * 5.8 - sy * (top + bottom) / 2
    for (const glyph of line) {
      extrude(mesh,glyph.points,glyph.rings,glyph.faces,x0,y0,sx,sy)
      x0 += glyph.width * sx + spacing
    }
  })
  return mesh
}

function classic(username,year) {
  const ink=empty()
  append(ink,mark)
  let shift=0
  for (const digit of [...String(year)].reverse()) {
    const part=digits[digit]
    append(ink,part,shift)
    shift-=right(part)-left(part)+1.35
  }
  const start=18.3487135
  const room=150.648714+shift+1.35-5-start
  const name=lettering(username,letters,room,7.36,.84,start)
  append(ink,name)
  return ink
}

function wave(username,year,rows) {
  const ink=empty()
  const scale=7.98/8.45
  append(ink,mark,4.6987135-left(mark)*scale,scale)
  const date=lettering(String(year),yearDigits,35,5.15,1)
  const dateX=151.3987135-right(date)
  append(ink,date,dateX)

  const cols=rows[0].length
  const nameX=16.2487135
  // At 52–54 columns a full-width wave still has room for a 0.64 mm
  // white bar and 0.50 mm air gap. First reduce the two side margins.
  const minWidth=cols*1.14
  const name=lettering(username,narrow,dateX-nameX-minWidth-5,6.82,.74,nameX)
  append(ink,name)
  const nameEnd=right(name)
  const free=dateX-nameEnd
  const margin=Math.min(6.8,(free-minWidth)/2)
  const pitch=(free-2*margin)/cols
  const w=Math.min(.78,pitch-.5)
  const peak=Math.max(...rows.flat().filter(h=>h!==null),.2)
  for (let col=0;col<cols;col++) {
    const values=rows.map(row=>row[col]).filter(h=>h!==null)
    if (!values.length) continue
    const mean=values.reduce((a,b)=>a+b,0)/values.length
    const h=.85+5.7*mean/peak
    const x=nameEnd+margin+(col+.5)*pitch
    extrude(ink,[[0,0],[1,0],[1,1],[0,1]],[4],[[0,1,2],[0,2,3]],x-w/2,cy-h/2,w,h)
  }
  return ink
}

function stamp(username,year) {
  const ink=empty()
  const seal=yearStamp(year)
  const name=lettering(username,mono,146-12.45-5.4-right(seal),7.05,.73,0,true)
  const sealX=12.45+right(name)+5.4
  const start=mid-(sealX+right(seal))/2
  const scale=8.2/8.45
  append(ink,mark,start-left(mark)*scale,scale)
  append(ink,name,start+12.45)
  append(ink,seal,start+sealX)
  return ink
}

export function buildInk({username,year,rows,plateStyle='classic'}) {
  switch(plateStyle) {
    case 'classic': return classic(username,year)
    case 'wave': return wave(username,year,rows)
    case 'stamp': return stamp(username,year)
    default: throw new Error('未知的铭牌样式')
  }
}
