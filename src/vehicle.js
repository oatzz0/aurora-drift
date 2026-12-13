import * as THREE from 'three'
import {roofLight,roofPower} from './lighting.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const PI = Math.PI
const TAU = 2 * PI
const sides = [-1, 1]
const sin = Math.sin, cos = Math.cos, mix = THREE.MathUtils.lerp
const ivory = 0xf1eee3, orange = 0xff570b, iron = 0x495361, silver = 0x9da9af
const black = 0x10151b, carbon = 0x252e39, rubber = 0x161c23
const wheelZ = 1.5, tireR = 0.427

// A batch lives in the local space of one articulated part. Most fasteners,
// gaskets and trim can share a draw call by using per-vertex paint colors.
function batch() {
  const parts = new Map()
  function add(mat, color, geo, xyz, rot) {
    if (rot) geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)))
    if (xyz) geo.translate(...xyz)
    if (!parts.has(mat)) parts.set(mat, { p: [], n: [], c: [], i: [] })
    const { p, n, c, i } = parts.get(mat)
    const base = p.length / 3
    const col = new THREE.Color(color)
    const pos = geo.getAttribute('position').array
    const norm = geo.getAttribute('normal').array
    for (let k = 0; k < pos.length; k += 3) {
      p.push(pos[k], pos[k + 1], pos[k + 2])
      n.push(norm[k], norm[k + 1], norm[k + 2])
      c.push(col.r, col.g, col.b)
    }
    if (geo.index) {
      for (const v of geo.index.array) i.push(v + base)
    } else {
      for (let v = 0; v < pos.length / 3; v++) i.push(v + base)
    }
  }
  function box(mat, color, pos, size, r = 0, rot) {
    add(mat, color, r ? new RoundedBoxGeometry(...size, 1, r) : new THREE.BoxGeometry(...size), pos, rot)
  }
  function cyl(mat, color, pos, radius, h, rot, segments = 24, end = radius, open = false) {
    add(mat, color, new THREE.CylinderGeometry(radius, end, h, segments, 1, open), pos, rot)
  }
  function rod(mat, color, a, b, radius, segments = 8) {
    const delta = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
    const geo = new THREE.CylinderGeometry(radius, radius, delta.length(), segments)
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()))
    add(mat, color, geo, a.map((v, j) => (v + b[j]) / 2))
  }
  function grid(mat, color, nu, nv, point) {
    const vertices = [], indices = []
    for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) {
      vertices.push(...point(u / nu, v / nv, u, v))
      if (u && v) {
        const k = v * (nu + 1) + u
        indices.push(k - nu - 2, k - nu - 1, k, k, k - 1, k - nu - 2)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    add(mat, color, geo)
  }
  function bake(name) {
    const group = new THREE.Group()
    group.name = name
    for (const [mat, {p, n, c, i}] of parts) {
      const geo = new THREE.BufferGeometry()
      for (const [key, data] of [['position', p], ['normal', n], ['color', c]]) {
        geo.setAttribute(key, new THREE.Float32BufferAttribute(data, 3))
      }
      geo.setIndex(i)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = !mat.isMeshBasicMaterial
      group.add(mesh)
    }
    parts.clear()
    return group
  }
  return { add, box, cyl, rod, grid, bake }
}

// All steering and wheel travel are done on a parent pivot. The drum, tread
// blocks, machined hub and spokes below form the single rotating component.
function makeWheel({ trim, alloy, paint }) {
  const { grid, box, cyl, bake } = batch()
  const axis = [0, 0, PI / 2]
  const profile = [
    [-.156,.25], [-.17,.30], [-.171,.35], [-.15,.39], [-.123,.405],
    [-.075,.409], [.075,.409], [.123,.405], [.15,.39], [.171,.35],
    [.17,.30], [.164,.278], [.156,.266], [.14,.255], [.14,.245]
  ]
  grid(trim, rubber, 48, profile.length - 1, (u, v, i, j) => {
    const [x, r] = profile[j]
    return [x, r * cos(u*TAU), r * sin(u*TAU)]
  })
  for (let k = 0; k < 32; k++) {
    const a = k * TAU / 32
    for (const side of sides) {
      const t = a + side * .03
      box(trim, carbon, [side*.076,.405*cos(t),.405*sin(t)], [.154,.042,.057], 0, [t, side*.16, -side*.045])
    }
  }
  cyl(trim, black, [0,0,0], .257, .296, axis, 36)
  cyl(alloy, iron, [.14,0,0], .209, .022, axis, 36)
  cyl(trim, black, [.146,0,0], .166, .02, axis)
  for (const [x, r, w, c] of [[.164,.267,.013,iron], [.17,.249,.007,silver], [.166,.307,.004,carbon]]) {
    grid(alloy, c, 40, 5, (u, v) => {
      const h = r + w * sin(TAU*v)
      return [x + w*cos(TAU*v), h*cos(TAU*u), h*sin(TAU*u)]
    })
  }
  for (let k = 0; k < 10; k++) {
    const t = TAU * k / 10
    box(alloy, iron, [.161, .159*cos(t), .159*sin(t)], [.036,.183,.053], 0, [t+.145,0,.08])
    box(alloy, k === 0 ? orange : silver, [.18, .182*cos(t), .182*sin(t)], [.005,.11,.021], 0, [t+.145,0,.08])
    cyl(alloy, silver, [.18,.078*cos(t),.078*sin(t)], .011,.024,axis,6)
    box(trim, iron, [.171, .34*cos(t), .34*sin(t)], [.005,.021,.057], 0, [t,0,0])
  }
  cyl(alloy, carbon, [.16,0,0], .1, .043, axis)
  cyl(paint, orange, [.179,0,0], .062, .023, axis, 12)
  cyl(alloy, black, [.187,0,0], .042, .018, axis, 6)
  return bake('Polar radial')
}

// The cap travels out past the tread before eight overlapping petals extend.
// The whole assembly follows the steering knuckle, independently of wheel spin.
function makeWheelArmor({trim,alloy,paint}){
  const hub=batch(), panel=batch(), axis=[0,0,PI/2]
  hub.cyl(trim,black,[.18,0,0],.153,.109,axis,24)
  hub.cyl(alloy,iron,[.248,0,0],.243,.033,axis,16)
  hub.cyl(trim,carbon,[.266,0,0],.214,.017,axis,16)
  hub.cyl(paint,0xc34620,[.276,0,0],.113,.009,axis,8)
  hub.cyl(alloy,iron,[.282,0,0],.098,.015,axis,8)
  hub.cyl(trim,black,[.292,0,0],.054,.012,axis,6)
  for(let i=0;i<8;i++){
    const a=i*PI/4
    hub.cyl(alloy,silver,[.278,.177*cos(a),.177*sin(a)],.013,.012,axis,6)
    hub.box(trim,black,[.276,.148*cos(a),.148*sin(a)],[.011,.013,.071],.005,[a,0,0])
  }
  // Radial cross-section of the plate, with a raised lip and inset stripe.
  const profile=[[.191,.203],[.224,.203],[.224,.344],[.216,.353],[.216,.369],[.224,.376],[.224,.387],[.204,.403],[.18,.403]]
  const colors=[iron,0x526070,carbon,0xb14422,carbon,iron,silver,carbon]
  for(let i=0;i<colors.length;i++){
    panel.grid(alloy,colors[i],8,1,(u,v)=>{
      const [x,r]=profile[i+v],a=(u-.5)*(PI/4-.022)
      return [x,r*cos(a),r*sin(a)]
    })
  }
  for(const d of sides){
    panel.box(alloy,carbon,[.225,.287,d*.076],[.005,.071,.017],0,[d*.25,0,0])
    panel.cyl(alloy,silver,[.228,.304,d*.077],.009,.006,axis,6)
  }
  const shield=hub.bake('Wheel armor'), petal=panel.bake('Shield plate')
  const ring=new THREE.Group()
  ring.name='Shield ring'
  for(let i=0;i<8;i++){
    const plate=petal.clone()
    plate.rotation.x=i*PI/4
    plate.position.x=(i%2)*.005
    ring.add(plate)
  }
  shield.add(ring)
  return shield
}

