import {tower,rampAt} from './geography.js'

// The graphics instance buffer and collision checks use the same stones.
export const stoneCount=1450
export function createStorm(p,emit,random=Math.random){
  const s=p.storm={enabled:false,wait:0,warning:0,hail:0,duration:0,resume:false,lock:0,stones:[]}
  const span=42
  function schedule(first){
    s.wait=first?9+random()*10:26+random()*29
    s.warning=s.hail=s.duration=0
    s.stones.length=0
  }
  function configure(enabled){
    if(enabled===s.enabled)return
    s.enabled=enabled
    schedule(true)
  }
  function seed(){
    for(let i=0;i<stoneCount;i++){
      const stone={x:p.x+(random()-.5)*span,z:p.z+(random()-.5)*span,
        y:p.height+random()*21,fall:21+random()*11,wind:5+random()*6,
        radius:.042+random()*.057,bounce:0}
      s.stones.push(stone)
    }
  }
  function fall(dt){
    const c=Math.cos(p.heading),sn=Math.sin(p.heading)
    let hit=false
    for(const b of s.stones){
      b.x+=dt*b.wind
      b.z-=dt*2.8
      const dx=b.x-p.x,dz=b.z-p.z
      if(Math.abs(dx)>span/2)b.x-=span*Math.round(dx/span)
      if(Math.abs(dz)>span/2)b.z-=span*Math.round(dz/span)
      const last=b.y
      if(b.bounce){
        b.bounce-=dt*33
        b.y+=dt*b.bounce
      }else b.y-=dt*b.fall
      let contact=false
      if(!b.bounce&&Math.abs(dx)<3&&Math.abs(dz)<3){
        const across=dx*c+dz*sn,along=dx*sn-dz*c
        const top=p.height+(along>1.28?1.15:along< -1.45?1.4:1.84)+b.radius
        if(Math.abs(across)<1.02&&Math.abs(along)<2.4&&last>=top&&b.y<=top){
          b.y=top
          hit=contact=true
        }
      }
      if(!b.bounce&&(b.y<18||Math.abs(b.y-tower.h)<1)){
        const deck=b.y>=tower.h-1&&b.x*b.x+b.z*b.z<tower.r*tower.r
        const floor=deck?tower.h:b.y<18?rampAt(b.x,b.z)?.y||0:0
        if(b.y<=floor+b.radius){b.y=floor+b.radius;contact=true}
      }
      if(contact)b.bounce=2+random()*3.7
      if(b.bounce< -4||b.y<p.height-7||b.y>p.height+28){
        b.bounce=0;b.y=p.height+16+random()*6
        b.x=p.x+(random()-.5)*span;b.z=p.z+(random()-.5)*span
      }
    }
    return hit
  }
  function tick(dt,mode){
    if(s.lock>0&&p.mode===5){
      s.lock=Math.max(0,s.lock-dt)
      if(s.lock<1e-8){s.lock=0;mode(2);emit('restored')}
    }
    if(s.enabled){
      if(s.hail>0){
        s.hail=Math.max(0,s.hail-dt)
        if(s.hail<1e-8)schedule(false)
        else if(fall(dt)){
          if(p.mode===5||s.lock||s.resume)emit('hailTap')
          else{
            // Remember flight status before switching to the emergency landing.
            const flying=p.mode===4||p.landing
            p.speed=p.boost=p.throttle=0
            p.hit=.84
            mode(5)
            s.lock=s.penalty=flying?20:15
            emit('powerLoss',s.lock)
          }
        }
      }else if(s.warning>0){
        const prev=Math.ceil(s.warning)
        s.warning=Math.max(0,s.warning-dt)
        if(s.warning<1e-8){
          s.warning=0
          s.hail=s.duration=5+5*random()
          seed()
        }else if(Math.ceil(s.warning)<prev)emit('alert')
      }else{
        s.wait-=dt
        if(s.wait<=0){s.warning=3;emit('alert')}
      }
    }
    if(s.warning||s.hail){
      if(p.cruise){
        mode(5)
        s.resume=true
      }
    }else if(s.resume){
      s.resume=false
      mode(1)
      emit('resumeCruise')
    }
  }
  return {configure,tick,schedule}
}
