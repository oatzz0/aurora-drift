import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
await mkdir('tests/shots',{recursive:true})
const b=await chromium.launch({channel:process.env.CHANNEL||'chrome'})
try {
 const page=await b.newPage({viewport:{width:1200,height:675}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.context().setOffline(true)
 await page.goto(pathToFileURL('tests/qa.html').href)
 const key=k=>page.keyboard.press(k),wait=t=>page.waitForTimeout(t)
 const shot=n=>page.screenshot({path:'tests/shots/'+n+'.jpg',quality:94})
 await page.waitForSelector('body[data-scene=home]')
 await page.click('#start')
 await page.waitForSelector('body[data-scene=play]')
 await key('2')
 const panels=()=>page.evaluate(()=>{
   const car=qa.scene.getObjectByName('Expedition 07')
   return [...car.getObjectsByProperty('name','Door armor').filter(o=>o.visible).map(o=>o.position.x<0?'left':'right'),
     ...car.getObjectsByProperty('name','Bumper armor').filter(o=>o.visible).map(o=>o.position.z<0?'front':'rear')].sort()
 })
 await page.evaluate(()=>Object.assign(qa.p,{x:0,z:2599.9,speed:-12,heading:0,course:0}))
 await wait(600)
 assert.deepEqual(await panels(),['rear'])
 await shot('rear-impact')
 await page.waitForFunction(()=>!Object.keys(qa.p.guards).length)
 assert.deepEqual(await panels(),[])
 await page.evaluate(()=>Object.assign(qa.p,{x:0,z:2599.9,speed:-12,heading:.78,course:.78}))
 await wait(460)
 assert.deepEqual(await panels(),['rear','right'])
 await page.mouse.wheel(0,-350)
 await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:-350,movementY:18})))
 await wait(420)
 await shot('corner-impact')
 await key('r')
 await wait(200)
 assert.deepEqual(await panels(),[])
 assert.deepEqual(errors,[])
 console.log('Rear and corner guards deployed independently, retracted and reset')
}finally{await b.close()}
