import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
await mkdir('tests/shots',{recursive:true})
const b=await chromium.launch({channel:process.env.CHANNEL||'chrome'})
try{
 const p=await b.newPage({viewport:{width:1120,height:630}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.context().setOffline(true)
 await p.goto(pathToFileURL('tests/qa.html').href)
 const key=k=>p.keyboard.press(k),wait=t=>p.waitForTimeout(t)
 const shot=n=>p.screenshot({path:'tests/shots/'+n+'.jpg',quality:94})
 await p.click('#start')
 await p.waitForSelector('body[data-scene=play]')
 await key('2');await key('c');await key('c');await wait(800)
 await shot('cutoff')
 await key('c');await key('3');await key('h')
 await p.keyboard.down('e');await wait(1600)
 await p.mouse.move(600,300)
 await wait(220)
 await p.keyboard.down('Shift')
 const tilt=()=>p.evaluate(()=>qa.scene.getObjectByName('Thrust pivot').rotation.x)
 await wait(430)
 assert(await tilt()>.4)
 await shot('ascend')
 await p.keyboard.up('e')
 await p.keyboard.down('q')
 await wait(1250)
 assert(await tilt()<-.4)
 await shot('descend')
 await p.keyboard.up('Shift');await p.keyboard.up('q')
 await wait(2400)
 assert(Math.abs(await tilt())<.05)
 assert.deepEqual(errors,[])
 console.log('Climb, descent, return to level passed')
}finally{await b.close()}
