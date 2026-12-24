import {test} from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync, strFromU8} from '../vendor/fflate.js'
import {buildModel} from '../src/model/index.js'
import {calendar, example, heights, fromMesh} from '../src/calendar.js'
import {threeMF, output} from '../src/export.js'

test('闰年的第 54 周沿用同一底座',()=>{
  const leap = example(2028)
  assert.equal(leap.points.length,366)
  assert.equal(leap.width,54)
  const rows=heights(leap,22)
  assert.equal(rows[0][0]!==null,true)
  assert.equal(rows[6][53]!==null,true)
  assert.equal(Math.max(...rows.flat()),22)
  const {tray}=buildModel({rows,year:2028,username:'demo'})
  assert.equal(Math.max(...tray.v.map(p=>p[0])),157.2)
})
test('保留有记录的零贡献日，缺失记录和未来日期留空',()=>{
  const d=calendar(2026,[
    {date:'2026-01-01',count:0},
    {date:'2026-01-03',count:8},
    {date:'2026-12-31',count:9}
  ],'2026-12-24')
  const grid=heights(d,24)
  assert.equal(d.total,8)
  assert.equal(d.active,1)
  assert.equal(grid[2][0],.4)
  assert.equal(grid[1][0],null)
  assert.equal(grid[0][0],24)
  assert.equal(grid[2][52],null)
})
test('未修改的导入柱高逐格保持一致',()=>{
  const rows=Array.from({length:7},(_,i)=>Array.from({length:52},(_,col)=>col===0 && i>2?null:((i+col)%22)+.2345))
  const d=fromMesh(rows,2026)
  assert.deepEqual(heights(d,d.max),rows)
})
test('铭牌两种材料和整套三个文件可重新解包，文字与牌面紧贴',()=>{
  const rows=heights(example(2025),20)
  const settings={username:'example',year:2025,shape:'round',peak:20,source:'示例数据',rows,color:'#127653'}
  const model=buildModel(settings)
  const {bytes,name}=output({...settings,model},['base','tray','plate'])
  assert.equal(name,'commit-grove-example-2025.zip')
  const files=unzipSync(bytes)
  assert.match(strFromU8(files['README.txt']),/^Commit Grove  \/  example/)
  assert.equal(Object.keys(files).filter(p=>p.endsWith('.3mf')).length,3)
  for (const key of ['base','tray','plate','assembly']) {
    const part=key==='assembly'?threeMF(model,settings.color,key):files[key==='base'?'commit-grove-base.3mf':'commit-grove-example-2025-'+key+'.3mf']
    const members=unzipSync(part)
    assert.equal(Object.keys(members).length,3)
    const xml=strFromU8(members['3D/3dmodel.model'])
    assert(xml.includes('<metadata name="Title">Commit Grove</metadata>'))
    if (key==='plate' || key==='assembly') assert(xml.includes('name="Commit Grove"><components>'))
    assert(!xml.includes('NaN'))
    assert(xml.includes('unit="millimeter"'))
    assert.equal(xml.match(/<mesh>/g).length,({assembly:4,plate:2,tray:1,base:1})[key])
    if(key==='tray')assert.match(xml,/#127653FF/)
  }
  assert.equal(Math.max(...model.plate.v.map(p=>p[2])),Math.min(...model.ink.v.map(p=>p[2])))
})

test('wave and stamp downloads use the selected relief on both plaque and assembly',()=>{
  const common={rows:heights(example(2028),22),year:2028,username:'user',color:'#18805C',peak:22,source:'示例数据',shape:'round'}
  for(const plateStyle of ['wave','stamp']) {
    const model=buildModel({...common,plateStyle})
    const settings={...common,plateStyle,model}
    const single=output(settings,['plate'])
    const pack=output(settings,['base','tray','plate','assembly'])
    assert.equal(single.name,'commit-grove-user-2028-plate-'+plateStyle+'.3mf')
    assert.equal(pack.name,'commit-grove-user-2028-'+plateStyle+'.zip')
    const files=unzipSync(pack.bytes)
    const xml=bytes=>strFromU8(unzipSync(bytes)['3D/3dmodel.model'])
    assert.equal(xml(files[single.name]),xml(single.bytes))
    const assembly=xml(files['commit-grove-user-2028-assembly-'+plateStyle+'.3mf'])
    const inkCount=source=>source.split('<mesh>').at(-1).match(/<triangle /g).length
    assert.equal(inkCount(assembly),model.ink.f.length)
    assert.equal(inkCount(xml(single.bytes)),model.ink.f.length)
    assert.ok(files['commit-grove-base.3mf'] && files['commit-grove-user-2028-tray.3mf'])
    assert.ok(strFromU8(files['README.txt']).includes(plateStyle==='wave'?'波形':'年份章'))
  }
})
