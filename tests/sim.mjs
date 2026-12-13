// node tests/sim.mjs        Full deterministic physics and expedition tests.
// node tests/sim.mjs --no-bergs   Isolate landmark navigation.
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {createLandmarks} from '../src/landmarks.js'
import {raceLogic,course} from '../src/race.js'
import {createSites,createSimulation,dist,radius,scanRange,angle,bearing,clamp} from '../src/sim.js'

const scene=new THREE.Scene()
const sites=createSites()
const landmarks=createLandmarks(scene,sites,()=>0)
const obstacles=[...landmarks.obstacles]
if(!process.argv.includes('--no-bergs')){
  const {createBergs}=await import('../src/bergs.js')
  const bergs=createBergs(scene,sites,null,null)
  assert(bergs.obstacles.length>0)
  assert(bergs.obstacles.some(o=>o.cluster),'Expect shared ridge bounds')
  obstacles.push(...bergs.obstacles)
}
console.log('World:',sites.length,'sites,',obstacles.length,'colliders')

function fresh(){
  const events=[]
  const sim=createSimulation(createSites(),obstacles,(type,data)=>events.push({type,data}))
  function advance(seconds,input,hz=60){
    for(let i=0;i<Math.round(hz*seconds);i++)sim.step(1/hz,input)
  }
  return {...sim,events:type=>events.filter(e=>e.type===type).map(e=>e.data),advance}
}

for(const mode of [2,5]){
  const sim=fresh()
  sim.mode(2)
  for(const speed of [-.001,.001,-5,22]){
    sim.p.speed=speed
    sim.mode(5)
    assert.equal(sim.p.mode,2)
  }
  sim.p.speed=0
  sim.mode(mode)
  if(mode===2)sim.toggleScan()
  assert.equal(sim.p.mode,mode)
  if(mode===5){
    sim.advance(64/60)
    assert.equal(sim.events('scan').length,0)
    assert.equal(sim.p.scan,0)
  }
  const period=mode===5?4.2:3.1
  sim.advance(period-.05)
  assert.equal(sim.events('scan').length,1)
  sim.advance(.1)
  assert.equal(sim.events('scan').length,2)
}

for(const speed of [-15,25]){
  const sim=fresh()
  sim.p.speed=speed
  sim.mode(5)
  assert(sim.p.parking)
  sim.advance(.1)
  assert.equal(sim.p.armor,0)
  sim.advance(3)
  assert.equal(sim.p.speed,0)
  assert.equal(sim.p.mode,5)
  assert.equal(sim.p.armor,1)
  sim.advance(.1,{turn:1,brake:true,boost:true})
  assert.equal(sim.p.mode,5)
  assert.equal(sim.p.speed,0)
  sim.advance(.1,{manual:true,turn:1})
  assert.equal(sim.p.mode,2)
}
for(const n of [2,4]){
  const sim=createSimulation(createSites(),[])
  sim.mode(n)
  for(let i=0;i<460;i++)sim.step(1/60,{boost:true})
  assert(sim.p.heat>.99&&sim.p.energy<.12)
}

// Check body-relative protection, including a rotated car and a diagonal hit.
for(const [heading,x,z,keys] of [
  [0,0,-2,['front']],[0,0,2,['rear']],[0,-2,0,['left']],[0,2,0,['right']],
  [Math.PI/2,2,0,['front']],[Math.PI/2,0,2,['right']],[0,-1.4,-1.4,['front','left']]
]){
  const sim=createSimulation(createSites(),[{x,z,r:.6,h:4}])
  sim.mode(2)
  Object.assign(sim.p,{z:0,heading,course:heading,speed:6})
  sim.step(1/90)
  assert.deepEqual(Object.keys(sim.p.guards).sort(),keys)
  for(let j=0;j<14;j++)sim.step(1/90)
  assert(keys.every(k=>sim.p.guards[k].open===1))
  assert.equal(sim.p.armor,0)
  for(let j=0;j<230;j++)sim.step(1/90)
  assert.deepEqual(sim.p.guards,{})
}

