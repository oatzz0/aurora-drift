import * as THREE from 'three'

// Each moving assembly and each static site has one batch of painted panels
// and one of luminous panels. Local coordinates are in metres, with Y up.
const {sin, cos, PI} = Math
const TAU = PI * 2
const STEEL = 0x566880, DARK = 0x202d42, SNOW = 0xe0edff, WHITE = 0xb8c9da
const RED = 0xe64c22, GOLD = 0xffa636, RUBBER = 0x101828, GLASS = 0x193953
const HOT = 0xffba65, COLD = 0x67f3ff, SIGNAL = 0xff2112
const paint = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.63, metalness: 0.12, side: THREE.DoubleSide
})
const light = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})
const ground = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, forceSinglePass: true
})
const colorCache = new Map()
function rgb(c) {
  if (Array.isArray(c)) return c
  if (!colorCache.has(c)) colorCache.set(c, new THREE.Color(c).toArray())
  return colorCache.get(c)
}
const tint = (c, strength) => rgb(c).map(v => v * strength)
const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]]
const mul = (a,k) => [a[0]*k, a[1]*k, a[2]*k]
const mix = (a,b,t) => add(mul(a,1-t),mul(b,t))
const around = (x,y,z,r,a) => [x+r*sin(a),y,z+r*cos(a)]
const up = [0,1,0]
const point = (origin, yaw, x,y,z) => add(origin,[x*cos(yaw)+z*sin(yaw), y, z*cos(yaw)-x*sin(yaw)])
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
const unit = a => mul(a,1/(Math.hypot(...a)||1))
function seeded(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

class Batch {
  p = []
  c = []

  tri(a,b,c,ca,cb=ca,cc=ca) {
    this.p.push(...a,...b,...c)
    this.c.push(...rgb(ca),...rgb(cb),...rgb(cc))
  }
  quad(a,b,c,d,col,colB=col) {
    this.tri(a,b,d,col,col,colB)
    this.tri(b,c,d,col,colB,colB)
  }
  box(origin, size, col, yaw=0) {
    const [x,y,z] = mul(size,0.5)
    const at = (i,j,k) => point(origin,yaw,i*x,j*y,k*z)
    const a=at(-1,-1,-1), b=at(1,-1,-1), c=at(1,-1,1), d=at(-1,-1,1)
    const e=at(-1,1,-1), f=at(1,1,-1), g=at(1,1,1), h=at(-1,1,1)
    this.quad(d,c,g,h,col)
    this.quad(b,a,e,f,col)
    this.quad(a,d,h,e,col)
    this.quad(c,b,f,g,col)
    this.quad(e,h,g,f,col)
    this.quad(a,b,c,d,col)
  }
  // Circular members, with optional conical ends.
  rod(a,b,r,col,n=6,top=r) {
    const axis = unit(add(b,mul(a,-1)))
    const u = unit(cross(axis,Math.abs(axis[1])>0.95 ? [0,0,1] : up))
    const v = cross(axis,u)
    let s = add(a,mul(u,r)), t = add(b,mul(u,top))
    for (let i=1; i<=n; i++) {
      const angle = TAU*i/n
      const d = add(mul(u,cos(angle)),mul(v,sin(angle)))
      const p = add(a,mul(d,r)), q = add(b,mul(d,top))
      this.tri(s,p,t,col)
      if (top) this.tri(p,q,t,col)
      if (n>=8) {
        this.tri(a,p,s,col)
        if (top) this.tri(b,t,q,col)
      }
      s=p
      t=q
    }
  }
  drum(x,y,z,r,h,col,n=16,top=r) {
    this.rod([x,y,z],[x,y+h,z],r,col,n,top)
  }
  ring(path, r, col, segments=20) {
    let a=path(0)
    for (let i=1; i<=segments; i++) {
      const b=path(i*TAU/segments)
      this.rod(a,b,r,col,5)
      a=b
    }
  }
  cable(a,b,droop,r,col=DARK) {
    let p=a
    for (let i=1; i<=9; i++) {
      const t=i/9, q=mix(a,b,t)
      q[1]-=4*t*(1-t)*droop
      this.rod(p,q,r,col,4)
      p=q
    }
  }
  patch(x,z,rx,rz,opacity=0.64,col=0x031430) {
    const outside = [...rgb(col),0]
    for (let i=0; i<20; i++) {
      const p = (a,r) => [x+rx*sin(a)*r,0.025,z+rz*cos(a)*r]
      const a=i*TAU/20, b=(i+1)*TAU/20
      this.quad(p(a,0.42),p(b,0.42),p(b,1),p(a,1),[...rgb(col),opacity*0.73],outside)
      this.tri([x,0.025,z],p(a,0.42),p(b,0.42),[...rgb(col),opacity],[...rgb(col),opacity*0.73],[...rgb(col),opacity*0.73])
    }
  }
  mesh(group, material) {
    if (!this.p.length) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.c,material===ground?4:3))
    if (material===paint) geo.computeVertexNormals()
    geo.computeBoundingSphere()
    const mesh = new THREE.Mesh(geo,material)
    this.p = []
    this.c = []
    group.add(mesh)
    return mesh
  }
}