function deployWheelArmor({shield,ring,s},armor){
  const lift=THREE.MathUtils.smoothstep(armor,.12,.51)
  shield.visible=lift>0
  if(!shield.visible)return
  shield.position.x=s*.159*(lift-1)
  const folded=1-THREE.MathUtils.smoothstep(armor,.46,.98)
  ring.rotation.x=.32*folded
  for(const plate of ring.children){
    plate.position.y=-.212*folded*cos(plate.rotation.x)
    plate.position.z=-.212*folded*sin(plate.rotation.x)
  }
}

// Stations along the car define the shoulder in plan and elevation.
const stations = [
  [-2.39, .735, .998], [-2.37,.823,1.008], [-2.295,.922,1.029], [-2.12,.987,1.052],
  [-1.82,1.011,1.073], [-1.5,1.02,1.084], [-1.05,1.0,1.089], [-.69,.981,1.087],
  [-.15,.972,1.084], [.49,.981,1.088], [.86,1.001,1.097], [1.5,1.022,1.122],
  [1.88,1.016,1.134], [2.15,.997,1.138], [2.295,.957,1.135],
  [2.37,.872,1.131], [2.4,.76,1.13]
]
function lookup(curve, z, i) {
  for (let k = 1; k < curve.length; k++) {
    const a = curve[k-1], b = curve[k]
    if (z <= b[0]) return mix(a[i], b[i], Math.max(0, (z-a[0]) / (b[0]-a[0])))
  }
  return curve[curve.length-1][i]
}
const belt = z => lookup(stations,z,2)
const width = z => lookup(stations,z,1)
const inset = [[.31,.08],[.43,.026],[.49,.018],[.55,.026],[.79,.008],[.93,.003],[1,0],[1.15,.005]]
const sideX = (y,z) => width(z) - lookup(inset, y, 1)
function shell({ grid, box, cyl, rod }, { paint, trim, alloy, lit }) {
  const zs = stations.map(s => s[0])
  for (const z0 of [-wheelZ,wheelZ]) {
    for (let k = 0; k <= 24; k++) zs.push(z0 + .503*cos(k*PI/24))
    zs.push(z0 - .513, z0 + .513)
  }
  zs.sort((a,b) => a - b)
  for (let i=zs.length-1;i>0;i--) if (zs[i] - zs[i-1] < .0001) zs.splice(i,1)
  const minY = z => {
    const d = Math.abs(Math.abs(z) - wheelZ)
    return d <= .503001 ? tireR + Math.sqrt(Math.max(0,.503**2 - d*d)) : .339
  }
  const hood = [[0,.049],[.53,.042],[.72,.035],[.785,.04],[.83,.055],[.9,.055],[.961,.044],[.992,.022],[1,0]]
  function deck(z, i) {
    const [u,h] = hood[i]
    return [u*sideX(belt(z),z), belt(z) + h, z]
  }
  for (const s of sides) {
    grid(paint,ivory,hood.length-1,zs.length-1,(u,v,i,j) => {
      const [x,y,z] = deck(zs[j],i)
      return [x*s,y,z]
    })
    grid(paint,ivory,zs.length-1,9,(u,v,i,j) => {
      const z = zs[i]
      const y = Math.max(minY(z),Math.min(belt(z),[.339,.43,.49,.55,.79,.93,.99,1.05,1.10,belt(z)][j]))
      return [s*sideX(y,z),y,z]
    })
    for (const z of [-2.39,2.4]) {
      grid(paint,ivory,hood.length-1,7,(u,v,i,j) => {
        const [t,h] = hood[i]
        const y = [.339,.43,.49,.55,.79,.93,belt(z),belt(z)+h][j]
        return [t*s*sideX(Math.min(y,belt(z)),z), y, z]
      })
    }
    // Outer bonnet shut line and two flush cooling louvres.
    for (let i=1;zs[i] < -1.223;i++) {
      const edge = z => [s*.688, belt(z)+.039, z]
      rod(trim,iron,edge(zs[i-1]),edge(zs[i]),.004,5)
    }
    for (let i=0;i<4;i++) {
      const z=-1.708+.058*i
      box(trim,carbon,[s*.529,belt(z)+.045,z],[.213,.014,.032],.006,[-.038,-s*.106,0])
    }
    // Flared lips wrap the cutouts. The inner strip closes the wheel well.
    for (const z0 of [-wheelZ,wheelZ]) {
      const flare = [[.486,.648],[.486,1.038],[.5,1.073],[.534,1.075],[.55,1.062],[.57,1.018],[.583,.983]]
      function arch(i, t, extra = 0) {
        const [r, x] = flare[i]
        const a = mix(-.165,PI+.165,t)
        return [s*(x+extra),tireR + r*sin(a),z0+r*cos(a)]
      }
      grid(trim,black,32,2,(u,v,i,j) => arch(j,u))
      grid(trim,carbon,32,4,(u,v,i,j) => arch(j+2,u))
      for (let k=1;k<8;k++) {
        cyl(alloy, iron, arch(3,k/8,.001),.012,.007,[0,0,PI/2],6)
      }
      box(trim, black,[s*.874,.314,z0+.501],[.328,.284,.024],.011,[-.1,0,0])
      box(trim, carbon,[s*.888,.21,z0+.528],[.288,.018,.008])
    }
    box(trim,carbon,[s*.935,.38,0],[.166,.16,1.95],.04)
    box(trim,black,[s*1.002,.375,0],[.048,.056,1.81],.023)
    box(paint,orange,[s*1.018,.408,0],[.02,.029,1.78],.008)
    // Front and rear doors. Pinstripes follow the slight negative draft.
    const seam = (y,z) => [s*(sideX(y,z)+.002),y,z]
    for (const [z,curve] of [[-.925,.08],[.143,-.04],[1.075,.28]]) {
      const points = [1.101,.99,.86,.79,.55,.46].map(y => seam(y,z-curve*(1-y)*1.6))
      for (let k=1;k<points.length;k++) rod(trim, iron, points[k-1],points[k],.004,5)
    }
    for (const z of [-.034,.793]) {
      box(trim,carbon,[s*sideX(.992,z),.992,z],[.024,.043,.194],.012,[0,s*(z>0? .05 : 0),0])
      box(alloy,silver,[s*(sideX(.992,z)+.01),.997,z],[.015,.015,.155],.007)
    }
    for (const [z,w,col] of [[.59,.194,orange],[.736,.05,carbon],[.827,.035,orange]]) {
      grid(paint,col,1,6,(u,v) => {
        const y = .464+v*.49, p = z+v*.16+(u-.5)*w
        return [s*(sideX(y,p)+.005),y,p]
      })
    }
    // Route number and orange locator bar on each front door.
    const sign = (u,v) => {
      const y = .662 + .193*v, z = -.381-s*(u-.5)*.314
      return [s*(sideX(y,z)+.006),y,z]
    }
    for (const [a,b,c,d] of [[0,0,0,1],[0,1,.38,1],[.38,1,.38,0],[.38,0,0,0],[.59,1,1,1],[1,1,.748,0]]) {
      rod(trim,carbon,sign(a,b),sign(c,d),.016,6)
    }
    box(paint,orange,[s*sideX(.586,-.381),.586,-.381],[.012,.022,.347])
    for (const z of [-2.14,2.14]) {
      box(trim,black,[s*.988,.87,z],[.04,.061,.159],.018,[0,-Math.sign(z)*s*.145,0])
      box(lit,z<0 ? 0xff992f : 0xff2118,[s*1.008,.87,z],[.011,.022,.113],.005,[0,-Math.sign(z)*s*.145,0])
    }
  }
  box(trim,black,[0,.575,0],[1.36,.591,4.42],.085)
  box(trim,carbon,[0,.319,0],[1.38,.092,2.28],.039)
  for (const z of [-wheelZ,wheelZ]) {
    cyl(trim,black,[0,.428,z],.069,1.71,[0,0,PI/2],12)
    for (const s of sides) {
      rod(alloy,iron,[s*.42,.299,z],[s*.789,.43,z],.038)
      rod(paint,orange,[s*.726,.737,z],[s*.758,.395,z],.031)
    }
  }
}

