import * as T from 'three'
import {roofBeamGLSL,roofPower} from './lighting.js'
import skySrc from '../assets/sky.png'
import iceSrc from '../assets/ice.png'
import snowSrc from '../assets/snow.png'

// Panorama is in display space. The same angular projection is used in the ice and the sky.
const skyCode = `
uniform sampler2D pano;
uniform float t;
uniform float finale,night,storm;
vec3 whiteout(){return mix(vec3(.63,.745,.823),vec3(.097,.15,.227),night);}
uniform vec3 eye;
uniform vec2 dims;
float rnd(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(rnd(a),rnd(a+vec2(1,0)),b.x),mix(rnd(a+vec2(0,1)),rnd(a+1.),b.x),b.y);
}
vec3 skyCol(vec3 d, float blur){
  float az=atan(d.x,-d.z);
  float elev=asin(clamp(d.y,-1.,1.));
  float s=.365+az*.318309886;
  float v=.09+elev*1.51+eye.y*.00023;
  // A small vista shift during flight gives distant peaks depth at altitude.
  s+=dot(vec2(cos(az),sin(az)),eye.xz)*.000029;
  float mask=smoothstep(.33,.58,v);
  float x=s*12.566;
  float wave=sin(x*1.5-t*.081)*.020+sin(x*4.+t*.18+v*3.)*.005;
  vec2 uv=vec2(s+.011*sin(x*.5+t*.095)*mask,v+wave*mask);
  vec3 c=texture2D(pano,uv,blur).rgb;
  float green=max(c.g-c.r,0.)*mask;
  float filament=sin(uv.x*874.+t*.7+noise(vec2(x*24.-t*.6,v*2.))*4.);
  c+=green*vec3(.025,.10,.092)*(sin(x*3.+t*.45)+.24*filament);
  c=mix(c,vec3(.009,.033,.108)+max(c.b-.46,0.)*.55,smoothstep(.88,1.16,v));
  c*=vec3(.92,.97,1.);
  c=mix(vec3(.19,.36,.55),c,smoothstep(.066,.144,v));
  c*=.84+.16*smoothstep(.14,.55,v);
  // Green curtains brighten and shift towards violet after the survey.
  c+=green*finale*vec3(.55+.24*sin(t+x),.015,.35);
  c*=mix(vec3(1.),vec3(.135,.17,.29)+vec3(.33,.48,.44)*mask,night);
  return c;
}
float edge(){
  vec2 s=gl_FragCoord.xy/dims-.5;
  return 1.035-.46*dot(s,s);
}
`
const vertexShader=`
varying vec3 world;
varying vec4 clip;
void main(){
  world=(modelMatrix*vec4(position,1.)).xyz;
  clip=projectionMatrix*viewMatrix*vec4(world,1.);
  gl_Position=clip;
}`
const skyFrag=skyCode+`
varying vec3 world;
void main(){
  vec3 d=normalize(world-eye);
  vec3 col=skyCol(d,0.);
  if(night>.0){
    vec2 stars=d.xz/(.35+max(0.,d.y))*370.;
    float seed=rnd(floor(stars));
    col+=night*vec3(.72,.87,1.)*smoothstep(.09,.38,d.y)*step(.993,seed)*exp(-dot(fract(stars)-.5,fract(stars)-.5)*17.);
    float moon=distance(d,normalize(vec3(-.53,.35,-1.)));
    col+=night*vec3(.78,.91,1.)*(1.-smoothstep(.023,.024,moon)+.23*exp(-moon*18.));
  }
  // Occasional meteor. Direction is defined on the sky, independent of the camera.
  float n=floor(t/18.);
  float life=mod(t,18.);
  float a=rnd(vec2(n,7.))*4.-1.7;
  vec2 pt=vec2(atan(d.x,-d.z)-a,d.y-.52);
  vec2 tangent=normalize(vec2(1.,-.48));
  float along=dot(pt,tangent)-life*.36;
  float hit=abs(dot(pt,vec2(tangent.y,-tangent.x)));
  col+=vec3(.7,.94,1.)*exp(-hit*1900.)*smoothstep(-.21,0.,along)*step(along,0.)*
       smoothstep(0.,.27,life)*(1.-smoothstep(.65,1.05,life));
  col=mix(col,whiteout(),storm*(.96-.29*smoothstep(.03,.56,d.y)));
  gl_FragColor=vec4(col*edge()+(rnd(gl_FragCoord.xy)-.5)/300.,1.);
}`
const surfaceFrag=skyCode+`
uniform sampler2D fractures;
uniform sampler2D powder;
uniform sampler2D objects;
uniform vec3 car;
uniform vec2 forwardDir;
uniform vec4 radar;
uniform vec4 lights;
uniform float silent,heat,airborne,liftJet,overdrive;
${roofBeamGLSL}
varying vec3 world;
varying vec4 clip;
void main(){
  vec2 p=world.xz;
  vec3 ray=world-eye;
  float distanceToEye=length(ray);
  ray/=distanceToEye;
  vec2 uv=p/15.6;
  vec3 ice=texture2D(fractures,uv+vec2(.24,.71)).rgb;
  vec2 rot=mat2(.84,.542,-.542,.84)*p;
  vec3 detail=texture2D(fractures,rot*.166).rgb;
  float snow=texture2D(powder,vec2(.049,.084)*p).r;
  float small=texture2D(powder,rot*.63).r;
  float broad=noise(p*vec2(.013,.029));
  float f=noise(p*vec2(.042,.088))*.28+noise(p*vec2(.16,.52))*.13;
  float wind=broad*.54+f+.31*(snow-.56)+.105*(small-.5);
  float dust=smoothstep(.48,.70,wind);
  float frosted=mix(.035,.99,dust);
  float grazing=1.-abs(ray.y);
  vec3 incoming=reflect(ray,vec3(0.,1.,0.));
  vec2 perturb=vec2((snow-.57)*.052+(detail.r-.05)*.055,(small-.5)*.024+(ice.g-.12)*.066);
  perturb*=1.-.84*smoothstep(30.,110.,distanceToEye);
  vec3 reflected=skyCol(normalize(incoming+vec3(perturb,0.)),1.12+dust*1.9);
  reflected=mix(reflected,whiteout(),storm*.85);
  vec2 screen=clip.xy/clip.w*vec2(.5,-.5)+.5;
  vec4 obj=texture2D(objects,clamp(screen+perturb*.26,vec2(.001),vec2(.999)));
  if(obj.a>.015){
    vec3 lit=linearToOutputTexel(vec4(ACESFilmicToneMapping(obj.rgb),1.)).rgb;
    reflected=mix(reflected,lit,clamp(obj.a,0.,1.));
  }
  vec3 base=vec3(.018,.054,.124)+ice*.63+detail*.26;
  vec3 col=base+reflected*(.17+.52*grazing*grazing);
  vec3 frost=vec3(.39,.59,.79)*(.36+snow*.66+small*.32);
  col=mix(col,frost,frosted*.95);
  col+=vec3(.24,.48,.62)*smoothstep(.27,.78,ice.r)*.61;
  float a=atan(p.y,p.x),rad=length(p);
  float shore=525.+64.*sin(3.*a)+43.*cos(5.*a);
  float land=smoothstep(-7.,9.,rad-shore+15.*(broad-.5)+6.*(snow-.5));
  float road=min(abs(p.x+65.-78.*sin(p.y*.005)),abs(p.y-45.-88.*sin(p.x*.004)));
  road=min(road,abs(rad-1670.-142.*sin(a*3.)-64.*cos(a*5.)));
  float margin=road+.65*(snow-.5)+.27*(small-.5);
  float packed=1.-smoothstep(6.3,7.6,margin);
  float tracks=1.-smoothstep(.14,.34,abs(abs(road-3.2)-.91));
  float bank=exp(-pow(abs(margin-8.3),2.)*.5);
  vec3 field=vec3(.69,.81,.96)*(.6+.21*snow+.14*small+.16*broad+.085*f);
  field+=vec3(.11,.13,.14)*bank;
  vec3 path=vec3(.28,.37,.47)*(.47+.44*snow+.4*small+.23*broad-.22*tracks);
  path+=.095*smoothstep(.49,.76,wind)+.05*exp(-road*road);
  col=mix(col,mix(field,path,packed),land);
  // Haze layers near the horizon and swirling ground spindrift.
  float fog=1.-exp(-.00155*distanceToEye);
  vec3 haze=vec3(.196,.35,.51)+.042*noise(p*.007);
  col=mix(col,haze,fog);
  col*=.92*mix(vec3(1.),vec3(.135,.17,.29),night);
  vec2 rel=p-car.xz;
  vec2 at=vec2(dot(rel,vec2(-forwardDir.y,forwardDir.x)),dot(rel,forwardDir));
  float side=abs(at.x);
  float h=car.y;
  float lamp=max(0.,at.y-2.42);
  float axis=abs(side-.71-lamp*.039);
  float wash=exp(-pow(axis/(.47+.201*lamp+.18*h),2.))*exp(-lamp*.037);
  float beam=exp(-pow(axis/(.24+.076*lamp+.11*h),2.))*exp(-lamp*.014);
  // Project a low-beam cutoff with a short upsweep on the right.
  float reach=31.+4.3*smoothstep(-.35,1.35,at.x)-.06*side*side;
  float feather=max(.36,fwidth(lamp)*.53);
  float cutoff=1.-smoothstep(reach-feather,reach+feather,lamp);
  float apron=smoothstep(7.,20.,lamp)*(1.-smoothstep(4.,7.8,side));
  float shine=(wash*.39+beam*.34+apron*.27)*smoothstep(.12,2.3,lamp)*exp(-h*.18);
  shine*=(.045+.955*cutoff)*(1.-silent);
  // Compress highlights on reflective snow without changing the roof lamps.
  vec3 lowBeam=vec3(.76,.9,1.)*shine*(.27+.36*snow+.12*dust+.14*ice.g);
  col+=lowBeam*max(vec3(.18),1.-col*.87);
  // Keep the foreground cutoff readable. The projectors overlap beyond it.
  float farLight=roofBeam(at.x,-h,at.y)*(1.-silent)*exp(-h*.10);
  col+=vec3(.72,.89,1.)*farLight*(.17+.32*night)*(.52+.41*snow+.17*dust+.24*ice.g);
  vec2 adj=vec2(max(side-.55,0.),max(abs(at.y)-1.65,0.));
  float shade=exp(-dot(adj,adj)*1.8);
  col*=1.-shade*.84*exp(-h*.54);
  if(silent<.5){
  float nitro=exp(-abs(side-.605)*3.1-abs(at.y+3.65)*.85-h*.67);
  col+=mix(vec3(.04,.49,1.),vec3(1.,.32,.008),heat)*nitro*lights.z;
  float centerJet=exp(-side*2.15-abs(at.y+4.42)*.59-h*.67);
  col+=vec3(1.,.225,.032)*centerJet*overdrive;
  float red=exp(-abs(side-.71)*2.7-abs(at.y+2.73)*1.24-h*.58);
  col+=vec3(1.,.064,.006)*red*(.68+lights.x*.87);
  col+=mix(vec3(.07,.59,.94),vec3(1.,.36,.018),heat)*exp(-.38*dot(at,at)-h*.15)*lights.y;
  vec2 belly=abs(at)-vec2(.73,1.03);
  col+=vec3(1.,.41,.025)*liftJet*exp(-h*.31-dot(belly,belly)/(.42+.2*h));
  vec2 landingSpot=vec2(side-2.66,at.y+1.12);
  col+=vec3(1.,.39,.013)*lights.w*exp(-.28*h-dot(landingSpot,landingSpot)/(.54+.18*h));
  }
  if(radar.w>.01){
    float r=length(p-radar.xy)-radar.z;
    float band=exp(-abs(r)*2.)+.23*exp(-abs(r)*.15)*step(r,0.);
    float mesh=min(abs(fract(p.x*.1)-.5),abs(fract(p.y*.1)-.5));
    float grid=.33*(1.-smoothstep(.0,.012,mesh))*step(r,0.)*exp(-length(rel)*.009);
    float rings=0.;
    for(int i=0;i<3;i++){
      float a=abs(r+float(i)*14.);
      rings+=exp(-a/(.52+distanceToEye*.004))*(1.-float(i)*.27);
    }
    col+=mix(vec3(.14,.94,1.),vec3(.95,.094,.122),silent)*radar.w*mix(band+grid,rings,airborne);
  }
  float rim=smoothstep(2555.,2600.,length(p))*(1.-smoothstep(20.,140.,distanceToEye));
  col+=vec3(.32,.145,.06)*rim*(.6+.4*sin(length(p)*2.));
  float mist=1.-exp(-.000135*distanceToEye*distanceToEye);
  col=mix(col,whiteout(),mist*storm*.965);
  gl_FragColor=vec4(col*edge()+(rnd(gl_FragCoord.xy)-.5)*.009,1.);
}`

