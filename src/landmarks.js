import {skyport} from './skyport.js'
import * as THREE from 'three'
import {sin,cos,PI,TAU,STEEL,DARK,SNOW,WHITE,RED,GOLD,RUBBER,GLASS,HOT,COLD,SIGNAL,paint,ground,tint,add,mul,mix,around,point,cross,seeded,Batch,haloMaterial,Assembly} from './scenery.js'
import {countryside} from './country.js'
function flags(site, positions) {
  const fabric = new Batch()
  const {body,glow,shade} = site
  const strips=[]
  positions.forEach(([x,z,h=3.7],index) => {
    body.drum(x,0,z,0.15,0.24,DARK,8,0.1)
    body.drum(x,0.22,z,0.05,h-0.22,RED,6,0.03)
    for (let j=0; j<3; j++) body.drum(x,0.4+j*0.62,z,0.056,0.32,WHITE,6)
    glow.drum(x,h,z,0.06,0.15,HOT,8)
    site.halo([x,h+0.1,z],HOT,0.75)
    shade.patch(x,z,0.55,0.44)
    const start=fabric.p.length
    for (let i=0; i<10; i++) {
      const p = (t,f) => [x+t*1.6,h-0.1-f*(0.6-t*0.42)-0.25*t,z]
      const a=i/10,b=a+0.1
      fabric.quad(p(a,0),p(b,0),p(b,1),p(a,1),i===2?SNOW:index%2?RED:GOLD)
    }
    strips.push([start,fabric.p.length,x,index])
  })
  const flagMesh=fabric.mesh(site.g,paint)
  const attr=flagMesh.geometry.attributes.position
  const original=attr.array.slice()
  site.animate.push(t=>{
    for (const [start,end,x,id] of strips) {
      for(let i=start;i<end;i+=3) {
        const u=original[i]-x
        const phase=t*6.8+id*1.59-u*5
        attr.array[i+1]=original[i+1]+u*0.043*cos(phase*0.8)
        attr.array[i+2]=original[i+2]+u*(0.12+0.13*sin(phase)+0.08*cos(phase*1.31))
      }
    }
    attr.needsUpdate=true
  })
}

function crate(s,x,z,yaw=0,col=RED) {
  const {body,shade}=s
  const p=(a,b,c)=>point([x,0,z],yaw,a,b,c)
  body.box(p(0,0.57,0),[1.65,1.14,1.24],col,yaw)
  body.box(p(0,1.15,0),[1.72,0.13,1.3],DARK,yaw)
  body.box(p(0,1.235,0),[1.6,0.05,1.23],SNOW,yaw)
  for (const side of [-1,1]) {
    body.box(p(side*0.57,0.58,0),[0.12,1.15,1.28],STEEL,yaw)
    body.box(p(0,0.66,side*0.64),[0.48,0.18,0.03],WHITE,yaw)
  }
  shade.patch(x,z,1.65,1.32)
  s.obstacle(x,z,0.84,1.27)
}

function hut(s,x,z,col=RED) {
  const {body,glow,shade}=s
  body.box([x,1.7,z],[7,3.2,4.5],col)
  body.box([x,0.32,z],[7.18,0.64,4.63],DARK)
  for(let i=-3;i<=3;i++) body.box([x+i,1.9,z],[0.05,2.62,4.54],tint(col,0.68))
  for (const i of [-1,1]) {
    body.box([x+i*3.45,1.9,z],[0.16,2.7,4.62],WHITE)
    body.box([x+i*3.62,1.96,z],[0.26,1.37,3.3],DARK)
    for (let j=-1;j<=1;j++) {
      glow.box([x+3.76*i,2,z+j*0.96],[0.04,0.96,0.84],tint(HOT,j===1?0.47:1.7))
    }
    body.box([x+0.84,1.96,z+2.29*i],[4.12,1.34,0.2],DARK)
    for(let j=0;j<4;j++) glow.box([x-0.6+j*0.95,2.02,z+2.4*i],[0.82,0.92,0.04],tint(HOT,[0.74,2.45,1.75,1][j]))
    s.halo([x+1,2,z+2.45*i],tint(HOT,0.35),5.2)
    shade.patch(x+1,z+3*i,4.55,3.66,0.24,tint(HOT,0.86))
  }
  body.box([x-2.24,1.48,z+2.3],[1.46,2.8,0.19],DARK)
  body.box([x-2.24,1.45,z+2.42],[1.14,2.59,0.1],STEEL)
  glow.box([x-2.24,2.12,z+2.49],[0.68,0.52,0.04],HOT)
  body.box([x-2.24,2.94,z+2.53],[1.71,0.14,0.84],DARK)
  glow.box([x-2.24,2.82,z+2.71],[0.91,0.11,0.08],tint(HOT,3.2))
  s.halo([x-2.24,2.8,z+2.7],HOT,2.14)
  body.box([x,3.32,z],[7.55,0.28,4.91],STEEL)
  body.box([x,3.52,z],[7.52,0.2,4.85],SNOW)
  body.drum(x+2.1,3.52,z-0.5,0.19,1.8,DARK,9)
  body.drum(x+2.1,5.2,z-0.5,0.29,0.2,STEEL,9)
  shade.patch(x,z,7.2,4.91)
  for (let i=-1;i<=1;i++) s.obstacle(x+i*2,z,2.24,3.6)
}


