import {racePrompt,formatTime} from './race.js'
import {Vector3} from 'three'
import {angle,bearing,dist,TAU,scanRange,clamp} from './sim.js'
export const $=q=>document.querySelector(q)
export const $$=q=>[...document.querySelectorAll(q)]
const icons={
 timer:'<circle cx="12" cy="14" r="8"/><path d="M9 2H15M12 2V6M19 8L21 6M12 14L15 10"/>',
 play:'<path fill="currentColor" d="M5 3 21 12 5 21Z"/>',
 arrow:'M2 12H22M15 5L22 12 15 19',
 mountain:'M1 18 9 5 17 18H1M12 10 15 5 23 18H20M6 12 9 10 12 12',
 left:'M15 5 8 12 15 19',right:'M9 5 16 12 9 19',up:'M5 16 12 9 19 16',down:'M5 8 12 15 19 8',
 bolt:'M14 2 4 14H11L10 22 20 10H13Z',
 volume:'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 6Q25 12 19 18',
 mute:'M3 9H7L12 5V19L7 15H3ZM16 9 22 15M16 15 22 9',
 full:'M3 9V4H8M16 4H21V9M21 15V20H16M8 20H3V15',
 help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.1 9a3 3 0 1 1 4 3c-1 .45-1.1 1-1.1 2M12 17v.1"/>',
 photo:'<path d="M3 7H7L9 4H15L17 7H21Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18V9Q2 7 3 7Z"/><circle cx="12" cy="13" r="4"/>',
 close:'M5 5 19 19M5 19 19 5',
 map:'M2 6 9 3 15 6 22 3V18L15 21 9 18 2 21ZM9 3V18M15 6V21',
 cruise:'<circle cx="12" cy="12" r="9.5"/><path d="M16.5 7.5 14 14 7.5 16.5 10 10Z"/>',
 car:'M3 12 5.5 6Q6 5 7 5H17Q18 5 18.5 6L21 12V19H18V17H6V19H3ZM3 11H21M6 14H8M16 14H18',
 shield:'<path d="M12 2 3.5 5v6q0 7 8.5 11 8.5-4 8.5-11V5Z M8 11l3 3 5-6"/>',
 scan:'<path d="M20 9A9 9 0 1 1 15 4M16 11A4.7 4.7 0 1 1 13 7.5M12 12 20 4"/><circle cx="12" cy="12" r="1"/>',
 fly:'M12 2 22 21 12 16 2 21ZM12 16V9'
}
export function icon(el,key){
  const d=icons[key]
  el.innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(d.startsWith('<')?d:'<path d="'+d+'"/>')+'</svg>'
}
export function iconsSetup(){
  for(const el of $$('[data-icon]')){
    icon(el,el.dataset.icon)
    if(el.title)el.setAttribute('aria-label',el.title)
  }
}
const pad=(n,d=2)=>String(n).padStart(d,'0')
const teal='#81ffeb',white='#e8ffff'
import {radius,surfaceAt,tower} from './geography.js'
import {createAtlas,fmt,line,circle} from './atlas.js'
export function createHud(sites,p,obstacles,race){
  const target=()=>race.active?race.target():p.focus
  const ruler=$('#ruler').getContext('2d')
  const pos=new Vector3(), msg=$('#message')
  let expires=0,messageLock=false
  const progress=()=>pad(sites.filter(s=>s.found).length)+' / 06'
  const {drawRadar,highlight,selected}=createAtlas(sites,p,obstacles,race,target,progress)
  function compass(heading){
    const c=ruler
    c.clearRect(0,0,800,92)
    c.fillStyle=white;c.strokeStyle='#fff9';c.lineWidth=2;c.textAlign='center';c.font='bold 24px Bahnschrift, sans-serif'
    for(let i=0;i<72;i++){
      const x=400+angle(i*TAU/72-heading)*457
      if(x<0||x>800)continue
      line(c,x,13,x,i%3===0?39:26)
      if(i%3===0)c.fillText(i%9===0?['N','NE','E','SE','S','SW','W','NW'][i/9]:i*5,x,72)
    }
    const a=clamp(angle(bearing(p,target())-heading)*457,-293,293)
    circle(c,a+400,7,6,teal)
  }
  function notify(tag,head,body='',time=2.3,lock=false){
    if(messageLock&&expires>p.time&&!lock)return
    msg.children[0].textContent=tag;msg.children[1].textContent=head;msg.children[2].textContent=body
    expires=p.time+time;messageLock=lock
  }
  const modes=$$('[data-mode]')
  const scanner=$('#scanner')
  const tips={
    1:'自动巡游中　·　方向键接管　·　M 地图',
    2:'WASD 驾驶　·　Shift 加速　·　W + 空格 烧胎　·　N 黑夜',
    4:'WASD 飞行　·　E 上升　·　Q 下降　·　2 降落',
    5:'静默防御　·　WASD 或切换模式退出'
  }
  const hazard=$('#hazard'),turbo=$('#turbo')
  function indicators(){
    const {warning,hail,lock,resume,duration}=p.storm
    const protectedNow=p.mode===5||resume
    const remaining=lock||warning||hail
    hazard.hidden=!remaining
    if(remaining){
      hazard.dataset.state=lock?'lock':protectedNow?'safe':'danger'
      hazard.querySelector('b').textContent=lock?'冰雹击中 · 动力中断':warning?'冰雹预警':'冰雹持续中'
      hazard.querySelector('span').textContent=lock?(p.mode===5?'强制静默 · 等待动力恢复':'自动降落 · 停稳后开始计时'):
        resume?'自动防御 · 雹停后继续巡游':p.mode===5?'静默防御 · 请保持停车':p.parking?'正在停车 · 等待防御就绪':'立即按 4 进入静默防御'
      hazard.querySelector('strong').textContent=(Math.ceil(remaining*10)/10).toFixed(1)+' s'
      hazard.querySelector('em').style.transform='scaleX('+remaining/(lock?(p.storm.penalty||15):warning?3:duration)+')'
    }
    turbo.hidden=!(p.charge||p.burst)
    $('#instruments').classList.toggle('burst',!!p.burst)
    if(!turbo.hidden){
      const ready=p.charge===2
      turbo.classList.toggle('ready',ready)
      turbo.querySelector('span').textContent=ready?'蓄力完成':p.burst?'超级加速':'保持五键'
      turbo.querySelector('strong').textContent=ready?'松开空格':(Math.ceil((p.burst||2-p.charge)*10)/10).toFixed(1)+' s'
      turbo.querySelector('i').style.transform='scaleX('+(p.burst?p.burst/5:p.charge/2)+')'
    }
  }
  let drawTime=-1
  function update(camera,heading){
    const f=target(),d=dist(p,f)
    if(Math.abs(p.time-drawTime)>.031||(race.active&&race.clock<.1)){
      drawRadar();compass(heading);drawTime=p.time
      indicators()
      $('#goal').textContent=race.active?'追光计时':surfaceAt(p.x,p.z)+'　·　考察'
      $('#count').textContent=race.active?pad(race.index+1)+' / 16':progress()
      $('#destination').textContent=(race.active?(f.h?'空中光环':'冰面光环'):f.name)+'　'+fmt(d)
      if(race.active)$('#timer').textContent=formatTime(race.elapsed)
      $('#speed').textContent=pad(p.speed===0?0:Math.max(1,Math.round(Math.abs(p.speed*3.6))),3)
      $('#gear').textContent=p.height>1?'▲':p.speed<-.1?'R':p.cruise?'A':'D'
      $('#odo').textContent=(p.odometer/1000).toFixed(2)+' KM'
      $('#alt').textContent=p.height>0?'ALT　'+Math.round(p.height)+' m':''
      $('#charge i').style.transform='scaleX('+p.energy+')'
      $('#percent').textContent=Math.floor(100*p.energy+1e-7)+'%'
      document.body.classList.toggle('defending',p.mode===5)
      for(const b of modes){
        const active=+b.dataset.mode===p.mode
        b.classList.toggle('active',active)
        if(b.getAttribute('aria-pressed')!==String(active))b.setAttribute('aria-pressed',String(active))
      }
      const disabled=p.mode===5||p.parking
      if(scanner.disabled!==disabled)scanner.disabled=disabled
      if(scanner.getAttribute('aria-pressed')!==String(p.scanner))scanner.setAttribute('aria-pressed',String(p.scanner))
      const automatic=p.cruiseScan||p.mode===5&&p.scan>.1
      scanner.classList.toggle('automatic',automatic)
      const scanText=automatic?'自动扫描':p.scanner?'扫描中':'扫描'
      if(scanner.children[1].textContent!==scanText)scanner.children[1].textContent=scanText
      $('#tips').textContent=p.storm.lock?'动力中断　·　控制已锁定':p.storm.resume?'自动避雹　·　稍后继续巡游':p.burst?'方向已锁定　·　超级加速中':p.parking?'正在准备静默　·　WASD 可取消':tips[p.mode]
      if(document.pointerLockElement&&!race.active)$('#tips').textContent+='　·　右键释放鼠标　·　O 设置'
      $('#elevators').hidden=p.targetHeight<=0
      $('#scanFx').style.opacity=p.scan
      $('#scanFx').hidden=p.mode===5&&p.armor<1
      $('#scanFx').classList.toggle('circular',p.height>.1)
      const near=sites.find(s=>!s.found&&Math.hypot(s.x-p.x,s.z-p.z,p.height)<scanRange)
      msg.style.opacity=expires>p.time?'1':'0'
      const above=Math.hypot(p.x,p.z)<tower.r-1&&p.height>=tower.h
      $('#context').textContent=p.onPad&&p.mode===2?'塔顶停机坪　·　3 起飞':p.docking?'塔顶停机坪　·　着陆中':above&&p.targetHeight>0?'2 降落至塔顶　·　4 静默停放':p.burn>.15?(p.blocked?'原地烧胎　·　松开氮气后倒车':'原地烧胎　·　松开手刹起步'):p.parking?(p.height>0?'静默准备　·　自动降落中':p.stow?'静默准备　·　收回喷射器':'静默准备　·　自动制动中'):expires>p.time?'':race.active?racePrompt(race,p):Math.hypot(p.x,p.z)>radius-80?'接近地图边缘　·　请转向':p.lock>0&&p.lock<1?'解码中　'+Math.floor(p.lock*100)+'%':p.mode===5?(p.armor<1?'装甲展开中':'静默防御　·　红色扫描中'):near&&!p.cruise&&!p.scanner?near.name+'　·　按 U 扫描':p.scanner&&!p.cruiseScan?'雷达扫描中　·　范围 95 m':''
    }
    if(p.charge)$('#context').textContent=p.charge===2?'只松开空格　·　保持 A + W + D + Shift':'蓄力中　·　按住 A + W + D + Shift + 空格'
    if(!hazard.hidden)$('#context').textContent=''
    if(race.active&&!p.storm.lock&&!p.burst)$('#tips').textContent=f.h?'E 上升　·　Q 下降　·　Shift 加速':'WASD 驾驶　·　Shift 加速　·　第 7 门起飞'
    pos.set(f.x,race.active?f.h+f.r+1:Math.min(19,6+.025*d),f.z).project(camera)
    const pin=$('#pin')
    pin.hidden=!hazard.hidden||pos.z>=1||pos.z<-1||Math.abs(pos.x)>.9||pos.y>.55||pos.y<-.4||d<30||expires>p.time
    if(!pin.hidden){
      pin.style.left=(pos.x+1)*50+'%';pin.style.top=(1-pos.y)*50+'%'
      pin.lastElementChild.textContent=fmt(d)
    }
  }
  return {update,highlight,selected,notify,clear(){expires=0;drawTime=-1}}
}