for(const hz of [30,60,90,120]){
  for(const [n,boost,seconds,kmh] of [[2,false,3.5,150],[2,true,1,300],[4,false,4.5,360],[4,true,1.3,500]]){
    const sim=createSimulation(createSites(),[])
    sim.mode(n)
    const input={gas:1,boost}
    for(let i=1;i<Math.round(hz*seconds);i++)sim.step(1/hz,input)
    assert(sim.p.speed*3.6<kmh)
    sim.step(1/hz,input)
    assert(Math.abs(sim.p.speed*3.6-kmh)<1e-6)
    sim.step(1/hz,input)
    assert(Math.abs(sim.p.speed*3.6-kmh)<1e-6)
  }
}
console.log('Ground 150/300, flight 360/500 passed across 30–120 Hz')

import {jumps,tower} from '../src/geography.js'
for(const ramp of jumps){
  const {p,mode,step}=fresh()
  mode(2)
  Object.assign(p,{x:ramp.x-ramp.s*18,z:ramp.z+ramp.c*18,heading:ramp.yaw,course:ramp.yaw})
  let peak=0,air=false
  for(let i=0;i<600;i++){
    step(1/90,{gas:1})
    peak=Math.max(peak,p.height)
    if(p.jump!==null)air=true
    if(air&&!p.height)break
  }
  assert(air&&peak>ramp.h&&!p.height,'failed jump at '+ramp.x+','+ramp.z)
}
console.log('All seven ramps launched and landed')

for(const j of jumps.filter(j=>j.towardTower)){
  for(const hold of [false,true]){
    const {p,step,mode,events}=fresh()
    mode(2)
    Object.assign(p,{x:j.x-j.s*75,z:j.z+j.c*75,heading:j.yaw,course:j.yaw})
    let launched=false,cleared=false,assisted=false
    for(let i=0;i<1100;i++){
      const vy=p.jump
      step(1/90,{boost:hold||!launched})
      launched||=p.jump!==null
      cleared||=Math.hypot(p.x,p.z)<2&&p.height>tower.h
      assisted||=p.liftJet>.7
      if(launched&&p.jump===null){
        assert(Math.abs(vy)<1)
        break
      }
    }
    assert(cleared&&assisted&&p.height===0)
    assert.equal(events('hit').length,0)
  }
}
for(const speed of [1,5,10,25,40]){
  const {p,step,mode,events}=fresh()
  mode(2)
  Object.assign(p,{x:0,z:-tower.r+.01,height:tower.h,onPad:true,speed})
  let assisted=false
  for(let i=0;i<500;i++){
    const vy=p.jump
    step(1/90)
    assisted||=p.liftJet>.8
    if(p.height===0){assert(Math.abs(vy)<1);break}
  }
  assert(assisted&&p.height===0&&!p.onPad)
  assert.equal(events('hit').length,0)
}
for(const flight of [false,true]){
  const {p,step,mode}=createSimulation(createSites(),[])
  mode(flight?4:2)
  for(let i=0;i<180;i++)step(1/90,{boost:true})
  const vmax=p.speed
  step(1/90,{gas:1})
  assert(p.speed<vmax&&p.speed>vmax-.2)
  const rolling=p.speed
  for(let i=0;i<45;i++)step(1/90,{brake:true,turn:1})
  assert(Math.abs(p.speed-rolling+(flight?28:10))<.001)
  if(flight)assert(p.reverseJet>.9)
  else assert(p.wingCycle===1&&Math.abs(p.heading-p.course)>.2)
}
console.log('Tower clearances, soft touchdowns, overrun, drift and reverse thrust passed')

// Complete a tour twice, including a second visit to every decoded site.
// The normal route must never use the emergency takeoff.
for (const hz of [30,60]) {
  const {p,step,events}=fresh()
  const stops=[]
  for (let i=0;i<450*hz && stops.length<2*sites.length;i++){
    const current=p.focus
    step(1/hz)
    assert(p.cruise&&p.mode===1&&p.height===0)
    assert(Number.isFinite(p.x+p.z+p.speed+p.heading+p.height))
    if(p.focus!==current) {
      assert(current.found&&dist(current,p)<63&&Math.abs(p.speed)<4)
      stops.push(current.id)
    }
  }
  const ids=sites.map(s=>s.id)
  assert.deepEqual(stops,[...ids,...ids])
  assert.deepEqual(events('found').map(s=>s.id),ids)
  assert.equal(events('complete').length,1)
  assert.equal(events('hit').length,0)
  assert(events('scan').length>=stops.length)
  console.log(hz+' Hz cruise:',stops.length,'stops,',p.time.toFixed(1),'seconds,',Math.round(p.odometer),'m')
}