function radio(s) {
  const {body,glow,shade}=s
  const z=-16
  // A tapered shortwave truss. Large changes of width and colour make the
  // silhouette readable from the approach, even in heavy ice fog.
  const deck=(i,j)=>around(0,i*3.65+0.7,z,0.88+3.55*(1-i/11)**2,j*PI/2+PI/4)
  for (let i=0;i<11;i++) {
    const color = Math.floor(i/2)%2===0 ? RED : WHITE
    for (let j=0;j<4;j++) {
      const a=deck(i,j), b=deck(i,j+1), c=deck(i+1,j), d=deck(i+1,j+1)
      body.rod(a,c,i<4?0.19:0.14,color,8)
      body.rod(a,b,0.1,color)
      body.rod(a,d,0.06,color,5)
      body.rod(b,c,0.06,color,5)
      if (i===0) {
        body.drum(a[0],0,a[2],0.91,1,STEEL,8,0.65)
        body.drum(a[0],0.98,a[2],0.68,0.14,SNOW,8)
        shade.patch(a[0],a[2],1.9,1.9)
        s.obstacle(a[0],a[2],0.95,9)
      }
    }
  }
  for(const x of [-0.3,0.3]) body.rod([x,0,z+0.4],[x,41,z+0.4],0.046,STEEL)
  for(let i=0;i<85;i++) body.rod([-0.3,0.45+i*0.48,z+0.4],[0.3,0.45+i*0.48,z+0.4],0.033,STEEL,4)
  for(const [level,width] of [[5,5.8],[9,3.9],[11,3.5]]) {
    const y=deck(level,0)[1]
    body.box([0,y,z],[width,0.3,width],DARK)
    body.box([0,y+0.2,z],[width,0.1,width],SNOW)
    for(let j=0;j<4;j++) {
      const p=around(0,y,z,width*0.69,j*PI/2+PI/4)
      const q=around(0,y,z,width*0.69,(j+1)*PI/2+PI/4)
      body.rod(p,add(p,[0,1.25,0]),0.045,RED)
      body.rod(add(p,[0,1.25,0]),add(q,[0,1.25,0]),0.047,RED)
      if (j%2===0) {
        glow.drum(p[0],y+1.28,p[2],0.093,0.16,SIGNAL,8)
        s.halo(add(p,[0,1.38,0]),SIGNAL,2.7,1)
      }
    }
  }
  for(let i=0; i<3; i++) {
    const a=i*TAU/3+PI/2
    const outer=around(0,0.85,z,21,a)
    const [x,,w]=outer
    body.cable(around(0,33.6,z,0.8,a),outer,1,0.032)
    body.drum(x,0,w,0.8,1,STEEL,8,0.51)
    body.drum(x,0.9,w,0.64,0.15,GOLD,8)
    shade.patch(x,w,1.5,1.5)
    s.obstacle(x,w,0.74,1.12)
  }
  for(const side of [-1,1]) {
    for(const y of [23,31,38]) {
      body.rod([side*0.59,y,z],[side*2.9,y,z],0.11,STEEL)
      body.box([side*2.53,y+0.44,z],[0.45,3.51,0.87],WHITE,side*0.77)
      body.box([side*2.53,y+1.91,z],[0.47,0.2,0.89],RED,side*0.77)
    }
  }
  body.drum(0,40.86,z,0.65,7,RED,12,0.16)
  body.drum(0,44,z,0.44,1.6,WHITE,12,0.33)
  body.drum(0,47.76,z,0.48,0.42,DARK,12)
  glow.drum(0,48.14,z,0.33,0.91,tint(SIGNAL,3),12)
  s.halo([0,48.76,z],SIGNAL,9.5,1)
  body.drum(0,0,z,1.3,3.3,DARK,12)
  s.obstacle(0,z,2.18,49)
  shade.patch(0,z,6.5,6.5)
  hut(s,-9.8,-11.5)
  crate(s,-7.8,-6.53,0.17,WHITE)
  crate(s,-10,-6.31,-0.09)
  crate(s,5.33,-12,0.44)
  flags(s,[[-8,3.5],[8,3.5],[11.5,-9],[-15,-9]])
}

