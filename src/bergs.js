import * as THREE from 'three'
import {roofBeamGLSL} from './lighting.js'

import {roadDistance,stops,jumpZone} from './geography.js'
// The same sheet of ice changes from deep translucent blue in a fracture to
// milky, aerated ice near a broken edge, then to wind-packed snow on top.
function glacierMaterial(scene, snowTexture, iceTexture) {
  const light = scene.children.find(o => o.isDirectionalLight)
  const sun = light ? light.position.clone().normalize() : new THREE.Vector3(.65,.54,-.6)
  return new THREE.ShaderMaterial({
    fog:true,
    uniforms:{
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      night:{value:0},roofIntensity:{value:0},lampPose:{value:new THREE.Vector4(0,1000,0,0)},
      polarSnow:{value:snowTexture}, polarIce:{value:iceTexture}, sun:{value:sun}
    },
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec3 stratum;
      varying vec3 vPoint, vNormalField, vIce;
      void main(){
        vPoint = position;
        vNormalField = normal;
        vIce = stratum;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 vPoint, vNormalField, vIce;
      uniform float night;
      uniform sampler2D polarSnow, polarIce;
      uniform vec3 sun;
      uniform vec4 lampPose;
      ${roofBeamGLSL}
      void main(){
        vec3 face = normalize(cross(dFdx(vPoint),dFdy(vPoint)));
        vec3 n = normalize(mix(face,normalize(vNormalField),vIce.y));
        vec3 eye = normalize(cameraPosition - vPoint);
        vec2 grainUV = vec2(dot(vPoint.xz, vec2(.8,.6)), vPoint.y + .18*vPoint.z);
        vec2 uv = vPoint.xz + vPoint.y * vec2(.46,-.65);
        float snow = texture2D(polarSnow,uv*.039).r;
        float grain = texture2D(polarSnow,grainUV*vec2(.046,.12)).r;
        float frost = texture2D(polarSnow,uv*.23).r;
        float dust = texture2D(polarSnow,uv*1.71).r;
        float reach = vIce.x + (snow-.62)*1.1 + (frost-.62)*.93 + (dust-.62)*.4;
        if (vIce.y > .9 && reach < .22) discard;
        float crack = texture2D(polarIce,uv*.089).g;
        float vein = texture2D(polarIce,grainUV*.038).g;
        float lines = smoothstep(.136,.38,max(crack,vein*.89));
        float altitude = clamp(vIce.x + .51*(grain-.6) + .25*(snow-.6) + .17*(frost-.62),0.,1.);
        float cap = smoothstep(.48,.84,n.y*.77 + vIce.z + .78*(snow-.61) + .54*(frost-.62) + .29*(dust-.62));
        float whiteness = vIce.y>.9 ? smoothstep(.16,.62,reach) : cap;
        float rim = pow(1.-max(0.,dot(n,eye)),3.);
        float sunlit = max(0.,dot(n,sun));
        float ambient = .52 + .35*n.y + .23*sunlit;
        float sheen = max(0.,dot(reflect(-eye,n),sun));
        vec3 ice = mix(vec3(.005,.029,.064),vec3(.036,.31,.41),altitude);
        ice += vec3(.17,.28,.33) * (altitude*altitude*.91 + .49*lines);
        ice *= .21 + .63*ambient + .48*sunlit + .64*(grain-.6) + .2*(frost-.6);
        ice += vec3(.12,.29,.34)*(rim*.79 + .36*pow(sheen,12.));
        ice += vec3(.6,.83,1.)*pow(sheen,70.)*(.15+.56*frost);
        vec3 powder = mix(vec3(.12,.24,.41),vec3(.61,.77,.96),sunlit);
        powder *= ambient * (.04 + .68*snow + .44*frost + .19*grain + .18*dust);
        vec3 color = mix(ice,powder,whiteness);
        color *= .31 + .69*smoothstep(-.05,.55,vIce.x);
        vec3 delta=vPoint-lampPose.xyz;
        vec2 dir=vec2(sin(lampPose.w),-cos(lampPose.w));
        float forwardDistance=dot(delta.xz,dir);
        float lateral=dot(delta.xz,vec2(-dir.y,dir.x));
        float z=max(0.,forwardDistance-2.42);
        float dx=abs(lateral)-.71-z*.039;
        vec2 offset=vec2(dx,delta.y-.87+z*.016)/vec2(.32+.144*z,.18+.057*z);
        float beam=exp(-dot(offset,offset))*smoothstep(0.,1.,z)*exp(-z*.019);
        beam+=.43*roofBeam(lateral,delta.y,forwardDistance);
        color*=mix(1.,.052,night);
        color+=vec3(.75,1.23,1.68)*beam*(.24+max(0.,dot(n,-normalize(delta))));
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `
  })
}

const {cos,sin,PI,hypot} = Math
const TAU = 2*PI

export function createBergs(scene, sites, snowTexture, iceTexture) {
  let seed = 274319
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296)
  const range = (lo,hi) => lo + random()*(hi-lo)
  const obstacles = []
  const vertices = [], relief = [], triangles = []
  const shadowPoints = [], shadowUV = [], shadowFaces = []
  const clear = (x,z,r) => !jumpZone(x,z,r)&&(hypot(x,z)<410||roadDistance(x,z)>r+16)&&stops.every(s=>hypot(x-s.x,z-s.z)>145+r)&&sites.every(s => (x-s.x)**2+(z-s.z)**2 > (65+r)**2)
  function point(x,y,z,level,rounding,frost) {
    relief.push(level,rounding,frost)
    return vertices.push(x,y,z)/3-1
  }

  function contact(x,z,rx,rz,a,strength) {
    const base = shadowPoints.length/3
    for (const i of [-1,1]) for (const j of [-1,1]) {
      shadowPoints.push(x+rx*i*cos(a)-rz*j*sin(a),.013,z+rx*i*sin(a)+rz*j*cos(a))
      shadowUV.push(i,j,strength)
    }
    shadowFaces.push(base,base+1,base+2,base+2,base+1,base+3)
  }

  // Sections of a tilted ice plate. The broken cap has its own slope,
  // an eroded edge and a ragged, dark horizontal seam below its shoulder.
  function slab(x,z,height,r,a,lean,shard=false) {
    const n = shard ? 5 : 7
    const ratio = range(.59,.9), slope = range(.08,.48), yaw = range(0,TAU)
    const top = range(.31,.99), width = range(.82,1.11)
    const cut = range(.31,.62), thickness = range(.053,.15)
    const cap = range(.12,.46)
    const at = (dx,dz,h,softness,snow) =>
      point(x + r*(dx*cos(a)-dz*sin(a)), height*h, z+r*(dx*sin(a)+dz*cos(a)),h,softness,snow)
    const edge = []
    for (let j=0; j<n; j++) {
      const t = (j+range(-.24,.24))*TAU/n
      const rad = range(.84,1.11)
      const dx = rad*cos(t), dz = ratio*rad*sin(t)
      const peak = 1 - slope*(.5+.5*cos(t-yaw)) - range(0,.07)
      const ring = [at(dx*width,dz*width,-.09,.22,.07)]
      if (!shard) {
        const h = cut*peak
        ring.push(at(dx*.92 + lean*h,dz*.95,h,.18,.05))
      }
      ring.push(at(dx*top + lean,dz*top,peak*(1-thickness),.19,.10))
      if (!shard) ring.push(at(dx*top*.88+lean,dz*top*.87,peak,.41,cap))
      edge.push(ring)
    }
    const center = at(lean,0,1-slope*range(.04,.35),.49,cap)
    for (let j=0; j<n; j++) {
      const u=edge[j], v=edge[(j+1)%n]
      for(let i=0;i<u.length-1;i++) triangles.push(u[i],u[i+1],v[i],v[i],u[i+1],v[i+1])
      triangles.push(center,v[v.length-1],u[u.length-1])
    }
    contact(x,z,r*1.96,r*ratio*2.26,a,.73)
    if(height>.6) {
      // Absorb nearly enclosed satellite rocks into the parent collider.
      const main=obstacles[obstacles.length-1]
      const d=main && hypot(main.x-x,main.z-z)
      if(shard && main && d+r<main.r*1.23) {
        const extra=Math.max(0,(d+r-main.r)*.5)
        main.x+=(x-main.x)*extra/(d||1)
        main.z+=(z-main.z)*extra/(d||1)
        main.r+=extra
        main.h=Math.max(main.h,height)
      } else obstacles.push({x,z,r:r*1.02,h:height})
    }
  }

  // Taper the two horns independently. Steep, cold lee slopes are offset
  // from the crest so that the windward side trails into the lake.
  function drift(x,z,a,length,width,h,bend) {
    const count = 8, start = vertices.length/3
    const phase = range(0,TAU)
    for (let i=0;i<=count;i++) {
      const t = i*2/count-1
      const taper = Math.pow(Math.max(0,1-t*t),.76)
      const dx = t*length
      const mid = width*(bend*t*t + .14*sin(phase+t*4))
      for (let k=0;k<=4;k++) {
        const dz = mid + [-.58,-.15,.06,.65,1.48][k]*width*taper*range(.88,1.13)
        const dy = taper*[0,.79,1,.54,0][k]*h*(.91+.09*sin(phase+t*8))
        point(x+cos(a)*dx-sin(a)*dz,dy-.021,z+sin(a)*dx+cos(a)*dz,dy/h,1,.36)
        if(i && k) {
          const q=start+i*5+k
          triangles.push(q-6,q-5,q-1,q-1,q-5,q)
        }
      }
    }
    contact(x,z,length*1.18,width*1.32,a,.27)
  }

  function rubble(x,z,a,size,n) {
    for(let i=0;i<n;i++) {
      const d = range(-1,1)*size, w = range(-.37,.37)*size
      const h = range(.08,.47)
      slab(x+d*cos(a)-w*sin(a),z+d*sin(a)+w*cos(a),h,h*range(.57,2.36),a+range(-1.1,1.1),range(-.45,.5),true)
    }
  }

  function ridge(x,z,a,h,span,count,shape) {
    const cluster={x,z,r:0}
    const first = obstacles.length
    const along = (s,d) => [x+s*cos(a)-d*sin(a),z+s*sin(a)+d*cos(a)]
    const size=span/(count-1), tilt=range(-.61,.61), arc=range(-.89,.89)
    const peak=range(-.45,.45)
    for (let j=0;j<count;j++){
      const t = j*2/(count-1)-1
      const frac = Math.max(.23,1-Math.abs(t-peak)*.56)
      const [px,pz]=along(t*span/2, (arc*t*t+range(-.36,.36))*size)
      const height = Math.max(.72,h*frac*range(.58,1.26))
      const r = size*range(.51,.89)*(shape===0 ? 1.16 : .9)
      slab(px,pz,height,r,a+range(-.51,.51),tilt+range(-.26,.26))
      const side=random()>.5 ? 1:-1
      const [sx,sz]=along(t*span/2+range(-.4,.4)*r,side*size*range(.42,1.35))
      const small=Math.max(.18,height*range(.17,.57))
      slab(sx,sz,small,Math.min(small*range(.48,1.36),size*.64),a+side*1.24,side*range(.09,.6),true)
      if(j%2===0) {
        drift(px,pz+size*.55,a,size*range(1,2.2),size*.65,Math.min(.49,.21*height),arc*1.3)
        rubble(sx,sz,a,size*1.7,4)
      }
    }
    for(let i=first;i<obstacles.length;i++) {
      const o=obstacles[i]
      o.cluster=cluster
      cluster.r=Math.max(cluster.r,hypot(o.x-x,o.z-z)+o.r)
    }
    contact(x,z,span*.72,size*2.3,a,.47)
    for(let j=0;j<2;j++){
      const [sx,sz]=along(range(-.65,.65)*span, size*(j?-1:1)*range(1.12,2.04))
      drift(sx,sz,a+range(-.27,.27),size*range(1.53,2.25),size*.64,range(.11,.36),range(-1.1,1.1))
      rubble(sx,sz,a,size*2.7,5)
    }
  }

  ridge(-47,-54,-.27,4.7,24,6,0)
  ridge(69,-37,.47,5.4,27,7,1)
  ridge(-134,-208,.54,8.7,41,7,1)
  ridge(171,-171,-.46,6.4,34,6,0)
  const groups = [{x:-134,z:-208},{x:171,z:-171}]
  for (let i=0;i<28;i++) {
    const a=range(0,TAU), d=range(190,1090)
    const h=range(1.6,10)
    const span=range(2.1,4.25)*h+4
    const x=sin(a)*d, z=cos(a)*d
    if(!clear(x,z,span*1.9) || groups.some(p=>hypot(p.x-x,p.z-z)<95)) continue
    groups.push({x,z})
    ridge(x,z,range(-1.35,1.35),h,span,5+Math.floor(random()*3),i%2)
  }
  for(let i=0;i<35;i++) {
    const a=(i+range(-.38,.38))*TAU/35, d=range(2030,2520)
    const h=range(8,35)
    const span=h*range(1.97,3.32)
    const x=sin(a)*d,z=cos(a)*d
    if(clear(x,z,span*1.75))ridge(x,z,-a+range(-.82,.82),h,span,6+Math.floor(random()*3),i%3)
  }

  for(let i=0;i<162;i++) {
    const a=range(0,TAU), d=range(135,1340)
    const x=d*sin(a),z=d*cos(a)
    if(!clear(x,z,32)) continue
    const b=range(-.51,.24)
    drift(x,z,b,range(3,19),range(.7,4.3),range(.1,.35),range(-1.3,1.3))
    if(i%3===0)rubble(x,z,b,7,5)
  }
  for(const [x,z,s] of [[-9,-23,3.1],[19,-16,4.7],[-26,-44,5],[46,-38,8],[-12,12,3.5]]) {
    drift(x,z,-.26,s,s*.28,.125,.61)
    rubble(x,z,-.26,s,4)
  }

  function geometry(points,indices,attributeName,values) {
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
    g.setAttribute(attributeName,new THREE.Float32BufferAttribute(values,3))
    g.setIndex(indices)
    g.computeBoundingSphere()
    return g
  }
  const ice=geometry(vertices,triangles,'stratum',relief)
  ice.computeVertexNormals()
  const field=new THREE.Mesh(ice,glacierMaterial(scene,snowTexture,iceTexture))
  field.name='Pressure ridges and wind drifts'
  scene.add(field)

  const shade=new THREE.ShaderMaterial({
    fog:true, depthWrite:false, transparent:true, polygonOffset:true,
    polygonOffsetFactor:-1, polygonOffsetUnits:-2,
    uniforms:THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec3 patchUV;
      varying vec3 shadeCoord;
      void main(){
        shadeCoord = patchUV;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 shadeCoord;
      void main(){
        float r = max(0.,1.-dot(shadeCoord.xy,shadeCoord.xy));
        gl_FragColor = vec4(.002,.013,.029,r*r*shadeCoord.z);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `
  })
  const shadows=new THREE.Mesh(geometry(shadowPoints,shadowFaces,'patchUV',shadowUV),shade)
  shadows.name='Contact shading under the ice'
  scene.add(shadows)
  return {obstacles,night:field.material.uniforms.night,roofIntensity:field.material.uniforms.roofIntensity,lampPose:field.material.uniforms.lampPose.value}
}