// All driving inputs take control from cruise. Steering, braking, reverse
// and home recovery are tested on the open strip in front of the car.
for(const input of [{turn:1},{gas:1},{gas:-1},{boost:true},{brake:true}]){
  const {p,step}=fresh()
  step(1/60,input)
  assert(!p.cruise&&p.mode===2)
}
{
  const {p,step,advance,reset}=fresh()
  step(0)
  assert.equal(p.climb,0)
  advance(1,{gas:1,turn:0.5})
  assert(p.speed>10&&p.x>0&&p.z<0&&p.heading>0)
  advance(1,{brake:true})
  assert.equal(p.speed,0)
  advance(0.5,{gas:-1})
  assert(p.speed<0)
  reset(true)
  assert(p.cruise&&p.x===0&&p.z===-48&&p.speed===0)
}
for(const mode of [2,4]){
  const events=[]
  const sim=createSimulation(createSites(),[],e=>events.push(e))
  sim.mode(mode)
  const hz=120
  let used=0,refill=0
  while(sim.p.energy>0&&used<12*hz){sim.step(1/hz,{boost:true});used++}
  assert.equal(used,Math.ceil(hz/.1175))
  assert(sim.p.speed>70)
  assert.equal(events.filter(e=>e==='boost').length,1)
  while(sim.p.energy<1&&refill<10*hz){sim.step(1/hz,{brake:true});refill++}
  assert.equal(refill,Math.ceil(hz/.21))
  assert(sim.p.boost<.001)
  console.log('Mode',mode,'boost',used/hz,'refill',refill/hz)
}

// The tour emits pulses immediately, including on non-research routes.
{
  const {mode,p,advance,choose,toggleScan,events}=fresh()
  advance(.5)
  assert(p.cruiseScan&&p.scanner&&p.scan>.9&&dist(p,p.focus)>scanRange)
  assert.equal(events('scan').length,1)
  assert.equal(p.lock,0)
  mode(2)
  advance(1)
  assert(!p.scanner&&!p.cruiseScan&&p.scan<.01)
  choose(6)
  mode(1)
  advance(3.4)
  assert(p.focus.stop&&p.cruiseScan&&p.scan>.99)
  assert.equal(events('scan').length,3)
  toggleScan()
  advance(1)
  assert(p.cruise&&!p.scanner&&!p.cruiseScan&&p.scan<.01)
  mode(1)
  advance(.5)
  assert(p.scanner&&p.cruiseScan&&p.scan>.9)
  mode(4)
  assert(!p.scanner&&!p.cruiseScan)
}
{
  const {p,advance,toggleScan}=fresh()
  const first=p.focus
  toggleScan()
  advance(23)
  assert(p.focus!==first&&p.cruise&&!first.found)
}

// Scanning is a tool. It must not take over steering or cancel a landing.
{
  const {mode,p,advance,toggleScan}=fresh()
  toggleScan()
  assert(!p.scanner)
  toggleScan()
  advance(.4)
  assert(p.cruise&&p.scanner&&p.scan>.8)
  mode(2)
  advance(.5,{gas:1})
  assert(p.mode===2&&p.scanner&&p.speed>0)
  mode(4)
  advance(2,{rise:1})
  assert(p.mode===4&&p.height>18&&p.scanner)
  mode(2)
  toggleScan()
  assert(p.landing&&!p.scanner)
  toggleScan()
  mode(5)
  toggleScan()
  assert(p.parking&&!p.scanner&&!p.scan)
  advance(10)
  toggleScan()
  assert(p.mode===5&&!p.scanner&&p.scan>.99)
  mode(2)
  assert(!p.scanner&&!p.scan)
}