function cabin({ grid, box, cyl, rod }, { glass, trim, alloy, paint, lit, brake, scan }) {
  // Shoulder to roof: raked front, flat center spine and a curved hatch.
  const canopy = [
    [-1.394,.808,1.114,.894],[-1.235,.792,1.203,.904],[-.533,.731,1.537,.898],
    [-.36,.714,1.591,.899],[-.205,.712,1.604,.9],[.364,.717,1.619,.908],
    [.905,.724,1.61,.921],[1.18,.726,1.582,.927],[1.387,.744,1.53,.92],
    [1.97,.801,1.303,.904],[2.213,.85,1.149,.896]
  ]
  const top = z => lookup(canopy,z,3)
  const edge = z => lookup(canopy,z,1)
  const roof = z => lookup(canopy,z,2)
  function pane(s,z,v,bias = 0) {
    const base = belt(z)+.022
    const x = mix(top(z),edge(z),v) + .02*sin(v*PI)
    return [s*(x+bias), mix(base,roof(z),v), z]
  }
  // A dark parcel shelf keeps the exterior paint out of the cabin.
  grid(trim,black,8,30,(u,v)=>{
    const z=mix(-1.29,2.08,v)
    return [(2*u-1)*(top(z)-.028),belt(z)+.063,z]
  })
  box(trim,carbon,[0,1.18,-.89],[1.51,.1,.36],.047)
  box(trim,black,[0,1.206,-.67],[.32,.164,.045],.016,[.19,0,0])
  for(let k=0;k<16;k++){
    const rim=i=>[-.395+.121*cos(i*TAU/16),1.246+.107*sin(i*TAU/16),-.586-.047*sin(i*TAU/16)]
    rod(trim,black,rim(k),rim(k+1),.016)
  }
  const outline = [[0,.033],[.54,.03],[.85,.02],[.964,.01],[1,0]]
  for (const s of sides) {
    grid(glass,0x1b2933,canopy.length-1,5,(u,v,i) => pane(s,canopy[i][0],v))
    grid(glass,0x21313e,outline.length-1,canopy.length-1,(u,v,i,j) => {
      const z = canopy[j][0]
      return [s*edge(z)*outline[i][0],roof(z)+outline[i][1],z]
    })
    for (let k=1;k<canopy.length;k++) {
      const a = canopy[k-1][0], b = canopy[k][0]
      rod(trim,carbon,pane(s,a,.055),pane(s,b,.055),.016)
      rod(trim,black,pane(s,a,1),pane(s,b,1),.022)
      rod(paint,ivory,pane(s,a,1,.009),pane(s,b,1,.009),.016)
    }
    for (const [a,b,w] of [[-1.319,-.422,.1],[.104,.149,.092],[1.216,1.0,.066]]) {
      grid(trim,black,1,6,(u,v) => pane(s,mix(a,b,v)+w*u,v,.005))
    }
    grid(paint,ivory,6,6,(u,v) => pane(s,mix(1.48-.396*v,2.19-.016*v,u),v,.015))
    for (let k=0;k<3;k++) {
      const z = 1.521+k*.078
      const a = pane(s,z,.155,.021), b = pane(s,z-.136,.67,.025)
      rod(trim,carbon,a,b,.019)
    }
    // Two rows of seats visible through the laminated glass.
    for(const z of [.14,1.04]){
      box(trim,carbon,[s*.395,1.172,z],[.49,.36,.14],.06,[.16,0,0])
      box(trim,iron,[s*.395,1.414,z+.041],[.274,.157,.125],.041)
      box(paint,orange,[s*.395,1.38,z+.041],[.277,.013,.129],.006)
    }
  }
  for (let k=0;k<7;k++) {
    const z = 1.563+k*.074
    const h = roof(z)
    for (const s of sides) {
      rod(trim,carbon,[0,h+.034,z],[s*.42,h+.031,z],.0025,4)
      rod(trim,carbon,[s*.42,h+.031,z],[s*.704,h+.016,z],.0025,4)
    }
  }
  // The high brake strip stays on the hatch when the wing retracts.
  box(brake,0xff2415,[0,1.54,1.389],[.771,.021,.012],.005)
}

// The roof rack drops into the cabin after the projectors and antenna fold.
function roofRack({box,cyl},{trim,alloy,paint,lit,scan}){
  // Roof rails and a low recovery case strapped to transverse bars.
  for (const s of sides) {
    for (const z of [-.254,.983]) {
      box(trim,black,[s*.608,1.644,z],[.102,.099,.168],.029)
    }
    box(alloy,iron,[s*.608,1.696,.36],[.064,.04,1.443],.02)
  }
  for (const z of [.04,.872]) box(trim,carbon,[0,1.704,z],[1.226,.044,.069],.021)
  box(trim,black,[-.127,1.769,.532],[.817,.112,.664],.044)
  box(trim,iron,[-.127,1.823,.532],[.806,.052,.648],.024)
  for (let k=0;k<8;k++) box(trim,carbon,[-.444+k*.092,1.846,.535],[.04,.018,.572],.009)
  for (const x of [-.42,.161]) {
    box(paint,orange,[x,1.786,.532],[.047,.153,.671],.02)
    box(alloy,carbon,[x,1.786,.872],[.07,.068,.027],.01)
    box(alloy,silver,[x,1.792,.887],[.047,.035,.009])
  }
  box(trim,carbon,[.438,1.735,.832],[.272,.05,.275],.02)
  cyl(alloy,iron,[.438,1.78,.83],.114,.079)
  cyl(scan,0x72fdff,[.438,1.827,.83],.111,.023)
  cyl(paint,ivory,[.438,1.856,.83],.114,.036)
  box(trim,black,[0,1.728,-.302],[1.134,.109,.111],.032)
  for (let k=0;k<12;k++) {
    box(lit,0xfff4d9,[(k-5.5)*.088,1.725,-.361],[.068,.047,.015],.007)
  }
  cyl(trim,black,[-.643,1.681,1.017],.032,.069)
}

// Backlit chevrons, wraparound running lights, skid plates and recovery eyes.
function ends({ box, rod, grid }, { paint, trim, alloy, lit, tail }) {
  box(trim,black,[0,1.009,2.379],[1.838,.218,.118],.057)
  box(trim,black,[0,.886,-2.369],[1.819,.194,.097],.048)
  box(tail,0xff2010,[0,1.051,2.442],[1.696,.028,.012],.006)
  box(tail,0xff2114,[0,1.018,2.442],[1.655,.011,.009])
  box(lit,0xd8f5ff,[0,.912,-2.422],[1.624,.018,.015],.006)
  box(trim,carbon,[0,.774,2.404],[.433,.133,.034],.016)
  box(alloy,black,[0,.776,2.425],[.355,.099,.012],.006)
  for (const s of sides) {
    rod(alloy,silver,[s*.058,.951,2.441],[0,.994,2.441],.009)
    rod(alloy,silver,[s*.058,.951,2.441],[s*.018,.951,2.441],.009)
    box(tail,0xff2914,[s*.856,1.018,2.432],[.046,.108,.021],.009,[0,0,-s*.17])
    box(tail,0xff2914,[s*.716,.964,2.44],[.279,.023,.013],.006)
    for (let k=0;k<6;k++) {
      box(tail,0xff2914,[s*(.547+k*.049),.987,2.44],[.019,.067,.013],0,[0,0,-s*.397])
    }
    for (let k=0;k<3;k++) {
      box(lit,0xe4faff,[s*(.604+k*.089),.866,-2.424],[.073,.047,.019],.009)
    }
    box(lit,0xe4faff,[s*.843,.89,-2.414],[.035,.102,.021],.01)
    for (const d of sides) {
      const tilt = [0,s*d*.591,0]
      const corner = d>0
        ? [[.818,2.435],[.88,2.432],[.952,2.368],[.991,2.289],[1.008,2.216],[.978,2.208]]
        : [[.812,2.411],[.863,2.399],[.924,2.343],[.969,2.25],[.989,2.199],[.969,2.189]]
      const y = d>0 ? 1.011 : .886
      const profile = [[-.094,-.045],[-.091,-.006],[-.077,0],[.076,0],[.092,-.009],[.097,-.052]]
      grid(trim,black,5,5,(u,v,i,j) => {
        const [x,z] = corner[i], [h,diff] = profile[j]
        return [s*(x+diff),y+h*(1-.226*u),d*(z+diff)]
      })
      grid(d>0?tail:lit,d>0?0xff2010:0xfff6e3,4,1,(u,v,i) => {
        const [x,z] = corner[i]
        return [s*(x+.006),(d>0?1.051:.912)+(v-.5)*.025,d*(z+.006)]
      })
      box(trim,carbon,[s*.774,.694,d*2.373],[.271,.351,.123],.057,tilt)
      for (let k=0;k<4;k++) {
        box(trim,black,[s*.806,.652+k*.042,d*2.419],[.169,.021,.014],0,tilt)
      }
      box(trim,carbon,[s*.891,.425,d*2.185],[.172,.186,.302],.047,[0,.127*s*d,0])
    }
  }
  for (const d of sides) {
    box(trim,carbon,[0,.466,d*2.283],[1.877,.284,.335],.089)
    box(trim,black,[0,.491,d*2.426],[1.66,.123,.07],.033)
    box(alloy,iron,[0,.353,d*2.293],[1.255,.091,.34],.044,[-d*.346,0,0])
    box(trim,black,[0,.294,d*2.051],[1.261,.097,.309],.043)
    for (let k=-3;k<=3;k++) {
      box(trim,black,[k*.124,.359,d*2.399],[.047,.063,.135],.018,[-d*.346,0,0])
    }
    for (const s of sides) {
      box(paint,orange,[s*.605,.483,d*2.462],[.144,.082,.045],.022)
      box(trim,black,[s*.605,.483,d*2.486],[.091,.04,.01],.005)
      box(lit,d>0?0xff3723:0xffffdc,[s*.755,.573,d*2.445],[.133,.029,.012],.006)
    }
  }
  box(trim,black,[0,.713,-2.383],[1.298,.224,.079],.039)
  for (let i=0;i<3;i++) box(trim,carbon,[0,.666+i*.046,-2.422],[1.197,.018,.009])
  // A tiny geometric 07 registration mark, legible without texture loading.
  for (const x of [-.065,-.019]) box(lit,0xb6ced5,[x,.776,2.433],[.012,.067,.006])
  for (const y of [.747,.805]) box(lit,0xb6ced5,[-.042,y,2.433],[.046,.011,.006])
  box(lit,0xb6ced5,[.049,.805,2.433],[.057,.011,.006])
  box(lit,0xb6ced5,[.058,.775,2.433],[.012,.064,.006],0,[0,0,-.464])
}

