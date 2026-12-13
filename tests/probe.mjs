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


const {p,mode,choose,advance}=fresh()
for(let id=6;id<18;id++){
 mode(2);Object.assign(p,{x:0,z:-48,speed:0,height:0,targetHeight:0,flight:0,heading:0})
 choose(id);mode(1)
 for(let t=0;t<150&&p.cruise;t++)advance(1,{},30)
 assert.equal(p.mode,2)
 assert.equal(p.speed,0)
 assert(dist(p,p.focus)<55)
 console.log('Arrived at',p.focus.name)
}

