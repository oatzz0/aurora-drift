import {TAU,dist,clamp} from './sim.js'
import {radius,roads,shore,stops,jumps} from './geography.js'

const $=q=>document.querySelector(q)
const pad=(n,d=2)=>String(n).padStart(d,'0')
export const fmt=d=>d>=1000?(d/1000).toFixed(2)+' km':Math.round(d)+' m'
const teal='#81ffeb',white='#e8ffff'
export function circle(c,x,y,r,fill=''){
  c.beginPath();c.arc(x,y,r,0,TAU)
  if(fill){c.fillStyle=fill;c.fill()}else c.stroke()
}
export function line(c,x,y,u,v){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}
function arrow(c,x,y,heading,size){
  c.save();c.translate(x,y);c.rotate(heading);c.scale(size,size)
  c.beginPath();c.moveTo(0,-1.3);c.lineTo(1,1);c.lineTo(0,.57);c.lineTo(-1,1);c.closePath()
  c.lineWidth=.14;c.strokeStyle='#013449';c.stroke()
  c.fillStyle='#fff';c.fill();c.restore()
}


const paths={
  wind:'M12 11 8 2l5 2-1 7 10 1-4 4-6-5-7 8-2-5zM12 12v10',
  beacon:'M8 22l2-12h4l2 12M8 10h8V6l-4-3-4 3zM2 6l3 1M19 7l3-1M10 16h4',
  air:'M11 4q1-3 2 0l1 5 8 5v2l-9-2v4l3 2v1l-4-1-4 1v-1l3-2v-4l-9 2v-2l8-5z',
  hotel:'M5 21V3h14v18M2 21h20M9 7h1m4 0h1M9 11h1m4 0h1M10 21v-5h4v5',
  plant:'M3 21V10l6 3v-3l6 3 1-10h3l2 18zM7 17h1m4 0h1m4 0h1',
  orbit:'M2 16C1 10 20 2 22 8S4 22 2 16ZM6 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0',
  clock:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 6v6l4 2',
  gate:'M2 21V8l10-6 10 6v13h-5V11l-5-3-5 3v10z',
  village:'M2 11 12 3l10 8M5 9v12h14V9M10 21v-7h4v7',
  site:'M12 3 21 12 12 21 3 12zM10 12h4M12 10v4'
}
const icons=Object.fromEntries(Object.entries(paths).map(([k,d])=>[k,new Path2D(d)]))
const kind=s=>s.landmark?'landmark':s.village?'village':'site'
const glyph=s=>s.glyph||kind(s)
const color=s=>s.landmark?'#bbafff':s.village?'#ffd08b':s.found?teal:'#bdebff'
const svg=s=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[glyph(s)]+'"/></svg>'

// Static terrain in world coordinates. Both navigators sample the same sheet.
function terrain(obstacles){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=2560
  const c=sheet.getContext('2d'),f=1280/radius
  c.setTransform(f,0,0,f,1280,1280)
  c.beginPath();c.arc(0,0,radius,0,TAU);c.clip()
  const fill=c.createLinearGradient(-1800,-2200,1950,2170)
  fill.addColorStop(0,'#254863');fill.addColorStop(.55,'#19364f');fill.addColorStop(1,'#26465d')
  c.fillStyle=fill;c.fillRect(-radius,-radius,5200,5200)
  // Decorative relief bands on the outer snowfields.
  for(let i=0;i<17;i++){
    const dir=i*2.4,d=1100+(i%3)*680,x=Math.cos(dir)*d,z=Math.sin(dir)*d
    c.save();c.translate(x,z);c.rotate(dir)
    for(let k=10;k>0;k--){
      c.beginPath()
      for(let j=0;j<=128;j++){
        const a=TAU*j/128,r=(1+.16*Math.cos(a*3+i)+.08*Math.sin(a*6+k*.08)+.03*Math.cos(a*11+i))*k
        c.lineTo(39*r*Math.cos(a),72*r*Math.sin(a))
      }
      c.fillStyle='#7ac2e008';c.fill()
      c.strokeStyle=k%3?'#94c9ed1c':'#a1ceee34';c.lineWidth=3;c.stroke()
    }
    c.restore()
  }
  c.lineCap='round'
  for(const [w,tone] of [[35,'#071727a6'],[20,'#b49972'],[10,'#ffdc9b']]){
    c.strokeStyle=tone;c.lineWidth=w;roads(c)
  }
  for(const d of [22,0,-36,-78,-129]){
    c.beginPath()
    for(let j=0;j<=360;j++){
      const a=j*TAU/360,r=shore(a)+d
      c.lineTo(Math.cos(a)*r,Math.sin(a)*r)
    }
    if(d===0){c.fillStyle='#115773';c.fill()}
    c.strokeStyle=d===0?'#8bece5':'#6adcdb54';c.lineWidth=d===0?7:3;c.stroke()
  }
  c.fillStyle='#0b2d39'
  for(const o of obstacles){
    if(o.bottom>=2)continue
    const {x,z,r}=o
    if(o.tree){
      circle(c,x,z,18,'#05354983')
      c.fillStyle='#70bad0a8';c.beginPath();c.moveTo(x,z-9);c.lineTo(x-6,z+6);c.lineTo(x+6,z+6);c.fill()
    }else if(o.house){
      c.fillStyle='#ffd49f';c.fillRect(x-6,z-5,12,10)
    }else{
      const size=Math.max(3,r)
      circle(c,x,z,size+1.8,'#081e31b3')
      circle(c,x,z,size,o.building?'#d6c9ff':'#98baceb0')
    }
  }
  c.strokeStyle='#97d8ed9c';c.lineWidth=9;circle(c,0,0,radius-5)
  return sheet
}

