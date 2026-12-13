import * as THREE from 'three'
import { clamp, randomStream } from './sim.js'

const sin = Math.sin, cos = Math.cos
const tireX = .885, axleZ = 1.5
const rand = randomStream(7023)

// A small tileable noise field keeps the powder and slushy track edges soft
// without evaluating hashes in the fragment shader for every overlapping puff.
function makeNoise() {
  const n = 64, values = new Uint8Array(n*n)
  for (let i=0;i<values.length;i++) values[i] = rand()*256
  const texture = new THREE.DataTexture(values,n,n,THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function field(geometry,name,n,size) {
  const attr = new THREE.BufferAttribute(new Float32Array(n*size),size)
  attr.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute(name,attr)
  return attr
}

function material(uniforms,vertexShader,fragmentShader,options) {
  return new THREE.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true,...options
  })
}

// Indexed pairs of independent quads, so an airborne gap or teleport can
// never draw a line across the ice. Recycle the oldest segments in place.
function makeTracks(uniforms) {
  const capacity = 768, n = capacity*8
  const geometry = new THREE.BufferGeometry()
  const xyz = field(geometry,'position',n,3)
  const mark = field(geometry,'mark',n,4)
  const indices = []
  for (let k=0;k<n;k+=4) indices.push(k,k+1,k+2,k+2,k+1,k+3)
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry,material(uniforms,`
    attribute vec4 mark;
    varying vec3 m;
    uniform float now, travel;
    void main(){
      float distFade=1.-smoothstep(370.,480.,travel-mark.y);
      float ageFade=1.-smoothstep(65.,96.,now-mark.w);
      m=vec3(mark.xy,mark.z*distFade*ageFade);
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,`
    uniform sampler2D grain;
    varying vec3 m;
    void main(){
      float n=texture2D(grain,vec2(m.x*.085,m.y*.342)).r;
      float h=texture2D(grain,vec2(m.x*.026,m.y*.063)).r;
      float x=abs(m.x)+(h-.5)*.144+(n-.5)*.097;
      float furrow=1.-smoothstep(.41,.54,x);
      float edge=smoothstep(.39,.61,x)*(1.-smoothstep(.61,.95,x));
      float tooth=abs(fract(m.y*11.85+x*.57+.17*sign(m.x))-.5);
      float aa=min(.35,fwidth(m.y)*5.);
      float block=1.-smoothstep(.17-aa,.248+aa,tooth);
      float dust=(edge*(.38+n*.42)+furrow*block*.24)*(.47+h*.65);
      vec3 hue=mix(vec3(.009,.038,.071),vec3(.48,.72,.87),clamp(dust*1.68,0.,1.));
      gl_FragColor=vec4(hue,m.z*(furrow*.43+edge*(.12+n*.39)));
      #include <colorspace_fragment>
    }`,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  mesh.name='Tire impressions'
  let index=0, count=0, active=false
  const prev=new Float64Array(7)

  function update(p,slip) {
    if(p.height>.074){active=false;return}
    const sn=sin(p.heading), cs=cos(p.heading)
    const x=p.x-axleZ*sn, z=p.z+axleZ*cs
    const travel=uniforms.travel.value
    if(active && travel-prev[4]<.645)return
    const load=.71+slip*.36+(p.brake ? .12 : 0)
    if(active && travel-prev[4]<9){
      const start=index*8
      for (let k=0;k<8;k++) {
        const last=(k&2)===0, side=(k&4)?1:-1
        const u=(k&1)?1:-1, offset=side*(tireX+u*.314)
        const i=start+k
        xyz.setXYZ(i,(last?prev[0]:x)+offset*(last?prev[2]:cs),.013,
                     (last?prev[1]:z)+offset*(last?prev[3]:sn))
        mark.setXYZW(i,u,last?prev[4]:travel,last?prev[5]:load,last?prev[6]:p.time)
      }
      for (const a of [xyz,mark]) {
        a.addUpdateRange(start*a.itemSize,8*a.itemSize)
        a.needsUpdate=true
      }
      index=(index+1)%capacity
      count=Math.min(capacity,count+1)
      geometry.setDrawRange(0,count*12)
    }
    prev[0]=x; prev[1]=z; prev[2]=cs; prev[3]=sn
    prev[4]=travel; prev[5]=load; prev[6]=p.time
    active=true
  }
  function reset(){
    index=count=0;active=false
    geometry.setDrawRange(0,0)
    xyz.clearUpdateRanges()
    mark.clearUpdateRanges()
  }
  return {mesh,update,reset}
}

// Snow mist and faster, ballistic ice crystals share a single draw call.
// Per-particle positions and opacities are integrated on the GPU.
function makePowder(uniforms) {
  const capacity=512
  const geometry=new THREE.BufferGeometry()
  const xyz=field(geometry,'position',capacity,3)
  const velocity=field(geometry,'velocity',capacity,3)
  const particle=field(geometry,'particle',capacity,4)
  const mesh = new THREE.Points(geometry,material(uniforms,`
    attribute vec4 particle;
    attribute vec3 velocity;
    uniform float now;
    uniform vec2 viewport;
    varying vec2 seed;
    varying vec2 floorFade;
    varying float alpha, crystal;
    void main(){
      float t=now-particle.x;
      float u=t/particle.y;
      if(u>=1. || u<0.){
        gl_Position=vec4(0.,0.,-2.,1.);
        gl_PointSize=1.;
        return;
      }
      crystal=step(particle.z,0.);
      seed=position.xz*.57;
      float drag=mix(2.8,.62,crystal);
      vec3 point=position+velocity*(1.-exp(-t*drag))/drag;
      point.y-=4.905*t*t*crystal;
      point.x+=u*u*(.98-crystal);
      float size=abs(particle.z)*mix(.63+u*1.34,1.,crystal);
      floorFade=vec2(point.y,size*viewMatrix[1][1]);
      vec4 mv=viewMatrix*vec4(point,1.);
      float pixels=size*viewport.y*.5*projectionMatrix[1][1]/max(.25,-mv.z);
      gl_PointSize=clamp(pixels,1.,280.);
      alpha=particle.w*(1.-smoothstep(.08,1.,u))*smoothstep(.0,.082,point.y)
            *smoothstep(.21,1.25,-mv.z)*min(pixels,1.);
      gl_Position=projectionMatrix*mv;
    }`,`
    uniform sampler2D grain;
    varying vec2 seed;
    varying vec2 floorFade;
    varying float alpha, crystal;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=dot(p,p);
      if(r>1.)discard;
      float n=texture2D(grain,seed+p*.069).r;
      float frost=texture2D(grain,seed+p*.227).r;
      float w=mix((1.-r)*(1.-r)*(.24+.91*n+.47*frost),1.-r*r,crystal);
      vec3 hue=mix(vec3(.39,.63,.83),vec3(.9,.99,1.),crystal);
      float height=floorFade.x-p.y*floorFade.y*.5;
      gl_FragColor=vec4(hue,w*alpha*smoothstep(-.01,.135,height));
      #include <colorspace_fragment>
    }`))
  mesh.name='Powder and ice spray'
  mesh.onBeforeRender=renderer=>renderer.getDrawingBufferSize(uniforms.viewport.value)
  let index=0, count=0, carry=0, expiry=0
  function update(p,dt,slip) {
    const speed=Math.abs(p.speed)
    const wake=clamp((speed-1)/24)+p.burn*.84
    const ground=clamp(1-p.height/1.2)
    const downwash=ground*clamp(Math.abs(p.climb)*.15)+p.liftJet*clamp(1-p.height/5)
    carry+=dt*(ground*(wake*115+Math.min(110,speed*2.6)+slip*134+wake*p.boost*62)+150*downwash+p.burn*226)
    const total=Math.min(capacity,Math.floor(carry))
    carry-=Math.floor(carry)
    if(!total){
      if(count && p.time>expiry)reset()
      return
    }
    const cs=cos(p.heading), sn=sin(p.heading)
    const drag=sin(p.course-p.heading)*p.speed
    const dir=p.speed<0?-1:1
    const start=index
    for(let k=0;k<total;k++) {
      const side=rand()<.5?-1:1, crystal=rand()<.48
      const age=dt*rand(), ageDist=p.speed*age
      const x=tireX*side+(rand()-.5)*.342
      const z=axleZ+dir*.21
      const sx=side*(.65+rand()*(2.4+slip*3+downwash*7))+drag*.176
      const sz=dir*(.86+rand()*(2.7+wake*3.2))
      xyz.setXYZ(index,p.x+x*cs-z*sn-sin(p.course)*ageDist,.064+rand()*.107,
                       p.z+x*sn+z*cs+cos(p.course)*ageDist)
      velocity.setXYZ(index,sx*cs-sz*sn,(.32+rand()*1.49)*(crystal?2.21:1)*(1+slip*.6),sx*sn+sz*cs)
      const energy=.38+wake*.51+slip*.36+downwash*.44+p.boost*.14+p.burn*.56
      particle.setXYZW(index,p.time-age,.57+rand()*.73,crystal ? -(.009+rand()*.037) : (.68+rand()*1.27)*energy,
                       (crystal ? .82 : .21)*energy)
      index=(index+1)%capacity
    }
    for (const attr of [xyz,velocity,particle]) {
      const first=Math.min(total,capacity-start)
      attr.addUpdateRange(start*attr.itemSize,first*attr.itemSize)
      if(total>first)attr.addUpdateRange(0,(total-first)*attr.itemSize)
      attr.needsUpdate=true
    }
    count=Math.min(capacity,count+total)
    geometry.setDrawRange(0,count)
    expiry=p.time+1.31
  }
  function reset(){
    index=count=carry=expiry=0
    geometry.setDrawRange(0,0)
    for (const attr of [xyz,velocity,particle])attr.clearUpdateRanges()
  }
  return {mesh,update,reset}
}

// Camera-facing streaks keep a short history of the two nozzles, including
// bank and climb. An initial exhaust velocity makes the jets visible at rest.
function makeJets(uniforms,outlets) {
  const samples=64, n=samples*4
  const stride=15,history=new Float32Array(samples*stride)
  const direction=new THREE.Vector3()
  const geometry=new THREE.BufferGeometry(), indices=[]
  const xyz=field(geometry,'position',n,3)
  const tangent=field(geometry,'tangentDir',n,3)
  const plume=field(geometry,'plume',n,4)
  for(let k=0;k<n-4;k+=2) indices.push(k,k+1,k+4,k+4,k+1,k+5)
  geometry.setIndex(indices)
  const mesh=new THREE.Mesh(geometry,material(uniforms,`
    attribute vec3 tangentDir;
    attribute vec4 plume;
    varying vec4 band;
    void main(){
      band=plume;
      vec4 mv=viewMatrix*vec4(position,1.);
      vec3 axis=(viewMatrix*vec4(tangentDir,0.)).xyz;
      vec2 up=normalize(vec2(-axis.y,axis.x)+vec2(.00001,.00001));
      float radius=(.32+.19*plume.z)*(1.-plume.y*.82);
      mv.xy+=plume.x*radius*up;
      band.w*=smoothstep(.73,2.23,-mv.z);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec4 band;
    uniform float heat;
    void main(){
      float x=abs(band.x), age=band.y, boost=band.z;
      float glow=exp(-x*x*4.4);
      float core=exp(-x*x*41.);
      float fade=pow(max(0.,1.-age),2.25)*band.w;
      vec3 hue=mix(vec3(.023,.47,.92),vec3(.225,.76,1.),boost);
      hue=mix(hue,vec3(1.,.31,.014),heat);
      gl_FragColor=vec4(hue+vec3(.37,.2,.09)*core,(glow*.23+core*.66)*fade);
      #include <colorspace_fragment>
    }`,{blending:THREE.AdditiveBlending}))
  mesh.name='Condensation trails'
  let index=0,count=0
  function update(p) {
    uniforms.heat.value=p.heat
    if(p.mode===5){if(count)reset();return}
    const f=p.flight
    if(f<.04 && count===0)return
    if(f>=.04) {
      // Cap history density at ~110 Hz, but always attach the first pair
      // of vertices to the current frame's engine positions.
      if(count<2 || p.time-history[((index+samples-1)%samples)*stride+6]>.018){
        index=(index+1)%samples
        count=Math.min(samples,count+1)
      }
      const i=index*stride
      // Sample the actual moving outlets, including vehicle pitch and bank.
      for(let side=0;side<2;side++) {
        const nozzle=outlets[side]
        nozzle.updateWorldMatrix(true,false)
        direction.setFromMatrixPosition(nozzle.matrixWorld).toArray(history,i+side*3)
        direction.set(0,0,1).transformDirection(nozzle.matrixWorld).toArray(history,i+9+side*3)
      }
      history[i+6]=p.time; history[i+7]=p.boost
      history[i+8]=clamp(f*1.45-.45)*clamp(.64+p.speed*.042)*(1-p.flare)*(1-p.reverseJet)
    }
    let used=0
    for(let k=0;k<count;k++){
      const i=((index-k+samples)%samples)*stride
      const age=Math.max(0,p.time-history[i+6]),boost=history[i+7]
      const u=age/(.287+boost*.23)
      if(u>1)break
      const ds=age*(9.2+boost*7)
      for(let side=0;side<2;side++) {
        const j=k*4+side*2, off=i+side*3
        const x=history[off]+history[off+9]*ds
        const y=history[off+1]+history[off+10]*ds
        const z=history[off+2]+history[off+11]*ds
        xyz.setXYZ(j,x,y,z); xyz.setXYZ(j+1,x,y,z)
        if(k>0) {
          const dx=x-xyz.getX(j-4),dy=y-xyz.getY(j-4),dz=z-xyz.getZ(j-4)
          tangent.setXYZ(j-4,dx,dy,dz); tangent.setXYZ(j-3,dx,dy,dz)
          tangent.setXYZ(j,dx,dy,dz); tangent.setXYZ(j+1,dx,dy,dz)
        }
        plume.setXYZW(j,-1,u,boost,history[i+8])
        plume.setXYZW(j+1,1,u,boost,history[i+8])
      }
      used++
    }
    count=used
    geometry.setDrawRange(0,Math.max(0,count-1)*12)
    xyz.needsUpdate=tangent.needsUpdate=plume.needsUpdate=true
  }
  function reset(){
    index=count=0
    geometry.setDrawRange(0,0)
  }
  return {mesh,update,reset}
}

export function createTrails(scene,outlets) {
  const root=new THREE.Group()
  root.name='Vehicle wakes'
  scene.add(root)
  const uniforms={
    heat:{value:0}, now:{value:0}, travel:{value:0}, grain:{value:makeNoise()}, viewport:{value:new THREE.Vector2()}
  }
  const tracks=makeTracks(uniforms),powder=makePowder(uniforms),jets=makeJets(uniforms,outlets)
  const layers=[tracks,powder,jets]
  for(const {mesh} of layers){
    mesh.frustumCulled=false
    root.add(mesh)
  }
  let previous=false,x=0,z=0
  function reset() {
    for(const layer of layers)layer.reset()
    previous=false
    uniforms.travel.value=0
  }
  function update(dt,p) {
    if(dt<=0 || (previous && p.time===uniforms.now.value))return
    const distance=previous?Math.hypot(p.x-x,p.z-z):0
    if(distance>Math.max(9,dt*120)||p.time<uniforms.now.value)reset()
    if(previous)uniforms.travel.value+=distance
    previous=true
    x=p.x;z=p.z
    uniforms.now.value=p.time
    const slip=clamp(Math.abs(sin(p.course-p.heading)*p.speed)*.078)
    tracks.update(p,slip)
    powder.update(p,Math.min(.1,dt),slip)
    jets.update(p)
  }
  reset()
  return {root,update,reset}
}