function station(s) {
  const {body,glow,shade}=s
  const z=-19, r=10.9, y=3.35
  const rand=seeded(1127)
  // Clip a subdivided icosahedron against the floor of the pressurised dome.
  const geo = new THREE.IcosahedronGeometry(r,3)
  const pos=geo.getAttribute('position')
  const at=i=>[pos.getX(i),pos.getY(i)+y,pos.getZ(i)+z]
  for (let i=0; i<pos.count; i+=3) {
    const vertices=[at(i),at(i+1),at(i+2)]
    const polygon=[]
    for(let j=0;j<3;j++) {
      const a=vertices[j], b=vertices[(j+1)%3]
      if (a[1]>=y) polygon.push(a)
      if ((a[1]>y && b[1]<y)||(a[1]<y && b[1]>y)) polygon.push(mix(a,b,(y-a[1])/(b[1]-a[1])))
    }
    if (polygon.length<3) continue
    const center=mul(polygon.reduce(add),1/polygon.length)
    const glass=center[1]<y+5.45 || (center[1]<y+8.1 && rand()>0.62)
    const lit=glass && rand()>0.32
    const inset=polygon.map(v=>mix(v,center,0.061))
    const color=lit?tint(HOT,0.24+rand()*1.15):glass?tint(GLASS,rand()+1.35):tint(SNOW,rand()*0.31+0.67)
    for (let j=0; j<polygon.length; j++) {
      const k=(j+1)%polygon.length
      body.quad(polygon[j],polygon[k],inset[k],inset[j],STEEL)
      if (j>0 && k!==0) (lit?glow:body).tri(inset[0],inset[j],inset[k],color)
    }
  }
  geo.dispose()
  body.drum(0,0,z,r-1.7,2.55,DARK,32,r-0.2)
  body.drum(0,1.84,z,r-0.45,0.48,RED,32,r+0.02)
  body.drum(0,2.55,z,r+0.38,0.84,WHITE,32)
  body.drum(0,3.34,z,r+0.48,0.16,STEEL,32)
  body.drum(0,3.51,z,r+0.24,0.12,SNOW,32)
  s.obstacle(0,z,r-0.33,13.98)
  shade.patch(0,z,17.8,17.8,0.84)
  for (let j=0;j<16;j++) {
    const a=j*TAU/16
    const p=around(0,0,z,r-0.43,a)
    body.rod(p,around(0,2.8,z,r-0.43,a),0.29,STEEL,8)
    if (j%2) {
      s.halo(around(0,4.57,z,r,a),tint(HOT,0.31),6)
      const [x,,w]=around(0,0,z,r+1,a)
      shade.patch(x,w,4.6,4.6,0.26,tint(HOT,0.64))
    }
  }
  hut(s,13.65,z)
  body.box([10.5,2,z],[5,3,3],STEEL)
  body.box([0,2,-8.1],[4.6,4,3.6],RED)
  body.box([0,4.12,-8.1],[4.71,0.24,3.81],SNOW)
  body.box([0,1.91,-6.26],[3.07,3.53,0.13],DARK)
  for(const i of [-1,1]) {
    body.box([i*0.66,1.86,-6.18],[1.26,3.22,0.08],STEEL)
    glow.box([i*0.66,2.17,-6.11],[0.88,0.58,0.1],HOT)
  }
  glow.box([0,3.52,-6.14],[2.89,0.18,0.14],tint(HOT,2.6))
  s.halo([0,3.54,-6.09],HOT,3.33)
  s.obstacle(0,-8,1.92,4.24)
  crate(s,-10,-8,0.55)
  crate(s,-12,-7,0.26,WHITE)
  for (const [x,w,h,phase] of [[-15,-19,14.5,0],[12.9,-28,18.3,1.51]]) {
    body.drum(x,0,w,0.81,h,WHITE,12,0.26)
    body.drum(x,0,w,0.94,2.26,RED,12,0.79)
    body.box([x,h,w],[1.39,1.15,2.9],WHITE)
    glow.box([x,h+0.65,w-0.97],[0.23,0.12,0.23],SIGNAL)
    s.halo([x,h+0.69,w-0.97],SIGNAL,2.6,0.55)
    shade.patch(x,w,3.31,3.31)
    s.obstacle(x,w,0.85,h+0.62)
    const b = new Batch()
    b.rod([0,0,-0.32],[0,0,0.77],0.67,STEEL,12,0.13)
    for (let i=0;i<3;i++) {
      const a=i*TAU/3
      const p=(u,v)=>[u*cos(a)+v*sin(a),v*cos(a)-u*sin(a),0]
      b.quad(p(-0.15,0),p(0.13,0),p(0.32,1.3),p(-0.62,1.3),STEEL)
      b.quad(p(-0.62,1.3),p(0.32,1.3),p(0.03,5.78),p(-0.29,5.78),WHITE)
      b.quad(p(-0.29,5.78),p(0.03,5.78),p(0,6.5),p(-0.23,6.5),RED)
    }
    const rotor=b.mesh(s.g,paint)
    rotor.position.set(x,h,w+1.6)
    s.animate.push(t=>{rotor.rotation.z=t*0.61+phase})
  }
  flags(s,[[-7.7,2.53],[7.7,2.53],[-17,-8],[18,-12]])
}

