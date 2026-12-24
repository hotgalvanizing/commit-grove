// Orthographic, two-sided depth testing with a small software rasterizer. It
// keeps the preview available in browsers with hardware acceleration disabled.
import { assemble } from './model/index.js'

const clamp = (n,min,max) => Math.min(max, Math.max(min,n))
const TAU = Math.PI*2
const center = 83.7012865
const initial = {az: -0.51, el: 0.535, zoom: 1}
const channels = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16))

function prepare(mesh, part, cols) {
  const points = new Float32Array(mesh.v.flat())
  const faces = new Uint32Array(mesh.f.flat())
  const normals = new Float32Array(faces.length)
  const ids = new Uint16Array(mesh.f.length)
  for (let i=0; i<faces.length; i+=3) {
    const a=faces[i]*3, b=faces[i+1]*3, c=faces[i+2]*3
    const ux=points[b]-points[a], uy=points[b+1]-points[a+1], uz=points[b+2]-points[a+2]
    const vx=points[c]-points[a], vy=points[c+1]-points[a+1], vz=points[c+2]-points[a+2]
    const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx
    const d=Math.hypot(x,y,z)
    normals[i]=x/d
    normals[i+1]=y/d
    normals[i+2]=z/d
    if (part==='tray' && Math.max(points[a+2],points[b+2],points[c+2])>14.201) {
      const col=Math.floor(((points[a]+points[b]+points[c])/3-center)/Math.min(3,156/cols)+cols/2)
      const row=Math.floor(((points[a+1]+points[b+1]+points[c+1])/3-10.6)/3)
      ids[i/3]=1+col*7+row
    }
  }
  return {points, faces, normals, part, ids, projected: new Float32Array(points.length)}
}

// A soft contact shadow plus a wider penumbra under the actual footprint.
function floor(ctx, project, scale, explode) {
  const shadow = (front, back, half, height, dx, dy, blur, opacity) => {
    ctx.save()
    ctx.beginPath()
    for (const [x,y] of [[-half,front],[half,front],[half,back],[-half,back]]) {
      const [u,v] = project(x+center+dx, y+dy, height)
      ctx.lineTo(u,v)
    }
    ctx.closePath()
    ctx.fillStyle='rgba(16,32,29,'+opacity+')'
    ctx.filter='blur('+Math.max(1,scale*blur)+'px)'
    ctx.fill()
    ctx.restore()
  }
  shadow(0,40,84,0,7,5,5.1,0.22)
  shadow(0,39,83,0,1,1,1.2,0.38)
  if (explode) shadow(0,5,77,0,1,-29*explode,1.6,0.33*explode)
}

// Darken crevices where a nearby depth sample occludes light from above.
function ambient(pixels, depth, w, h, scale) {
  const taps = []
  for (let k=0; k<10; k++) {
    const r=scale*(k%2 ? 1.3 : 3.7)
    const a=k*TAU/10
    taps.push(Math.round(Math.sin(a)*r)*w+Math.round(Math.cos(a)*r),r)
  }
  for (let n=0, j=0; n<w*h; n++,j+=4) {
    const z=depth[n]
    if (z < -1e5) continue
    let sum=0
    for (let k=0; k<taps.length; k+=2) {
      const delta=depth[n+taps[k]]-z
      if (delta>taps[k+1]*0.55 && delta<scale*18) sum+=1-delta/(scale*19)
    }
    const shade=1-0.053*sum
    pixels[j]*=shade
    pixels[j+1]*=shade
    pixels[j+2]*=shade
  }
}

