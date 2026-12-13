import * as T from 'three'
import {Assembly} from './scenery.js'
import {tower,jumps} from './geography.js'

const {sin,cos,PI}=Math
const dark=0x18283b,metal=0x617a8c,white=0xe9f5ff,orange=0xe55b22,cyan=0x4af8ff,gold=0xffb433
export function skyport(scene,halos,obstacles){
  const hub=new Assembly(scene)
  const {body:b,shade,glow:g}=hub
  hub.g.name='Summit 60'
  const {h,r}=tower
  const at=(a,R,y)=>[sin(a)*R,y,cos(a)*R]
  shade.patch(0,0,21,21,.8)
  b.drum(0,0,0,11,5,dark,16,9)
  b.drum(0,5,0,8,h-12,metal,16,6)
  for(let i=0;i<8;i++){
    const a=i*PI/4
    b.rod(at(a,10,1),at(a,7,h-11),1.03,white,8,.7)
    b.rod(at(a,7,h-11),at(a,r*.875,h-3),.84,metal,8,.53)
    b.rod(at(a,10.92,2),at(a,7.72,h-11),.11,cyan,6,.09)
    for(let k=0;k<4;k++){
      const y=6+k*10
      b.rod(at(a,8.9-k*.53,y),at(a+PI/4,8.5-k*.53,y+10),.32,dark)
      g.rod(at(a,10.9-k*.62,y),at(a,10.37-k*.62,y+8),.095,cyan)
    }
  }
  for(const y of [5,16,26,36,46,50]){
    const R=11.3-y*.061
    b.drum(0,y,0,R,1.3,dark,24)
    g.drum(0,y+.79,0,R+.06,.15,cyan,24)
  }
  b.drum(0,h-9,0,9,6,dark,40,r*.875)
  b.drum(0,h-4,0,r*.875,3,metal,48,r)
  b.drum(0,h-1,0,r,1,dark,64)
  g.drum(0,h-.72,0,r+.04,.28,cyan,64)
  b.drum(0,h,0,r-.25,.015,metal,64)
  b.drum(0,h+.015,0,r*.71,.012,dark,64)
  for(const R of [8.4,r*.68,r-.8])g.ring(a=>at(a,R,h+.04),R===8.4?.16:.08,R===8.4?gold:cyan,96)
  for(let i=0;i<48;i++){
    const a=i*PI/24
    b.box(at(a,r*.82,h+.038),[.89,.04,2.45],i%2?white:orange,a)
    if(i%3===0){
      g.box(at(a,r-.4,h+.14),[1.4,.26,.48],gold,a)
      hub.halo(at(a,r-.4,h+.45),gold,2.8)
      hub.halo(at(a,r,h-.6),cyan,3)
    }
  }
  for(const x of [-3,3])b.box([x,h+.056,0],[1.6,.04,10],white)
  b.box([0,h+.056,0],[5,.04,1.6],white)
  hub.finish(halos)
  obstacles.push({x:0,z:0,r:11,h:h-4},{x:0,z:0,r:r,h:h-.12,bottom:h-4,deck:true})
  for(const j of jumps){
    const s=new Assembly(scene,[j.x,0,j.z])
    s.g.name='Launch ramp'
    s.g.rotation.y=-j.yaw
    const W=j.width/2
    const pos=(x,t,dy=0)=>[x,j.h*t*t+dy,-t*j.length]
    for(let k=0;k<20;k++){
      const u=k/20,v=(k+1)/20
      s.body.quad(pos(-W,u),pos(W,u),pos(W,v),pos(-W,v),k%2?0x394e62:0x41586c)
      for(const d of [-1,1]){
        s.body.quad(pos(d*W,u),pos(d*W,v),[d*W,0,-v*j.length],[d*W,0,-u*j.length],dark)
        s.glow.rod(pos(d*W,u,.07),pos(d*W,v,.07),.095,gold)
        if(k%4===3){
          s.body.rod([d*W,0,-v*j.length],pos(d*W,v),.19,orange)
          s.halo(pos(d*W,v,.18),gold,1.38)
        }
        if(k%4===1)s.glow.quad(pos(d*5,u,.065),pos(0,u+.07,.065),pos(0,v+.07,.065),pos(d*5,v,.065),cyan)
      }
    }
    s.body.box([0,j.h/2,-j.length],[j.width,j.h,.24],dark)
    s.glow.box([0,j.h,-j.length],[j.width,.23,.26],gold)
    s.finish(halos)
  }
}

// A pulse leaves three expanding circles in the horizontal plane at its launch altitude.
export function skyScan(scene){
  const root=new T.Group(),geometry=new T.RingGeometry(.977,1,144).rotateX(-PI/2)
  for(let i=0;i<3;i++){
    const mat=new T.MeshBasicMaterial({color:cyan,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
    root.add(new T.Mesh(geometry,mat))
  }
  root.name='Aerial pulse'
  scene.add(root)
  return {root,update(p,show){
    root.visible=show&&p.mode!==5&&p.height>.1&&p.scan>.01
    if(!root.visible)return
    root.position.set(p.pulseX,p.pulseY+1,p.pulseZ)
    root.children.forEach((ring,i)=>{
      const r=p.pulse*.43-i*6
      ring.visible=r>1
      ring.scale.setScalar(Math.max(.1,r))
      ring.material.opacity=.81*p.scan*(1-T.MathUtils.smoothstep(r,50,104))
    })
  }}
}
