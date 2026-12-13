import {hailField} from './hail.js'
import {roofPower} from './lighting.js'
import {createSpeedBlur} from './speed.js'
import {createGlass} from './glass.js'
import {skyScan} from './skyport.js'
import {tower} from './geography.js'
import * as T from 'three'
import {createSimulation,createSites,damp,clamp,angle,dist,randomStream} from './sim.js'
import {createVehicle} from './vehicle.js'
import {createIce} from './ice.js'
import {createBergs} from './bergs.js'
import {createLandmarks} from './landmarks.js'
import {createSound} from './sound.js'
import {createSpindrift} from './spindrift.js'
import {createGates,raceLogic,formatTime} from './race.js'
import {createTrails} from './trails.js'
import {createHud,$,$$,icon,iconsSetup} from './hud.js'

function snowField(scene){
  const rand=randomStream(6342),data=[]
  for(let i=0;i<22000;i++)data.push(rand()*62,rand()*30,rand()*62)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(data,3))
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{t:{value:0},storm:{value:0},scale:{value:1},strength:{value:1}},
    vertexShader:`
      uniform float t,scale,strength,storm;
      varying float intensity;
      void main(){
        float seed=fract(position.x*12.74);
        vec3 box=vec3(62.,30.,62.);
        vec3 drift=vec3(t*(1.55+seed*1.8)+sin(position.y+t),-t*(.46+seed),sin(t+position.x));
        drift+=storm*vec3(t*(8.+seed*3.)+sin(t*.86+seed)*4.,-t*(2.+3.*seed),-1.7*t);
        vec3 rel=mod(position-cameraPosition+drift,box)-box*.5;
        vec4 v=viewMatrix*vec4(cameraPosition+rel,1.);
        intensity=(1.-smoothstep(14.,29.,length(rel)))*smoothstep(.42,3.,-v.z)*(.25+seed*.54)*strength;
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(scale*(.012+seed*.028)/max(1.,-v.z),1.,strength>.9?19.:8.);
      }`,
    fragmentShader:`
      varying float intensity;
      uniform float storm;
      void main(){
        vec2 q=gl_PointCoord-.5;
        q.y+=q.x*.44*storm;
        q.y*=1.+1.24*storm;
        gl_FragColor=vec4(.74,.9,1.,intensity*(1.-smoothstep(.05,.5,length(q))));
      }`
  })
  const points=new T.Points(geometry,mat)
  points.frustumCulled=false;scene.add(points)
  return {points,update(t,height,weather){
    points.visible=weather>0
    geometry.setDrawRange(0,weather===3?22000:weather===1?725:7800)
    mat.uniforms.storm.value=+(weather===3)
    mat.uniforms.t.value=t;mat.uniforms.scale.value=height*(weather===3?3.6:weather===2?2.35:1);mat.uniforms.strength.value=weather===3?.83:weather===1?.74:1.
  }}
}