function makeRoofGear(coach,rack,{trim,alloy,paint,lit}){
  const antenna=batch()
  antenna.rod(trim,carbon,[0,0,0],[.009,.291,.078],.007)
  const mast=antenna.bake('Antenna')
  mast.position.set(-.643,1.712,1.017)
  rack.add(mast)
  const lamps=sides.map(s=>{
    const {box,cyl,bake}=batch()
    const x=0,y=0,z=0,face=[PI/2,0,0]
    box(trim,black,[x,-.183,z],[.39,.046,.116],.016)
    for(const d of sides){
      box(alloy,iron,[x+d*.172,y-.088,z],[.031,.205,.086],.013)
      cyl(alloy,silver,[x+d*.186,y,z],.033,.035,[0,0,PI/2],8)
      cyl(paint,orange,[x+d*.204,y,z],.019,.011,[0,0,PI/2],6)
    }
    cyl(trim,carbon,[x,y,z],.154,.175,face,32)
    cyl(alloy,iron,[x,y,z+.104],.115,.059,face,24,.149)
    for(let i=-3;i<=3;i++)
      box(trim,black,[x+.032*i,y,z+.143],[.015,.21-.011*i*i,.033],.006)
    cyl(alloy,silver,[x,y,z-.069],.164,.048,face,32)
    cyl(trim,black,[x,y,z-.103],.157,.044,face,32)
    cyl(lit,0x9cddff,[x,y,z-.126],.134,.009,face,32)
    cyl(alloy,carbon,[x,y,z-.131],.123,.008,face,32)
    for(let i=0;i<7;i++){
      const a=i*PI/3, r=i===6?0:.076
      const u=x+r*cos(a),v=y+r*sin(a)
      cyl(alloy,silver,[u,v,z-.136],.037,.012,face,12)
      cyl(lit,0xedfcff,[u,v,z-.144],.029,.009,face,16)
    }
    const lamp=bake('Folding projector')
    lamp.position.x=s*roofLight.x
    lamp.scale.set(.63,.63,.55)
    rack.add(lamp)
    return lamp
  })
  // Low-profile versions of the door panels. Each section seats separately
  // in a rubber surround, leaving room for the glass shutters to pass.
  const panels=[]
  function deckPanels(roof){
    const columns=2,rows=roof?1:2
    const width=(roof?1.505:1.69)/columns,depth=roof?1.68:.475
    const pitch=roof?0:-.078
    const h=width/2,d=depth/2
    const panel=batch()
    panel.box(trim,black,[0,-.047,0],[width,.146,depth],.034)
    panel.box(alloy,0x536170,[0,.018,0],[width-.012,.11,depth-.016],.047)
    panel.box(trim,carbon,[0,.077,0],[width-.091,.041,depth-.151],.019)
    for(const x of sides)for(const z of sides){
      const corner=[x*(h-.064),.073,z*(d-.051)]
      panel.cyl(trim,black,corner,.022,.009,undefined,12)
      panel.cyl(alloy,silver,[corner[0],.082,corner[2]],.015,.013,undefined,8)
    }
    const rake=roof?.26:.39
    for(let i=-1;i<=1;i++){
      const x=i*width*.154
      panel.box(trim,black,[x,.1,0],[.042,.012,depth*.413],.006,[0,rake,0])
      panel.box(alloy,iron,[x+.019,.105,-.008],[.006,.005,depth*.375],0,[0,rake,0])
    }
    if(roof){
      panel.box(paint,0xbc4325,[h-.03,.076,0],[.018,.013,depth-.24],.006)
    }else panel.box(paint,0xbc4325,[0,.075,-d+.048],[width-.218,.013,.02],.006)
    const tile=panel.bake(roof?'Roof armor':'Hood armor')
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      const plate=tile.clone()
      const x=(col-(columns-1)/2)*width
      const y=roof?1.685:1.176+row*depth*sin(pitch)
      const z=roof?.384:-1.586-row*depth*cos(pitch)
      plate.scale.set(x<0?-1:1,roof?.44:.57,1)
      const start=(roof?.48:.08)+row*.089+Math.abs(x)*.065
      panels.push({plate,x,y,z,pitch,start,roof})
      coach.add(plate)
    }
  }
  deckPanels(false)
  deckPanels(true)
  const shutters=[]
  function cover(name,count,width,depth,z0,y0,pitch,start){
    const segment=batch(),w=width/2
    segment.box(trim,black,[0,0,0],[width,.055,depth+.012],.019)
    segment.box(alloy,0x526273,[0,.025,0],[width-.025,.053,depth-.014],.022)
    segment.box(trim,carbon,[0,.052,0],[width-.34,.017,depth-.067],.007)
    for(const s of sides){
      segment.box(alloy,iron,[s*.29,.062,0],[.42,.01,.024],.004)
      segment.cyl(alloy,silver,[s*(w-.071),.055,0],.017,.013,undefined,6)
      segment.box(paint,0xcf511e,[s*(w-.144),.056,0],[.032,.012,depth-.029],.004)
    }
    const proto=segment.bake(name)
    for(let k=0;k<count;k++){
      const plate=proto.clone()
      if(name==='Windshield armor'){
        // The windshield widens from the roof header towards the hood.
        plate.scale.set(1+.022*k,.6,1)
      }
      coach.add(plate)
      shutters.push({plate,k,depth,z0,y0,pitch,start})
    }
  }
  cover('Windshield armor',6,1.476,.184,-.495,1.627,-.444,.25)
  cover('Rear glass armor',5,1.53,.212,2.157,1.259,.43,.42)
  return a=>{
    const fold=THREE.MathUtils.smoothstep(a,0,.35)
    mast.rotation.z=-fold*1.52
    const stow=THREE.MathUtils.smoothstep(a,.28,.52)
    rack.position.y=-.29*stow
    rack.visible=stow<1
    for(const lamp of lamps){
      lamp.rotation.x=-1.51*fold
      lamp.position.y=1.894-.113*fold
      lamp.position.z=roofLight.z+.204*fold
    }
    for(const {plate,x,y,z,pitch,start,roof} of panels){
      const lift=THREE.MathUtils.smoothstep(a,start,start+.29)
      plate.visible=lift>0
      if(!plate.visible)continue
      const settle=THREE.MathUtils.smoothstep(lift,.68,1)
      plate.position.set(x,y-.13*(1-lift)+.012*(lift-settle),z)
      if(roof)plate.rotation.z=Math.sign(x)*.12*(1-lift)
      else plate.rotation.x=pitch+.11*(1-lift)
    }
    for(const {plate,k,depth,z0,y0,pitch,start} of shutters){
      const slide=THREE.MathUtils.smoothstep(a,start,.99)
      plate.visible=slide>0
      if(!plate.visible)continue
      if(plate.name==='Windshield armor'){
        // Feed each rigid slat down the glass from the recess at the roof edge.
        const travel=depth*(k-6*(1-slide))
        plate.visible=travel>=-depth
        const feed=THREE.MathUtils.smoothstep(travel,-depth,0)
        const tilt=mix(.18,pitch,feed)
        const edge=Math.max(0,travel+depth*.5)
        plate.position.set(0,y0+sin(pitch)*edge-sin(tilt)*depth*.5-.066*(1-feed),
          z0-cos(pitch)*edge+cos(tilt)*depth*.5)
        plate.rotation.x=tilt
        continue
      }
      const travel=depth*k*slide
      plate.position.set(0,y0+sin(pitch)*travel+(.022*k-.21)*(1-slide),z0-cos(pitch)*travel)
      plate.rotation.x=pitch+.18*(1-slide)
    }
  }
}