function iceArch(s) {
  const {body,glow,shade}=s
  const rand=seeded(991)
  const z=-8
  // A warped elliptical tunnel. The cross-section remains open on the
  // ground so vehicles can pass through the arch at speed.
  const n=35, steps=20, profiles=[]
  for (let i=0;i<=n;i++) {
    const u=(i/n-0.5)*PI, row=[]
    const x=15*sin(u), y=18.5*cos(u)-1.1, w=z+1.7*cos(3*u)
    const width=4.8+cos(8*u)*0.57+sin(4*u)+1.55*(1-cos(u))
    for (let j=0;j<steps;j++) {
      const v=j*TAU/steps
      const ridge=sin(7*v+0.24*i)*0.32+sin(4*v+1.5*sin(3*u))*0.61
      const r=width+ridge+(rand()-0.5)*1.03
      const h=cos(v)*r
      const p=[x+h*sin(u), y+h*cos(u), w+sin(v)*(r*1.11+1.92)]
      const exposure=cos(v)*cos(u)
      const strata=0.78+0.2*rand()+0.18*sin(p[1]*2.3+sin(p[0]*1.46)*0.7)
      const color = exposure>0.34+rand()*0.26 ? tint(SNOW,strata+0.18)
        : exposure<-0.35 ? tint(0x25c3df,strata*1.6)
        : tint(cos(v)>-0.25 ? 0x84c9eb:0x348bbf,strata)
      row.push({p,color})
    }
    profiles.push(row)
  }
  for (let i=1; i<=n;i++) {
    const prev=profiles[i-1], row=profiles[i]
    for (let j=0;j<steps;j++) {
      const k=(j+1)%steps
      const a=prev[j], b=row[j], c=row[k], d=prev[k]
      body.tri(a.p,b.p,c.p,a.color,b.color,c.color)
      body.tri(a.p,c.p,d.p,a.color,c.color,d.color)
      if (j>=7 && j<=11 && rand()>0.27 && a.p[1]>8) {
        const p=mix(a.p,b.p,rand())
        body.rod(add(p,[0,0.49,0]),add(p,[0.1, -(rand()**2)*3.49-0.44,0]),0.13+rand()*0.24,0x9fe4ff,6,0.01)
      }
    }
  }
  for(const side of [-1,1]) {
    const x=15.3*side
    s.obstacle(x,z,6.65,14.6)
    shade.patch(x,z,11.85,15.2,0.76)
    shade.patch(x-side*4,z,7.71,13.2,0.24,0x25deff)
    for (let j=0;j<13;j++) {
      const a=rand()*PI
      const px=side*(15.6+sin(a)*(6.48+rand()*5.3))
      const pz=z+cos(a)*(7.7+rand()*5.4)
      const r=1.1+rand()**2*3, h=0.66+r*(0.23+rand()*2.4)
      const tip=[px+side*rand()*1.7,h,pz+rand()]
      body.rod([px,-0.62,pz],tip,r,rand()>0.44 ? 0x3b93be:0x68b7e3,7,r*0.36)
      body.rod(tip,add(tip,[side*0.17,0.13+rand()*0.91,0]),r*0.37,SNOW,8,r*0.14)
      s.obstacle(px,pz,r*0.78,h)
      shade.patch(px,pz,r*1.7,r*1.7)
    }
    // Small weather loggers either side of the tunnel mouth.
    const px=side*8.8
    body.drum(px,0,2.2,0.42,0.47,DARK,9)
    body.drum(px,0.38,2.2,0.22,0.85,GOLD,9)
    glow.drum(px,1.22,2.2,0.155,0.37,COLD,9)
    s.halo([px,1.58,2.2],COLD,3)
    s.obstacle(px,2.2,0.36,1.63)
  }
  for(const x of [-9,-5,0,5,9]) {
    const y=11.7-0.061*x*x
    s.obstacle(x,z+1.65*cos(x/5),5.1,22.7-0.03*x*x,y)
  }
  shade.patch(0,z,15.4,13.5,0.27)
  flags(s,[[-9.8,6.75],[9.8,6.75],[-9.8,-20.6],[9.8,-20.6]])
}