// Camera-facing glows share a draw call. Angular size is maintained for the
// distant blinking lights, so the towers remain visible across the lake.
function haloMaterial() {
  return new THREE.ShaderMaterial({
    uniforms:{clock:{value:0}, density:{value:0.0013}},
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec3 tint;
      attribute vec2 parameters;
      uniform float clock, density;
      varying vec2 edge;
      varying vec3 color;
      varying float brightness;
      void main() {
        vec4 v = modelViewMatrix * vec4(position,1.);
        edge = uv * 2. - 1.;
        float distance = max(-v.z,0.);
        float blink = parameters.y;
        float radius = max(parameters.x, distance * (blink > 0. ? .013 : .004));
        float wave = max(0.,cos(clock*3.4+blink));
        brightness = exp(-pow(distance*density,2.)) * (blink > 0. ? .08+pow(wave,8.) : 1.);
        v.xy += edge * radius;
        v.z += min(.45, parameters.x*.17);
        gl_Position = projectionMatrix * v;
        color = tint;
      }
    `,
    fragmentShader:`
      varying vec2 edge;
      varying vec3 color;
      varying float brightness;
      void main() {
        float d = length(edge);
        float beam = exp(-d*5.)*.74 + exp(-d*21.)*.69;
        gl_FragColor = vec4(color, brightness*beam*(1.-smoothstep(.65,1.,d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}
function addHalos(group, lamps, mat) {
  if (!lamps.length) return
  const geo = new THREE.BufferGeometry()
  const p=[], uv=[], colors=[], params=[]
  for (const [pos,col,r,blink] of lamps) {
    for (let i=0;i<6;i++) {
      p.push(...pos)
      colors.push(...rgb(col))
      params.push(r,blink)
    }
    uv.push(0,0,1,0,1,1,0,0,1,1,0,1)
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p,3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2))
  geo.setAttribute('tint', new THREE.Float32BufferAttribute(colors,3))
  geo.setAttribute('parameters', new THREE.Float32BufferAttribute(params,2))
  geo.computeBoundingSphere()
  geo.boundingSphere.radius+=10
  const mesh = new THREE.Mesh(geo,mat)
  mesh.renderOrder=4
  group.add(mesh)
}

class Assembly {
  g = new THREE.Group()
  body = new Batch()
  glow = new Batch()
  shade = new Batch()
  lamps = []
  constructor(parent, pos=[0,0,0]) {
    parent.add(this.g)
    this.g.position.set(...pos)
  }
  halo(pos,col,r,blink=0) { this.lamps.push([pos,col,r,blink]) }
  finish(material) {
    this.body.mesh(this.g,paint)
    this.luminous=this.glow.mesh(this.g,light)
    this.shade.mesh(this.g,ground)
    addHalos(this.g,this.lamps,material)
    this.lamps=[]
  }
}


export {sin,cos,PI,TAU,STEEL,DARK,SNOW,WHITE,RED,GOLD,RUBBER,GLASS,HOT,COLD,SIGNAL,paint,ground,tint,add,mul,mix,around,point,cross,seeded,Batch,haloMaterial,Assembly}