function makeArmor(coach,{trim,paint,alloy,lit}){
  const modules=sides.map(s=>{
    const mirror=batch(),door=batch(),guard=batch()
    mirror.rod(trim,black,[s*.886,1.147,-.873],[s*1.055,1.222,-.902],.027)
    mirror.box(trim,black,[s*1.055,1.233,-.907],[.219,.11,.15],.042,[0,s*.21,0])
    mirror.box(paint,ivory,[s*1.059,1.258,-.916],[.223,.064,.144],.031,[0,s*.21,0])
    mirror.box(alloy,silver,[s*1.064,1.23,-.84],[.172,.074,.012],.006,[0,s*.21,0])
    mirror.box(lit,0xffb043,[s*1.147,1.224,-.976],[.03,.014,.038],.006)
    const mount=new THREE.Group(),housing=mirror.bake('Mirror')
    housing.position.set(-s*.886,-1.147,.873)
    mount.add(housing)
    mount.name='Mirror mount'
    door.box(trim,black,[0,0,0],[.128,.69,1.84],.055)
    for(const z of [-.598,0,.598]){
      door.box(alloy,0x536170,[s*.062,.014,z],[.114,.613,.58],.048)
      door.box(trim,carbon,[s*.12,.015,z],[.041,.457,.525],.018)
      for(const y of [-.245,.27])for(const d of sides)
        door.cyl(alloy,silver,[s*.119,y,z+d*.207],.019,.017,[0,0,PI/2],8)
      for(let i=-1;i<=1;i++)
        door.box(trim,black,[s*.142,.014,z+i*.091],[.011,.237,.039],.005,[.39,0,0])
    }
    door.box(paint,0xbc4325,[s*.121,-.246,0],[.019,.026,1.37],.007)
    guard.box(trim,black,[0,0,0],[1.935,.52,.154],.057)
    for(const d of sides){
      guard.box(alloy,0x596676,[d*.584,0,s*.066],[.754,.437,.114],.049)
      guard.box(trim,carbon,[d*.578,0,s*.12],[.65,.331,.048],.022)
      for(let i=0;i<4;i++)guard.box(trim,black,[d*(.389+.113*i),0,s*.145],[.047,.214,.018],.006,[0,0,d*.35])
      guard.box(paint,0xbc4325,[d*.572,-.196,s*.117],[.532,.015,.016],.004)
    }
    for(const y of [-.08,0,.08])guard.box(alloy,iron,[0,y,s*.083],[.337,.047,.04],.012)
    const side=door.bake('Door armor'),end=guard.bake('Bumper armor')
    coach.add(mount,side,end)
    return {s,mount,side,end}
  })
  return (a,guards)=>{
    const step=THREE.MathUtils.smoothstep
    const fold=step(a,0,.39)
    for(const {s,mount,side,end} of modules){
      const sideTravel=Math.max(a,guards?.[s<0?'left':'right']?.open||0)
      const endTravel=Math.max(a,guards?.[s<0?'front':'rear']?.open||0)
      const out=step(sideTravel,.13,.59),up=step(sideTravel,.38,.93),seal=step(endTravel,.49,1)
      mount.rotation.y=-s*fold*1.52
      mount.position.set(s*(.886-.16*fold),1.147-.16*fold,-.873)
      mount.visible=fold<1
      side.visible=out>0
      side.position.set(s*(.81+.216*out),.454+.31*up,.012)
      side.scale.y=.15+.85*up
      end.visible=seal>0
      end.position.set(0,.535+(s>0?.366:.277)*seal,s*(2.29+.206*step(endTravel,.49,.81)))
      end.scale.y=.23+.77*seal
    }
  }
}

function makeSpoiler({paint,trim,alloy,tail,ion}){
  const root=new THREE.Group()
  root.name='Active spoiler'
  root.position.set(0,1.235,1.78)
  const base=batch(),lift=batch()
  for(const s of sides){
    const x=s*.17
    base.box(trim,carbon,[x,.07,.09],[.118,.31,.204],.019,[.51,0,0])
    base.box(alloy,iron,[x,.192,.16],[.134,.07,.221],.012,[.51,0,0])
    lift.box(alloy,silver,[x,.253,.196],[.065,.207,.118],.013,[.51,0,0])
    lift.box(trim,carbon,[x,.332,.239],[.098,.077,.195],.013)
    lift.cyl(paint,orange,[x,.327,.255],.034,.107,[0,0,PI/2],16)
  }
  root.add(base.bake('Strut sockets'))
  const pistons=lift.bake('Lift pistons')
  root.add(pistons)
  const center=batch()
  center.box(trim,carbon,[0,0,0],[1.76,.105,.388],.03)
  center.box(paint,ivory,[0,.052,-.024],[1.73,.018,.314],.009)
  center.box(tail,0xe82a14,[0,.006,.195],[1.63,.014,.009],.004)
  const blade=center.bake('Aerofoil')
  pistons.add(blade)
  // Vertical pivots sweep the tips through local +Z, behind the car.
  const hinges=sides.map(s=>{
    const hub=batch(),panel=batch(),fin=batch()
    const axle=[s*.835,-.067,0]
    hub.cyl(alloy,iron,axle,.087,.064,undefined,24)
    hub.cyl(trim,black,[axle[0],-0.103,axle[2]],.074,.027,undefined,24)
    hub.cyl(paint,orange,[axle[0],-0.121,axle[2]],.048,.011,undefined,24)
    hub.cyl(alloy,silver,[axle[0],-0.13,axle[2]],.027,.008,undefined,6)
    blade.add(hub.bake('Hinge bearing'))
    panel.cyl(alloy,silver,[0,0,0],.097,.052,undefined,24)
    panel.box(alloy,iron,[s*.089,0,0],[.162,.057,.194],.018)
    panel.box(trim,carbon,[s*.307,0,0],[.54,.064,.339],.021)
    panel.box(paint,ivory,[s*.32,.032,0],[.409,.011,.281],.005)
    panel.box(paint,orange,[s*.516,0,0],[.042,.077,.34],.008)
    panel.box(ion,0x53efff,[s*.292,0,.171],[.399,.014,.009],.004)
    for(let k=0;k<3;k++)panel.box(trim,iron,[s*(.174+k*.059),.039,0],[.026,.006,.203],.002,[0,s*.32,0])
    fin.box(trim,carbon,[-s*.129,0,0],[.258,.033,.31],.012)
    fin.box(paint,orange,[-s*.232,0,0],[.052,.039,.306],.007)
    for(const d of sides)panel.box(alloy,iron,[s*.58,-.03,d*.14],[.072,.063,.053],.011)
    fin.cyl(alloy,silver,[0,0,0],.024,.334,[PI/2,0,0],14)
    const hinge=panel.bake('Folding panel'),tip=fin.bake('Winglet')
    hinge.position.set(s*.835,-.101,0)
    tip.position.set(s*.609,-.055,0)
    hinge.add(tip)
    blade.add(hinge)
    return {s,hinge,tip}
  })
  return {root,update(f,cycle){
    const step=(start,end)=>THREE.MathUtils.smoothstep(cycle,start,end)
    // The main blade can dock only after its extensions have swung back in.
    const open=Math.max(step(0,.11),1-THREE.MathUtils.smoothstep(f,.002,.48))
    root.visible=open>.001
    root.scale.set(.72+.28*open,open,.58+.42*open)
    // One reversible timeline: leave the recess, swing out, level, then flip.
    const raise=step(0,.11),unfold=step(.11,.53),lock=step(.53,.62)
    const flip=step(.66,1)
    pistons.position.set(0,.009*raise,.012*raise)
    blade.position.set(0,.362,.245)
    blade.rotation.x=-.065-.018*lock
    for(const {s,hinge,tip} of hinges){
      hinge.rotation.y=-s*PI*(1-unfold)
      hinge.visible=cycle>0
      hinge.position.y=-.105*raise*(1-lock)
      // The fin stays flat under the moving panel until its outboard axle is level.
      tip.rotation.z=s*(1.5*PI-.105)*flip
    }
  }}
}