function observatory(s) {
  const {body,glow,shade}=s
  const z=-18
  body.drum(0,0,z,7.2,0.88,DARK,28)
  body.drum(0,0.83,z,6.74,3.5,WHITE,28)
  body.drum(0,2.13,z,6.81,1.69,DARK,28)
  body.drum(0,4.3,z,7.41,0.52,RED,28)
  body.drum(0,4.82,z,7.41,0.18,SNOW,28)
  body.drum(0,4.82,z,4.32,4.42,STEEL,16,2.51)
  body.drum(0,9.03,z,3.16,0.85,DARK,24)
  body.drum(0,9.86,z,2.91,0.33,RED,24)
  for(let i=0;i<28;i++) {
    const a=TAU*(i+0.5)/28
    const p=around(0,2.94,z,6.8,a)
    if(i%7!==3) glow.box(p,[1.18,1.17,0.16],tint(HOT,0.32+0.81*(i%3)),a)
    body.rod(around(0,4.85,z,7,a),around(0,6.22,z,7,a),0.045,RED)
    if(i%4===0) {
      s.halo(p,tint(HOT,0.5),4.33)
      shade.patch(p[0],p[2],4.66,4.66,0.23,tint(HOT,0.93))
    }
  }
  body.ring(a=>around(0,6.17,z,7,a),0.055,RED,28)
  s.obstacle(0,z,6.81,16)
  shade.patch(0,z,14.8,14.8,0.76)
  hut(s,12.5,-19.5,WHITE)
  body.box([8,2,-19.5],[3.35,2.7,2.7],RED)
  crate(s,11.33,-13.91,0.1,STEEL)
  crate(s,13.43,-13.75,0.28)
  const pivot = s.moving([0,9.89,z])
  for(const side of [-1,1]) {
    const member=pivot.body
    member.box([side*2.85,2.91,0],[1.35,5.7,2.7],WHITE)
    member.rod([side*2.13,5.76,0],[side*4.14,5.76,0],1.49,STEEL,18)
    member.rod([side*4.1,5.76,0],[side*4.31,5.76,0],1.27,RED,18)
    member.rod([side*4.29,5.76,0],[side*4.4,5.76,0],0.63,DARK,18)
  }
  const dish=s.moving([0,5.76,0],pivot.g)
  const d=dish.body
  const shape=(f,a,dy=0)=>around(0,2.07+4.46*f*f+dy,0,13.6*f,a)
  const segments=40
  for (let i=0;i<segments;i++) {
    const a=TAU*i/segments,b=TAU*(i+1)/segments
    for(let j=0;j<7;j++) {
      const f=j/7,g=(j+1)/7
      const color=tint(SNOW,0.62+((j+1)*(i+3)%7)*0.062)
      d.quad(shape(f,a),shape(f,b),shape(g,b),shape(g,a),color)
      d.rod(shape(f,a,0.02),shape(g,a,0.02),0.03,STEEL,4)
    }
    d.quad(shape(1,a,0.11),shape(1,b,0.11),shape(1,b,-0.4),shape(1,a,-0.4),i%5===0?RED:WHITE)
    if(i%2===0) {
      d.rod(shape(0.12,a,-2.12),shape(1,a,-0.22),0.13,STEEL)
      d.rod(shape(0.55,a,-0.1),shape(0.57,a,-2.44),0.09,STEEL)
      d.rod(shape(0.1,a,-0.1),shape(0.57,a,-2.44),0.09,STEEL)
      d.rod(shape(0.56,a,-2.44),shape(0.84,a,-0.13),0.09,STEEL)
    }
    if (i%10===0) {
      d.rod(shape(0.79,a),[0,12.6,0],0.095,DARK)
      const p=shape(1,a,0.19)
      dish.glow.drum(p[0],p[1],p[2],0.11,0.24,SIGNAL,8)
      dish.halo(p,SIGNAL,3.11,0.98)
    }
  }
  d.ring(a=>shape(0.58,a,-2.41),0.13,DARK,20)
  for(const f of [0.29,0.58,0.86,1]) d.ring(a=>shape(f,a,0.02),0.044,STEEL,segments)
  d.drum(0,-0.67,0,2.21,2.78,STEEL)
  d.drum(0,11.66,0,0.93,1.25,STEEL,12,0.71)
  d.drum(0,12.9,0,0.71,0.78,RED,12,0.44)
  dish.glow.drum(0,13.67,0,0.33,0.25,COLD,12)
  dish.halo([0,13.87,0],COLD,3.16)
  s.animate.push((t,found)=>{
    pivot.g.rotation.y=0.17+sin(t*0.187)*(found?1.52:1.14)
    dish.g.rotation.x=0.71+sin(t*0.29)*0.22
  })
  flags(s,[[-8.2,2.73],[8.2,2.73],[16.5,-9],[-10,-14]])
}