const storeName='aurora-drift-v1'
const canv=$('#world')
const names=['追车','远景','引擎盖']
const stages=['晴空','微雪','风雪','极端暴风雪']
const qualities=['流畅','均衡','精细']
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
async function launch(){
  iconsSetup()
  const renderer=new T.WebGLRenderer({canvas:canv,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05
  const camera=new T.PerspectiveCamera(50,1,.075,7200)
  const scene=new T.Scene()
  scene.fog=new T.FogExp2(0x3a668d,.00097)
  const key=new T.DirectionalLight(0xe1f2ff,1.72)
  key.position.set(.65,.54,-.6)
  const accent=new T.DirectionalLight(0x8dfdec,.94)
  accent.position.set(-.8,.35,.12)
  const ambient=new T.HemisphereLight(0xb8d6ff,0x4d6689,1.23)
  scene.add(ambient,key,accent)
  const sites=createSites(),sound=createSound()
  const prefs={quality:innerWidth<820?1:2,snow:1,night:false,mute:false,found:[],totalVol:85,musicVol:36,fxVol:80,sensitivity:100,freeLook:true}
  try{Object.assign(prefs,JSON.parse(localStorage.getItem(storeName)))}catch{}
  for(const s of sites)s.found=prefs.found.includes(s.id)
  const persist=()=>{
    prefs.found=sites.filter(s=>s.found).map(s=>s.id)
    try{localStorage.setItem(storeName,JSON.stringify(prefs))}catch{}
  }
  const surface=await createIce(scene,renderer)
  const stations=createLandmarks(scene,sites,()=>0),bergs=createBergs(scene,sites,surface.snow,surface.ice)
  const obstacles=[...stations.obstacles,...bergs.obstacles]
  const rover=createVehicle(),trails=createTrails(scene,rover.outlets),weather=snowField(scene)
  scene.add(rover.root)
  const sim=createSimulation(sites,obstacles,event)
  const {p}=sim
  const hail=hailField(scene)
  const race=raceLogic(sim,raceEvent),gates=createGates(scene,race)
  const hud=createHud(sites,p,obstacles,race)
  const speedBlur=createSpeedBlur(renderer)
  const warning=$('#launchWarning')
  const glass=createGlass(renderer,$('#lineup'),reduced)
  const spindrift=createSpindrift(scene)
  const pulse=skyScan(scene)
  const hidden=[hail.ice,pulse.root,weather.points,trails.root,spindrift.root]
  const memory=()=>sites.find(s=>!s.found)?.id||0
  let shiftStart=-Infinity
  const keys=new Set(),touches=new Map()
  let phase='loading',menu=null,view=0,t=0,intro=0,heading=0,orbit=0,dip=0,lookUntil=0,zoom=1,photoYaw=0,photoPitch=.25,photoRadius=10,showCar=true
  let finale=sites.every(s=>s.found)?1:0,finaleAt=0,last=performance.now(),cameraHeading=0,focusTime=0
  const mouseAvailable=matchMedia('(pointer:fine)').matches
  let aimX=0,aimY=0,launchZoom=0
  const locked=()=>document.pointerLockElement===canv
  function release(){
    if(locked())document.exitPointerLock()
    aimX=aimY=0
  }
  function capture(){
    if(!prefs.freeLook||!mouseAvailable||menu||locked()||!canv.requestPointerLock)return
    try{canv.requestPointerLock()?.catch(()=>{})}catch{}
  }
  document.addEventListener('pointerlockchange',()=>{
    touches.clear()
    if(locked()&&(menu||!['intro','play'].includes(phase)))release()
  })
  document.addEventListener('mousemove',e=>{
    if(!locked()||phase!=='play'||menu)return
    const scale=.0027*prefs.sensitivity/100
    aimX+=e.movementX*scale
    aimY+=e.movementY*scale*.85
    lookUntil=t+2.2
  })
  function clearView(enabled){
    document.body.classList.toggle('clean',enabled)
    focusLayers()
  }
  function focusLayers(){
    $('#home').inert=phase!=='home'||!!menu
    $('#game').inert=phase!=='play'||!!menu||document.body.classList.contains('clean')
    $('#toolbar').inert=!['home','play'].includes(phase)||!!menu||document.body.classList.contains('clean')
    $('#studio').inert=phase!=='photo'||!!menu
  }
  function state(s){document.body.dataset.scene=phase=s;clearView(false)}
  function raceEvent(name,time){
    if(name==='reset'){
      trails.reset();heading=p.heading;orbit=dip=0;zoom=1;hud.clear()
    }else if(name==='finish'){
      const record=!prefs.best||time<prefs.best
      if(record){prefs.best=time;persist()}
      sound.play('complete')
      document.body.classList.remove('racing')
      panel('brief')
      $('#trialTitle').textContent=record?'刷新纪录！':'完成追光'
      $('#raceStart').textContent='再跑一次'
      $('#best').textContent='本次　'+formatTime(time)+'　　最佳　'+formatTime(prefs.best)
    }else sound.play(({count:'mode',go:'enter',gate:'mode',lift:'found'})[name])
  }
  function quitRace(){
    race.active=false;document.body.classList.remove('racing')
    hud.clear();clearInputs()
  }
  function trial(){
    if(p.storm.lock)return
    if(race.active){quitRace();return}
    panel('brief')
    $('#trialTitle').textContent='追光计时'
    $('#raceStart').textContent='开始计时'
    $('#best').textContent='个人最佳　'+(prefs.best?formatTime(prefs.best):'尚无纪录')
  }
  function event(type,data){
    if(phase!=='loading'&&!(p.mode===5&&['scan','boost','latch','land'].includes(type)))sound.play(type)
    if(type==='powerLoss'){clearInputs();hud.clear()}
    if(type==='restored')hud.notify('动力系统','动力恢复','已返回驾驶模式',2)
    if(type==='resumeCruise')hud.notify('极端暴风雪','冰雹已停','继续自动巡游',2)
    if(type==='arrive')hud.notify(data.landmark?'冰原地标':'雪原聚落',data.name,'已抵达，按 W 接管驾驶')
    if(type==='found'){
      persist()
      hud.notify('SIGNAL　'+String(data.id+1).padStart(2,'0')+' / 06',data.name+' · 已收录',data.note,5.3,true)
    }else if(type==='complete'){
      finaleAt=p.time+5.4
    }else if(type==='blocked'){
      hud.notify('ALTITUDE HOLD','降落区域有障碍','移至开阔冰面，再切回驾驶模式')
    }else if(type==='hit'){
      const sides={front:'车头',rear:'车尾',left:'左侧',right:'右侧'}
      hud.notify('碰撞防护',data.map(k=>sides[k]).join(' · ')+'装甲已展开',race.active?'按 R 重回上一门，计时继续':'',1.45)
    }
  }
  const ctrl={
    mouseMode:()=>{prefs.freeLook=!prefs.freeLook;labels();persist()},
    trial,quit:quitRace,retry:()=>race.reset(),free:()=>panel(),
    raceStart:()=>{panel();if(p.storm.lock)return;document.body.classList.add('racing');race.begin();capture()},
    quality:()=>{prefs.quality=(prefs.quality+1)%3;resize();labels();persist()},
    night:()=>{prefs.night=!prefs.night;labels();persist()},
    weather:()=>{
      prefs.snow=(prefs.snow+1)%stages.length
      labels();persist()
      if(!menu)hud.notify('天气切换',stages[prefs.snow],prefs.snow===3?'注意冰雹预警，按 4 静默避险':'按 B 切换天气',2)
    },
    camera:()=>{view=(view+1)%3;orbit=dip=0;zoom=1;labels()},
    sound:()=>{prefs.mute=!prefs.mute;sound.setMuted(prefs.mute);sound.start();persist();labels()},
    full:async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{if(phase==='play')hud.notify('DISPLAY','当前窗口无法全屏')}},
    help:()=>panel('guide'),close:()=>panel(),resume:()=>{panel();if(phase==='home')enter();else capture()},
    scanner:()=>{if(!race.active)sim.toggleScan()},
    radar:()=>panel(race.active?'guide':'chart'),objective:()=>ctrl.radar(),
    rescue:()=>{panel();if(p.storm.lock)return;if(race.active)race.reset();else restart(false)},returnHome:()=>{panel();if(p.storm.lock)return;quitRace();restart(true);hud.clear();state('home')},
    start:enter,photo:studio,exitphoto:studio,shot:savePhoto,
    togglecar:()=>{showCar=!showCar;$('#togglecar').style.color=showCar?'':'#7891a0'},
    autopilot:()=>{sim.choose(hud.selected());sim.mode(1);panel()},
    mark:()=>{if(p.cruise)sim.mode(2);sim.choose(hud.selected());panel()}
  }
  function labels(){
    $('#mouseMode').hidden=!mouseAvailable
    $('#mouseMode').textContent=prefs.freeLook?'鼠标 · 自由环顾':'鼠标 · 按住拖动'
    icon($('#sound'),prefs.mute?'mute':'volume')
    $('#sound').title=prefs.mute?'开启声音 (V)':'静音 (V)'
    $('#sound').setAttribute('aria-label',$('#sound').title)
    $('#quality').textContent='画质 · '+qualities[prefs.quality]
    $('#night').textContent=prefs.night?'黑夜 · N':'极光暮色 · N'
    $('#weather').textContent='天气 · '+stages[prefs.snow]
    sim.setStorm(prefs.snow===3)
    canv.classList.toggle('blizzard',prefs.snow===3)
    $('#camera').textContent='视角 · '+names[view]
  }
  function resize(){
    const w=innerWidth,h=innerHeight
    const ratio=[.7,1,1.65][prefs.quality]
    renderer.setPixelRatio(Math.min([.76,1,1.62][prefs.quality]*devicePixelRatio,ratio,Math.sqrt(4423680/(w*h))))
    renderer.setSize(w,h,false)
    glass.resize()
    camera.aspect=w/h;camera.updateProjectionMatrix()
    if(menu) draw(0)
  }
  resize()
  addEventListener('resize',resize)
  function mixVolumes(){sound.volume(prefs.totalVol/100,prefs.musicVol/100,prefs.fxVol/100)}
  for(const slider of $$('#mixer input')){
    const id=slider.id
    slider.value=prefs[id]
    slider.nextElementSibling.value=slider.value+'%'
    slider.oninput=()=>{
      prefs[id]=+slider.value
      slider.nextElementSibling.value=slider.value+'%'
      if(id!=='sensitivity'){
        if(prefs.mute){prefs.mute=false;sound.setMuted(false);labels()}
        mixVolumes()
        if(phase==='home')sound.start()
      }
      persist()
    }
  }
  mixVolumes()
  sound.setMuted(prefs.mute);labels()
  function clearInputs(){keys.clear();touches.clear();sim.cancelCharge();warning.hidden=true}
  function panel(name){
    clearInputs()
    menu=name||null;clearView(false)
    $('#panel').hidden=!menu
    if(menu){
      release()
      document.body.dataset.menu=name
      $('#brief').hidden=name!=='brief';$('#chart').hidden=name!=='chart';$('#guide').hidden=name!=='guide'
      $('#rescue').hidden=$('#returnHome').hidden=$('#camera').hidden=phase==='home'
      $('#resume').textContent=phase==='home'?'点击启程':race.active?'继续计时':'继续漫游'
      $('#rescue').textContent=race.active?'重回上一门':'车辆脱困'
      if(name==='chart'){hud.highlight(p.focus.id);sound.play('map')}
      $('#panel section').scrollTop=0
    }else delete document.body.dataset.menu
  }
  function restart(home){
    sim.reset(home)
    if(home)sim.choose(memory())
    orbit=dip=view=focusTime=0;zoom=1;heading=p.heading;trails.reset()
    clearInputs();labels()
  }
  function enter(){
    if(phase!=='home'||menu)return
    state('intro');intro=0;capture()
    sound.start();sound.play('enter');sim.choose(memory())
    orbit=dip=heading=view=0;zoom=1;hud.clear()
  }
  function studio(){
    clearInputs()
    if(phase==='photo'){
      state('play');$('#studio').hidden=true;showCar=true
      orbit=dip=0;heading=p.heading
      return
    }
    if(phase!=='play'||menu)return
    release();state('photo');$('#studio').hidden=false;showCar=true;$('#togglecar').style.color=''
    photoYaw=heading+orbit;photoPitch=.21+dip;photoRadius=view===1?15:9
  }
  function savePhoto(){
    if(phase!=='photo')return
    sound.play('photo')
    const w=innerWidth,h=innerHeight
    // Re-render the paused 3D frame so a saved PNG contains no HUD.
    const ratio=renderer.getPixelRatio()
    renderer.setPixelRatio(Math.min(3,Math.max(ratio,2560/Math.max(w,h))))
    draw(0)
    const file=canv.toDataURL('image/png')
    renderer.setPixelRatio(ratio)
    const a=document.createElement('a')
    a.download='极夜漫游-'+Date.now()+'.png';a.href=file;a.click()
    $('#flash').animate([{opacity:.88},{opacity:0}],{duration:460})
  }
  for(const [k,fn] of Object.entries(ctrl))$('#'+k).onclick=e=>{e.stopPropagation();e.currentTarget.blur();fn()}
  $('#home').onclick=enter
  $('#panel').onclick=e=>{if(e.target===$('#panel'))panel()}
  function interruptStealth(){
    if(phase==='play'&&(p.mode===5||p.parking))sim.mode(race.active&&race.index>=7?4:2)
  }
  function selectMode(n){
    if(p.storm.lock||p.burst&&n!==5)return
    if(n===5){
      clearInputs()
      if(p.parking||p.mode===5)return
    }
    sim.mode(n)
  }
  const modeKeys=new Map()
  for(const btn of $$('#lineup [data-mode]')){
    const digit=btn.querySelector('kbd').textContent
    const mode=Number(btn.dataset.mode)
    modeKeys.set('Digit'+digit,mode)
    btn.setAttribute('aria-keyshortcuts',digit)
    btn.onclick=()=>{btn.blur();selectMode(mode)}
  }
  for(const b of $$('[data-hold]')){
    b.onpointerdown=e=>{if(b.dataset.hold.startsWith("Arrow"))interruptStealth();b.setPointerCapture(e.pointerId);keys.add(b.dataset.hold)}
    b.onlostpointercapture=()=>keys.delete(b.dataset.hold)
  }
  const bindings={KeyB:'weather',KeyU:'scanner',KeyN:'night',KeyT:'trial',KeyC:'camera',KeyP:'photo',KeyV:'sound',KeyF:'full',KeyR:'rescue',KeyM:'radar'}
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||phase==='loading')return
    const k=e.code
    if(e.target.type==='range'&&k!=='Escape'&&k!=='KeyO')return
    if(k==='AltLeft'||k==='AltRight'){if(locked()){e.preventDefault();release()}return}
    if(e.target.tagName==='BUTTON'&&(k==='Enter'||k==='Space'))return
    if(e.altKey)return
    if(['Space','ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Home'].includes(k))e.preventDefault()
    if(e.repeat)return
    if(menu){if(k==='Escape'||k==='KeyO'||k==='KeyM'||k==='Enter')panel();return}
    if(phase==='photo'){
      if(k==='KeyP'||k==='Escape')studio()
      if(k==='KeyH')$('#studio').hidden=!$('#studio').hidden
      if(k==='Space'||k==='Enter')savePhoto()
      if(k==='KeyF')ctrl.full()
      return
    }
    if(/^Key[WASD]$/.test(k))interruptStealth()
    if(phase==='play'&&k==='KeyH'){clearView(!document.body.classList.contains('clean'));return}
    if(k==='Escape'||k==='KeyO'){panel('guide');return}
    if(k==='KeyV'||k==='KeyF'){ctrl[bindings[k]]();return}
    if(phase==='home'){
      if(['Enter','Space','KeyW','ArrowUp'].includes(k))enter()
      else return
    }
    if(k in bindings){if(phase==='play')ctrl[bindings[k]]();return}
    if(k==='Home'&&!p.storm.lock){quitRace();restart(true)}
    if(modeKeys.has(k)){
      if(!race.active)selectMode(modeKeys.get(k))
      else if(p.storm.enabled&&modeKeys.get(k)===5)selectMode(5)
      else if(p.mode===5||p.parking||race.index>=7&&modeKeys.get(k)===4)selectMode(race.index>=7?4:2)
      return
    }
    if((k==='ShiftLeft'||k==='ShiftRight')&&p.energy===1)shiftStart=performance.now()
    keys.add(k)
  })
  addEventListener('keyup',e=>{
    const k=e.code
    if(!keys.delete(k)||!p.charge)return
    // Resolve the first release in event order even when several keys are
    // released in the same animation frame.
    if(k==='Space')sim.releaseHandbrake()
    else if(['KeyA','KeyW','KeyD','ShiftLeft','ShiftRight'].includes(k))sim.cancelCharge()
  })
  addEventListener('blur',clearInputs)
  document.addEventListener('visibilitychange',()=>{last=performance.now();clearInputs()})
  function magnify(factor){
    if(phase==='photo')photoRadius=clamp(photoRadius*factor,4.2,72)
    else if(phase==='play')zoom=clamp(zoom*factor,.75,1.85)
  }
  canv.onwheel=e=>{magnify(Math.exp(clamp(e.deltaY*.001,-.45,.45)))}
  canv.oncontextmenu=e=>e.preventDefault()
  document.addEventListener('mousedown',e=>{
    if(e.button===2&&locked()){e.preventDefault();release()}
  })
  canv.onpointerdown=e=>{
    if(phase!=='play'&&phase!=='photo')return
    if(e.button===2){e.preventDefault();release();return}
    if(locked())return
    canv.setPointerCapture(e.pointerId);touches.set(e.pointerId,e)
    if(phase==='play'&&e.pointerType==='mouse'&&e.button===0)capture()
  }
  canv.onlostpointercapture=e=>touches.delete(e.pointerId)
  canv.onpointerup=e=>touches.delete(e.pointerId)
  canv.onpointermove=e=>{
    if(locked())return
    const prev=touches.get(e.pointerId)
    if(!prev)return
    touches.set(e.pointerId,e)
    if(touches.size===2){
      const other=[...touches.values()].find(o=>o!==e)
      const delta=a=>Math.hypot(a.clientX-other.clientX,a.clientY-other.clientY)||1
      magnify(delta(prev)/delta(e));return
    }
    const x=(e.clientX-prev.clientX)*.0055,y=(e.clientY-prev.clientY)*.004
    if(phase==='photo'){
      photoYaw-=x;photoPitch=clamp(photoPitch+y,-1.12,1.42)
    }else{
      orbit=view===2?clamp(orbit-x*prefs.sensitivity/100,-1.15,1.15):orbit-x*prefs.sensitivity/100;dip=clamp(dip+y*prefs.sensitivity/100,-.32,.95);lookUntil=t+2
    }
  }
  const keyHeld=(...names)=>names.some(n=>keys.has(n))
  function input(){
    const pedals=keyHeld('ArrowUp')&&keyHeld('ArrowDown')
    const combo=keyHeld('KeyA')&&keyHeld('KeyW')&&keyHeld('KeyD')
    // Allow Shift to arrive slightly before the other keys.
    const boost=keyHeld('ShiftLeft','ShiftRight')&&(combo||performance.now()-shiftStart>95)
    return {
      combo,handbrake:keyHeld('Space'),
      manual:keyHeld('KeyW','KeyA','KeyS','KeyD'),
      turn:+keyHeld('ArrowRight','KeyD')-keyHeld('ArrowLeft','KeyA'),
      gas:pedals?1:+keyHeld('ArrowUp','KeyW')-keyHeld('ArrowDown','KeyS'),
      rise:+keyHeld('KeyE')-keyHeld('KeyQ'),brake:pedals||keyHeld('Space'),boost
    }
  }
  const sin=Math.sin,cos=Math.cos
  function pose(dt){
    const home=phase==='home'||phase==='loading'
    const progress=home?0:phase==='intro'?T.MathUtils.smootherstep(intro,0,1):1
    const portrait=clamp((1.35-camera.aspect)/.67)
    const compact=clamp((760-innerHeight)/360)
    const swerve=reduced?0:sin(t*.093)*.037
    const a=.616+swerve-portrait*.036
    const r=14+portrait*1.75
    if(locked()&&phase==='play'){
      const ease=1-Math.exp(-32*dt)
      orbit+=aimX*ease
      if(view===2)orbit=clamp(orbit,-1.15,1.15)
      dip=clamp(dip+aimY*ease,-.32,.95)
      aimX*=1-ease;aimY*=1-ease
    }
    if(t>lookUntil&&!touches.size&&phase!=='photo'&&(!locked()||Math.abs(p.speed)>1)){
      orbit=damp(angle(orbit),0,3,dt);dip=damp(dip,0,3,dt)
    }
    heading+=angle(p.heading-heading)*(1-Math.exp(-dt*6.8))
    // Frame the skyline through the cruise-to-park handoff, yielding to manual look.
    const scenic=p.focus.landmark&&p.height<1&&view!==2
    const range=dist(p,p.focus)
    const parked=scenic&&p.mode===2&&range>34&&Math.abs(p.speed)<.3&&Math.abs(angle(p.heading-Math.atan2(p.focus.x-p.x,p.z-p.focus.z)))<.65
    const focus=!home&&(p.cruise||parked)?1-T.MathUtils.smoothstep(range,scenic?73:53,scenic?155:104):0
    focusTime=damp(focusTime,focus,1.4,dt)
    const vista=focusTime*(scenic||p.focus.id===0||p.focus.id===4?1:.48)
    const flight=p.flight
    const yaw=heading+orbit-focusTime*.185
    const far=view===1
    launchZoom=damp(launchZoom,p.burst?1:0,5,dt)
    const behind=((far?17.3:10.25)+launchZoom*1.95+flight*2.65+p.boost*.72+portrait*2.2+compact*.9+vista*9)*zoom
    const camAngle=(far?.333:.216)+dip+.086*flight-.067*vista
    const flat=behind*cos(camAngle)
    let x=p.x-sin(yaw)*flat,z=p.z+cos(yaw)*flat
    let y=Math.max(.32,p.height+1+behind*sin(camAngle))
    let pitch=-Math.atan2(y-p.height-1,flat)+.119-flight*.033+portrait*.006-compact*.036+vista*.023
    if(scenic&&view===0)pitch+=Math.max(0,1-Math.abs(dip)*5)*vista*.177
    let fov=(far?56:52)+.138*Math.abs(p.speed)+p.boost*5+portrait*5+vista*15
    cameraHeading=yaw
    if(view===2){
      x=p.x+sin(p.heading)*.86;z=p.z-cos(p.heading)*.86;y=p.height+1.58
      cameraHeading=p.heading+orbit
      pitch=-.085-dip-flight*.15;fov=69+p.boost*8
    }
    if(progress<1){
      const arc=T.MathUtils.lerp(a,yaw,progress)
      const offset=T.MathUtils.lerp(r,flat,progress)
      x=p.x-sin(arc)*offset;z=p.z+cos(arc)*offset
      y=T.MathUtils.lerp(2.45+portrait*.64,y,progress)+sin(progress*Math.PI)*1.32
      const framing=(1-portrait)*.313
      cameraHeading=T.MathUtils.lerp(a-framing,yaw,progress)
      pitch=T.MathUtils.lerp(.076+portrait*.084,pitch,progress)-sin(Math.PI*progress)*.077
      fov=T.MathUtils.lerp(47+portrait*10,fov,progress)
    }
    if(phase==='photo'){
      x=p.x-sin(photoYaw)*photoRadius*cos(photoPitch)
      z=p.z+cos(photoYaw)*photoRadius*cos(photoPitch)
      y=Math.max(.2,p.height+1+photoRadius*sin(photoPitch))
      cameraHeading=photoYaw;pitch=-photoPitch;fov=47
    }
    const shake=reduced||phase==='photo'||home?0:p.hit*.095+p.boost*.01
    camera.position.set(x+shake*sin(t*83),y+shake*cos(t*111),z)
    camera.rotation.set(pitch,-cameraHeading,phase==='photo'?0:p.bank*.14,'YXZ')
    camera.fov=fov;camera.updateProjectionMatrix()
  }
  const ghost={...p,height:1000,scan:0}
  let dusk=prefs.night?1:0
  const dayFog=new T.Color(0x3a668d),nightFog=new T.Color(0x09152e)
  const fogTint=new T.Color(),stormDay=new T.Color(0xa1bed2),stormNight=new T.Color(0x19263a)
  function draw(dt){
    pose(dt)
    dusk=clamp(dusk+(prefs.night?1:-1)*dt/(reduced?.45:2.6))
    const n=dusk*dusk*(3-2*dusk)
    const whiteout=surface.storm.value=damp(surface.storm.value,p.storm.enabled?1:0,2.1,dt)
    scene.fog.density=.00097+whiteout*.0107
    scene.fog.color.copy(dayFog).lerp(nightFog,n).lerp(fogTint.copy(stormDay).lerp(stormNight,n),whiteout)
    hail.update(p.storm,t)
    key.intensity=1.72-1.43*n;accent.intensity=.94-.70*n
    ambient.intensity=1.23-.94*n
    scene.environmentIntensity=1-.82*n
    surface.night.value=n
    bergs.night.value=n
    bergs.roofIntensity.value=showCar?roofPower(p.mode,p.armor):0
    bergs.lampPose.set(p.x,showCar&&p.mode!==5?p.height:1000,p.z,p.heading)
    rover.root.position.set(p.x,p.height,p.z)
    rover.root.rotation.set(p.pitch+.005*p.climb,-p.heading,p.bank,'YXZ')
    rover.root.visible=showCar;trails.root.visible=showCar
    rover.update(dt,{...p,height:p.height-(p.docking||p.onPad?tower.h:0),time:t})
    if(phase==='play'||phase==='intro')trails.update(dt,p)
    stations.update(dt,t,rover.root.position)
    weather.update(t,canv.height,prefs.snow)
    spindrift.update(t,p,prefs.snow)
    gates.update(t)
    pulse.update(p,showCar)
    surface.render(camera,showCar?p:ghost,t,hidden,finale,phase==='photo'?1:[.43,.66,.88][prefs.quality])
    warning.hidden=phase!=='play'||!!menu||p.charge!==2
    if(phase==='play'&&!menu){
      if(!reduced&&p.burst)speedBlur(camera,p)
      if(!race.active&&!document.body.classList.contains('clean'))glass.draw(dt,p.mode)
      hud.update(camera,cameraHeading)
    }
  }
  function frame(now){
    requestAnimationFrame(frame)
    const dt=clamp((now-last)/1000,0,.1);last=now
    if(document.hidden||menu)return
    if(phase!=='photo'){
      t+=dt
      if(phase==='intro'){
        intro+=dt/(reduced?.35:2.25)
        if(intro>=1)state('play')
      }
      if(phase==='play'||(phase==='intro'&&intro>.41)){
        const control=input(),steps=Math.ceil(dt*90)
        for(let i=0;i<steps&&!menu;i++){
          if(race.active)race.step(dt/steps,control)
          else sim.step(dt/steps,control)
        }
        sound.update(dt,p)
        if(finaleAt&&p.time>finaleAt){
          finaleAt=0;hud.notify('AURORA DRIFT　 /　 06 · 06','冰原回声 · 全部收录','极光进入紫夜。打开地图重读档案，或按 P 留下照片。',7,true)
        }
        if(sites.every(s=>s.found))finale=damp(finale,1,.55,dt)
      }
    }
    draw(phase==='photo'?0:dt)
  }
  if(__QA__)window.qa={camera,sim,race,p,sites,scene,renderer,draw,hud,canv,ctrl,phase:()=>phase}
  state('home')
  draw(0)
  $('#loading').hidden=true
  last=performance.now()
  requestAnimationFrame(frame)
}
launch().catch(e=>{
  console.error(e)
  $('#loading i').hidden=true
  $('#loading span').textContent='无法启动 3D 场景。请在 Chrome 或 Edge 中启用图形加速后刷新。'
})
