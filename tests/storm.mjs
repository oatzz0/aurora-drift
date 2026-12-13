import assert from 'node:assert/strict'
import {createSimulation,createSites,randomStream} from '../src/sim.js'
import {createVehicle} from '../src/vehicle.js'

const chord={manual:true,combo:true,boost:true,gas:1,handbrake:true,brake:true}
const released={...chord,handbrake:false,brake:false}
function setup(mode,hz,seed=55){
  const events=[]
  const sim=createSimulation(createSites(),[],name=>events.push(name),randomStream(seed))
  const {p,step}=sim
  sim.mode(mode)
  const dt=1/hz
  function run(seconds,input={}){
    for(let n=0;n<Math.round(seconds*hz);n++)step(dt,input)
  }
  function until(done,seconds,input={}){
    for(let n=0;n<=seconds*hz;n++){
      if(done())return n*dt
      step(dt,input)
    }
    throw new Error('Timed out '+done+' mode '+p.mode+' height '+p.height)
  }
  return {...sim,events,run,until,dt}
}
for(const hz of [30,60,90,120]){
  for(const mode of [2,4]){
    const sim=setup(mode,hz),{run,p,events}=sim
    run(2.1,released)
    assert(!p.charge&&!p.burst&&p.energy===1,'old chord must not charge')
    run(1.9,chord)
    run(.1,released)
    assert(!p.charge&&!p.burst,'early handbrake release')
    run(2,chord)
    run(.1,{...chord,combo:false})
    run(.1,released)
    assert(!p.charge&&!p.burst,'releasing another key cancels')
    run(2,chord)
    run(.1,{...chord,boost:false})
    assert(!p.charge&&!p.burst)
    run(2,chord)
    assert.equal(p.charge,2)
    run(1,chord)
    assert(!p.burst&&p.energy===1&&p.speed===0,'stay ready until handbrake release')
    const heading=p.heading
    sim.step(sim.dt,released)
    assert.equal(events.filter(e=>e==='super').length,1)
    run(.2-sim.dt,{turn:1,brake:true})
    assert.equal(Math.round(p.speed*3.6),mode===4?400:240)
    run(.1,{turn:1,brake:true})
    assert.equal(Math.round(p.speed*3.6),mode===4?600:360)
    run(4.7,{turn:-1,boost:true})
    assert.equal(p.heading,heading)
    assert.equal(p.burst,0)
    assert.equal(p.energy,0)
    run(1,{boost:true})
    assert(p.energy>.2)
    run(.3)
    run(2,chord)
    assert(!p.burst&&!p.charge,'partial tank')
  }
  console.log(hz+' Hz: handbrake release and cancellation, 0.3 s to 360/600, steering lock, 5 s drain passed')
}
for(const mode of [1,2,4]){
  const sim=setup(mode,90,mode*124)
  const {p,events,until,dt}=sim
  sim.setStorm(true)
  p.storm.wait=.1
  if(mode===4)Object.assign(p,{height:110,targetHeight:110,flight:1,podSpan:1})
  until(()=>p.storm.warning,1)
  assert.equal(p.storm.warning,3)
  if(mode===1)assert(p.storm.resume)
  const lead=until(()=>p.storm.hail,4)
  assert(Math.abs(lead-3)<dt)
  const duration=p.storm.duration
  assert(duration>=5&&duration<=10)
  assert.equal(events.filter(e=>e==='alert').length,3)
  if(mode===1){
    assert.equal(p.mode,5)
    const actual=until(()=>!p.storm.hail,11)
    assert(Math.abs(actual-duration)<dt)
    assert(p.cruise&&!p.storm.lock&&p.mode===1&&p.scanner&&p.cruiseScan)
    assert(events.includes('resumeCruise'))
    console.log('Cruise resumed after',duration.toFixed(2),'seconds of hail')
  }else{
    const penalty=mode===4?20:15
    until(()=>p.storm.lock,4)
    assert.equal(p.storm.lock,penalty)
    assert.equal(p.speed,0)
    if(mode===4)assert(p.landing&&p.mode===2)
    const push={manual:true,gas:1,boost:true,turn:1}
    until(()=>p.mode===5,5,push)
    assert.equal(p.height,0)
    assert.equal(p.podSpan,0)
    assert.equal(p.storm.lock,penalty)
    sim.mode(1);sim.mode(4);sim.reset()
    assert.equal(p.mode,5)
    const elapsed=until(()=>!p.storm.lock,penalty+1,push)
    assert(Math.abs(elapsed-penalty)<dt)
    assert.equal(p.mode,2)
    assert.equal(events.filter(e=>e==='powerLoss').length,1)
    console.log('Power restored after',elapsed.toFixed(2),'seconds of forced defense')
  }
}
{
  const sim=setup(4,90),{p,run}=sim
  sim.setStorm(true)
  Object.assign(p,{height:142,targetHeight:142,flight:1,podSpan:1,speed:160})
  p.storm.wait=0
  run(.5)
  sim.mode(5)
  run(2.5)
  assert.equal(p.mode,5)
  run(5)
  assert.equal(p.storm.lock,0)
  assert.equal(p.armor,1)
  assert(p.storm.hail>0)
  console.log('Full altitude precautionary landing passed')
}
const vehicle=createVehicle()
const parts=name=>vehicle.root.getObjectsByProperty('name',name)
for(const a of [0,.35,1,.35,0]){
  vehicle.update(.016,{armor:a,mode:a?5:2})
  if(a===1){
    assert(!parts('Retracting roof rack')[0].visible)
    assert(parts('Roof armor').every(o=>o.position.y<1.7))
  }
  assert(parts('Folding projector').every(o=>a?o.rotation.x< -1.5:o.rotation.x===0))
  for(const [name,count] of Object.entries({'Hood armor':4,'Windshield armor':6,'Roof armor':2,'Rear glass armor':5})){
    assert.equal(parts(name).length,count)
    if(a===1||!a)assert(parts(name).every(o=>o.visible===!!a))
  }
}
for(const [armor,energy] of [[1,0],[.53,0],[.35,0],[.1,0],[.05,36],[0,72]]){
  vehicle.update(0,{armor,mode:2})
  const lamps=parts('Roof spotlight')
  assert.equal(lamps.length,2)
  assert(lamps.every(l=>l.visible===(energy>0)&&Math.abs(l.intensity-energy)<.001))
}
console.log('Folding lamps, synchronized lighting and upper armor passed')