function airship(s) {
  const {body,shade}=s
  const yaw=-0.27, origin=[0,21,-16]
  const ship=s.moving(origin)
  const hull=ship.body, glow=ship.glow
  const shell=(u,v,dr=0)=>{
    const a=(u-0.5)*PI
    const r=7.34*cos(a)*(0.94+0.22*sin(a))+dr
    return [23.8*sin(a),r*cos(v),r*0.93*sin(v)]
  }
  const panels=24, n=32
  for(let j=0;j<panels;j++) {
    const v=TAU*j/panels, w=v+TAU/panels
    for(let i=0;i<n;i++) {
      const a=i/n,b=(i+1)/n
      const accent=i===8 || i===23 || i===24
      const belt=(j>=5 && j<=6) || (j>=17 && j<=18)
      const col=accent ? RED : belt ? DARK : cos(v)<-0.68 ? STEEL : WHITE
      const color=tint(col,0.91+0.09*sin(i*317+j*41))
      hull.quad(shell(a,v),shell(a,w),shell(b,w),shell(b,v),color)
      if(j%2===0) hull.rod(shell(a,v,0.02),shell(b,v,0.02),0.044,col===DARK?STEEL:tint(col,0.68),4)
      if((j===6 || j===17) && i>10 && i<23) {
        const dv=TAU/panels, du=1/n
        const p=(u,y)=>shell(a+u*du,v+dv*y,0.08)
        glow.quad(p(0.24,0.31),p(0.72,0.31),p(0.72,0.72),p(0.24,0.72),tint(HOT,i%4===1?0.44:1.18))
      }
    }
  }
  for(const i of [8,10,13,16,19,22,25,28]) hull.ring(a=>shell(i/n,a,0.038),0.055,STEEL,panels)
  // Four rudders around the stern.
  for(let j=0;j<4;j++) {
    const v=j*PI/2
    const p=(x,y,t)=>[x,y*cos(v)-t*sin(v),y*sin(v)+t*cos(v)]
    const crossSection=[[-12.52,2.61],[-19.4,9.5],[-23.85,9.5],[-22.04,1.43]]
    for(const side of [-1,1]) {
      const vertices=crossSection.map(([x,y])=>p(x,y,side*0.16))
      const [a,b,c,d]=vertices
      hull.quad(a,b,c,d,WHITE)
      hull.quad(mix(a,b,0.6),mix(a,b,0.89),mix(d,c,0.89),mix(d,c,0.6),RED)
      hull.rod(c,d,0.11,STEEL)
    }
    for(let i=0;i<4;i++) {
      const a=crossSection[i],b=crossSection[(i+1)%4]
      hull.quad(p(...a,-0.16),p(...b,-0.16),p(...b,0.16),p(...a,0.16),STEEL)
    }
    const tip=p(-21.67,9.62,0)
    glow.box(tip,[0.52,0.31,0.31],SIGNAL)
    ship.halo(tip,SIGNAL,3,0.67)
  }
  // Suspended survey gondola and a pair of shrouded electric propellers.
  hull.box([4,-7.34,0],[10.51,2.66,3.41],DARK)
  hull.box([4,-8.77,0],[10.7,0.54,3.59],RED)
  hull.box([4,-9.16,0],[8.51,0.34,2.83],STEEL)
  for(const side of [-1,1]) {
    for(let i=0;i<9;i++) glow.box([-0.26+i*1.09,-7.63,side*1.72],[0.88,1.12,0.05],tint(HOT,i%3===1?1.4:0.67))
    ship.halo([4,-7.65,side*1.78],tint(HOT,0.4),5.3)
    hull.rod([-1,-7.34,side*1.71],[-6,-4.4,side*3.94],0.13,STEEL)
    hull.rod([9.11,-7.34,side*1.71],[12,-4.4,side*3.94],0.13,STEEL)
    const engine=[-5.9,-5.53,side*7.93]
    hull.rod([-4,-3.88,side*3.23],engine,0.49,STEEL,9)
    hull.rod(add(engine,[-1.85,0,0]),add(engine,[1.56,0,0]),0.85,RED,12,0.53)
    hull.rod(add(engine,[1.55,0,0]),add(engine,[1.97,0,0]),0.54,DARK,12,0.31)
    const center=add(engine,[-2.11,0,0])
    hull.ring(a=>add(center,[0,cos(a)*2.65,sin(a)*2.65]),0.15,STEEL,28)
    const prop=new Batch()
    for(let k=0;k<4;k++) {
      const a=TAU*k/4
      const pt=(u,v)=>[0,u*cos(a)-v*sin(a),u*sin(a)+v*cos(a)]
      prop.quad(pt(0,-0.12),pt(0,0.12),pt(2.5,0.25),pt(2.4,-0.19),RUBBER)
      prop.rod(pt(2.04,0),pt(2.36,0),0.15,GOLD,5)
    }
    const rotor=prop.mesh(ship.g,paint)
    rotor.position.set(...center)
    s.animate.push(t=>{rotor.rotation.x=t*2.65*side})
  }
  glow.box([9.29,-7.5,0],[0.07,1.14,2.91],tint(HOT,1.56))
  hull.rod([23.55,0,0],[24.68,0,0],0.91,STEEL,12,0.27)
  glow.box([24.7,0,0],[0.41,0.44,0.44],COLD)
  ship.halo([24.85,0,0],COLD,4.5)
  ship.g.rotation.y=yaw
  s.animate.push(t=>{
    ship.g.position.y=origin[1]+0.31*sin(0.54*t)
    ship.g.rotation.z=0.012*sin(0.37*t)
  })
  for(const side of [-1,1]) {
    for(const end of [-1,1]) {
      const p=point(origin,yaw,side*16,-2.7,end*1.5)
      const q=point(origin,yaw,side*22,-19.9,end*8.3)
      const [x,,z]=q
      body.cable(p,q,1.52,0.055)
      body.drum(x,0,z,0.98,1.22,DARK,9,0.79)
      body.drum(x,0.67,z,0.95,0.25,GOLD,9)
      body.drum(x,1.23,z,0.41,0.33,STEEL,9)
      shade.patch(x,z,1.98,1.98)
      s.obstacle(x,z,0.91,1.6)
    }
  }
  for(let i=-3;i<=3;i++) {
    const [x,,z]=point(origin,yaw,i*6,0,0)
    const r=6.55-0.31*i*i
    s.obstacle(x,z,r,21+r,i===0||i===1?11.8:21-r)
  }
  shade.patch(0,-16,26,10.4,0.36)
  crate(s,-12,-8,0.7,WHITE)
  crate(s,-10.1,-8,0.31)
  hut(s,9.5,-21,STEEL)
  flags(s,[[-8.24,2.86],[8.24,2.86],[-19.6,-9],[19.6,-15]])
}

