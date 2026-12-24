// Run with node --test src/model/index.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildModel, assemble } from './index.js'
import { plateFace } from '../plateFace.js'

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
    {plateStyle:'unknown'},{rows:calendar(0)},{rows:Array.from({length:7},()=>[NaN])},{shape:'bad'}]) {
    assert.throws(() => buildModel({...opts,...patch}))
  }
})

test('three plate layouts retain the common stand, plate, tray and relief height',()=>{
  const input={...opts,rows:calendar(54)}
  const original=buildModel(input)
  for(const plateStyle of ['classic','wave','stamp']) {
    const {base,tray,plate,ink}=buildModel({...input,plateStyle})
    assert.equal(base,original.base)
    assert.equal(plate,original.plate)
    assert.deepEqual(tray,original.tray)
    assert.deepEqual(new Set(ink.v.map(p=>p[2])),new Set([1.6,2.2]))
    if (plateStyle==='classic') assert.deepEqual(ink,original.ink)
    else assert.notDeepEqual(ink,original.ink)
    assert.match(plateFace(ink),/fill-rule="evenodd"/)
    if (plateStyle==='stamp') {
      const x=ink.v.map(p=>p[0])
      assert.ok(Math.abs((Math.min(...x)+Math.max(...x))/2-78.05)<1e-5)
    }
  }
})

test('new layouts fit the plaque for long names, all characters and varied years',()=>{
  for (const plateStyle of ['wave','stamp']) {
    for (const username of ['W'.repeat(39),'m'.repeat(39),'A','abcdefghijklmnopqrstuvwxyz',
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ','0123456789-user']) {
      for (const year of [1111,2026,2044,2088]) {
        const {ink}=buildModel({...opts,rows:calendar(54),username,year,plateStyle})
        watertight(ink)
        for (const [x,y] of ink.v) assert.ok(x>4 && x<152 && y>.6 && y<11.6)
        assert.ok(!plateFace(ink).includes('NaN'))
      }
    }
  }
})

test('wave bars follow actual weekly averages, skipping missing weeks',()=>{
  const rows=Array.from({length:7},()=>[null,null,null,null])
  rows[0][0]=1
  rows[6][0]=3
  rows[1][2]=4
  rows[2][3]=.4
  const {ink}=buildModel({...opts,rows,plateStyle:'wave'})
  const bars=ink.v.slice(-24)
  const centers=[]
  for (let i=0;i<3;i++) {
    const pts=bars.slice(i*8,i*8+8)
    const x=pts.map(p=>p[0]),y=pts.map(p=>p[1])
    const h=Math.max(...y)-Math.min(...y)
    centers.push((Math.max(...x)+Math.min(...x))/2)
    assert.ok(Math.abs(h-(.85+5.7*[2,4,.4][i]/4))<1e-5)
  }
  assert.ok(Math.abs(centers[1]-centers[0]-2*(centers[2]-centers[1]))<1e-5)
})

test('wave lines keep 0.50 mm gaps and print width in all supported full years',()=>{
  for (const n of [52,53,54]) {
    const {ink}=buildModel({...opts,rows:calendar(n),plateStyle:'wave',username:'W'.repeat(39)})
    const bars=ink.v.slice(-n*8)
    let previous=0
    for (let i=0;i<n;i++) {
      const xs=bars.slice(i*8,i*8+8).map(p=>p[0])
      assert.ok(Math.min(...xs)-previous>=.49999)
      assert.ok(Math.max(...xs)-Math.min(...xs)>=.63999)
      previous=Math.max(...xs)
    }
  }
})
