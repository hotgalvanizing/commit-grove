import { icon } from './icons.js'
import { buildModel } from './model/index.js'
import { buildInk, plateStyles } from './model/inscription.js'
import { plateFace } from './plateFace.js'
import { Viewer } from './view.js'
import { example, calendar, fromMesh, heights } from './calendar.js'
import { fetchContributions, parseContributions } from './contributions.js'
import { read3MF } from './import3mf.js'
import { output } from './export.js'

const $ = id => document.getElementById(id)
const all = selector => [...document.querySelectorAll(selector)]
const pressed = (element,on) => element.setAttribute('aria-pressed',String(on))
const number = value => Number(value.toFixed(3)).toLocaleString('en-US')
const current = new Date().getFullYear()
const options = (select,latest) => {
  for (let y=latest;y>=2008;y--) select.add(new Option(String(y),String(y)))
  select.value=String(current)
}
options($('year'),current)
options($('fileYear'),current+1)
for (const i of all('[data-icon]')) i.innerHTML=icon(i.dataset.icon)

const palette = [
  ['#127653','松针绿'],['#266F9C','深海蓝'],['#8765B1','紫藤'],['#DC8043','琥珀橙'],['#BC5254','枫叶红']
]
const defaults = {color:palette[0][0],shape:'chamfer',plateStyle:'classic'}
let state
let selectedId=0
let positions = new Map()
let timer
let pending
const viewer=new Viewer($('scene'),hover)
const personal=document.getElementById('localPreview')
function tell(message) {
  clearTimeout(timer)
  $('toast').textContent=message
  $('toast').hidden=false
  timer=setTimeout(()=>{$('toast').hidden=true},3400)
}
function report(id,error) {
  $(id).hidden=!error
  $(id).textContent=error?.message || ''
}
function hover(id,e) {
  const point=positions.get(id)
  if (selectedId!==id) {
    positions.get(selectedId)?.element.classList.remove('on')
    point?.element.classList.add('on')
    selectedId=id
    viewer.focus(id)
  }
  if (!point || !e) { $('tip').hidden=true; return }
  const value=point.value
  const prefix=point.date || ('第 '+(point.col+1)+' 列')
  const valueLabel=value===null?'无记录':(state.data.rawHeights?'':number(value)+' 次贡献 · ')+number(state.rows[point.row][point.col])+' mm'
  $('tip').textContent=prefix+'　'+valueLabel
  $('tip').hidden=false
  $('tip').style.left=Math.max(6,Math.min(innerWidth-$('tip').offsetWidth-8,e.clientX+10))+'px'
  $('tip').style.top=(e.clientY>56?e.clientY-45:e.clientY+16)+'px'
}
$('map').addEventListener('pointermove',e=>hover(Number(e.target.dataset.key)||0,e))
$('map').addEventListener('pointerleave',()=>hover(0))
$('map').addEventListener('pointerdown',e=>hover(Number(e.target.dataset.key)||0,e))
window.addEventListener('scroll',()=>hover(0),{passive:true})
function drawCalendar() {
  hover(0)
  const {data:d,year,color}=state
  $('calTitle').textContent=year+(d.rawHeights?' 年柱高分布':' 年贡献')
  const amount=d.rawHeights ? d.active : d.total
  const unit=d.rawHeights?' 根柱子':' 次贡献'
  $('stats').innerHTML='<strong>'+number(amount)+'</strong>'+unit+'<span>·</span><strong>'+
    (d.rawHeights?number(state.peak):d.active)+'</strong>'+(d.rawHeights?' mm 最高柱':' 个活跃日')
  const scale = ['#E9EEEB',...[.30,.56,.80,1].map(k=>{
    const parts=[1,3,5].map(i=>Math.round(245*(1-k)+k*parseInt(color.slice(i,i+2),16)))
    return 'rgb('+parts.join(',')+')'
  })]
  $('scale').innerHTML=scale.map(c=>'<b style="background:'+c+'"></b>').join('')
  const width=d.width, cell=15, gap=2.8, sz=cell-gap
  const byMonth = new Set()
  const svg=['<svg viewBox="0 0 '+(cell*Math.max(30,width)-gap)+' 124" role="img" aria-label="'+year+' 年日历">']
  positions=new Map()
  for (const p of d.points) {
    const month=Number(p.date?.slice(5,7))
    const x=p.col*cell, y=21+(6-p.row)*cell
    const key=p.col*7+p.row+1
    if (month && !byMonth.has(month) && (width>35 || p.col<width-2)) {
      svg.push('<text x="'+x+'" y="12">'+month+'月</text>')
      byMonth.add(month)
    }
    let level=p.value ? Math.ceil(4*Math.sqrt(p.value/d.max)) : 0
    if (d.rawHeights && p.value<=.4) level=0
    svg.push('<rect x="'+x+'" y="'+y+'" width="'+sz+'" height="'+sz+'" rx="2.6" data-key="'+key+'" fill="'+(p.value===null?'#f5f7f6':scale[level])+'"/>')
    positions.set(key,{...p})
  }
  $('map').innerHTML=svg.join('')+'</svg>'
  for (const r of all('#map rect')) positions.get(Number(r.dataset.key)).element=r
}
function rebuild() {
  const rows=heights(state.data,state.peak)
  const model=buildModel({...state,rows})
  Object.assign(state,{model,rows})
  $('platePreview').innerHTML=plateFace(model.ink)
  for (const item of all('#plateStyles button')) pressed(item,item.dataset.style===state.plateStyle)
  if ($('plateDialog').open) drawOptions()
  const realPeak=Math.max(...rows.flat().filter(v=>v!==null),0)
  viewer.set(model,state.data.width,realPeak||.4,state.color)
  $('dimensions').textContent='167.2 × 39 × '+number(14.2+realPeak)+' mm'
  const slider=$('height')
  slider.disabled=!state.data.max
  $('heightLabel').textContent=number(realPeak)+' mm'
  slider.style.setProperty('--level',100*(slider.value-slider.min)/(slider.max-slider.min)+'%')
  if (state.data.rawHeights) drawCalendar()
}
function colorName() {
  return palette.find(([hex])=>hex===state.color)?.[1] || state.color.toUpperCase()
}
function setColor(hex) {
  state.color=hex
  for (const item of all('#colors button')) pressed(item,item.dataset.color===hex)
  const custom=!palette.some(p=>p[0]===hex)
  $('custom').parentElement.classList.toggle('active',custom)
  $('custom').parentElement.style.setProperty('--color',hex)
  $('custom').value=hex
  $('colorName').textContent=colorName()
  viewer.setColor(hex)
  drawCalendar()
}
for (const [hex,name] of palette) {
  const b=document.createElement('button')
  b.style.setProperty('--color',hex)
  b.dataset.color=hex
  b.title=name
  b.setAttribute('aria-label',name)
  b.innerHTML='<i>'+icon('check')+'</i>'
  b.onclick=()=>setColor(hex)
  $('colors').append(b)
}
$('colors').insertAdjacentHTML('beforeend','<label title="自定义颜色"><i>'+icon('add')+'</i><input id="custom" type="color" aria-label="自定义颜色"></label>')
$('custom').oninput=e=>setColor(e.target.value)
function setShape(key) {
  for (const id of ['chamfer','round']) pressed($(id),id===key)
  state.shape=key
  rebuild()
}
for (const id of ['chamfer','round']) $(id).onclick=()=>setShape(id)
$('height').oninput=e=>{state.peak=Math.round(Number(e.target.value)*5)/5;rebuild()}
$('label').oninput=e=>{
  const name=e.target.value
  const ok=/^[a-zA-Z0-9-]{1,39}$/.test(name)
  $('labelError').hidden=ok
  $('label').setAttribute('aria-invalid',String(!ok))
  $('export').disabled=!ok
  if (ok) {state.username=name;rebuild()}
}
function choosePlate(key) {
  state.plateStyle=key
  rebuild()
}
for (const [key,style] of Object.entries(plateStyles)) {
  const button=document.createElement('button')
  button.className='choice'
  button.dataset.style=key
  button.title=style.detail
  button.textContent=style.name
  button.onclick=()=>choosePlate(key)
  $('plateStyles').append(button)
}
function drawOptions() {
  const list=$('plateList')
  list.replaceChildren()
  for (const [key,style] of Object.entries(plateStyles)) {
    const selected=state.plateStyle===key
    const ink=selected?state.model.ink:buildInk({...state,plateStyle:key})
    const button=document.createElement('button')
    button.dataset.style=key
    button.innerHTML='<span class="row"><strong>'+style.name+'</strong><i>'+icon('check')+'</i></span>'+
      plateFace(ink)+'<small>'+style.detail+'</small>'
    pressed(button,selected)
    button.onclick=()=>{
      $('plateDialog').close()
      choosePlate(key)
    }
    list.append(button)
  }
}
$('compare').onclick=$('platePreview').onclick=()=>{
  drawOptions()
  $('plateDialog').showModal()
}
function split(on) {
  pressed($('together'),!on)
  pressed($('apart'),on)
  viewer.split(on)
}
$('apart').onclick=()=>split(true)
$('together').onclick=()=>split(false)
$('home').onclick=()=>viewer.home()
$('minus').onclick=()=>viewer.zoom(1/1.16)
$('plus').onclick=()=>viewer.zoom(1.16)
function fullscreen() {
  const on=$('stage').classList.toggle('expanded')
  $('full').title=on?'退出全屏':'全屏查看'
  $('full').setAttribute('aria-label',$('full').title)
  $('full').innerHTML=icon(on?'shrink':'full')
  for (const el of all('header,aside,footer,.calendar')) el.inert=on
  $('scene').focus({preventScroll:true})
}
$('full').onclick=fullscreen
document.addEventListener('keydown',e=>{
  if (e.key==='Escape' && $('stage').classList.contains('expanded')) fullscreen()
})

