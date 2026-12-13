import {sin,cos,PI,TAU,STEEL,DARK,SNOW,WHITE,RED,GOLD,GLASS,HOT,COLD,SIGNAL,around} from './scenery.js'

const sides=[-1,1], mint=0x77ffbb, lilac=0xbc97ff
function base(s,x,z,r,h){
  s.shade.patch(x,z,r*1.85,r*1.7,.85)
  s.obstacle(x,z,r,h)
}
function mast(s,x,y,z,h){
  s.body.drum(x,y,z,.23,h,STEEL,8,.09)
  s.glow.drum(x,y+h,z,.27,.42,SIGNAL,8)
  s.halo([x,y+h,z],SIGNAL,3,1)
}
// Glazed annexes have a raised foundation, metal mullions and a snow cap.
function lodge(s,x,z,w,d,h,color=RED){
  const {body:b,glow:g}=s
  b.box([x,h/2,z],[w,h,d],color)
  b.box([x,.6,z],[w+.4,1.2,d+.4],DARK)
  b.box([x,h,z],[w+1.5,.6,d+1.5],STEEL)
  b.box([x,h+.46,z],[w+1.25,.38,d+1.25],SNOW)
  for(const side of sides){
    for(let i=1;i<w/2-1;i+=2.2)for(const a of sides){
      const u=x+a*i,v=z+side*d/2
      b.box([u,h-.98,v],[2,1.4,.25],DARK)
      g.box([u,h-.96,v],[1.6,.93,.29],i>6?COLD:HOT)
    }
    b.box([x,1.73,z+side*d/2],[2.4,3.46,.32],GLASS)
  }
  const n=Math.ceil(w/d)
  for(let i=0;i<n;i++)base(s,x+w*((i+.5)/n-.5),z,d*.56,h+.65)
}
function wind(s){
  const {body:b}=s
  for(const [x,z,h] of [[-31,-8,39],[0,9,48],[31,-8,39]]){
    base(s,x,z,3.3,h+2)
    b.drum(x,0,z,3.4,2,STEEL)
    b.drum(x,2,z,1.72,h-2,WHITE,12,.78)
    for(const y of [2,6,h-6])b.drum(x,y,z,y===h-6?.94:1.73,1.35,RED)
    b.box([x,h,z],[2.9,2.9,6],SNOW)
    mast(s,x,h+1,z-2,1.4)
    const w=s.moving([x,h,z+3.55]),r=h*.37
    w.body.rod([0,0,-1],[0,0,2],1.63,RED,14,.4)
    for(let k=0;k<3;k++){
      const a=k*TAU/3
      const v=(r,t)=>[r*sin(a)+t*cos(a),r*cos(a)-t*sin(a),0]
      w.body.rod(v(1,0),v(r*.29,0),.57,WHITE)
      w.body.quad(v(r*.18,-.45),v(r*.23,1.52),v(r*.87,.31),v(r*.87,-.43),SNOW)
      w.body.quad(v(r*.87,-.43),v(r*.87,.31),v(r,0),v(r,-.32),RED)
    }
    s.animate.push(t=>w.g.rotation.z=-t*26/h+x)
    for(let i=-2;i<=2;i++)s.obstacle(x+i*r*.4,z+3.5,3,h+r,h-r)
  }
  lodge(s,0,-11,16,8,5)
}
function beacon(s){
  const {body:b,glow:g}=s
  base(s,0,0,9,10);s.obstacle(0,0,5.5,45)
  b.drum(0,0,0,10,6,DARK,10,7)
  b.drum(0,6,0,7.6,.73,SNOW,10)
  for(let i=0;i<6;i++){
    const r=5.7-i*.42
    b.drum(0,6.7+i*5,0,r,5,i%2?SNOW:RED,24,r-.42)
    for(const a of [0,PI/2,PI,1.5*PI])g.box(around(0,9+i*5,0,r-.17,a+i*.6),[.92,1.72,.36],HOT,a+i*.6)
  }
  b.drum(0,36.7,0,3.6,1.7,STEEL,24,5.6)
  b.drum(0,38.4,0,5.6,.48,DARK,24)
  b.ring(a=>around(0,40,0,5.35,a),.09,WHITE,24)
  for(let i=0;i<16;i++){
    const a=i*TAU/16
    b.drum(5.35*sin(a),38.8,5.35*cos(a),.09,1.2,WHITE,6)
    b.drum(3*sin(a),38.8,3*cos(a),.14,5.2,DARK,6)
  }
  b.drum(0,44,0,4.2,3,RED,16,.5)
  mast(s,0,47,0,3);s.obstacle(0,0,1,50,45)
  const lens=s.moving([0,41.5,0])
  lens.body.drum(0,-2,0,2,4,GLASS)
  lens.glow.rod([0,0,1],[0,0,2.65],1.25,HOT,16,1.86)
  lens.halo([0,0,3.1],HOT,21);lens.halo([0,0,4.4],HOT,8)
  s.animate.push(t=>lens.g.rotation.y=t*TAU/7)
  lodge(s,-16,-6,13,8,5)
}
function air(s){
  const {body:b,glow:g}=s
  lodge(s,-8,-5,32,20,13,STEEL)
  for(const d of sides){
    const z=-5+d*10.3
    b.box([-8,5,z],[27,10,.5],GLASS)
    for(let i=-12;i<=12;i+=3)b.box([-8+i,5,z],[.19,10,.62],WHITE)
    g.box([-8,10,z],[27,.27,.65],COLD)
    for(let i=0;i<8;i++){
      const x=-8+15*d
      b.box([x,.38,10+i*8],[.76,.76,.76],DARK)
      g.box([x,.9,10+i*8],[.53,.33,.53],COLD)
      s.halo([x,1,10+i*8],COLD,2.7)
    }
  }
  const x=19
  base(s,x,0,4.7,23);s.obstacle(x,0,8,30,21)
  b.drum(x,0,0,4.8,21,WHITE,8,3.1)
  for(const y of [6,8,10])b.drum(x,y,0,4.48,.92,RED,8)
  b.drum(x,21,0,4,2.5,DARK,8,8)
  b.drum(x,23.5,0,6,4,GLASS,8,8)
  for(let i=0;i<8;i++){
    const a=(i+.5)*TAU/8
    g.box(around(x,25.35,0,6.46,a),[4.69,2.6,.14],COLD,a)
    b.rod(around(x,23.5,0,6,i*PI/4),around(x,27.5,0,8,i*PI/4),.26,DARK)
  }
  b.drum(x,27.5,0,8.66,1,RED,8)
  b.drum(x,28.5,0,8.66,.53,SNOW,8)
  mast(s,x,29,0,7);s.obstacle(x,0,.3,36,29)
}
function hotel(s){
  const {body:b,glow:g}=s
  for(let i=0;i<3;i++){
    const x=(i-1)*18,z=i===1?-5:5,n=[6,10,4][i]
    base(s,x,z,10,n*4+2)
    b.drum(x,0,z,9,n*4,GLASS,16)
    for(let k=0;k<n;k++){
      const y=k*4
      b.drum(x,y,z,10.5,.55,WHITE,16)
      b.drum(x,y+.52,z,10.5,.22,SNOW,16)
      for(let j=0;j<16;j++){
        const a=TAU*(j+.5)/16
        b.box(around(x,y+2,z,9,j*TAU/16),[.34,4,.43],STEEL,j*TAU/16)
        if((j*3+k*5+i)%7>2)g.box(around(x,y+2,z,8.9,a),[2.7,1.75,.13],k===n-1?mint:0xffca8a,a)
      }
    }
    b.drum(x,n*4,z,10.7,1,WHITE,16)
    g.drum(x,n*4+.95,z,10.7,.38,mint,16)
    b.drum(x,n*4+1.3,z,10.7,.71,SNOW,16)
  }
  lodge(s,0,7,16,8,5,STEEL)
}
function plant(s){
  const {body:b,glow:g}=s
  lodge(s,0,0,22,13,12,RED)
  for(const d of sides){
    const x=d*18
    base(s,x,-11,4.5,47)
    for(let i=0;i<8;i++)b.drum(x,i*5.8,-11,4.4-i*.33,5.8,i%2?RED:WHITE,16,4.07-i*.33)
    b.drum(x,46.4,-11,2.3,.6,DARK)
    s.halo([x,47,-11],SIGNAL,5,1)
    base(s,x,9,6.2,11)
    b.drum(x,0,9,6,9,STEEL,24)
    b.drum(x,9,9,6,2,SNOW,24,2)
    for(let i=0;i<5;i++)b.drum(x,1+i*1.65,9,6.16,.23,i===3?GOLD:DARK,24)
    for(const z of [-4,0,4]){
      b.rod([d*9,7,z],[x,7,z],.67,GOLD)
      b.rod([x,7,z],[x,7,-11],.67,GOLD)
      s.obstacle(x*.8,z,4,8,6)
    }
    for(let j=0;j<5;j++)g.box([d*(3+j*1.55),5,6.6],[.67,5,.18],HOT)
  }
}
function orbit(s){
  const {body:b,glow:g}=s
  base(s,0,0,19,7)
  for(let i=0;i<4;i++){
    b.drum(0,i*1.75,0,19-i*2,1.75,STEEL,32)
    g.drum(0,i*1.75+1.44,0,19.1-i*2,.21,lilac,32)
  }
  b.drum(0,7,0,9,11,GLASS,12,2)
  g.drum(0,18,0,2,7,COLD,8,0)
  s.obstacle(0,0,15,40,7)
  for(let i=0;i<3;i++){
    const r=11+i*2,m=s.moving([0,23,0])
    const point=a=>[r*cos(a),r*sin(a),0]
    m.body.ring(point,.56,WHITE,52)
    for(const d of sides)m.glow.ring(a=>[r*cos(a),r*sin(a),d*.49],.19,[HOT,COLD,lilac][i],52)
    m.glow.drum(r,-1,0,1,2,HOT,10);m.halo([r,0,0],HOT,7)
    s.animate.push(t=>m.g.rotation.set(.28+i*.28,t*.29+i*PI/3,-.61*t+i,'YXZ'))
  }
}
function clock(s){
  const {body:b,glow:g}=s
  const copper=0x196577
  lodge(s,0,-9,32,12,9,0x965348)
  base(s,0,2,6.6,34)
  b.box([0,16,2],[10,32,10],0x914639)
  for(const y of [1,10,22,32]){
    b.box([0,y,2],[11,.72,11],WHITE)
    b.box([0,y+.53,2],[11.7,.34,11.7],SNOW)
  }
  for(let i=0;i<4;i++){
    const a=i*PI/2
    const pt=(x,y,z)=>[z*sin(a)+x*cos(a),y,2+z*cos(a)-x*sin(a)]
    for(let j=-1;j<=1;j++)g.box(pt(j*2.5,16,5),[1.4,7,.3],HOT,a)
    b.rod(pt(0,27,5),pt(0,27,5.55),4,STEEL,32)
    g.rod(pt(0,27,5.55),pt(0,27,5.63),3.52,0xffdfae,32)
    for(let j=0;j<12;j++){
      const ang=j*TAU/12
      b.rod(pt(2.6*sin(ang),27+2.6*cos(ang),5.69),pt(3.26*sin(ang),27+3.26*cos(ang),5.69),.14,DARK)
    }
    for(const [x,y] of [[-1.56,1.2],[1,2.55]])b.rod(pt(0,27,5.7),pt(x,27+y,5.7),.2,DARK)
    const u=pt(4.7,33,4.7)
    b.drum(u[0],33,u[2],1.6,5,copper,8,.06)
    b.rod(u,[0,50,2],.27,GOLD)
  }
  b.drum(0,33,2,6.8,17,copper,8,0)
  mast(s,0,50,2,4)
  s.obstacle(0,2,5.5,50,33);s.obstacle(0,2,.5,54,50)
}
function gate(s){
  const {body:b,glow:g}=s
  for(const d of sides)for(const f of sides){
    const x=d*17,z=f*11
    base(s,x,z,4,15)
    b.drum(x,0,z,4,2,STEEL,8)
    const at=t=>[x*cos(t*PI/2),2+24*sin(t*PI/2),z*(1-.36*t)]
    for(let i=0;i<18;i++){
      const u=at(i/18),v=at((i+1)/18)
      b.rod(u,v,2.42,i%3?WHITE:STEEL,8)
      for(const side of sides)g.rod([u[0],u[1],u[2]+side*2.35],[v[0],v[1],v[2]+side*2.35],.28,f===1?COLD:HOT)
      if(i%3===0)s.obstacle(v[0],v[2],4,v[1]+5,Math.max(0,u[1]-3))
    }
  }
  b.rod([0,26,-8],[0,26,8],2.1,GLASS)
  s.obstacle(0,0,6,28,23)
  for(const d of sides){
    b.rod([d*17,5,-11],[d*17,5,11],.64,DARK)
    for(let i=-2;i<=2;i++)s.obstacle(d*17,i*4,2,6,4)
    g.rod([d*17,5.6,-11],[d*17,5.6,11],.22,COLD)
    s.halo([0,26,d*10],COLD,10)
  }
}
export const buildings=[wind,beacon,air,hotel,plant,orbit,clock,gate]
