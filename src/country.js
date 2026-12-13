import {villages,stops,north,east,ring,roadDistance,shore,jumpZone} from './geography.js'

import {Assembly,point,add,tint,seeded} from './scenery.js'
const {sin,cos,PI}=Math,TAU=PI*2
const DARK=0x202d42,SNOW=0xe0edff,WHITE=0xb8c9da,HOT=0xffba65,COLD=0x67f3ff,RED=0xe64c22
export function countryside(scene,halos,obstacles,sites){
  const rand=seeded(4112),groups=[]
  const wood=0x744332,cream=0xeed9b8
  function pine(site,x,z,h){
    const {body,shade}=site
    shade.patch(x,z,h*.41,h*.4,.63)
    body.drum(x,0,z,h*.035,h*.42,wood,5,h*.02)
    for(let k=0;k<5;k++){
      const r=h*(.218-.031*k),y=h*(.12+.149*k)
      const tip=[x,y+h*(.39-.029*k),z]
      const branch=j=>{
        const a=j*PI/6+k*.98+x
        const reach=r*(j%2?.66:1)*(.92+.13*sin(j*23+z))
        return [x+reach*cos(a),y+(.045*(j%2)+.031*sin(a*4+x))*h,z+reach*sin(a)]
      }
      for(let j=0;j<12;j++){
        const a=branch(j),b=branch(j+1),lift=[0,.032*h,0]
        body.tri(a,b,tip,0x15383b)
        body.tri(add(a,lift),add(b,lift),add(tip,lift),j%2?0xadcadd:SNOW)
        body.quad(a,b,add(b,lift),add(a,lift),0x24454e)
      }
    }
  }
  function lodge(s,x,z,yaw,color,style){
    const {body:b,glow:g,shade}=s
    const at=(u,y,v)=>point([x,0,z],yaw,u,y,v)
    const box=(u,y,v,size,c,mat=b)=>mat.box(at(u,y,v),size,c,yaw)
    shade.patch(x,z,9,9,.83)
    if(style===2){
      b.drum(x,0,z,4.6,2.65,cream,16,4.4)
      b.drum(x,2.6,z,4.85,3.1,0xb34928,16,.73)
      b.drum(x,3.1,z,4.29,2.7,SNOW,16,.68)
      for(const h of [.26,2.24,2.49])b.drum(x,h,z,4.64-.07*h,.105,RED,16)
      b.drum(x,5.8,z,.3,1.21,DARK,8)
    }else{
      box(0,1.89,0,[8,3.78,9],color)
      for(let j=0;j<14;j++)box(0,.18+j*.26,0,[8.06,.045,9.05],tint(color,.53))
      for(const d of [-1,1]){
        b.tri(at(-4,3.76,d*4.5),at(4,3.76,d*4.5),at(0,6.7,d*4.5),color)
        for(const [dh,c] of [[0,wood],[.22,SNOW]]){
          const a=at(0,6.75+dh,-5.2),v=at(0,6.75+dh,5.2)
          const l=at(4.83*d,3.29+dh,-5.2),r=at(4.83*d,3.29+dh,5.2)
          b.quad(a,l,r,v,c)
          if(dh){
            b.quad(l,r,add(r,[0,-.22,0]),add(l,[0,-.22,0]),WHITE)
            for(const [p,q] of [[a,l],[v,r]])b.rod(p,q,.145,WHITE,6)
          }
        }
        box(d*3.94,1.9,4.51,[.19,3.8,.18],cream)
        for(const v of [-2.4,1.9]){
          box(d*4.05,2,v,[.12,1.57,1.68],cream)
          box(d*4.13,2,v,[.05,1.32,1.42],HOT,g)
          box(d*4.18,2,v,[.06,1.35,.09],wood)
        }
        box(d*2.42,2,4.55,[1.74,1.55,.12],cream)
        box(d*2.42,2,4.63,[1.51,1.32,.07],HOT,g)
        box(d*2.42,2,4.7,[.095,1.39,.1],wood)
        box(d*2.42,2,4.7,[1.56,.095,.1],wood)
        s.halo(at(d*2.42,2,4.78),HOT,2.75)
      }
      box(0,4.99,4.52,[1.1,1,.1],HOT,g)
      box(2.2,5.76,-1.8,[.78,3,.83],wood)
      box(2.2,7.26,-1.8,[1,.2,1],SNOW)
    }
    box(0,1.21,4.56,[1.62,2.42,.34],DARK)
    box(0,1.2,4.77,[1.31,2.37,.1],wood)
    box(0,1.77,4.84,[.94,.71,.06],HOT,g)
    box(0,.11,5.17,[2.44,.22,1.36],wood)
    box(0,.24,5.17,[2.44,.08,1.36],SNOW)
    obstacles.push({x,z,r:5.68,h:7.4,house:true})
  }
  villages.forEach((v,i)=>{
    const s=new Assembly(scene),vertical=i<2
    s.g.name=v.name
    groups.push({s,site:v})
    const center=t=>vertical?[north(v.z+t),v.z+t]:[v.x+t,east(v.x+t)]
    for(const d of [-1,1])for(let k=-4;k<=4;k++){
      const [u,w]=center(k*23),offset=d*(18+rand()*6)
      const x=u+(vertical?offset:0),z=w+(vertical?0:offset)
      const yaw=vertical?-d*PI/2:(d>0?PI:0)
      const colors=[0xa43824,0xa97035,cream,0x286278]
      const tone=(k+4+(d===1?2:0))%4
      lodge(s,x,z,yaw+(tone-1.5)*.06,tint(colors[tone===1?(i+1)%4:i],.68+tone*.19),i)
      if(i===2&&k%3===0){
        const u=x-9
        for(let j=0;j<6;j++){
          const a=j*PI/3
          s.body.rod([u+cos(a),.05,z+sin(a)],[u,.53,z],.18,wood)
          s.glow.drum(u+.29*cos(a),.32,z+.29*sin(a),.28,1.1+.5*sin(j*2),j%2?HOT:0xff5912,5,0)
        }
        s.shade.patch(u,z,6,6,.65,0xff7834)
        s.halo([u,1,z],HOT,4.2)
      }
      if(i===1){
        for(const j of [-1,0,1]){
          s.body.drum(x+8,0,z+j*1.9,.87,1.6,0xd79b53,10)
          s.body.drum(x+8,1.6,z+j*1.9,.9,.21,SNOW,10,.77)
        }
      }
      for(let j=0;j<3;j++){
        const a=x+(vertical?d*(13+j*8):rand()*18-9)
        const b=z+(vertical?rand()*18-9:d*(13+j*8))
        pine(s,a,b,6+rand()*10)
        obstacles.push({x:a,z:b,h:16,r:.45,tree:true})
      }
      const lx=u+(vertical?d*9.8:0),lz=w+(vertical?0:d*9.8)
      if((k+d)%2===0){
        s.body.drum(lx,0,lz,.118,5.15,DARK,6)
        s.glow.drum(lx,5,lz,.34,.71,HOT,6)
        s.body.drum(lx,5.7,lz,.56,.37,DARK,6,0)
        s.halo([lx,5.34,lz],HOT,4)
        s.shade.patch(lx,lz,7,7,.38,0xffaa4d)
        obstacles.push({x:lx,z:lz,h:6,r:.16})
      }
      if(i===1||i===3){
        const post=j=>point([x,0,z],yaw,j,0,7)
        for(const j of [-8,-6,-4])s.body.box(add(post(j),[0,.76,0]),[.16,1.52,.16],wood,yaw)
        for(const y of [.5,1.16])s.body.box(add(post(-6),[0,y,0]),[4.3,.17,.13],cream,yaw)
      }
    }
    s.finish(halos)
  })
  // Small groups of conifers and roadside markers, batched per district.
  const sectors=new Map()
  function district(x,z){
    const key=Math.floor(x/650)+','+Math.floor(z/650)
    if(!sectors.has(key))sectors.set(key,new Assembly(scene))
    return sectors.get(key)
  }
  for(let i=0;i<290;i++){
    const a=rand()*TAU,r=660+rand()*1910,x=r*cos(a),z=r*sin(a)
    if(jumpZone(x,z,24)||roadDistance(x,z)<37||stops.some(v=>Math.hypot(v.x-x,v.z-z)<145)||sites.some(v=>Math.hypot(v.x-x,v.z-z)<120))continue
    const cluster={x,z,r:22,h:14}
    for(let j=0;j<5;j++){
      const u=x+rand()*30-15,w=z+rand()*30-15,h=5+rand()*11
      pine(district(u,w),u,w,h)
      obstacles.push({x:u,z:w,h,r:.38,cluster,tree:true})
    }
  }
  for(let i=-90;i<=90;i++){
    const t=i*28,a=i*TAU/181
    for(const [x,z,dx,dz] of [[north(t),t,1,0],[t,east(t),0,1],[ring(a)*cos(a),ring(a)*sin(a),cos(a),sin(a)]]){
      if(Math.hypot(x,z)<shore(Math.atan2(z,x))+12)continue
      for(const d of [-1,1]){
        const u=x+dx*d*8.5,w=z+dz*d*8.5
        if(roadDistance(u,w)<7.9)continue
        const s=district(u,w)
        s.body.box([u,.63,w],[.14,1.26,.14],WHITE)
        s.body.box([u,1.15,w],[.15,.31,.15],DARK)
        s.glow.box([u,1.18,w],[.16,.14,.16],d===1?HOT:COLD)
        s.body.drum(u,0,w,1.3,.35,SNOW,7,.35)
      }
    }
  }
  for(const [key,s] of sectors){
    const [x,z]=key.split(',').map(n=>(Number(n)+.5)*650)
    s.finish(halos)
    groups.push({s,site:{x,z}})
  }
  return groups
}

