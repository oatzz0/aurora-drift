import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const dir='tests/shots'
await mkdir(dir,{recursive:true})
const production=process.argv.includes('--release')
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:1536,height:864}})
const errors=[]
await p.context().setOffline(true)
p.on('request',req=>{if(/^https?:/i.test(req.url())) errors.push('Remote request '+req.url())})
console.log('Offline browser',process.env.CHANNEL||'chrome',production?'release':'test')
p.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,1100));if(m.type()==='error')errors.push(m.text())})
p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
const pause=t=>p.waitForTimeout(t)
const shot=async name=>{await pause(130);await p.screenshot({path:dir+'/'+name+'.jpg',quality:95,timeout:10000})}
const key=k=>p.keyboard.press(k)
await p.goto(pathToFileURL(production?'index.html':'tests/qa.html').href)
await p.waitForSelector('body[data-scene=home]',{timeout:16000})
await pause(800);await shot('home')
if(process.argv.includes('--home'))process.exitCode=0
else{
await p.mouse.click(910,486)
await p.waitForSelector('body[data-scene=play]',{timeout:17000})
await pause(550)
await shot('cruise')
await p.locator('[data-mode="1"].active').waitFor()
await key('h');assert(await p.locator('#game').evaluate(el=>el.inert))
await key('h');assert(!await p.locator('#game').evaluate(el=>el.inert))
await key('t');await shot('trial')
await p.locator('#raceStart').click()
await p.keyboard.down('w')
await pause(750);await shot('countdown')
await pause(4550);await shot('race')
await p.keyboard.up('w')
if(!production){
  const finish=await p.evaluate(()=>{
    const {race,p}=qa
    const run=()=>race.step(1/90,{
      gas:p.speed<34?1:0,
      turn:Math.sign(Math.sin(Math.atan2(race.target().x-p.x,p.z-race.target().z)-p.heading)),
      rise:Math.sign(race.target().h-p.targetHeight)
    })
    for(let step=0;step<14000&&race.active;step++)run()
    return {active:race.active,count:race.index}
  })
  assert.equal(finish.active,false);assert.equal(finish.count,16)
  await shot('record')
  await p.locator('#free').click()
}else await key('t')
await key('Home')
await pause(340)
await key('2')
await p.keyboard.down('w');await p.keyboard.down('d');await pause(660);await p.keyboard.up('d')
await p.keyboard.up('w')
await shot('drive')
await key('3');await pause(1350)
await shot('flight')
await p.locator('[data-mode="4"].active').waitFor()
assert.match(await p.locator('#alt').textContent(),/ALT/)
assert.deepEqual(await p.locator('#lineup kbd').allTextContents(),['1','2','3','4'])
assert.equal(await p.locator('#scanner').getAttribute('aria-pressed'),'false')
await key('u');await pause(470)
await shot('scan')
await p.locator('#scanner[aria-pressed="true"]').waitFor()
await p.locator('[data-mode="4"].active').waitFor()
await key('u')
await p.locator('#scanner[aria-pressed="false"]').waitFor()
await key('m');await shot('map')
await p.locator('#stations button').nth(2).click()
await p.locator('#autopilot').click()
await key('p')
await p.mouse.move(980,440)
await p.mouse.down();await p.mouse.move(570,450,{steps:5});await p.mouse.up()
await shot('photo')
const pic=p.waitForEvent('download',{timeout:10000})
await key('Space')
const download=await pic
assert.equal(await download.failure(),null)
const chunks=[]
for await(const part of await download.createReadStream())chunks.push(part)
const photo=Buffer.concat(chunks)
assert.equal(photo.toString('ascii',1,4),'PNG')
assert(photo.readUInt32BE(16)>=1536)
console.log('Photo saved',photo.readUInt32BE(16),photo.readUInt32BE(20))
await key('Escape');await key('Escape')
await shot('pause')
await p.locator('#returnHome').click()
await p.setViewportSize({width:412,height:875})
await pause(700)
await shot('mobile-home')
await p.locator('#start').click()
await p.waitForSelector('body[data-scene=play]',{timeout:16000})
await pause(450);await shot('mobile-game')
if(!production){
  await p.setViewportSize({width:1440,height:820})
  const metrics=await p.evaluate(async()=>{
    const frames=[]
    for(let k=0;k<50;k++)frames.push(await new Promise(resolve=>requestAnimationFrame(resolve)))
    const {p,renderer:r}=qa
    return {x:p.x,z:p.z,mode:p.mode,fps:49000/(frames.at(-1)-frames[0]),calls:r.info.render.calls,triangles:r.info.render.triangles}
  })
  console.log('Metrics:',metrics)
  assert.equal(metrics.mode,1)
  await p.waitForFunction(()=>qa.sites[0].found,null,{timeout:24000})
  await shot('found')
  for(let j=0;j<6;j++){
    await p.evaluate(j=>{
      const {sim,p,sites}=qa
      sim.mode(2);sim.choose(j)
      Object.assign(p,{x:sites[j].x+3,z:sites[j].z+33,heading:0,course:0,speed:0,height:0,targetHeight:0,flight:0,scan:0})
    },j)
    await pause(490)
    await shot('site'+j)
  }
  await key('u')
  await p.waitForFunction(()=>qa.sites[5].found,null,{timeout:6000})
  await p.reload()
  await p.waitForSelector('body[data-scene=home]',{timeout:15000})
  assert.deepEqual(await p.evaluate(()=>qa.sites.map(s=>s.found)),[true,false,false,false,false,true])
}
}
assert.equal(errors.length,0)
console.log('Browser smoke test passed')
}finally{await browser.close()}
