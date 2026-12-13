import {createStorm} from './storm.js'
export const TAU = Math.PI*2
export const clamp = (v,a=0,b=1)=>Math.max(a,Math.min(v,b))
export const damp = (a,b,k,t)=>a+(b-a)*(1-Math.exp(-k*t))
export const angle = a=>Math.atan2(Math.sin(a),Math.cos(a))
export const dist = (a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const bearing = (a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
export const toward = (x,y,v)=>x+clamp(y-x,-v,v)
export function randomStream(n) { return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296) }
function smooth(x){
  const v=clamp(x)
  return v*v*(3-2*v)
}
import {radius,stops,surfaceAt,spawnZ,tower,rampAt} from './geography.js'
export {radius}
export const scanRange = 95
const records = [
  [0,-310,'长波电台','LONGWAVE','载波里有两次短促的敲击，间隔七秒。这里最后一次有人值守，是十七年前。'],
  [540,-625,'白昼穹顶','SOLSTICE','温室里还亮着一盏灯。气象档案的最后一行写着，今晚会有一场绿色的雨。'],
  [885,190,'蓝冰之门','ICE GATE','冰层里封存着细密的气泡。风穿过拱门时，发出了与电台相同的两声低鸣。'],
  [155,820,'听星台','LISTENER','天线已经偏离原来的轨道。它正在追踪极光最明亮的地方。'],
  [-705,446,'归航号','HOMECOMING','系泊索上挂着一串铜铃。飞行日志里，返航的目的地只有一组指向西北的坐标。'],
  [-750,-456,'回声石阵','ECHO FIELD','在石环中央，七秒前的风声再次响起。那些信号来自冰原自己的回声。']
]
export const createSites = ()=>records.map(([x,z,name,en,note],id)=>({x,z,name,en,note,id,found:false}))

// Plan on a sparse visibility graph. The tour stops well outside the buildings.
function routeTo(player,site,obstacles) {
  const start={x:player.x,z:player.z}
  const margin=6.5
  // Treat each distant ridge as one obstacle. Within its footprint, use
  // individual slabs so a driver can engage cruise beside or inside a ridge.
  const coarse=new Set()
  for (const o of obstacles) {
    if ((o.bottom||0)>=2 || dist(o,start)+dist(o,site)>dist(start,site)+320+2*o.r) continue
    const c=o.cluster
    coarse.add(c&&dist(c,start)>c.r+margin?c:o)
  }
  const solids=[...coarse].map(o=>{
    const r=o.r+margin
    return {x:o.x,z:o.z,r,escape:Math.min(r,dist(o,start)-.01)}
  })
  const clear=(a,b)=>{
    const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1
    for (const o of solids) {
      const u=clamp(((o.x-a.x)*dx+(o.z-a.z)*dz)/l)
      // When starting inside the margin, allow the first leg to lead
      // away from the obstacle. Never drop the obstacle from the graph.
      const r=a===start?o.escape:o.r
      if ((a.x+dx*u-o.x)**2+(a.z+dz*u-o.z)**2<r*r) return false
    }
    return true
  }
  const dir=bearing(site,start)
  const circle=(s,r,a)=>({x:s.x+Math.sin(a)*r,z:s.z-Math.cos(a)*r})
  const targets=Array.from({length:16},(_,i)=>circle(site,48,dir+Math.ceil(i/2)*(i%2?1:-1)*TAU/16))
  if(clear(start,targets[0]))return [targets[0]]
  const points=[start,...targets]
  // Restrict the graph to an ellipse around the line of travel.
  const max=dist(start,site)+255
  for(const o of solids){
    if(dist(o,start)+dist(o,site)>max)continue
    for(let i=0;i<8;i++){
      const p=circle(o,o.r*1.13,i*TAU/8)
      if(clear(p,p))points.push(p)
    }
  }
  start.cost=0
  for(let k=0;k<points.length;k++){
    let a, min=Infinity
    for(const p of points)if(!p.used&&p.cost!=null){
      const v=p.cost+Math.max(0,dist(p,site)-48)
      if(v<min){min=v;a=p}
    }
    if(!a)break
    if(targets.includes(a)){
      const path=[]
      for(let p=a;p!==start;p=p.prev)path.unshift(p)
      return path
    }
    a.used=true
    for(const b of points)if(!b.used){
      const c=a.cost+dist(a,b)
      if((b.cost==null||c<b.cost)&&clear(a,b)){b.cost=c;b.prev=a}
    }
  }
  return null
}
function readyForStealth(p){
  return p.speed===0&&(p.height===0||p.onPad||(p.jump===null&&rampAt(p.x,p.z)))&&!p.targetHeight&&!p.landing&&!p.stow&&p.podSpan===0
}

// Project the contact into vehicle space. Corners engage two independent plates.
function protect(p,dx,dz){
  const c=Math.cos(p.heading),s=Math.sin(p.heading)
  const right=dx*c+dz*s,forward=dx*s-dz*c
  const threshold=.55*Math.hypot(dx,dz)
  function trigger(key){
    const plate=p.guards[key]??={open:0,hold:0}
    plate.hold=1.65
  }
  if(Math.abs(right)>threshold)trigger(right>0?'right':'left')
  if(Math.abs(forward)>threshold)trigger(forward>0?'front':'rear')
}
function updateGuards(p,dt){
  for(const key in p.guards){
    const plate=p.guards[key]
    plate.hold=Math.max(0,plate.hold-dt)
    plate.open=toward(plate.open,plate.hold?1:0,dt/(plate.hold?.12:.48))
    if(!plate.open)delete p.guards[key]
  }
}

export function createSimulation(sites,obstacles,emit=()=>{},random=Math.random){
  const p={
    x:0,z:spawnZ,onPad:false,docking:false,jump:null,pitch:0,liftJet:0,reverseJet:0,flapLeft:0,flapRight:0,brakeFlap:0,blocked:false,height:0,targetHeight:0,heading:0,course:0,speed:0,steer:0,throttle:0,brake:false,
    flight:0,flare:0,podSpan:0,podTilt:0,stow:null,wingCycle:0,armor:0,guards:{},burn:0,parking:false,heat:0,scanner:true,cruiseScan:true,scan:0,mode:1,cruise:true,boost:0,energy:1,time:0,odometer:0,lock:0,
    charge:0,burst:0,pulse:0,pulseY:0,pulseX:0,pulseZ:0,focus:sites[0],bank:0,climb:0,hit:0,landing:false
  }
  const path=[]
  const storm=createStorm(p,emit,random)
  p.route=path
  let cool=0,delay=0,visited=false,subject=null,pulseTimer=0,boostLock=false
  let recovering=false,retryAt=0,wasBoosting=false,releaseShift=false
  // A car wedged between slabs may have no clear first edge. Rise in
  // place, fly across the obstruction, then rejoin the ground route.
  function recover(){
    path.length=0
    p.speed=0
    recovering=true
    retryAt=p.odometer+Math.min(70,Math.max(12,dist(p,p.focus)-85))
    p.landing=false
    p.targetHeight=12
    for(const o of obstacles){
      if(dist(p,o)<o.r+70)p.targetHeight=Math.max(p.targetHeight,o.h+4)
    }
  }
  function route(){
    // Lift clear of a tight tree line before planning a long crossing.
    if(!recovering&&dist(p,p.focus)>90&&obstacles.some(o=>(o.tree||o.house)&&dist(p,o)<o.r+6)){
      recover()
      return
    }
    const planned=dist(p,p.focus)>67?routeTo(p,p.focus,obstacles):[]
    if(!planned){recover();return}
    path.splice(0,path.length,...planned)
    recovering=false
    p.targetHeight=0
    p.landing=p.height>0
  }
  function choose(index){
    p.focus=sites[index]||stops[index-sites.length]
    delay=0; visited=false; p.lock=0;subject=null
    if(p.cruise)route()
  }
  function next(){
    const i=p.focus.id+1
    for(let j=i;j<i+sites.length;j++) if(!sites[j%sites.length].found){choose(j%sites.length);return}
    choose(i%sites.length)
  }
  function toggleScan(){
    if(p.mode===5||p.parking)return
    p.cruiseScan=false
    p.scanner=!p.scanner
    if(!p.scanner){p.lock=0;subject=null}
    if(p.scanner&&p.scan<.01)pulseTimer=0
  }
  function mode(n){
    if(![1,2,4,5].includes(n)||p.storm.lock&&n!==5)return
    if(n!==5)p.storm.resume=false
    if(n!==p.mode||n===5){
      p.charge=0
      if(p.burst){p.energy=p.burst=0;boostLock=true}
    }
    p.parking=n===5&&!readyForStealth(p)
    // On takeover, keep only scans the driver explicitly enabled.
    if(p.cruiseScan)p.scanner=false
    if(n===5||p.mode===5){p.scan=0;p.scanner=false;pulseTimer=0}
    p.cruiseScan=n===1&&!p.scanner
    if(p.cruiseScan){p.scanner=true;pulseTimer=0}
    if(p.parking)n=2
    recovering=false
    p.mode=n;p.cruise=n===1;delay=0
    if(!p.scanner){p.lock=0;subject=null}
    if(n===4){
      p.targetHeight=p.onPad?tower.h+12:p.targetHeight||Math.max(18,p.height)
      p.onPad=p.docking=p.landing=false
      p.jump=null
    }else{
      p.targetHeight=0
      p.landing=p.height>0&&!p.onPad&&p.jump===null&&p.height>(rampAt(p.x,p.z)?.y||0)+.001
      p.docking=p.landing&&n!==1&&p.height>=tower.h&&Math.hypot(p.x,p.z)<tower.r-1
      if(p.docking)p.speed=0
      if(n===1&&p.onPad){p.onPad=false;recover();emit('mode',1);return}
    }
    if(n===1){visited=false;route()}
    emit('mode',n)
  }
  function reset(home=false){
    if(p.storm.lock)return
    if(home)storm.schedule(true)
    p.charge=p.burst=0
    releaseShift=false
    if(home){p.x=0;p.z=spawnZ;p.heading=0}
    else{
      for(let i=0;i<120;i++){
        const a=i*2.4,r=10+1.5*i,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r
        if(Math.hypot(x,z)<radius-5 && !obstacles.some(o=>Math.hypot(x-o.x,z-o.z)<o.r+7)){
          p.x=x;p.z=z;break
        }
      }
      p.heading=bearing(p,p.focus)
    }
    Object.assign(p,{course:p.heading,onPad:false,docking:false,jump:null,pitch:0,liftJet:0,reverseJet:0,flapLeft:0,flapRight:0,brakeFlap:0,blocked:false,height:0,targetHeight:0,flight:0,flare:0,podSpan:0,podTilt:0,stow:null,wingCycle:0,armor:0,guards:{},burn:0,heat:0,steer:0,speed:0,boost:0,energy:1,landing:false,climb:0,hit:0,bank:0,brake:false,scanner:false,scan:0,throttle:0})
    mode(home?1:2)
  }
  function sample(dt){
    const active=p.mode===5?p.armor===1:!p.parking&&p.scanner
    p.scan=damp(p.scan,active?1:0,6,dt)
    const period=p.mode===5?4.2:3.1
    if(active){
      pulseTimer-=dt
      if(pulseTimer<=0){
        pulseTimer=period;p.pulse=0;p.pulseX=p.x;p.pulseZ=p.z;p.pulseY=p.height;emit('scan')
      }
    }else pulseTimer=0
    p.pulse+=dt*112*3.1/period
    const nearest=active?sites.find(s=>Math.hypot(p.x-s.x,p.z-s.z,p.height)<scanRange):null
    if(!nearest || nearest!==subject)p.lock=0
    subject=nearest
    if(nearest&&!nearest.found){
      p.lock=clamp(p.lock+dt/1.45)
      if(p.lock<1)return
      nearest.found=true
      emit('found',nearest)
      if(sites.every(s=>s.found))emit('complete',nearest)
      if(!p.cruise){p.lock=0;if(nearest===p.focus)next()}
    }
    // A manual scan pause must not strand the tour at an unrecorded site.
    if(p.cruise&&!p.focus.stop&&!visited&&(!active||p.focus.found)&&dist(p,p.focus)<63&&Math.abs(p.speed)<4){
      delay=3.25;visited=true
    }
  }
  function cancelCharge(){p.charge=0}
  function releaseHandbrake(){
    if(p.charge===2){
      p.burst=5;p.boost=p.heat=1
      emit('super')
    }
    cancelCharge()
  }
  function step(dt,i={}){
    if(!(dt>0))return
    storm.tick(dt,mode)
    if(p.storm.lock)i={}
    if(p.parking||p.mode===5){
      if(i.manual)mode(2)
      else i={}
    }
    if(p.parking)i={brake:true}
    if(p.cruise&&(i.turn||i.gas||i.brake||i.boost))mode(2)
    if(!i.boost)releaseShift=false
    if(releaseShift)i={...i,boost:false}
    // Hold full pressure until Space alone is released. Only the physical
    // handbrake counts, not the combined up/down pedals or automatic braking.
    const chord=i.combo&&i.boost&&p.energy===1&&!p.parking&&!p.landing&&(p.mode===2||p.mode===4)
    if(!p.burst&&chord){
      if(i.handbrake){
        if(!p.charge)emit('charging')
        if(p.charge<2){
          p.charge+=dt
          if(p.charge>=2-1e-8){p.charge=2;emit('armed')}
        }
        i={gas:1,brake:true}
      }else{
        releaseHandbrake()
        // Do not spend the full tank while the player is finishing the chord.
        i={...i,boost:false}
      }
    }else cancelCharge()
    const burst=p.burst>0
    if(burst){
      i={gas:1,boost:true}
      p.steer=0;p.course=p.heading
    }
    const turn=i.turn||0,gas=i.gas||0,rise=i.rise||0
    p.time+=dt;cool-=dt;p.hit=Math.max(0,p.hit-dt*2.8)
    if(p.mode===4)p.targetHeight=clamp(p.targetHeight+rise*dt*26,2.5,142)
    // A storm stop must finish before the first stones arrive, even at altitude.
    const emergency=p.parking&&!!(p.storm.warning||p.storm.hail||p.storm.lock)
    const old=p.height
    const overDeck=Math.hypot(p.x,p.z)<tower.r+1&&old>=tower.h
    const floor=p.docking||p.onPad?tower.h:p.landing?(rampAt(p.x,p.z)?.y||0):0
    if(overDeck&&p.targetHeight)p.targetHeight=Math.max(p.targetHeight,tower.h+2.5)
    if(p.docking){
      p.x=damp(p.x,0,2.6,dt);p.z=damp(p.z,0,2.6,dt)
    }
    if(p.targetHeight||p.landing){
      p.jump=null
      const rate=emergency?105:p.targetHeight>0?22:15
      p.height=toward(old,damp(old,p.targetHeight||floor,emergency?10:2.2,dt),rate*dt)
    }
    if(p.height-floor<.055&&p.landing){
      p.height=floor;p.landing=false
      p.onPad=p.docking;p.docking=false
      p.stow={elapsed:0,angle:p.podTilt,span:p.podSpan}
      emit('land')
    }
    p.climb=damp(p.climb,(p.height-old)/dt,5,dt)
    // Keep the nacelles clear of the body until touchdown.
    const approach=p.landing?clamp((14-p.height+floor)/9):0
    p.flare=damp(p.flare,approach*approach*(3-2*approach),10,dt)
    p.flight=damp(p.flight,p.targetHeight>0||p.landing?1:0,4.5,dt)
    if(p.flight<.001)p.flight=0
    // Preserve ground handling while the two nacelles swivel and dock.
    if(p.targetHeight>0||p.landing){
      p.stow=null
      p.podSpan=damp(p.podSpan,1,4.5,dt)
      const desired=p.podSpan*(Math.tanh(p.climb/14)*.64*(1-p.flare)+1.51*p.flare)
      p.podTilt=toward(p.podTilt,desired,dt*4)
    }else if(p.stow){
      const s=p.stow
      s.elapsed+=dt*(emergency?5.8:1)
      p.podTilt=s.angle*(1-smooth((s.elapsed-.08)/.9))
      p.podSpan=s.span*(1-smooth((s.elapsed-1.18)/1.55))
      if(s.elapsed>=2.73)p.stow=null
    }else{
      p.podSpan=p.podTilt=0
    }
    const air=p.flight
    p.throttle=gas
    p.brake=!!(i.brake||gas*p.speed<-.2)
    if(!i.boost||p.energy>.32)boostLock=false
    const boosting=burst||i.boost&&!p.docking&&!p.brake&&p.speed>=0&&!boostLock&&p.energy>0
    if(boosting&&!wasBoosting&&!burst)emit('boost')
    wasBoosting=boosting
    p.boost=damp(p.boost,boosting?1:0,6,dt)
    const previousCycle=p.wingCycle
    p.armor=toward(p.armor,p.mode===5?1:0,dt/1.08)
    const holdWing=previousCycle>0&&p.speed*3.6>125
    const extend=p.mode!==5&&p.armor<.1&&(boosting||holdWing)&&!p.landing&&!p.targetHeight&&p.podSpan<.03
    p.wingCycle=toward(previousCycle,extend?1:0,dt/(extend?1.46:1.22))
    if(previousCycle===0&&p.wingCycle>0)emit('servo')
    if(previousCycle<1&&p.wingCycle===1)emit('latch')
    if(previousCycle>0&&p.wingCycle===0&&p.podSpan<.03)emit('latch')
    if(burst){
      p.burst=Math.max(0,p.burst-dt)
      if(p.burst<1e-8){p.burst=0;releaseShift=!!i.boost}
      p.energy=p.burst/5
    }else p.energy=clamp(p.energy+(boosting?-.1175:.21)*dt)
    if(!p.energy)boostLock=true
    // Let the last burst fade in amber while the battery starts recharging.
    const reserve=boosting?smooth((.2-p.energy)/.08):0
    p.heat=burst?1:Math.max(smooth((p.flare-.01)/.29),reserve,p.boost>.035&&!boosting?p.heat:0)
    const flightControls=p.targetHeight>0&&!p.cruise
    const airBrake=flightControls&&i.brake
    const brakeRate=emergency?175:p.parking?78:p.targetHeight>0?56:20
    // Ease both deflectors flush by 25 km/h. Steering remains available at hover.
    const stroke=dt*5.5
    const afterBrake=Math.max(0,Math.abs(p.speed)-brakeRate*dt)
    const travel=clamp((afterBrake-25/3.6)*5.5/brakeRate)
    p.brakeFlap=toward(p.brakeFlap,airBrake?travel:0,stroke)
    const command=side=>Math.max(p.brakeFlap,flightControls?.75*clamp(side*turn):0)
    p.flapLeft=toward(p.flapLeft,command(-1),stroke)
    p.flapRight=toward(p.flapRight,command(1),stroke)
    p.reverseJet=toward(p.reverseJet,airBrake?clamp(p.speed/9):0,dt*10)
    if(p.cruise){
      if(delay>0){delay-=dt;if(delay<=0)next()}
      const lifting=recovering&&p.height<p.targetHeight-0.8
      if(recovering&&!lifting&&p.odometer>=retryAt&&!obstacles.some(o=>dist(p,o)<o.r+8))route()
      const d=dist(p,p.focus)
      while(path.length>1&&dist(p,path[0])<7)path.shift()
      const waypoint=path[0]||p.focus,delta=angle(bearing(p,waypoint)-p.heading)
      const aim=angle(bearing(p,p.focus)-p.heading)
      const curve=path.length>1?Math.sqrt(Math.max(0,dist(p,waypoint)-7)*21)+6:40
      const target=d<54||delay>0||lifting?0:Math.min(29,curve,Math.sqrt((d-54)*22))*clamp(1-Math.abs(delta)*.92)
      const rot=d<56?aim:delta
      p.steer=damp(p.steer,clamp(rot*2,-1,1),5,dt)
      p.heading+=clamp(rot*3,-1.4,1.4)*dt
      p.course=p.heading
      p.brake=p.speed>target+1;p.throttle=clamp((target-p.speed)/5)
      p.speed=toward(p.speed,target,(p.brake?16:8.5)*dt)
      if(p.focus.stop&&d<54&&p.speed===0){mode(2);emit('arrive',p.focus)}
    } else {
      p.steer=damp(p.steer,turn,7,dt)
      const terrain=surfaceAt(p.x,p.z)
      const flying=p.targetHeight>0
      const max=(flying?(burst?600:boosting?500:360):(burst?360:boosting?300:150))/3.6
      const acceleration=max/(burst?.3:flying?(boosting?1.3:4.5):(boosting?1:3.5))
      const dir=boosting?1:gas
      if(p.docking)p.speed=0
      else if(i.brake)p.speed=toward(p.speed,0,dt*brakeRate)
      // Shed speed above the new power limit without clipping momentum.
      else if(p.speed>max&&dir>=0){
        const drag=(flying?8.5:7)+.115*(p.speed-max)
        p.speed=toward(p.speed,max,drag*dt)
      }
      else if(dir)p.speed=toward(p.speed,dir>0?max:-15,dt*(p.brake?56:dir>0?acceleration:14)*Math.abs(dir))
      else p.speed=toward(p.speed,0,(1.55+Math.abs(p.speed)*.052)*dt)
      const v=Math.abs(p.speed)
      const yawRate=(1.65/(1+v*.026)+(i.brake?.88:0))*clamp(v/4)
      p.heading+=p.steer*dt*((1-air)*yawRate*(p.speed<0?-1:1)+air*(1.16+.36*Math.max(0,Math.sign(p.steer)*(p.flapRight-p.flapLeft))))
      p.course+=angle(p.heading-p.course)*(1-Math.exp(-dt*(air>.5?4.5:i.brake?1.25:terrain==='冰湖'?6.5:10)))
    }
    const beforeRamp=rampAt(p.x,p.z)
    const ds=p.speed*dt
    p.x+=Math.sin(p.course)*ds;p.z-=Math.cos(p.course)*ds;p.odometer+=Math.abs(ds)
    if(p.onPad&&Math.hypot(p.x,p.z)>tower.r){
      p.onPad=false;p.jump=0
    }
    let pitch=0,cushion=0
    p.blocked=false
    if(!p.targetHeight&&!p.landing&&!p.onPad){
      const track=rampAt(p.x,p.z)
      if(p.jump===null&&beforeRamp&&!track&&old>0){
        const {ramp,slope}=beforeRamp
        const along=(p.x-ramp.x)*ramp.s-(p.z-ramp.z)*ramp.c
        const v=p.speed*Math.cos(p.course-ramp.yaw)
        p.jump=along>=ramp.length?clamp(v*slope,0,ramp.towardTower?54:38):0
        if(p.jump>0)p.height=ramp.h
      }
      if(p.jump!==null){
        const deck=overDeck&&Math.hypot(p.x,p.z)<tower.r
        const landingY=deck?tower.h:track?.y||0
        const clearance=Math.max(0,p.height-landingY)
        p.jump-=19.6*dt
        if(p.jump<0){
          // Reserve just enough height for a gentle touchdown at any fall speed.
          const limit=Math.min(Math.sqrt(.64+88*clearance),.8+4.5*clearance)
          cushion=smooth((24-clearance)/17)*clamp(-p.jump/5)
          p.jump=Math.max(p.jump,-limit)
        }
        p.height+=p.jump*dt
        pitch=clamp(Math.atan2(p.jump,Math.max(16,Math.abs(p.speed))),-.32,.43)*(1-cushion)
        if(p.height<=landingY&&p.jump<0){
          p.height=landingY;p.onPad=deck;p.jump=null
        }
      }else if(track){
        if(track.y>old+1.2){
          p.x-=Math.sin(p.course)*ds;p.z+=Math.cos(p.course)*ds
          p.blocked=!!boosting;p.speed=p.blocked?0:-p.speed*.12
          if(p.cruise&&!recovering)recover()
        }else{
          p.height=track.y
          pitch=Math.atan(track.slope*Math.cos(p.heading-track.ramp.yaw))
        }
      }else p.height=0
    }
    const hover=p.targetHeight>0?p.flight*(1-smooth(Math.abs(p.speed)/14))*(1-smooth(Math.abs(p.climb)/12)):0
    p.liftJet=damp(p.liftJet,Math.max(cushion,.67*hover),16,dt)
    p.pitch=damp(p.pitch,pitch,14,dt)
    let collision=false,pressed=false
    for(const o of obstacles){
      if(Math.abs(p.x-o.x)>o.r+1.52||p.height>o.h||p.height+1.8<(o.bottom||0))continue
      // The overhanging lip is behind a car driving off the deck.
      if(o.deck&&p.jump!==null&&Math.hypot(p.x,p.z)>=tower.r)continue
      const x=p.x-o.x,z=p.z-o.z,r=o.r+1.52
      if(x*x+z*z>=r*r)continue
      const d=Math.hypot(x,z)
      if(old>o.h&&p.landing&&!emergency&&!p.storm.resume){
        p.height=old
        if(p.cruise)recover()
        else{p.targetHeight=old+4;p.mode=4;p.parking=false;p.landing=false;emit('blocked')}
        continue
      }
      if(d&&-(x*Math.sin(p.heading)-z*Math.cos(p.heading))>d*.45)pressed=true
      if(d)protect(p,-x,-z)
      else protect(p,Math.sin(p.course)*(p.speed<0?-1:1),-Math.cos(p.course)*(p.speed<0?-1:1))
      p.x=o.x+(d?x/d:1)*(r+.00001);p.z=o.z+(d?z/d:0)*(r+.00001)
      collision=true
    }
    const radial=Math.hypot(p.x,p.z)
    if(radial>radius){protect(p,p.x,p.z);p.x*=radius/radial;p.z*=radius/radial;collision=true}
    updateGuards(p,dt)
    if(collision){
      if(Math.abs(p.speed)>4&&cool<=0){cool=.7;p.hit=.68;emit('hit',Object.keys(p.guards).filter(k=>p.guards[k].hold>1.5))}
      const pinned=pressed&&!p.height&&!p.targetHeight
      p.blocked=pinned&&!!boosting
      p.speed=p.blocked||(pinned&&p.speed>=0&&p.speed<4)?0:-p.speed*.12
      if(p.cruise&&!recovering)recover()
    }
    const burnout=(p.blocked||i.brake&&gas>0)&&(!p.height||p.onPad)&&!p.targetHeight&&p.speed===0
    p.burn=toward(p.burn,burnout?1:0,dt*(burnout?2.5:5))
    p.bank=damp(p.bank,-p.steer*air*.39,4,dt)
    if(p.parking&&readyForStealth(p)){
      p.brake=false
      mode(5)
    }
    sample(dt)
  }
  choose(0)
  return {p,mode,step,choose,reset,next,toggleScan,cancelCharge,releaseHandbrake,setStorm:storm.configure}
}
