// Run with node --test src/model/index.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildModel, assemble } from './index.js'

function watertight({v,f}) {
  const vertices = new Set(v.map(p => p.map(Math.fround).join(',')))
  assert.equal(vertices.size, v.length, 'duplicate vertices at float32 precision')
  const edges = new Set()
  let volume = 0
  for (const [a,b,c] of f) {
    const [x,y,z] = v[a], [x1,y1,z1] = v[b], [x2,y2,z2] = v[c]
    const nx = (y1-y)*(z2-z)-(z1-z)*(y2-y)
    const ny = (z1-z)*(x2-x)-(x1-x)*(z2-z)
    const nz = (x1-x)*(y2-y)-(y1-y)*(x2-x)
    assert.ok(nx*nx + ny*ny + nz*nz > 1e-18, 'degenerate face')
    volume += x*nx + y*ny + z*nz
    for (const [i,j] of [[a,b],[b,c],[c,a]]) {
      const key = i*v.length+j
      assert.ok(!edges.has(key), 'duplicate directed edge')
      edges.add(key)
    }
  }
  assert.ok(volume > 0, 'outward winding')
  for (const key of edges) {
    const i = Math.floor(key/v.length), j = key%v.length
    assert.ok(edges.has(j*v.length+i), 'unpaired edge')
  }
  return volume/6
}

const calendar = (n) => Array.from({length:7},(_,r) =>
  Array.from({length:n},(_,c) => [null,0.2,0.99,1,12,22,100][(r+c)%7]))
const opts = {username:'CommitGrove',year:2026,rows:calendar(53)}

test('permanent parts, print orientation and assembly', () => {
  const model = buildModel(opts)
  for (const part of Object.values(model)) watertight(part)
  const assembled = assemble(model), lifted = assemble(model,1)
  const extrema = (mesh,axis) => {
    const values = mesh.v.map(p => p[axis])
    return [Math.min(...values), Math.max(...values)]
  }
  assert.deepEqual(extrema(model.tray,0),[0,157.2])
  assert.deepEqual(extrema(model.tray,1),[0,24.4])
  assert.deepEqual(extrema(model.plate,2),[0,1.6])
  assert.deepEqual(extrema(model.ink,2),[1.6,2.2])
  assert.deepEqual(extrema(assembled.base,2),[0,14])
  assert.equal(extrema(assembled.tray,2)[0],12.2)
  assert.equal(extrema(lifted.tray,2)[0],23.2)
  for (const key of ['plate','ink']) {
    assert.ok(Math.abs(extrema(assembled[key],1)[0]-extrema(lifted[key],1)[0]-14)<1e-8)
  }
})

test('both column profiles stay closed at all supported widths', () => {
  for (const shape of ['round','chamfer']) {
    for (let n = 1; n <= 54; n++) {
      watertight(buildModel({...opts,shape,rows:calendar(n)}).tray)
    }
  }
})

test('all supported glyphs and years, including long names', () => {
  for (const username of ['ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz',
    '0123456789-User', 'W'.repeat(39), 'm'.repeat(39), 'iiii','A']) {
    for (const year of [1234,5678,2099]) {
      const {ink} = buildModel({...opts,username,year,rows:calendar(1)})
      watertight(ink)
      for (const [x,y] of ink.v) assert.ok(x>4 && x<152 && y>0.6 && y<11.6)
    }
  }
})

test('bad inputs never reach the mesh exporter', () => {
  for (const patch of [{username:''},{username:'a'.repeat(40)},{year:'abc'},{rows:calendar(55)},
    {rows:calendar(0)},{rows:Array.from({length:7},()=>[NaN])},{shape:'bad'}]) {
    assert.throws(() => buildModel({...opts,...patch}))
  }
})