export function createAtlas(sites,p,obstacles,race,target,progress){
  const places=[...sites,...stops],sheet=terrain(obstacles)
  const map=$('#map'),c=map.querySelector('canvas').getContext('2d')
  const radar=$('#radar canvas').getContext('2d')
  let zoom=1,x=0,z=0,filter='all',selected=0,stunt=false
  const scale=()=>468*zoom/radius
  const markers=[],rows=[]
  const layers=[...document.querySelectorAll('#layers button')]
  const allowed=s=>filter==='all'||filter===kind(s)
  function course(ctx,end,ratio,tone,width){
    ctx.beginPath();ctx.moveTo(p.x*ratio,p.z*ratio)
    if(p.cruise&&p.focus===end)for(const a of p.route)ctx.lineTo(a.x*ratio,a.z*ratio)
    ctx.lineTo(end.x*ratio,end.z*ratio)
    ctx.strokeStyle='#072331c9';ctx.lineWidth=width+3;ctx.stroke()
    ctx.strokeStyle=tone;ctx.lineWidth=width;ctx.setLineDash([10,7]);ctx.stroke();ctx.setLineDash([])
  }
  function ramps(ctx,ratio,size){
    ctx.lineWidth=size*.24;ctx.strokeStyle='#ffc16a';ctx.lineCap='round';ctx.lineJoin='round'
    for(const j of jumps){
      ctx.save();ctx.translate(j.x*ratio,j.z*ratio);ctx.rotate(j.yaw)
      for(const dy of [-.42,.24]){
        ctx.beginPath();ctx.moveTo(-size*.64,size*(dy+.44));ctx.lineTo(0,size*(dy-.12));ctx.lineTo(size*.64,size*(dy+.44));ctx.stroke()
      }
      ctx.restore()
    }
    ctx.save()
    if(Math.hypot(p.x,p.z)*ratio<size*2.4){
      // Offset the helipad icon only when the player would cover it.
      ctx.translate(0,(p.z<=0?1:-1)*size*2.9)
    }
    circle(ctx,0,0,size*1.22,'#082137')
    ctx.font='bold '+size*1.75+'px Arial';ctx.fillStyle='#ffdb85';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('H',0,1);ctx.restore()
  }
  // Local navigation. All map geometry is heading-up, while icons, instrument
  // markings and the scale stay upright. Keep the course visible at the edge.
  const shade=radar.createRadialGradient(0,0,20,0,0,338)
  shade.addColorStop(0,'#02132e38')
  shade.addColorStop(.62,'#02142a66')
  shade.addColorStop(1,'#000c20c2')
  const beam=radar.createLinearGradient(0,-165,0,-4)
  beam.addColorStop(0,'#afffff00');beam.addColorStop(1,'#b2ffff4d')
  let compact=false
  new ResizeObserver(([entry])=>{compact=entry.contentRect.width<174}).observe(radar.canvas)
  function drawRadar(){
    const r=radar,end=target(),tone=p.mode===5?'#ff95a6':teal
    const snow=clamp((Math.hypot(p.x,p.z)-85)/540)
    const zoom=.44+.32*snow*snow*(3-2*snow)
    const k=zoom*(1-.29*p.flight)/(1+Math.abs(p.speed)*.002)+.19*p.scan
    const cos=Math.cos(p.heading),sin=Math.sin(p.heading)
    function project(s){
      const dx=(s.x-p.x)*k,dz=(s.z-p.z)*k
      return [dx*cos+dz*sin,dz*cos-dx*sin]
    }
    r.setTransform(1,0,0,1,0,0)
    r.fillStyle='#061725';r.fillRect(0,0,600,396)
    r.save();r.translate(300,212)
    r.save();r.rotate(-p.heading);r.translate(-p.x*k,-p.z*k)
    const len=radius*k
    r.drawImage(sheet,-len,-len,len*2,len*2)
    const interval=k>.6?100:200
    r.strokeStyle='#b0e9ff24';r.lineWidth=1.65
    const margin=390/k
    for(let i=Math.floor((p.x-margin)/interval)*interval;i<p.x+margin;i+=interval)
      line(r,i*k,p.z*k-390,i*k,p.z*k+390)
    for(let i=Math.floor((p.z-margin)/interval)*interval;i<p.z+margin;i+=interval)
      line(r,p.x*k-390,i*k,p.x*k+390,i*k)
    r.restore()
    r.fillStyle=shade;r.fillRect(-300,-212,600,396)
    r.fillStyle=beam;r.beginPath();r.moveTo(0,0);r.lineTo(-105,-169);r.lineTo(105,-169);r.fill()
    r.lineJoin='round';r.lineCap='round'
    if(p.scan>.02){
      const [x,y]=project({x:p.pulseX,z:p.pulseZ})
      r.save();r.globalAlpha=p.scan
      const radius=p.pulse*k
      const pulse=r.createRadialGradient(x,y,Math.max(0,radius-38),x,y,radius+.1)
      pulse.addColorStop(0,tone+'00');pulse.addColorStop(1,tone+'55')
      circle(r,x,y,radius,pulse)
      r.strokeStyle=tone;r.lineWidth=3;circle(r,x,y,radius)
      r.restore()
    }
    // Reserve the corners for the fixed instruments.
    const underDial=(x,y)=>x>182&&y< -94
    const underBearing=(x,y)=>x< -154&&y< -119
    const underScale=(x,y)=>!compact&&x< -132&&y>92
    const reserved=(x,y)=>underDial(x,y)||underBearing(x,y)||underScale(x,y)
    for(const j of jumps){
      const [x,y]=project(j)
      if(Math.abs(x)>284||y< -196||y>168||reserved(x,y))continue
      r.save();r.translate(x,y);r.rotate(j.yaw-p.heading)
      r.beginPath()
      for(const y of [-6,5]){
        r.moveTo(-12,y+6);r.lineTo(0,y-2);r.lineTo(12,y+6)
      }
      r.lineWidth=10;r.strokeStyle='#0b223bcd';r.stroke()
      r.lineWidth=5;r.strokeStyle='#ffbf68';r.stroke();r.restore()
    }
    const [hx,hy]=project({x:0,z:0}),hd=Math.hypot(hx,hy)
    r.textAlign='center';r.textBaseline='middle'
    if(hd>5&&Math.abs(hx)<280&&hy> -192&&hy<164&&!reserved(hx,hy)){
      const f=Math.max(1,54/hd)
      circle(r,hx*f,hy*f,19,'#082139')
      r.lineWidth=2.5;r.strokeStyle='#ffce79';circle(r,hx*f,hy*f,17)
      r.font='bold 24px Arial';r.fillStyle='#ffe0a5';r.fillText('H',hx*f,hy*f+1)
    }
    const [tx,ty]=project(end)
    const inset=Math.max(1,Math.abs(tx)/265,-ty/178,ty/150)
    let ax=tx/inset,ay=ty/inset
    if(reserved(ax,ay)){
      const f=Math.min(Math.abs(ax)/(ax>0?182:ay>0?132:154),Math.abs(ay)/(ay>0?92:ax>0?94:119))
      ax/=f;ay/=f
    }
    r.save()
    r.beginPath();r.moveTo(0,0)
    if(p.cruise&&end===p.focus)for(const a of p.route)r.lineTo(...project(a))
    r.lineTo(tx,ty)
    r.lineWidth=11;r.strokeStyle='#062138d9';r.stroke()
    r.strokeStyle=tone;r.lineWidth=5.5
    if(!p.cruise&&!race.active)r.setLineDash([11,10])
    r.shadowBlur=10;r.shadowColor=tone;r.stroke();r.restore()
    if(!race.active)for(const s of places){
      if(s===end)continue
      const [x,y]=project(s)
      if(Math.abs(x)>284||y< -195||y>167||Math.hypot(x,y)<40||Math.hypot(x-ax,y-ay)<49)continue
      if(reserved(x,y))continue
      r.save();r.translate(x,y)
      circle(r,0,0,22,'#051d32')
      r.strokeStyle=color(s);r.lineWidth=2;circle(r,0,0,20)
      r.scale(1.24,1.24);r.translate(-12,-12);r.lineWidth=2.45;r.stroke(icons[glyph(s)]);r.restore()
    }
    if(Math.hypot(tx,ty)>35){
      r.save();r.translate(ax,ay)
      r.shadowColor=tone;r.shadowBlur=15
      circle(r,0,0,23,tone);r.shadowBlur=0
      if(end.stop){
        r.strokeStyle='#032235';r.scale(1.36,1.36);r.translate(-12,-12);r.lineWidth=2.5;r.stroke(icons[glyph(end)])
      }else{
        r.rotate(TAU/8);r.fillStyle='#05263c';r.fillRect(-11,-11,22,22)
        r.fillStyle=tone;r.fillRect(-4,-4,8,8)
      }
      r.restore()
    }
    // Faceted position marker.
    r.save()
    r.shadowBlur=12;r.shadowColor='#021526'
    r.beginPath();r.moveTo(0,-30);r.lineTo(22,18);r.lineTo(0,9);r.lineTo(-22,18);r.closePath()
    r.lineWidth=7;r.strokeStyle='#071b2c';r.stroke()
    r.fillStyle='#fff';r.fill();r.shadowBlur=0
    r.fillStyle='#9de7ef';r.beginPath();r.moveTo(0,-25);r.lineTo(20,16);r.lineTo(0,9);r.fill()
    r.restore()
    r.restore()
    // Bearing, north needle and metric scale are screen anchored.
    const degrees=(Math.round(p.heading*360/TAU)%360+360)%360
    const bearing=['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8]
    r.save()
    r.textAlign='left';r.textBaseline='middle'
    r.shadowColor='#001423';r.shadowBlur=6
    r.fillStyle='#e6faff';r.font=compact?'bold 42px Arial':'bold 30px Bahnschrift, Arial'
    r.fillText(compact?bearing:bearing+'  '+pad(degrees,3)+'°',29,compact?51:38)
    if(!compact){
      r.lineWidth=3;r.strokeStyle='#cdf6ff';r.fillStyle='#cdf6ff'
      const meters=k>.55?100:200,w=meters*k
      r.font='26px Bahnschrift, Arial'
      r.fillText(meters+' m',29,345)
      r.beginPath();r.moveTo(30,360);r.lineTo(30,369);r.lineTo(30+w,369);r.lineTo(30+w,360);r.stroke()
    }
    r.translate(550,50);circle(r,0,0,33,'#001629be')
    r.lineWidth=2;r.strokeStyle='#c1e5fe8c';circle(r,0,0,32)
    r.rotate(-p.heading);r.shadowBlur=0
    for(const tint of ['#ff866f','#dbfbff']){
      r.beginPath();r.moveTo(0,-27);r.lineTo(10,0);r.lineTo(-10,0)
      r.fillStyle=tint;r.fill();r.rotate(Math.PI)
    }
    r.restore()
  }
  function render(){
    const k=scale(),size=map.clientWidth
    if(!size)return
    const length=radius*k,active=places[selected],factor=1000/size
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,1000,1000)
    c.save();c.translate(500-x*k,500-z*k)
    c.drawImage(sheet,-length,-length,length*2,length*2)
    const interval=zoom>=5?100:zoom>=2?250:500
    c.strokeStyle='#d0edff23';c.lineWidth=1.4
    for(let i=-3000;i<=3000;i+=interval){
      line(c,-length*2,i*k,length*2,i*k);line(c,i*k,-length*2,i*k,length*2)
    }
    if(zoom>1.8){
      c.strokeStyle='#ffdb937d';c.lineWidth=2.2;c.setLineDash([7,10])
      for(const j of jumps)line(c,j.x*k,j.z*k,(j.x+j.s*95)*k,(j.z-j.c*95)*k)
      c.setLineDash([])
      if(!active.stop&&!stunt){
        c.strokeStyle='#9dffefaa';c.lineWidth=2;circle(c,active.x*k,active.z*k,95*k)
      }
    }
    if(!stunt)course(c,active,k,teal,4)
    if(stunt){
      c.font='bold 23px Arial';c.fillStyle='#ffe0a6';c.textAlign='center'
      for(const [i,j] of jumps.entries())c.fillText('J'+(i+1)+'  ·  '+j.h+' m',j.x*k,j.z*k+36)
    }
    ramps(c,k,zoom>2?15:10)
    arrow(c,p.x*k,p.z*k,p.heading,16)
    c.restore()
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=white
    c.font='bold 24px Arial';c.fillText('N',949,48)
    arrow(c,949,94,0,13)
    const meters=zoom<1.7?1000:zoom<3?500:zoom<6?250:100
    const bar=meters*k
    c.fillStyle='#051729cf';c.fillRect(21,902,bar+40,77)
    c.strokeStyle=white;c.lineWidth=3;line(c,41,962,41+bar,962)
    for(const i of [0,.5,1])line(c,41+i*bar,952,41+i*bar,964)
    c.font='24px Arial';c.fillStyle=white;c.fillText(fmt(meters),41+bar/2,932)
    c.textAlign='right';c.fillStyle='#b4dbed';c.fillText(zoom.toFixed(1)+' ×',964,953)

    // Keep labels upright, reserving the pin and vehicle bounds first.
    const bounds=[],shown=[]
    const overlaps=(a,b)=>Math.abs(a.u-b.u)<a.w+b.w+2&&Math.abs(a.v-b.v)<a.h+b.h+1
    const project=s=>({u:(500+(s.x-x)*k)/factor,v:(500+(s.z-z)*k)/factor})
    bounds.push({...project(p),w:8,h:9})
    const pinSize=parseFloat(getComputedStyle(markers[0]).width)||24
    for(const s of places){
      const a=markers[s.id],pos=project(s)
      a.hidden=stunt||!allowed(s)||Math.min(pos.u,pos.v,size-pos.u,size-pos.v)<pinSize*.38
      if(a.hidden)continue
      if(zoom>3){
        const lift=Math.min(39,Math.max(0,pos.v-pinSize))
        c.strokeStyle=color(s);c.lineWidth=1.8
        line(c,pos.u*factor,pos.v*factor,pos.u*factor,(pos.v-lift)*factor)
        circle(c,pos.u*factor,pos.v*factor,4,color(s))
        pos.v-=lift
      }
      a.style.left=pos.u+'px';a.style.top=pos.v+'px'
      bounds.push({...pos,w:pinSize/2,h:pinSize/2})
      shown.push({s,pos})
    }
    for(const {s,pos} of shown.sort((a,b)=>(b.s===active)-(a.s===active))){
      const el=markers[s.id].lastElementChild,{u,v}=pos
      const w=s.name.length*5.6+2,h=8
      el.hidden=true
      for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0],[-1,-1],[1,-1],[-1,1],[1,1]]){
        const box={u:u+dx*(pinSize*.5+w+2),v:v+dy*(pinSize*.5+h+1),w,h}
        if(box.u<w||box.v<h||box.u>size-w||box.v>size-h||bounds.some(b=>overlaps(b,box)))continue
        el.hidden=false
        el.style.left='calc(50% + '+(box.u-u)+'px)'
        el.style.top='calc(50% + '+(box.v-v)+'px)'
        bounds.push(box);break
      }
    }
    $('#stuntView').textContent=stunt?'返回全图':'特技区'
    $('#stuntView').setAttribute('aria-pressed',String(stunt))
    $('#less').disabled=zoom<=1;$('#more').disabled=zoom>=10
  }
  function move(u,v,n){
    zoom=clamp(n,1,10)
    const bound=Math.min(radius,radius*(zoom-1))
    x=clamp(u,-bound,bound);z=clamp(v,-bound,bound);render()
  }
  function magnify(n,dx=0,dy=0){
    const k=scale(),m=clamp(zoom*n,1,10)
    const delta=1000/map.clientWidth*(1-zoom/m)/k
    move(x+dx*delta,z+dy*delta,m)
  }
  $('#more').onclick=()=>magnify(1.55)
  $('#less').onclick=()=>magnify(1/1.55)
  $('#locate').onclick=()=>{stunt=false;move(p.x,p.z,Math.max(zoom,4))}
  $('#overview').onclick=()=>{stunt=false;move(0,0,1)}
  $('#stuntView').onclick=()=>{stunt=!stunt;move(0,0,stunt?2.27:1)}
  map.onwheel=e=>{
    e.preventDefault()
    const r=map.getBoundingClientRect()
    magnify(Math.exp(clamp(-e.deltaY*.002,-.6,.6)),e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)
  }
  let drag
  map.onpointerdown=e=>{
    if(e.target!==c.canvas||e.button!==0)return
    c.canvas.setPointerCapture(e.pointerId)
    drag={u:e.clientX,v:e.clientY,x,z}
  }
  map.onpointermove=e=>{
    if(!drag||!c.canvas.hasPointerCapture(e.pointerId))return
    const k=1000/map.clientWidth/scale()
    move(drag.x+(drag.u-e.clientX)*k,drag.z+(drag.v-e.clientY)*k,zoom)
  }
  map.onpointerup=map.onpointercancel=()=>{drag=null}
  new ResizeObserver(render).observe(map)
  function choose(id,center){
    selected=id
    const s=places[id]
    if(stunt){stunt=false;zoom=1;x=z=0}
    if(center&&zoom>1){x=s.x;z=s.z}
    for(const layer of layers)layer.setAttribute('aria-pressed',String(layer.dataset.type===filter))
    for(const item of places){
      const row=rows[item.id],a=markers[item.id]
      row.hidden=!allowed(item)
      for(const el of [a,row]){
        el.classList.toggle('selected',item===s)
        el.classList.toggle('found',!!item.found)
        el.style.setProperty('--tone',color(item))
        el.setAttribute('aria-pressed',String(item===s))
      }
      row.lastElementChild.textContent=item.found?'✓':fmt(dist(item,p))
    }
    const list=$('#stations'),row=rows[id]
    if(row.offsetTop<list.scrollTop||row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=row.offsetTop
    $('#total').textContent=progress()
    $('#notes').innerHTML='<strong>'+s.name+'</strong><span>'+s.en+'　·　'+fmt(dist(p,s))+'</span><br>'+(s.found||s.stop?s.note:'靠近至 95 米内，按 U 扫描约 1.5 秒。巡游可自动完成考察。')
    move(x,z,zoom)
  }
  for(const s of places){
    const a=document.createElement('button'),b=document.createElement('button')
    a.title=s.name;a.setAttribute('aria-label',s.name)
    const symbol=s.stop?svg(s):pad(s.id+1)
    a.innerHTML=symbol+'<span>'+s.name+'</span>'
    b.innerHTML='<span>'+symbol+'</span>'+s.name+'<i></i>'
    a.onclick=()=>choose(s.id,false);b.onclick=()=>choose(s.id,true)
    markers.push(a);rows.push(b);map.append(a);$('#stations').append(b)
  }
  for(const el of layers)el.onclick=()=>{
    filter=el.dataset.type
    $('#stations').scrollTop=0
    choose(allowed(places[selected])?selected:places.find(allowed).id,true)
  }
  function highlight(id){
    zoom=1;x=z=0;filter='all';stunt=false;$('#stations').scrollTop=0;choose(id,false)
  }
  return {drawRadar,highlight,selected:()=>selected}
}

