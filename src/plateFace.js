// A straight-on view from the upper edge of every vertical relief wall.
// Each closed contour comes from the same mesh that goes to the slicer.
// The even-odd fill keeps the cutouts and counters in the year stamp.
export function plateFace({v,f}) {
  const next=new Map()
  for (const face of f) {
    for (let i=0;i<3;i++) {
      const a=face[i],b=face[(i+1)%3],c=face[(i+2)%3]
      if (v[a][2]===2.2 && v[b][2]===2.2 && v[c][2]===1.6) {
        next.set(a,b)
        break
      }
    }
  }
  const path=[]
  while (next.size) {
    const start=next.keys().next().value
    let index=start
    path.push('M')
    do {
      const [x,y]=v[index]
      path.push(x.toFixed(4)+' '+y.toFixed(4))
      const to=next.get(index)
      if (to===undefined) throw new Error('铭牌轮廓不闭合')
      next.delete(index)
      index=to
    } while (index!==start)
    path.push('Z')
  }
  return '<svg aria-hidden="true" viewBox="1.05 0 154 12.2">'+
    '<rect x="1.05" width="154" height="12.2" rx=".9" fill="#191d1e"/>'+
    '<path fill="#fafaf7" fill-rule="evenodd" transform="translate(0 12.2) scale(1 -1)" d="'+path.join(' ')+'"/></svg>'
}