function stones(s) {
  const {body,glow,shade}=s
  const rand=seeded(479), z=-13.5
  for(const [x,w,h,r,yaw] of [
    [-10,z,23.3,2.7,0.17],[10.5,z-0.7,18.86,2.53,-0.3],
    [-6,z-8,14.4,1.91,-0.36],[5.3,z-9,27.8,2.95,0.18],
    [-14.5,-3.67,8.74,1.48,0.6],[16,-2.6,12.51,2.17,-0.62]
  ]) {
    const edge=[[-1,-0.55],[-0.68,-0.89],[0.67,-0.89],[1,-0.5],[1,0.6],[0.68,0.9],[-0.68,0.9],[-1,0.6]]
    const pt=(i,f)=>{
      const [u,v]=edge[i%8]
      const size=r*(1-0.24*f)
      return point([x,0,w],yaw,u*size,h*f*(1-0.08*u+0.043*v),v*size)
    }
    for(let i=0;i<8;i++) {
      const a=pt(i,0),b=pt(i+1,0),c=pt(i+1,1),d=pt(i,1)
      const t=rand()*0.12+0.66
      const p=mix(a,d,t),q=mix(b,c,t)
      body.quad(a,b,q,p,tint(0x112542,0.76+rand()),0x2d425d)
      glow.quad(p,q,pt(i+1,t+0.01),pt(i,t+0.01),COLD)
      body.quad(pt(i,t+0.01),pt(i+1,t+0.01),c,d,0x101827,0x52637a)
      body.tri(d,c,[x,h,w],SNOW)
      if(i===1 || i===5 || i===3) {
        for(let j=0;j<7;j++) {
          const u=0.18+rand()*0.61,v=0.16+rand()*0.46
          const line=(f)=>mix(pt(i,f),pt(i+1,f),u)
          glow.rod(line(v),line(v+rand()*0.17),rand()*0.06+0.04,tint(COLD,0.5+rand()))
        }
      }
    }
    s.obstacle(x,w,r,h*1.08)
    shade.patch(x,w,r*2.62,r*2.66)
    s.halo([x,h*0.69,w+r],tint(COLD,0.46),4.76)
  }
  const core=s.moving([0,9.95,z])
  const rings=[]
  for(let k=0;k<2;k++) {
    const ring=s.moving([0,0,0],core.g)
    const r=5.42-k*1.57
    const arc=a=>[r*cos(a),r*sin(a),0]
    ring.body.ring(arc,0.27,DARK,64)
    for(let i=0;i<64;i++) {
      const a=i*TAU/64, b=(i+1)*TAU/64
      if (i%8!==7) ring.glow.rod(arc(a),arc(b),0.29,tint(COLD,1.65),6)
      if (i%2===0) ring.body.rod(mul(arc(a),1.05),mul(arc(a),i%8===0?1.21:1.13),0.092,WHITE,6)
    }
    for(let i=0;i<4;i++) ring.halo(arc(i*PI/2),tint(COLD,0.47),2.65)
    rings.push(ring.g)
  }
  core.glow.rod([0,0,0],[0,2.49,0],1.19,tint(COLD,2.46),6,0)
  core.glow.rod([0,0,0],[0,-2.49,0],1.19,tint(COLD,1.29),6,0)
  core.halo([0,0,0],COLD,10)
  shade.patch(0,z,10,9,0.34,0x20f5ff)
  s.obstacle(0,z,4.22,16.8,3.7)
  const dust=s.moving([0,0,z])
  for(let i=0;i<115;i++) {
    const p=around(0,rand()*17.1,0,2.32+rand()*7.3,rand()*TAU)
    dust.glow.box(p,[0.029,0.075+rand()*0.23,0.029],tint(COLD,0.39+rand()))
  }
  let energy=0
  s.animate.push((t,found,dt)=>{
    energy=THREE.MathUtils.damp(energy,found?1:0,2,dt)
    core.g.position.y=9.95+0.65*sin(t*0.72)+0.45*energy
    core.g.rotation.y=0.23*sin(t*0.22)
    rings[0].rotation.z=0.13*t
    rings[1].rotation.set(0.82*sin(t*0.56),energy*t*0.43,-t*0.27)
    dust.g.rotation.y=t*0.084
    dust.g.position.y=sin(t*0.64)*0.65
    if (core.luminous) core.luminous.scale.setScalar(0.76+0.37*energy+0.08*sin(t*1.8))
  })
  flags(s,[[-8.4,3.74],[8.4,3.74]])
}