// A pair of tapered shells seated on the rim, following the same radii as the
// exhaust bands. The local X axle is tangent to the cowling at the front seam.
function makeFlap(side,{paint,trim,alloy,lit}){
  const plate=batch(),upper=side>0
  const rootRadius=.306, length=upper?.318:.279
  const radius=z=>{
    if(z<.05)return mix(.296,.293,z/.05)
    if(z<.174)return mix(.293,.281,(z-.05)/.124)
    return mix(.281,.253,Math.min(1,(z-.174)/.065))
  }
  function skin(u,v,depth=0){
    const w=2*u-1
    const a=w*(upper?.65:.56)*(1-.26*v*v)-(upper?.092:0)
    const z=v*length*(1-.18*w*w)
    const r=radius(z)+.006+depth
    return [r*sin(a),side*(r*cos(a)-rootRadius),z]
  }
  // Curved outer skin and inset graphite lining, joined along the swept edges.
  const band=(mat,color,from,to,depth,n)=>plate.grid(mat,color,16,n,(u,t)=>skin(u,mix(from,to,t),depth))
  band(paint,ivory,0,.79,.012,14)
  band(paint,orange,.79,.93,.012,3)
  band(trim,carbon,.93,1,.012,2)
  band(trim,carbon,0,1,0,18)
  for(const edge of [0,1]){
    plate.grid(alloy,iron,18,1,(v,t)=>skin(edge,v,t*.012))
    plate.grid(alloy,iron,16,1,(u,t)=>skin(u,edge,t*.012))
  }
  // The leading hinge nests between cooling slots. Amber chevrons face aft
  // only when the panel swings up, leaving the closed shell unlit.
  plate.cyl(alloy,iron,[0,0,0],.015,.158,[0,0,PI/2],12)
  for(const d of sides){
    plate.cyl(alloy,silver,[d*.077,0,0],.018,.025,[0,0,PI/2],12)
    for(const v of [.44,.63,.82]){
      plate.grid(v===.82?lit:alloy,v===.82?0xffa336:silver,6,1,(u,t)=>
        skin(.5+d*.335*u,v-.095*u+t*.055,-.002))
    }
  }
  const flap=plate.bake(upper?'Steering flap':'Reverse deflector')
  flap.position.set(0,side*rootRadius,.31)
  return flap
}

function makeWing({ paint, trim, alloy, lit, ion }) {
  const wing = batch()
  let grid = wing.grid
  function foil(u, v, upper = true, offset = 0) {
    const chord = mix(1.61,.814,u)
    const y = .554+u*.334+(upper?1:-1)*(.013+.093*sin(Math.sqrt(v)*PI))*(1-u*.35)
    return [u*1.832, y + offset, -.871+u*1.552+chord*v]
  }
  for (const up of [true,false]) {
    grid(paint,ivory,4,10,(u,v) => foil(u,v,up))
    for (const [v,h,color] of [[0,.108,carbon],[.807,.193,carbon],[.174,.04,orange]]) {
      grid(paint,color,4,5,(u,t) => foil(u,v+h*t,up,up?.008:-.008))
    }
  }
  for (const v of [0, 1]) {
    grid(trim,carbon,1,1,(u,h) => foil(u,v,!!h))
  }
  grid(paint,orange,2,4,(u,v) => foil(.684+.116*u,.23+v*.51,true,.01))
  grid(ion,0x93faff,1,1,(u,v) => foil(.141+.632*u,.91+v*.045,true,.011))
  const nacelle = batch()
  const { box, cyl, bake } = nacelle
  grid = nacelle.grid
  // The engine cowling has a dark annular intake, copper compressor ring,
  // cooling gaps and an illuminated inner bell at the exhaust.
  const axis = [PI/2,0,0]
  const x = 1.853, y = .882
  for (const [z,r1,r2,h,mat,c] of [
    [.332,.265,.231,.104,alloy,iron], [.577,.319,.265,.388,paint,ivory],
    [.838,.32,.319,.134,paint,orange], [1.133,.293,.319,.455,paint,ivory],
    [1.422,.281,.293,.123,alloy,iron], [1.526,.24,.281,.086,trim,carbon],
    [1.575,.253,.253,.072,alloy,iron], [1.645,.227,.248,.082,trim,carbon],
    [1.683,.214,.227,.032,ion,0x56eaff]
  ]) cyl(mat,c,[x,y,z],r1,h,axis,32,r2,true)
  cyl(trim,black,[x,y,.33],.254,.037,axis)
  cyl(trim,black,[x,y,1.633],.227,.025,axis)
  cyl(ion,0xbaffff,[x,y,1.668],.166,.047,axis)
  cyl(ion,0x77efff,[x,y,1.514],.252,.039,axis)
  for (let k=0;k<14;k++) {
    const a = k*TAU/14
    box(alloy,iron,[x+.139*cos(a),y+.139*sin(a),.305],[.162,.032,.042],0,[0,0,a+.21])
    box(trim,black,[x+.304*cos(a),y+.304*sin(a),1.217],[.021,.041,.171],0,[0,0,a])
  }
  cyl(alloy,iron,[x,y,.271],.084,.122,axis,20,.022)
  // Canted stabilizer with orange tip
  for (const side of sides) {
    for (const [v,w,color] of [[0,.69,ivory],[.69,.24,orange],[.93,.07,black]]) {
      grid(paint,color,2,1,(u,t) => {
        const h = v+w*t
        return [x+.126+h*.258+side*.019,1+h*.596,.717+.488*h+u*(.645-.376*h)]
      })
    }
  }
  box(lit,0xffdd9d,[x+.387,1.594,1.462],[.042,.038,.062],.014)
  const assembly=wing.bake('Wing')
  const pivot=new THREE.Group()
  pivot.name='Thrust pivot'
  pivot.position.set(x,y,1)
  const motor=bake('Vector nacelle')
  motor.position.copy(pivot.position).negate()
  for(const side of sides){
    const flap=makeFlap(side,{paint,trim,alloy,lit})
    flap.position.add(pivot.position)
    motor.add(flap)
  }
  pivot.add(motor)
  assembly.add(pivot)
  return assembly
}