export class Viewer {
  constructor(canvas, onHover) {
    this.canvas=canvas
    this.ctx=canvas.getContext('2d')
    this.layer=document.createElement('canvas')
    this.buffer=this.layer.getContext('2d')
    this.camera={...initial}
    this.onHover=onHover
    this.explode=0
    this.highlight=0
    this.events()
    this.resize=new ResizeObserver(()=>this.invalidate())
    this.resize.observe(canvas)
  }
  set(model, cols, peak, color) {
    this.peak=peak
    this.mesh=Object.entries(assemble(model)).map(([k,m])=>prepare(m,k,cols))
    this.setColor(color)
  }
  setColor(color) { this.green=channels(color); this.invalidate() }
  home() { this.camera={...initial}; this.invalidate() }
  focus(id) {
    if (id===this.highlight) return
    this.highlight=id
    this.invalidate()
  }
  split(on) {
    const from=this.explode, end=Number(on)
    const start=performance.now()
    cancelAnimationFrame(this.tween)
    const animate = t => {
      const s=matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : clamp((t-start)/360,0,1)
      this.explode=from+(end-from)*(s*s*(3-2*s))
      this.invalidate(s<1)
      if (s<1) this.tween=requestAnimationFrame(animate)
    }
    this.tween=requestAnimationFrame(animate)
  }
  zoom(delta) {
    this.camera.zoom=clamp(this.camera.zoom*delta,.55,3)
    this.invalidate(true)
  }
  events() {
    const c=this.canvas, pointers=new Map()
    const gap = () => {
      const [p,q]=pointers.values()
      return Math.hypot(p.clientX-q.clientX,p.clientY-q.clientY)
    }
    c.addEventListener('pointerdown',e=>{
      if (e.button!==0) return
      c.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,e)
      c.classList.add('dragging')
      this.onHover(0)
    })
    c.addEventListener('pointermove',e=>{
      const last=pointers.get(e.pointerId)
      if (!last) {
        if (this.ids && !pointers.size && e.pointerType==='mouse') {
          const r=c.getBoundingClientRect()
          const x=Math.floor((e.clientX-r.left)/r.width*c.width)
          const y=Math.floor((e.clientY-r.top)/r.height*c.height)
          this.onHover(this.ids[x+y*c.width] || 0,e)
        }
        return
      }
      const two=pointers.size===2, dist=two ? gap() : 1
      pointers.set(e.pointerId,e)
      if (two) this.zoom(gap()/Math.max(1,dist))
      else {
        this.camera.az-=(e.clientX-last.clientX)*.009
        this.camera.el=clamp(this.camera.el+(e.clientY-last.clientY)*.008,-1.50,1.55)
        this.invalidate(true)
      }
    })
    const release = e => {
      pointers.delete(e.pointerId)
      if (!pointers.size) { c.classList.remove('dragging'); this.invalidate() }
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) c.addEventListener(type,release)
    c.addEventListener('pointerleave',()=>this.onHover(0))
    c.addEventListener('wheel',e=>{
      if (e.ctrlKey || e.metaKey) return
      e.preventDefault()
      this.onHover(0)
      this.zoom(Math.exp(clamp(-e.deltaY,-120,120)*.002))
    },{passive:false})
    c.addEventListener('dblclick',()=>this.home())
    c.addEventListener('keydown',e=>{
      if (e.key==='ArrowLeft') this.camera.az+=.12
      else if (e.key==='ArrowRight') this.camera.az-=.12
      else if (e.key==='ArrowUp') this.camera.el=clamp(this.camera.el+.10,-1.50,1.55)
      else if (e.key==='ArrowDown') this.camera.el=clamp(this.camera.el-.10,-1.50,1.55)
      else if (e.key==='+' || e.key==='=') this.zoom(1.1)
      else if (e.key==='-') this.zoom(1/1.1)
      else if (e.key==='0') this.home()
      else return
      e.preventDefault()
      this.invalidate(true)
    })
  }
  invalidate(fast=false) {
    this.fast=fast
    if (!this.frame) this.frame=requestAnimationFrame(()=>{
      this.frame=0
      if (this.mesh) this.render(this.fast)
    })
    clearTimeout(this.retry)
    if (fast) this.retry=setTimeout(()=>this.invalidate(),130)
  }
  render(fast) {
    const {canvas:c,ctx,buffer,layer,explode:E}=this
    const rect=c.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ratio=Math.min(fast?1:Math.max(2,devicePixelRatio),Math.sqrt((fast?9e5:36e5)/(rect.width*rect.height)))
    const w=Math.round(rect.width*ratio),h=Math.round(rect.height*ratio)
    if (w!==c.width || h!==c.height) {
      c.width=layer.width=w
      c.height=layer.height=h
      this.ids=new Uint16Array(w*h)
      this.depth=new Float32Array(w*h)
      this.image=buffer.createImageData(w,h)
    }
    const {depth,ids,image}=this, pixels=image.data
    depth.fill(-1e8)
    pixels.fill(0)
    ids.fill(0)
    const {az,el,zoom}=this.camera
    const angle=el+.085*E*Math.cos(el)
    const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(angle),se=Math.sin(angle)
    const paddedHeight=h-Math.min(h*.24,90*ratio)
    const fit=Math.min(w/(rect.width<600 ? 191+E*10 : 180+E*10), paddedHeight/(71+this.peak*.85+E*29))
    const size=fit*zoom
    const cz=5.2+this.peak*.36+E*4.6
    function project(x,y,z) {
      const X=x-center,Y=y-19.66+E*11
      return [w/2+(X*ca+Y*sa)*size,h*.495-((-X*sa+Y*ca)*se+(z-cz)*ce)*size]
    }
    ctx.clearRect(0,0,w,h)
    if (el>0) floor(ctx,project,size,E)
    for (const {points:p,faces:f,normals:N,ids:labels,part,projected:q} of this.mesh) {
      const green=part==='tray'
      const light=part==='ink'
      const dy=(part==='plate'||light)?-E*31:0
      const dz=green?E*18:0
      for (let i=0;i<p.length;i+=3) {
        const x=p[i]-center, y=p[i+1]+dy-19.66+E*11, z=p[i+2]+dz-cz
        const along=-x*sa+y*ca
        q[i]=w/2+(x*ca+y*sa)*size
        q[i+1]=h*.495-(along*se+z*ce)*size
        q[i+2]=(z*se-along*ce)*size
      }
      const rgb=green ? this.green : light ? [247,246,233] : [33,37,40]
      for (let i=0;i<f.length;i+=3) {
        const a=3*f[i],b=3*f[i+1],d=3*f[i+2]
        const x0=q[a],y0=q[a+1],z0=q[a+2]
        const x1=q[b],y1=q[b+1],x2=q[d],y2=q[d+1]
        const dx=x1-x0,dy=y1-y0,ex=x2-x0,ey=y2-y0
        const area=dx*ey-dy*ex
        if (area>=-1e-6) continue
        const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2)))
        const right=Math.min(w-1,Math.floor(Math.max(x0,x1,x2)))
        const top=Math.max(0,Math.ceil(Math.min(y0,y1,y2)))
        const bottom=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)))
        if (left>right || top>bottom) continue
        const nx=N[i],ny=N[i+1],nz=N[i+2]
        const key=Math.max(0,-.52*nx-.44*ny+.735*nz)
        const rim=Math.max(0,.80*nx+.5*ny+.33*nz)
        const spec=Math.pow(Math.max(0,-.44*nx-.60*ny+.665*nz),24)
        const lambert=.49+.47*key+.21*nz+.27*rim
        const id=labels[i/3], selected=id>0 && this.highlight===id
        const col=selected?[246,176,59]:rgb
        const brightness=light ? .6+.42*key : green ? lambert*1.10 : lambert
        const gloss=light ? 0 : (green ? Math.max(0,nz)*20+spec*40 : 15*spec+Math.max(0,nz)*7)
        const red=col[0]*brightness+gloss,grn=col[1]*brightness+gloss,blu=col[2]*brightness+gloss
        const zu=q[b+2]-z0,zv=q[d+2]-z0
        const low=p[a+2],hu=p[b+2]-low,hv=p[d+2]-low
        for (let y=top; y<=bottom; ++y) {
          let u=(left-x0)*ey-(y-y0)*ex, v=(y-y0)*dx-(left-x0)*dy
          let t=y*w+left
          for (let x=left; x<=right; ++x,++t,u+=ey,v-=dy) {
            if (u>1e-4 || v>1e-4 || u+v<area-1e-4) continue
            const z=z0+(zu*u+zv*v)/area
            if (z<depth[t]) continue
            depth[t]=z
            ids[t]=id
            const h0=low+(hu*u+hv*v)/area
            const fade=green? .85+.31*Math.min(1,Math.max(0,(h0-14)/this.peak)) :
                       light ? 1 : .65+Math.min(1,h0/14)*.49
            const j=t*4
            pixels[j]=red*fade
            pixels[j+1]=grn*fade
            pixels[j+2]=blu*fade
            pixels[j+3]=255
          }
        }
      }
    }
    if (!fast) ambient(pixels,depth,w,h,size)
    buffer.putImageData(image,0,0)
    ctx.drawImage(layer,0,0)
  }
}
