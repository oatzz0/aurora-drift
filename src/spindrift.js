import * as T from 'three'
import { randomStream } from './sim.js'

// Each gust has a low horizontal footprint and an upright veil of suspended
// powder. Both share a wind field, so the veil stays anchored to the ice as
// the camera passes from tire height to a bird's eye view.
export function createSpindrift(scene) {
  const random = randomStream(419)
  const samples = Uint8Array.from({length:128*128},()=>random()*256)
  const noise = new T.DataTexture(samples,128,128,T.RedFormat)
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipMapLinearFilter
  noise.generateMipmaps = true
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.needsUpdate = true

  const vertices=[], seeds=[], indices=[]
  for (const [cols,rows,far] of [[7,10,0],[6,10,1]]) {
    for (let j=0;j<rows;j++) for (let i=0;i<cols;i++) {
      const seed=[(i+random())/cols,(j+random())/rows,random(),far]
      for (const vertical of [0,1]) {
        const n=vertices.length/3
        for (const y of [0,1]) for (const x of [-1,1]) {
          vertices.push(x,y,vertical)
          seeds.push(...seed)
        }
        indices.push(n,n+1,n+2,n+1,n+3,n+2)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,4))
  geo.setIndex(indices)
  const uniforms={
    gust:{value:noise}, center:{value:new T.Vector3()},
    t:{value:0}, wind:{value:0}, density:{value:0}
  }
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    vertexShader:`
      attribute vec4 seed;
      uniform float t,wind,density;
      uniform vec3 center;
      varying vec3 local;
      varying vec4 gustInfo;
      varying vec3 eyeOffset;
      void main() {
        float phase=seed.z*6.2831853;
        float farField=seed.w;
        float span=mix(95.,347.,farField);
        float speed=mix(1.35,3.05,seed.z);
        vec2 flow=vec2(wind*speed,wind*.31+sin(phase+t*.44)*.56);
        // Wrap behind the fade zone. The patches remain fixed in world space
        // apart from wind motion while the rover moves around the ice.
        vec2 offset=(fract(seed.xy+(flow-center.xz)/span)-.5)*span;
        float range=length(offset)/span;
        if(range>.489 || range<.035){
          gl_Position=vec4(0.,0.,2.,1.);
          return;
        }
        float size=.75+.35*sin(phase*13.)+.21*seed.x;
        vec2 along=normalize(vec2(1.,.13+.092*cos(phase*9.)));
        vec2 across=vec2(-along.y,along.x);
        float lengthScale=size*mix(10.3,32.8,farField);
        float widthScale=size*mix(1.78,5.5,farField);
        float lift=mix(.82,2.48,farField)*(.88+.25*sin(phase+t*.47));
        float vertical=position.z;
        float h=mix(.054+.042*seed.z,lift*position.y+.007,vertical);
        vec2 loc=offset+along*lengthScale*position.x
          +across*mix((position.y*2.-1.)*widthScale,.52*h,vertical);
        vec3 world=vec3(center.x+loc.x,h,center.z+loc.y);
        float edge=1.-smoothstep(.32,.489,range);
        float rise=smoothstep(.035,.101,range);
        float breathe=.83+.17*cos(t*.43+phase*7.);
        float air=1.-smoothstep(15.,125.,center.y);
        float strength=mix(.53,.97,vertical)*mix(1.,.84,farField);
        gustInfo=vec4(seed.xy,edge*rise*breathe*strength*density*air,vertical);
        local=vec3(position.xy,wind*speed/lengthScale);
        eyeOffset=world-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform sampler2D gust;
      uniform float t;
      varying vec3 local;
      varying vec4 gustInfo;
      varying vec3 eyeOffset;
      void main() {
        float x=local.x,y=local.y,vertical=gustInfo.w;
        vec2 uv=vec2(x-local.z*.6,y);
        vec2 seed=gustInfo.xy;
        float bend=texture2D(gust,seed+uv*vec2(.024,.019)+vec2(0.,t*.0019)).r;
        uv.y+=.396*(bend-.5);
        float wisp=texture2D(gust,seed+uv*vec2(.045,.07)).r;
        float curl=texture2D(gust,seed+uv*vec2(.109,.142)-t*.003).r;
        float fine=texture2D(gust,seed+uv*vec2(.23,.37)+t*.001).r;
        float snow=.39*bend+.34*wisp+.18*curl+.09*fine;
        float footprint=1.-smoothstep(.11,.98,abs(y*2.-1.));
        float veil=smoothstep(0.,.17,y)*(1.-smoothstep(.14,.92,y));
        float taper=mix(footprint,veil,vertical)*(1.-smoothstep(.34,.99,abs(x)));
        float alpha=gustInfo.z*taper*smoothstep(.293,.761,snow)*(.67+.53*curl);
        alpha*=smoothstep(2.2,8.1,length(eyeOffset));
        gl_FragColor=vec4(.657,.826,.96,alpha);
      }`
  })
  const root = new T.Group()
  root.name='Spindrift'
  const layer=new T.Mesh(geo,mat)
  layer.frustumCulled=false
  root.add(layer)
  scene.add(root)

  let previous=0
  function update(t,p,weather=1) {
    const speed=weather===3?3.6:weather===2 ? 1.62 : weather===1 ? 1 : .64
    uniforms.wind.value+=(t-previous)*speed
    previous=t
    uniforms.t.value=t
    uniforms.center.value.set(p.x,p.height,p.z)
    uniforms.density.value=weather===3?.72:weather===2 ? .476 : weather===1 ? .318 : .106
    layer.visible=p.height<125
  }
  return {root,update}
}