function makeGlowTexture() {
  const n = 64, pixels = new Uint8Array(n*n*4)
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const radius = Math.hypot((i+.5)/n-.5,(j+.5)/n-.5)*2
    const power = Math.max(0,1-radius)**3
    pixels.set([255,255,255,Math.round(255*power)],4*(i+n*j))
  }
  const map = new THREE.DataTexture(pixels,n,n)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function createVehicle() {
  function surface(metalness,roughness,envMapIntensity) {
    return new THREE.MeshStandardMaterial({
      vertexColors:true, side:THREE.DoubleSide, metalness, roughness, envMapIntensity
    })
  }
  function diode() {
    return new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false})
  }
  const materials = {
    paint:surface(.24,.285,1.01), trim:surface(.13,.65,.68), alloy:surface(.64,.35,1.18),
    glass:Object.assign(surface(.18,.15,.72),{name:'Canopy',transparent:true,opacity:.46,depthWrite:false}), lit:diode(), tail:diode(), brake:diode(), ion:diode(), scan:diode()
  }
  const root = new THREE.Group()
  root.name = 'Expedition 07'
  const body = batch()
  shell(body,materials)
  cabin(body,materials)
  ends(body,materials)
  const coach = body.bake('Coachwork')
  root.add(coach)
  const carrier=batch(),roofMaterials={...materials,lit:diode()}
  roofRack(carrier,roofMaterials)
  const rack=carrier.bake('Retracting roof rack')
  coach.add(rack)

  const map = makeGlowTexture()
  function glow(parent,color,position,w,h,power) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map,color,opacity:power,transparent:true,blending:THREE.AdditiveBlending,
      depthWrite:false,toneMapped:false
    }))
    sprite.position.set(...position)
    sprite.scale.set(w,h,1)
    parent.add(sprite)
    return sprite
  }
  const lidar = glow(rack,0x40efff,[.438,1.83,.91],.77,.74,0)
  const rear = [], engines = [], wheels = [], projectors=[]
  const tire = makeWheel(materials), wheelArmor=makeWheelArmor(materials)
  const pod = makeWing(materials)
  const shaft=new THREE.CylinderGeometry(1,.105,1,32,1,true).translate(0,.5,0).rotateX(-Math.PI/2)
  const haze=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.FrontSide,blending:THREE.AdditiveBlending,
    vertexShader:`
      varying float range;
      varying vec3 radial,eye;
      void main(){
        range=-position.z;
        radial=normalMatrix*vec3(position.xy,0.);
        vec4 v=modelViewMatrix*vec4(position,1.);
        eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float range;
      varying vec3 radial,eye;
      void main(){
        float edge=abs(dot(normalize(radial),normalize(eye)));
        float fog=pow(edge,1.45)*exp(-range*4.)*(1.-range);
        gl_FragColor=vec4(.55,.84,1.,fog*.36);
      }`
  })
  for (const s of sides) {
    rear.push(glow(coach,0xff1607,[s*.695,1.008,2.479],1.267,.779,.52))
    glow(coach,0xeaffff,[s*.702,.879,-2.471],1.24,.94,.79)
    glow(coach,0x72cfff,[s*.702,.879,-2.475],2.45,.098,.49)
    const beam=new THREE.Mesh(shaft,haze)
    beam.position.set(s*.705,.87,-2.45)
    beam.rotation.set(-.016,-s*.039,0)
    beam.scale.set(2.72,.98,46)
    root.add(beam)
    const lamp=new THREE.SpotLight(0xd2eeff,76,154,.174,.64,1.12)
    lamp.position.copy(beam.position)
    lamp.target.position.set(s*2.3,.24,-43)
    root.add(lamp,lamp.target)
    const {x,y,z,range,spread,drop}=roofLight
    const lens=glow(rack,0xaaddff,[s*x,1.894,z-.087],.62,.59,.79)
    const spot=new THREE.SpotLight(0xd5efff,roofLight.intensity,range,.098,.63,.86)
    projectors.push({spot,lens})
    spot.name='Roof spotlight'
    spot.position.set(s*x,y,z)
    spot.target.position.set(s*(x+spread*range),y-drop*range,z-range)
    root.add(spot,spot.target)
    const engine = pod.clone()
    const pivot=engine.getObjectByName('Thrust pivot')
    const plume = glow(pivot,0x47deff,[0,0,.745],1.89,1.89,.84)
    root.add(engine)
    engines.push({s,engine,plume,pivot,flap:pivot.getObjectByName('Steering flap'),bucket:pivot.getObjectByName('Reverse deflector')})
    for (const z of [-wheelZ,wheelZ]) {
      const pivot = new THREE.Group(), drum = tire.clone()
      drum.scale.x = s
      pivot.position.set(s*.885,tireR,z)
      const shield=wheelArmor.clone()
      shield.scale.x=s
      pivot.add(drum,shield)
      root.add(pivot)
      wheels.push({pivot,drum,front:z<0,s,shield,ring:shield.getObjectByName('Shield ring')})
    }
  }

  // Deployable twin tail units and the two wing-mounted afterburners.
  const jets=new THREE.Group()
  jets.name='Nitro'
  root.add(jets)
  const steel=new THREE.MeshStandardMaterial({color:0x465568,metalness:.86,roughness:.3})
  const dark=new THREE.MeshStandardMaterial({color:0x121a2a,metalness:.54,roughness:.46})
  const ion=new THREE.MeshBasicMaterial({color:0x99faff,toneMapped:false})
  const tube=new THREE.CylinderGeometry(.174,.133,.42,20).rotateX(Math.PI/2)
  const rim=new THREE.TorusGeometry(.15,.021,8,24)
  const disk=new THREE.CircleGeometry(.15,24)
  const jetGeo=new THREE.CylinderGeometry(1,1,1,32,24,true).translate(0,.5,0).rotateX(Math.PI/2)
  const jetMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    blending:THREE.AdditiveBlending,
    uniforms:{heat:{value:0},clock:{value:0},power:{value:0}},
    vertexShader:`
      uniform float clock;
      varying vec2 v;
      void main(){
        v=uv;
        float z=position.z;
        vec3 p=position;
        float pulse=sin(z*31.-clock*34.);
        p.xy*=pow(max(0.,1.-z),.62)*(1.+.11*pulse+.09*sin(uv.x*31.416+clock*13.+z*9.));
        #ifdef CENTER_PLUME
          // Flare beyond the lip while keeping the flame seated in the nozzle.
          p.xy*=1.+.24*smoothstep(.0,.16,z);
        #endif
        p.x+=z*.09*sin(z*17.-clock*22.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform float clock,power,heat;
      void main(){
        float z=v.y;
        float bands=sin(z*31.-clock*34.);
        float grain=sin(v.x*119.38+z*19.-clock*17.);
        vec3 tint=mix(vec3(.6,1.,1.),vec3(.015,.31,1.),smoothstep(.0,.42,z));
        tint=mix(tint,vec3(.48,.09,1.),smoothstep(.35,.94,z));
        vec3 amber=mix(vec3(1.,.79,.09),vec3(1.,.13,.005),smoothstep(.05,.85,z));
        gl_FragColor=vec4(mix(tint,amber,heat),power*(1.-z)*(.62+.13*bands+.13*grain));
      }`
  })
  const centerMat=jetMat.clone()
  centerMat.defines={CENTER_PLUME:1}
  centerMat.uniforms.heat.value=1
  const jetsData=[]
  for(const s of [-1,1,0])for(const wing of [false,true]){
    if(!s&&wing)continue
    const unit=new THREE.Group()
    if(!s){
      unit.name='Super thruster'
      const collar=batch()
      for(let k=0;k<12;k++){
        const a=k*TAU/12
        collar.box(materials.alloy,k%2?iron:carbon,[.163*cos(a),.163*sin(a),-.139],[.041,.063,.268],.008,[0,0,a])
        collar.box(materials.paint,orange,[.172*cos(a),.172*sin(a),-.057],[.028,.047,.029],.005,[0,0,a])
      }
      unit.add(collar.bake('Turbine collar'))
    }
    if(wing)engines.find(e=>e.s===s).pivot.add(unit)
    else jets.add(unit)
    if(!wing){
      for(const [shape,mat,z] of [[tube,steel,-.215],[disk,dark,0],[rim,steel,-.01],[rim,ion,.012]]){
        const part=new THREE.Mesh(shape,mat)
        part.position.z=z
        if(mat===ion)part.scale.setScalar(.77)
        unit.add(part)
      }
    }
    const halo=glow(unit,0x46cfff,[0,0,.08],1.46,1.46,1)
    const flames=[1,.54,.29].map(()=>{
      const flame=new THREE.Mesh(jetGeo,s?jetMat:centerMat)
      flame.frustumCulled=false
      unit.add(flame)
      return flame
    })
    jetsData.push({s,wing,unit,halo,flames})
  }
  // Jet geometry points along local +Z. Vent assemblies share one material per circuit.
  const liftMat=jetMat.clone(),reverseMat=jetMat.clone()
  const vents=[]
  function vent(parent,mat,x,y,z,reverse){
    const unit=new THREE.Group()
    unit.name=reverse?'Reverse nozzle':'Underbody nozzle'
    unit.position.set(x,y,z)
    // Mirrored nozzles cant out just enough to clear the front cowling.
    if(reverse)unit.rotation.y=PI-THREE.MathUtils.degToRad(12)
    else unit.rotation.x=PI/2
    const lip=new THREE.Mesh(rim,steel)
    const core=new THREE.Mesh(disk,ion)
    core.scale.setScalar(.8)
    unit.add(lip,core)
    const halo=glow(unit,0x4aeaff,[0,0,.08],1.07,1.07,.8)
    const flames=[1,.62,.32].map(()=>{
      const mesh=new THREE.Mesh(jetGeo,mat)
      mesh.frustumCulled=false
      unit.add(mesh)
      return mesh
    })
    parent.add(unit)
    vents.push({unit,reverse,flames,halo})
  }
  for(const s of sides){
    for(const z of [-1.03,1.03])vent(root,liftMat,.73*s,.285,z,false)
    const {pivot}=engines.find(e=>e.s===s)
    vent(pivot,reverseMat,.194,.064,-.746,true)
  }
  const spoiler=makeSpoiler(materials)
  coach.add(spoiler.root)
  const deploy=makeArmor(coach,materials)
  const roofGear=makeRoofGear(coach,rack,roofMaterials)
  const lamps=[]
  root.traverse(o=>{
    if(o.isLight||o.isSprite||o.material===haze)lamps.push(o)
  })
  const {glass}=materials
  const gold=new THREE.Color(0xff9d16)
  let darkened=false,keepDocked=false
  let spin = 0,rearSpin=0
  function update(dt, {speed=0,steer=0,brake=false,flight=0,time=0,scan=0,boost=0,burst=0,climb=0,flare=0,height=0,podSpan=flight,podTilt,wingCycle=boost,mode=2,armor=0,heat=0,burn=0,guards,parking=false,liftJet=0,reverseJet=0,flapLeft=0,flapRight=0,brakeFlap=0,targetHeight=0} = {}) {
    const silent=mode===5
    deploy(armor,guards)
    roofGear(armor)
    if(silent!==darkened){
      darkened=silent
      for(const lamp of lamps)lamp.visible=!silent
      for(const m of [materials.lit,materials.ion])m.color.setScalar(silent?0:1)
      glass.opacity=silent?1:.46
      glass.depthWrite=silent
      glass.color.setScalar(silent?.012:1)
      glass.envMapIntensity=silent?.025:.72
      glass.roughness=silent?.61:.15
    }
    const brightness=roofPower(mode,armor)
    roofMaterials.lit.color.setScalar(brightness)
    for(const {spot,lens} of projectors){
      spot.visible=lens.visible=brightness>0
      spot.intensity=roofLight.intensity*brightness
      lens.material.opacity=.79*brightness
    }
    const f = THREE.MathUtils.clamp(flight,0,1)
    // The lift servo deflects down on ascent and up on descent.
    if(podSpan>=.48)keepDocked=true
    else if(!silent&&!parking)keepDocked=false
    spoiler.update(keepDocked&&(silent||parking) ? .6 : Math.max(podSpan,armor*.6),wingCycle)
    const tilt=podTilt??f*mix(Math.tanh(climb/14)*.64,1.51,flare)
    const lift=flare*THREE.MathUtils.smoothstep(height,0,.34)
    const amber=targetHeight>0?0:1
    liftMat.uniforms.clock.value=reverseMat.uniforms.clock.value=time
    liftMat.uniforms.power.value=liftJet
    liftMat.uniforms.heat.value=amber
    const hovering=targetHeight>0
    const reversePower=reverseJet*Math.min(1,.22+brakeFlap*1.2)
    reverseMat.uniforms.power.value=reversePower*.77
    reverseMat.uniforms.heat.value=.94
    for(const {unit,reverse,flames,halo} of vents){
      const power=reverse?reversePower:liftJet
      unit.visible=!silent&&power>.035&&(reverse?podSpan>.6:height>.015)
      if(!unit.visible)continue
      const pulse=1+.061*sin(time*48+unit.position.x*4)+.04*sin(time*77)
      const length=reverse?power*2.15*pulse:Math.min(height+.26,power*(hovering?2.04:3.45)*pulse)
      halo.material.color.setHex(0x46cfff).lerp(gold,reverse?1:amber)
      halo.material.opacity=power*(reverse?.6:hovering?.72:1)
      flames.forEach((mesh,i)=>{
        const r=(reverse?.15:hovering?.113:.156)*(1-i*.31)*Math.min(1,power*3)
        mesh.scale.set(r,r,length*(1-.16*i))
      })
    }
    jets.visible=!silent&&boost>.035&&reverseJet<.05
    jetMat.uniforms.heat.value=heat
    ion.color.setHex(0x99faff).lerp(gold,heat)
    jetMat.uniforms.power.value=Math.max(boost,lift)
    centerMat.uniforms.power.value=.62*boost
    centerMat.uniforms.clock.value=jetMat.uniforms.clock.value=time
    for(const {unit,s,wing,halo,flames} of jetsData){
      unit.visible=wing?!silent&&f>.65&&(jets.visible||lift>.025):jets.visible&&(s!==0||burst>0)
      if(!unit.visible)continue
      if(wing)unit.position.set(0,0,.745)
      else unit.position.set(s*.605,s?.496:.594,2.42+(s?.42:.56)*boost)
      const power=wing?Math.max(boost,lift):boost
      const scale=(s===0?1.85:wing?1.65:1)*Math.min(1,power*2.4)
      unit.scale.set(scale,scale,s?1:1.45)
      halo.material.color.setHex(0x46cfff).lerp(gold,heat)
      halo.material.opacity=power
      const exhaust=power*(s===0?5.4:wing?mix(5.4,3.65,flare):3.55)*(1+.085*sin(time*43+s)+.05*sin(time*72))
      const length=flare>.5?Math.min(exhaust,height+(wing?.12:.4)):exhaust
      unit.rotation.set(wing?0:tilt*.58,wing?.034:s*.093,0)
      flames.forEach((flame,i)=>{
        const r=[.136,.078,.043][i]
        flame.scale.set(r,r,length*(1-i*.21))
      })
    }
    spin = (spin - speed*dt/tireR*(1-f)) % TAU
    rearSpin=(rearSpin-dt*burn*46)%TAU
    for (const wheel of wheels) {
      const {pivot,drum,front}=wheel
      deployWheelArmor(wheel,armor)
      pivot.position.y = tireR + f*.076
      pivot.rotation.y = front ? -.436*steer*(1-f) : 0
      drum.rotation.x = spin+(front?0:rearSpin)
    }
    coach.rotation.z = THREE.MathUtils.damp(coach.rotation.z, .032*steer*Math.min(1,Math.abs(speed)/16)*(1-f), 9,dt)
    coach.rotation.x = THREE.MathUtils.damp(coach.rotation.x, brake && speed>1 ? -.032*(1-f) : 0, 8,dt)
    for (const {s,engine,plume,pivot,flap,bucket} of engines) {
      const opening=s<0?flapLeft:flapRight
      flap.rotation.x=-1.44*opening
      bucket.rotation.x=1.18*brakeFlap
      pivot.rotation.x=tilt
      const span=Math.max(.001,podSpan)
      engine.visible=span>.002
      engine.position.x=s*(.48+.329*span)
      engine.scale.set(s*span,.66+.34*span,.72+.28*span)
      // Telescope the spar without flattening the engine as it slides in.
      pivot.scale.x=1/Math.max(.24,span)
      plume.material.color.setHex(0x47deff).lerp(gold,heat)
      plume.material.opacity = (1-reverseJet)*Math.min(f,span)*(.904+.071*sin(time*37))
    }
    for (const lamp of rear) lamp.material.opacity = brake ? 1 : .59
    materials.brake.color.setScalar(silent?0:brake ? 1 : .13)
    materials.tail.color.setScalar(silent?0:brake ? 1.55 : 1)
    materials.scan.color.setScalar(silent?0:.122+scan*.978)
    lidar.material.opacity = scan*(.82+.18*sin(time*21))
  }
  update(0)
  return { root, update, outlets:engines.map(e=>e.plume) }
}
