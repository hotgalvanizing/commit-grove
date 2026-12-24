import { zipSync, strToU8 } from '../vendor/fflate.js'
import { plateStyles } from './model/inscription.js'
import { assemble } from './model/index.js'

const types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'
const rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'
const labels = {base:'Reusable base', tray:'Annual tray', plate:'Plaque', ink:'Lettering'}
const components = {base:['base'], tray:['tray'], plate:['plate','ink'], assembly:['base','tray','plate','ink']}

export function threeMF(model, color, key) {
  const names = components[key]
  const parts = key === 'assembly' ? assemble(model) : model
  if (!/^#[a-f0-9]{6}$/i.test(color) || !Array.isArray(names)) throw Error('模型配置无效。')
  const palette = {base:'#16191C', plate:'#16191C', tray:color, ink:'#F9F8F2'}
  const xml = ['<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    '<metadata name="Title">Commit Grove</metadata><resources><basematerials id="1">']
  for (const name of names) xml.push('<base name="'+labels[name]+'" displaycolor="'+palette[name]+'FF"/>')
  xml.push('</basematerials>')
  names.forEach((name,i) => {
    xml.push('<object id="'+(2+i)+'" type="model" name="'+labels[name]+'" pid="1" pindex="'+i+'"><mesh><vertices>')
    for (const [x,y,z] of parts[name].v)
      xml.push('<vertex x="'+x.toFixed(6)+'" y="'+y.toFixed(6)+'" z="'+z.toFixed(6)+'"/>')
    xml.push('</vertices><triangles>')
    for (const [a,b,c] of parts[name].f) xml.push('<triangle v1="'+a+'" v2="'+b+'" v3="'+c+'"/>')
    xml.push('</triangles></mesh></object>')
  })
  let item = 2
  if (names.length > 1) {
    item = names.length + 2
    xml.push('<object id="'+item+'" type="model" name="Commit Grove"><components>')
    names.forEach((name,i) => xml.push('<component objectid="'+(2+i)+'"/>'))
    xml.push('</components></object>')
  }
  xml.push('</resources><build><item objectid="'+item+'"/></build></model>')
  return zipSync({
    '[Content_Types].xml':strToU8(types),
    '_rels/.rels':strToU8(rels),
    '3D/3dmodel.model':strToU8(xml.join(''))
  }, {level: 5})
}

export function output({model, color, username, year, source, peak, shape, plateStyle='classic'}, keys) {
  const prefix = 'commit-grove-'+username+'-'+year
  // Keep existing names for classic plates and all unmodified parts.
  const variant = plateStyle==='classic' ? '' : '-'+plateStyle
  const includesInk = key => key==='plate' || key==='assembly'
  const entry = key => key === 'base' ? 'commit-grove-base.3mf' :
    prefix+'-'+key+(includesInk(key)?variant:'')+'.3mf'
  if (keys.length === 1) return {name: entry(keys[0]), bytes: threeMF(model, color, keys[0])}
  const files = {}
  for (const key of keys) files[entry(key)] = threeMF(model, color, key)
  files['README.txt'] = strToU8([
    'Commit Grove  /  '+ username + '  /  ' + year,
    '数据来源为'+source+'，柱型为'+(shape === 'round' ? '圆柱' : '切角方柱')+'，最大柱高 '+peak+' mm。',
    '通用 3MF 文件，单位为毫米。各件保持 100% 比例，在切片器内自行选择设备、耗材和打印板。',
    'base 为通用底座，tray 为带定位耳的可换柱板，plate 为平放的黑白铭牌。按所选部件打包，建议分盘打印。',
    '铭牌样式为'+plateStyles[plateStyle].name+'。'+plateStyles[plateStyle].detail,
    '铭牌字面朝上。请保持两个部件的相对位置，指定黑底和白字。固定 0.2 mm 层高（含首层）时，第 9 层起换白色。',
    '柱板靠自重入槽，搬动时请托住。从底面两孔交替轻推即可取出。铭牌轻弯后扣入，拆时从底面前孔推出。',
    '如包含 assembly 文件，仅供查看装配效果。实物配合与细字取决于打印机精度，请先试配。'
  ].join('\n'))
  return {name: prefix+(keys.some(includesInk)?variant:'')+'.zip', bytes: zipSync(files, {level:0})}
}
