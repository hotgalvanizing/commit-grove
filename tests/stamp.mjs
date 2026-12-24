import { test } from 'node:test'
import assert from 'node:assert/strict'
import { yearStamp } from '../src/model/stamp.js'

// Each directed edge occurs once and has exactly one reverse edge. The top
// has four cutouts and as many islands as there are enclosed digit counters.
function checkStamp(year) {
  const {v,f}=yearStamp(year)
  const points = new Set(v.map(p=>p.map(Math.fround).join(',')))
  assert.equal(points.size,v.length)
  const z = v.map(p=>p[2])
  assert.deepEqual(new Set(z),new Set([1.6,2.2]))
  assert.equal(Math.min(...v.map(p=>p[0])),0)
  assert.equal(Math.min(...v.map(p=>p[1])),2.07)
  assert.equal(Math.max(...v.map(p=>p[1])),10.13)
  const edges=new Set()
  const connected=v.map(()=>[])
  let topArea=0
  for (const [a,b,c] of f) {
    const [x,y,h]=v[a], [X,Y,H]=v[b], [u,w,t]=v[c]
    const area=(X-x)*(w-y)-(Y-y)*(u-x)
    if (h===H && h===t) {
      if (h===2.2) {
        assert.ok(area>0)
        topArea+=area/2
      } else assert.ok(area<0)
    } else {
      assert.equal(Math.abs(area),0)
      assert.ok(x!==X || y!==Y || x!==u || y!==w)
    }
    for (const [i,j] of [[a,b],[b,c],[c,a]]) {
      const key=i*v.length+j
      assert.ok(!edges.has(key))
      edges.add(key)
      connected[i].push(j)
    }
  }
  for (const key of edges) {
    const i=Math.floor(key/v.length), j=key%v.length
    assert.ok(edges.has(j*v.length+i))
  }
  const counters = [...String(year)].reduce((sum,d)=>sum+(d==='8'?2:Number('0469'.includes(d))),0)
  let components=0
  const seen=new Set()
  for (let i=0;i<v.length;i++) {
    if (seen.has(i)) continue
    components++
    const stack=[i]
    while (stack.length) {
      const j=stack.pop()
      if (seen.has(j)) continue
      seen.add(j)
      stack.push(...connected[j])
    }
  }
  assert.equal(components,1+counters)
  assert.equal(v.length-edges.size/2+f.length,2*(components-4))
  return {topArea,width:Math.max(...v.map(p=>p[0]))}
}

test('2026 年份章与旧版 3 号的宽度和白色投影面积一致',()=>{
  const {width,topArea}=checkStamp(2026)
  assert.ok(Math.abs(width-21.647)<.001)
  assert.ok(Math.abs(topArea-138.5085)<.03)
  assert.deepEqual(yearStamp('2026'),yearStamp(2026))
})
test('十种数字均保持内芯，年份章为四个穿孔的封闭网格',()=>{
  for (const year of [1000,1234,5678,1999,2008,2027,2028,2030,1111,4444,8888]) checkStamp(year)
})
test('年份章拒绝无效年份',()=>{
  for (const bad of ['','0000','20A6',-1,202.6,20260,null]) assert.throws(()=>yearStamp(bad))
})
