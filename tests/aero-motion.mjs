// Validate moving parts from the game model, without a browser or a GPU.
import assert from 'node:assert/strict'
import {createSimulation,createSites} from '../src/sim.js'
import {createVehicle} from '../src/vehicle.js'

const vehicle=createVehicle()
const parts=name=>vehicle.root.getObjectsByProperty('name',name)
const panels=parts('Folding panel')
const fins=parts('Winglet')
assert.equal(panels.length,2)
assert.equal(fins.length,2)
function inspectWing(p){
  vehicle.update(0,p)
  for(const panel of panels){
    const fin=panel.getObjectByName('Winglet')
    if(Math.abs(fin.rotation.z)>1e-7){
      assert(panel.visible&&panel.rotation.y===0&&panel.position.y===0,'fin moved before leveling')
      assert(vehicle.root.getObjectByName('Active spoiler').scale.y===1,'blade docked with fin out')
    }
  }
  assert(Math.abs(fins[0].rotation.z+fins[1].rotation.z)<1e-7)
  return Math.abs(fins[0].rotation.z)
}
// Compare visible flame geometry, separately from braking and lift forces.
{
  const air={height:20,targetHeight:20,flight:1,podSpan:1,reverseJet:1,brakeFlap:1,liftJet:.67}
  vehicle.update(0,air)
  vehicle.root.updateMatrixWorld(true)
  const [left,right]=parts('Reverse nozzle').map(o=>o.getWorldDirection(o.position.clone()))
  const angle=12*Math.PI/180
  assert(Math.abs(left.z+Math.cos(angle))<1e-6&&Math.abs(right.z-left.z)<1e-6)
  assert(Math.abs(left.x+right.x)<1e-6&&right.x>0)
  const vents=parts('Underbody nozzle')
  const hover=vents.map(o=>o.children.at(-1).scale.clone())
  vehicle.update(0,{...air,targetHeight:0,reverseJet:0})
  for(const [index,nozzle] of vents.entries()){
    const landing=nozzle.children.at(-1).scale
    assert(Math.abs(hover[index].z/landing.z-2.04/3.45)<1e-6)
    assert(hover[index].x<landing.x*.75)
  }
}
for(const hz of [30,60,90,120]){
  const {p,step,mode}=createSimulation(createSites(),[])
  const dt=1/hz
  mode(2)
  let last=0,locked=0
  for(let i=0;i<2*hz;i++){
    step(dt,{boost:true})
    const fin=inspectWing(p)
    if(fin===0&&panels[0].position.y===0&&panels[0].rotation.y===0)locked++
    assert(fin>=last)
    last=fin
  }
  assert(locked>=1&&last>4.5)
  p.speed=125/3.6
  for(let i=0;i<2*hz;i++){
    step(dt,{brake:true})
    const fin=inspectWing(p)
    assert(fin<=last)
    last=fin
  }
  assert(!last&&p.wingCycle===0)
  // Interrupt a flip, change direction twice, then dock the whole blade.
  for(const end of [.84,.73,.93]){
    const opening=p.wingCycle<end
    for(let i=0;i<2*hz&&(opening?p.wingCycle<end:p.wingCycle>end);i++){
      if(!opening)p.speed=0
      step(dt,{boost:opening})
      const fin=inspectWing(p)
      // Smoothstep peaks at 1.5 times the mean speed over the shorter return stroke.
      assert(Math.abs(last-fin)<=1.5*4.61/(.34*1.22)*dt)
      last=fin
    }
  }
  mode(4)
  for(let i=0;i<2*hz;i++){
    step(dt)
    inspectWing(p)
  }
  assert(!vehicle.root.getObjectByName('Active spoiler').visible)
  for(const kmh of [0,10,24.9,25]){
    for(const brake of [false,true]){
      p.speed=kmh/3.6
      step(dt,{brake})
      assert(!p.flapLeft&&!p.flapRight&&!p.brakeFlap)
    }
  }
  for(const turn of [-1,1]){
    p.speed=0
    for(let i=0;i<hz/3;i++)step(dt,{turn,brake:true})
    assert(p.flapLeft===(turn<0?.75:0)&&p.flapRight===(turn>0?.75:0)&&p.brakeFlap===0)
    vehicle.update(0,p)
    assert(parts('Steering flap')[turn<0?0:1].rotation.x<-1)
    assert(parts('Reverse deflector').every(o=>o.rotation.x===0))
  }
  for(let i=0;i<hz;i++)step(dt,{brake:true})
  assert(!p.flapLeft&&!p.flapRight&&!p.brakeFlap)
  p.speed=100
  for(let i=0;i<hz/3;i++)step(dt,{gas:1})
  assert(!p.flapLeft&&!p.flapRight)
  for(let i=0;i<hz*2;i++){
    step(dt,{brake:true})
    if(i===Math.floor(hz/3))assert(p.flapLeft===1&&p.flapRight===1&&p.brakeFlap===1)
    if(p.speed*3.6<=25)assert(!p.flapLeft&&!p.flapRight&&!p.brakeFlap)
  }
  assert(p.speed===0)
  console.log(hz,'Hz: wing interlock, interrupted motion, flight docking, hover steering and brake threshold passed')
}
