const {sin,cos,hypot,atan2,PI}=Math
export const radius=2600
export const north=z=>-65+78*sin(z*.005)
export const east=x=>45+88*sin(x*.004)
export const ring=a=>1670+142*sin(3*a)+64*cos(5*a)
export const shore=a=>525+64*sin(3*a)+43*cos(5*a)
export function roadDistance(x,z){
  return Math.min(Math.abs(x-north(z)),Math.abs(z-east(x)),Math.abs(hypot(x,z)-ring(atan2(z,x))))
}
export function surfaceAt(x,z){
  if(hypot(x,z)<shore(atan2(z,x)))return '冰湖'
  return roadDistance(x,z)<8?'雪道':'雪原'
}
export const villages=[
 [north(-985),-985,'松灯村','PINE LIGHT','红松林中的木屋沿北线分布，街灯一直亮到天明。'],
 [north(1360),1360,'雪谷牧场','SNOW VALE','沿南线穿过木栅栏，村外是开阔的牧场。'],
 [-1940,east(-1940),'西岭营地','WEST RIDGE','西侧环线外的帐篷聚落，木柴火塘沿着村道分布。'],
 [1290,east(1290),'鹿溪村','ELK CREEK','东线上的渔村，蓝色小屋尽头是环湖公路。']
].map(([x,z,name,en,note],i)=>({x,z,name,en,note,id:i+6,village:true,stop:true}))

// Angles follow the ring road, with an offset for the forecourt.
export const landmarks=[
  [-132,96,'霜岬风场','FROST CAPE','三座风机守着西北环线。沿红色航标飞行，留意旋转的叶尖。','wind'],
  [-66,-94,'子夜灯塔','MIDNIGHT','黑白礁石上的条纹塔身高出树海，琥珀色灯光每隔七秒扫过雪原。','beacon'],
  [-28,105,'北星航站','POLARIS','循蓝色引导灯飞过停机库，塔台下方是雪原航空站。','air'],
  [30,85,'极光旅馆','BOREAL','沿东南环路寻找错层的玻璃露台。顶层环廊是观赏极光的好地方。','hotel'],
  [65,-100,'地热工坊','CALDERA','南坡的红白烟囱与铜管相连。入夜后，沿着锅炉房的暖光就能找到它。','plant'],
  [126,92,'星轨剧场','ORBIT','层层交叠的光环围绕舞台转动。从西南雪原上空可以看清整座剧场。','orbit'],
  [155,-104,'暮雪钟楼','VESPER','蓝色尖顶下的四面钟盘指向同一刻。拱窗里还透着灯光。','clock'],
  [null,0,'双峰之门','GEMINI','西线外的双拱雪门，两条光带在顶端交汇。对准中线，从拱下穿过。','gate']
].map(([deg,offset,name,en,note,glyph],i)=>{
  const a=deg*PI/180,d=ring(a)+offset
  return {x:deg===null?-1100:d*cos(a),z:deg===null?east(-1100)-90:d*sin(a),name,en,note,glyph,id:10+i,stop:true,landmark:true}
})
export const stops=[...villages,...landmarks]
export function roads(c){
  c.beginPath()
  for(let j=0;j<3;j++){
    for(let i=0;i<=512;i++){
      const a=i*PI/256,t=(i/256-1)*radius
      const x=j===0?north(t):j===1?t:ring(a)*cos(a)
      const z=j===0?t:j===1?east(t):ring(a)*sin(a)
      if(i===0)c.moveTo(x,z)
      else c.lineTo(x,z)
    }
  }
  c.stroke()
}

// Ramp origins mark the low end. Heading zero points north.
export const spawnZ=-48
export const tower={x:0,z:0,h:60,r:16}
export const jumps=[
  [-220,-90,null,40,12],[220,-80,null,40,12],[40,231,null,40,12],
  [-288,34,null,40,13],[600,316,PI/2,42,12],
  [-474,-670,0,36,8],[370,1050,PI,38,11]
].map(([x,z,angle,length,h])=>{
  const yaw=angle??atan2(-x,z)
  return {x,z,yaw,length,h,width:16,s:sin(yaw),c:cos(yaw),towardTower:angle===null}
})

export function rampAt(x,z){
  for(const ramp of jumps){
    const dx=x-ramp.x,dz=z-ramp.z
    const along=dx*ramp.s-dz*ramp.c
    if(along<0||along>ramp.length||Math.abs(dx*ramp.c+dz*ramp.s)>ramp.width*.5)continue
    const u=along/ramp.length
    return {ramp,y:ramp.h*u*u,slope:2*ramp.h*u/ramp.length}
  }
  return null
}
export function jumpZone(x,z,margin){
  return jumps.some(j=>{
    const a=(x-j.x)*j.s-(z-j.z)*j.c
    return a>=-margin-45&&a<=j.length+margin+145&&Math.abs((x-j.x)*j.c+(z-j.z)*j.s)<margin+14
  })
}
