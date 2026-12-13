import {spawnZ} from './geography.js'
import * as T from 'three'
import {dist,angle,bearing,clamp} from './sim.js'

export const course=[
 [0,-95],[-10,-189],[50,-285],[150,-360],[299,-375],[410,-303],[478,-180],
 [505,-6,20],[454,199,36],[314,390,56],[88,479,50],[-120,451,31],
 [-246,305,53],[-218,115,65],[-100,8,35],[80,-59,18]
].map(([x,z,h=0],i)=>({x,z,h,r:h?24:15,i}))
export const formatTime=t=>{
  const pad=n=>String(n).padStart(2,'0')
  return pad(Math.floor(t/60))+'′ '+pad(Math.floor(t)%60)+'″ '+pad(Math.floor(t*100)%100)
}
export function raceLogic(sim,emit){
  const p=sim.p
  const race={index:0,elapsed:0,active:false,clock:0,passed:0}
  const start={x:0,z:spawnZ,h:0}
  function reset(){
    if(p.storm.lock)return
    p.charge=p.burst=0
    const pos=course[race.index-1]||start
    const yaw=bearing(pos,course[race.index])
    const air=race.index>=7
    Object.assign(p,{x:pos.x,z:pos.z,height:pos.h,targetHeight:pos.h,heading:yaw,course:yaw,flight:air?1:0,flare:0,podSpan:air?1:0,podTilt:0,stow:null,onPad:false,docking:false,jump:null,pitch:0,liftJet:0,reverseJet:0,flapLeft:0,flapRight:0,brakeFlap:0,blocked:false,wingCycle:0,guards:{},armor:0,burn:0,heat:0,
       steer:0,speed:0,brake:false,scanner:false,scan:0,boost:0,bank:0,energy:1,climb:0,lock:0,hit:0,landing:false})
    sim.mode(air?4:2)
    emit('reset')
  }
  function begin(){
    Object.assign(race,{active:true,index:0,elapsed:0,clock:-3,passed:0})
    reset()
  }
  function step(dt,controls){
    if(!race.active)return
    const before=race.clock
    race.clock+=dt
    if(before<0){
      if(Math.floor(before)!==Math.floor(race.clock))emit(race.clock>=0?'go':'count')
      return
    }
    const gate=course[race.index]
    const xo=p.x,zo=p.z,yo=p.height
    sim.step(dt,controls)
    race.elapsed+=dt
    // Swept distance to the aperture along its normal. Crossing works in either
    // direction, so a missed gate can also be recovered by turning back.
    const a=facing(gate)
    const normal=(x,z)=>(x-gate.x)*Math.sin(a)-(z-gate.z)*Math.cos(a)
    const from=normal(xo,zo),to=normal(p.x,p.z)
    const u=clamp(from/(from-to||1))
    const through=Math.hypot(xo+(p.x-xo)*u-gate.x,zo+(p.z-zo)*u-gate.z,yo+(p.height-yo)*u-gate.h)
    if(through<=gate.r&&(from*to<=0||Math.abs(to)<1.65)){
      race.passed=race.elapsed
      race.index++
      if(race.index===course.length){race.active=false;emit('finish',race.elapsed)}
      else if(race.index===7){sim.mode(4);emit('lift')}
      else emit('gate')
    }
  }
  return Object.assign(race,{begin,reset,step,target:()=>course[race.index]})
}
function facing(gate){
  const prev=course[gate.i-1]||{x:0,z:0},next=course[gate.i+1]||gate
  return bearing(prev,next)
}

// Coloured emissive rings with a feathered halo, short radial ticks and two
// moving highlights. Local Y=0 lies on the lake for the low gates.
export function createGates(scene,race){
  const root=new T.Group()
  scene.add(root)
  const mesh=new T.PlaneGeometry(2.55,2.55)
  const gates=course.map(gate=>{
    const arc=new T.Mesh(mesh,new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
      uniforms:{t:{value:0},power:{value:0},finish:{value:+(gate.i===course.length-1)}},
      vertexShader:`
        varying vec2 v;
        void main(){
          v=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 v;
        uniform float t,power,finish;
        void main(){
          float d=length(v);
          float r=abs(d-1.);
          float a=atan(v.y,v.x);
          float w=max(fwidth(d),.004);
          float core=1.-smoothstep(.014,.014+w,r);
          float ray=smoothstep(.85,.98,cos(2.*a+t*3.));
          float ticks=step(.68,cos(48.*a))*smoothstep(1.055,1.07,d)*(1.-smoothstep(1.08,1.105,d));
          float rim=1.-smoothstep(.004,.004+w,abs(d-.94));
          float glow=exp(-r*19.)*(.46+.4*ray);
          vec3 col=mix(vec3(.13,.99,.87),vec3(1.,.65,.14),finish);
          col=mix(col,vec3(1.),core*.6+ray*.33);
          gl_FragColor=vec4(col,min(1.,core+ticks*.81+rim*.74+glow)*power);
        }`
    }))
    arc.position.set(gate.x,gate.h?gate.h+1:0,gate.z)
    arc.rotation.y=-facing(gate)
    arc.scale.setScalar(gate.r)
    root.add(arc);return arc
  })
  return {update(t){
    root.visible=race.active
    if(!race.active)return
    gates.forEach((g,i)=>{
      const n=i-race.index
      g.visible=n>=0&&n<=2
      if(g.visible){
        g.material.uniforms.t.value=t
        g.material.uniforms.power.value=[1,.47,.25][n]
      }
    })
  }}
}
export function racePrompt(race,p){
  if(race.clock<0)return '准备出发　'+Math.ceil(-race.clock)
  if(race.clock<.8)return '出发！'
  const g=race.target()
  const turn=angle(bearing(p,g)-p.heading)
  const h=g.h-p.height
  const missed=Math.abs(turn)>1.2&&dist(g,p)<48
  const dir=Math.abs(turn)>.35?(turn>0?'向右转 ↷':'↶ 向左转'):''
  if(missed)return '错过光环　·　调头或按 R 回到上一门'
  if(race.index===7&&race.elapsed-race.passed<1.8)return '机翼展开　·　E 上升　Q 下降'
  const vertical=g.h&&Math.abs(h)>9?(h>0?'↑ 升高 ':'↓ 降低 ')+Math.round(Math.abs(h))+' m':''
  return [dir,vertical].filter(Boolean).join('　·　')||(race.elapsed-race.passed<.62?'通过！':'')
}