function load(data,year,username,source,reset=false) {
  const choices=reset||!state ? defaults : {shape:state.shape,color:state.color,plateStyle:state.plateStyle}
  state={...choices,
    username, originalName:username, source, year, data, peak:data.rawHeights?data.max:28}
  $('label').value=username
  $('labelError').hidden=true
  $('label').removeAttribute('aria-invalid')
  $('export').disabled=false
  $('tagYear').textContent=year
  $('year').value=String(Math.min(year,current))
  $('source').textContent=source
  $('height').min=String(data.rawHeights ? .2 : 6)
  $('height').max=String(Math.max(50,Math.ceil(state.peak)))
  $('height').step=data.rawHeights ? 'any' : '1'
  $('height').value=String(state.peak)
  setShape(state.shape)
  setColor(state.color)
  viewer.home()
  if (reset) split(false)
  report('error')
}
$('reset').onclick=()=>load(state.data,state.year,state.originalName,state.source,true)
$('lookup').onsubmit=async e=>{
  e.preventDefault()
  const name=$('username').value.trim().replace(/^@/,'')
  const year=Number($('year').value)
  report('error')
  const b=$('generate')
  pending?.abort()
  const request=pending=new AbortController()
  b.disabled=true
  b.querySelector('span').textContent='正在读取贡献…'
  b.querySelector('i').innerHTML=icon('loading')
  b.classList.add('busy')
  try {
    const entries=await fetchContributions(name,year,{signal:request.signal})
    if (request.signal.aborted) return
    const now=new Date()
    const today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0')
    const data=calendar(year,entries,today)
    $('username').value=name
    load(data,year,name,'@'+name+' · '+year)
    tell(data.max?'已载入 '+year+' 年的公开贡献':'该年贡献均为零，模型只包含矮柱。')
  } catch(error) {
    if (!request.signal.aborted) report('error',error)
  } finally {
    if (pending===request) {
      pending=null
      b.disabled=false
      b.querySelector('span').textContent='生成模型'
      b.querySelector('i').innerHTML=icon('arrow')
      b.classList.remove('busy')
    }
  }
}
for (const button of all('.close')) button.onclick=()=>button.closest('dialog').close()
for (const dialog of all('dialog')) dialog.addEventListener('click',e=>{
  if (e.target!==dialog) return
  const box=dialog.getBoundingClientRect()
  if (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) dialog.close()
})
$('help').onclick=()=>$('guideDialog').showModal()
$('import').onclick=()=>{
  pending?.abort()
  $('fileYear').value=$('year').value
  $('fileName').value=$('username').value.trim().replace(/^@/,'') || (state.source==='示例数据'?'':state.username)
  $('file').value=''
  $('filename').textContent='选择文件，或拖放到这里'
  report('fileError')
  $('importDialog').showModal()
}
$('file').onchange=()=>{
  const file=$('file').files[0]
  if (!file) return
  $('filename').textContent=file.name
  const year=file.name.match(/(?:^|\D)(20\d\d)(?=\D|$)/)?.[1]
  if (year && Number(year)>=2008 && Number(year)<=current+1) $('fileYear').value=year
  report('fileError')
}
for (const kind of ['dragenter','dragover','dragleave','drop']) $('drop').addEventListener(kind,e=>{
  $('drop').classList.toggle('over',kind==='dragenter'||kind==='dragover')
})
$('upload').onsubmit=async e=>{
  e.preventDefault()
  const file=$('file').files[0]
  const name=$('fileName').value
  const year=Number($('fileYear').value)
  try {
    const model=/\.3mf$/i.test(file.name)
    if (!/\.(3mf|csv|json)$/i.test(file.name)) throw Error('请导入 .3mf、.csv 或 .json 文件。')
    if (file.size>(model?8:4)*1024*1024) throw Error('文件过大。3MF 上限为 8 MiB，CSV 和 JSON 上限为 4 MiB。')
    const data=model ? fromMesh(read3MF(new Uint8Array(await file.arrayBuffer())),year) :
      calendar(year,parseContributions(await file.text(),year))
    if (!$('importDialog').open) return
    load(data,year,name,'本地 '+file.name.split('.').pop().toUpperCase()+' · '+year)
    $('importDialog').close()
    tell('已导入 '+data.points.filter(p=>p.value!==null).length+' 条记录')
  } catch (error) { report('fileError',error) }
}
function save(name,bytes,type) {
  const url=URL.createObjectURL(new Blob([bytes],{type}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
$('csv').onclick=()=>{
  const year=Number($('fileYear').value)
  const entries=example(year).points.map(p=>p.date+','+p.value)
  save('example-'+year+'.csv','date,count\n'+entries.join('\n')+'\n','text/csv')
}
const keys=()=>all('#exportParts input:checked').map(el=>el.value)
function describeExport() {
  const count=keys().length
  $('download').disabled=count===0
  $('download').querySelector('span').textContent=count>1?'下载 ZIP · '+count+' 个文件':count?'下载 3MF':'请选择部件'
}
$('exportParts').onchange=describeExport
$('export').onclick=()=>{
  $('summary').textContent=state.username+'  /  '+state.year+'　·　'+state.source+
    (state.source==='示例数据'?'（模拟贡献）':'')
  $('plateInfo').textContent=plateStyles[state.plateStyle].name+' · 黑底白字 · 字面朝上'
  $('colorInfo').textContent=colorName()+' · '+(state.shape==='round'?'圆柱':'切角方柱')
  describeExport()
  $('exportDialog').showModal()
}
$('download').onclick=()=>{
  const parts=keys()
  if (!parts.length) return
  const {name,bytes}=output(state,parts)
  save(name,bytes,parts.length>1?'application/zip':'model/3mf')
  $('exportDialog').close()
}
if (personal) {
  const {rows,year,username}=JSON.parse(personal.textContent)
  $('username').value=username
  load(fromMesh(rows,year),year,username,'本地 3MF · '+year)
} else {
  load(example(current),current,'octocat','示例数据')
}