import {landmarks} from './geography.js'
import {buildings} from './places.js'
const builders=[radio,station,iceArch,observatory,airship,stones,...buildings]
export function createLandmarks(scene,sites,heightAt) {
  const obstacles=[]
  const halos=haloMaterial()
  const locations=[...sites,...landmarks].map((site,index)=>{
    const {x,z}=site
    const s = new Assembly(scene,[x,heightAt(x,z),z])
    s.g.name='landmark_'+(site.id??index)
    s.animate=[]
    s.obstacle=(u,v,r,h,bottom=0)=>{
      obstacles.push({x:x+u,z:z+v,r,h,bottom,building:!!site.landmark})
    }
    const moving=[]
    s.moving=(pos,parent=s.g)=>{
      const part=new Assembly(parent,pos)
      moving.push(part)
      return part
    }
    builders[index](s)
    s.finish(halos)
    moving.forEach(part=>part.finish(halos))
    return {site,s}
  })
  skyport(scene,halos,obstacles)
  const hamlets=countryside(scene,halos,obstacles,sites)
  function update(dt,time,playerPos) {
    for(const {site,s} of hamlets)s.g.visible=Math.hypot(site.x-playerPos.x,site.z-playerPos.z)<1550
    halos.uniforms.clock.value=time
    halos.uniforms.density.value=scene.fog?.density??0.0013
    for(const {s,site} of locations) {
      const distance=(playerPos.x-site.x)**2+(playerPos.z-site.z)**2
      s.g.visible=distance<1850**2
      if(!s.g.visible) continue
      if(distance<620**2) for(const fn of s.animate) fn(time,site.found,dt)
    }
  }
  return {obstacles, update}
}