export async function createIce(scene,renderer){
  const loader=new T.TextureLoader()
  const [sky,ice,snow]=await Promise.all([skySrc,iceSrc,snowSrc].map(x=>loader.loadAsync(x)))
  for(const tex of [sky,ice,snow]){
    tex.wrapS=T.MirroredRepeatWrapping
    tex.wrapT=tex===sky?T.ClampToEdgeWrapping:T.MirroredRepeatWrapping
    tex.anisotropy=4
  }
  const mirrorCam=new T.PerspectiveCamera()
  const target=new T.WebGLRenderTarget(2,2,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType})
  const uniforms={
    pano:{value:sky},fractures:{value:ice},powder:{value:snow},objects:{value:target.texture},
    roofIntensity:{value:0},overdrive:{value:0},storm:{value:0},night:{value:0},t:{value:0},finale:{value:0},eye:{value:new T.Vector3()},car:{value:new T.Vector3()},dims:{value:new T.Vector2()},
    forwardDir:{value:new T.Vector2()},radar:{value:new T.Vector4()},heat:{value:0},airborne:{value:0},liftJet:{value:0},silent:{value:0},lights:{value:new T.Vector4()}
  }
  const dome=new T.Mesh(new T.SphereGeometry(6350,48,32),new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader:skyFrag,side:T.BackSide,depthWrite:false,toneMapped:false
  }))
  dome.renderOrder=-50
  const ground=new T.Mesh(new T.PlaneGeometry(9800,9800).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader:surfaceFrag
  }))
  scene.add(dome,ground)
  // Supply image-based lighting to the rover, windows, ice and metalwork.
  const env=document.createElement('canvas')
  env.width=2048;env.height=1024
  const ctx=env.getContext('2d')
  ctx.fillStyle='#031328';ctx.fillRect(0,0,2048,1024)
  ctx.drawImage(sky.image,0,0,sky.image.width,sky.image.height*.917,0,266,1024,246)
  ctx.save();ctx.translate(2048,0);ctx.scale(-1,1);ctx.drawImage(env,0,0,1024,512,0,0,1024,512);ctx.restore()
  const grad=ctx.createLinearGradient(0,512,0,1024);grad.addColorStop(0,'#769fc4');grad.addColorStop(.24,'#39698a');grad.addColorStop(1,'#233d56')
  ctx.fillStyle=grad;ctx.fillRect(0,512,2048,512)
  const light=new T.CanvasTexture(env)
  light.mapping=T.EquirectangularReflectionMapping;light.colorSpace=T.SRGBColorSpace
  scene.environment=light
  const dir=new T.Vector3(),up=new T.Vector3()
  const black=new T.Color(0)
  function render(camera,p,time,hidden,finale,quality){
    const u=uniforms
    dome.position.copy(camera.position)
    u.eye.value.copy(camera.position);u.t.value=time
    u.car.value.set(p.x,p.height,p.z);u.forwardDir.value.set(Math.sin(p.heading),-Math.cos(p.heading))
    u.radar.value.set(p.pulseX,p.pulseZ,p.pulse,p.scan*(1-T.MathUtils.smoothstep(p.pulse,214,310)))
    u.roofIntensity.value=roofPower(p.mode,p.armor)
    u.overdrive.value=p.burst?1:0
    u.heat.value=p.heat
    u.airborne.value=p.height>.1?1:0
    u.liftJet.value=p.liftJet
    u.silent.value=p.mode===5?1:0
    u.lights.value.set(p.brake?1:0,p.flight,p.boost,p.flare);u.finale.value=finale
    const size=renderer.getDrawingBufferSize(u.dims.value)
    const scale=quality*Math.min(1,1440/size.x)
    target.setSize(Math.round(size.x*scale),Math.round(size.y*scale))
    camera.updateMatrixWorld()
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix)
    mirrorCam.position.copy(camera.position);mirrorCam.position.y*=-1
    camera.getWorldDirection(dir);dir.y*=-1
    up.set(0,1,0).applyQuaternion(camera.quaternion)
    mirrorCam.up.set(-up.x,up.y,-up.z)
    mirrorCam.lookAt(dir.add(mirrorCam.position))
    ground.visible=dome.visible=false
    const restore=hidden.filter(o=>o.visible)
    for(const o of restore)o.visible=false
    renderer.setClearColor(black,0)
    renderer.setRenderTarget(target)
    renderer.render(scene,mirrorCam)
    renderer.setRenderTarget(null)
    ground.visible=dome.visible=true
    for(const o of restore)o.visible=true
    renderer.render(scene,camera)
  }
  return {render,ice,snow,night:uniforms.night,storm:uniforms.storm}
}