// A scan requires uninterrupted time and three-dimensional proximity.
// Airborne scans keep their altitude. Switching to drive lands the vehicle.
{
  const {p,advance,mode,events,toggleScan}=fresh()
  mode(4)
  advance(3)
  assert(p.height>17.5&&p.flight>0.99)
  advance(6,{rise:1})
  assert.equal(p.targetHeight,142)
  p.z=p.focus.z+54
  toggleScan()
  assert.equal(p.mode,4)
  advance(2)
  assert(p.scan>0.99&&p.lock===0&&p.height>scanRange)
  advance(5,{rise:-1})
  assert(p.focus.id===1&&events('found').length===1)
  const target=p.targetHeight
  advance(1)
  assert.equal(p.targetHeight,target)
  mode(2)
  advance(5)
  assert(p.scanner&&p.mode===2)
  assert(p.height===0&&p.flight===0&&!p.landing)
  assert.equal(events('land').length,1)
}
{
  const {p,advance,mode,events,toggleScan}=fresh()
  p.z=p.focus.z+64
  mode(2)
  toggleScan()
  advance(0.9)
  assert(p.lock>0.5&&p.lock<1)
  toggleScan()
  advance(0.2)
  assert.equal(p.lock,0)
  toggleScan()
  advance(0.9)
  assert.equal(events('found').length,0)
  advance(0.7)
  assert.equal(events('found').length,1)
  assert.equal(p.focus.id,1)
}

// A manual landing over the radio mast aborts. Cruise should then clear
// the same structure, land safely and reach the next station by itself.
{
  const {p,mode,choose,advance,events}=fresh()
  const mast=landmarks.obstacles.find(o=>o.h>45)
  mode(4)
  Object.assign(p,{x:mast.x,z:mast.z,height:mast.h+8,targetHeight:mast.h+8})
  mode(2)
  advance(2)
  assert(p.mode===4&&p.height>mast.h)
  assert.equal(events('blocked').length,1)
  choose(1)
  mode(1)
  advance(12)
  assert(p.cruise&&p.height===0&&dist(p,mast)>100)
  advance(28)
  assert(events('found').some(s=>s.id===1))
}
{
  const {p,mode,advance,reset,events}=fresh()
  mode(2)
  p.z=-radius+0.1
  p.speed=30
  advance(0.3)
  assert(Math.hypot(p.x,p.z)<=radius)
  assert.equal(events('hit').length,1)
  reset()
  assert(p.height===0&&p.speed===0&&Math.hypot(p.x,p.z)<radius)
  assert(!obstacles.some(o=>dist(p,o)<o.r+7))
}

// Stress cruise engagement right at the physical collision radius. These
// starting positions include gaps within the same ridge and between huts.
{
  const {p,mode,choose,advance}=fresh()
  let count=0
  for(let k=0;k<obstacles.length;k+=2){
    const o=obstacles[k]
    if(o.bottom||Math.hypot(o.x,o.z)>1100)continue
    for(let j=0;j<5;j++){
      const a=k*1.16+j*1.28
      const x=o.x+(o.r+1.55)*Math.cos(a), z=o.z+(o.r+1.55)*Math.sin(a)
      if(obstacles.some(c=>!c.bottom&&Math.hypot(x-c.x,z-c.z)<c.r+1.53))continue
      mode(2)
      Object.assign(p,{x,z,speed:0,height:0,targetHeight:0,flight:0,heading:Math.atan2(o.x-x,z-o.z)})
      choose(sites.reduce((best,site)=>dist(site,p)>dist(best,p)?site:best,sites[0]).id)
      mode(1)
      advance(9,{},30)
      assert(p.cruise&&Math.hypot(x-p.x,z-p.z)>20,'Cruise stuck near obstacle '+k+' at sample '+j)
      count++
    }
  }
  assert(count>10)
  console.log('Cruise recovery:',count,'close starts cleared')
}
// Run both stages using only the controls available to a player.
for(const fps of [30,90]){
  const sim=fresh(),p=sim.p
  let finish=0
  const race=raceLogic(sim,(event,value)=>{if(event==='finish')finish=value})
  race.begin()
  for(let step=0;step<fps*135&&race.active;step++){
    const target=race.target()
    const delta=angle(bearing(p,target)-p.heading)
    const turn=Math.abs(delta)<.018?0:Math.sign(delta)
    const rise=Math.abs(target.h-p.targetHeight)>1?Math.sign(target.h-p.targetHeight):0
    race.step(1/fps,{gas:p.speed<34?1:0,turn,rise})
  }
  assert(!race.active,'Failed to reach gate '+(race.index+1))
  assert(finish>40&&finish<135)
  assert.equal(sim.events('hit').length,0)
  assert.equal(race.index,course.length)
  console.log(fps+' Hz trial passed all '+race.index+' gates in '+finish.toFixed(1)+' s')
}
console.log('Simulation tests passed')
