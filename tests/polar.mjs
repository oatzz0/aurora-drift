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
 const inspect=()=>page.evaluate(()=>{
   const car=qa.scene.getObjectByName('Expedition 07')
   const parts=name=>car.getObjectsByProperty('name',name)
   const lamps=parts('Roof spotlight'),wheels=parts('Wheel armor')
   return {lights:lamps.filter(o=>o.visible).length,
    shields:wheels.filter(o=>o.visible).length,
    plates:parts('Shield plate').filter(o=>o.position.y===0&&o.position.z===0).length}
 })
 await key('h')
 await page.evaluate(()=>Object.assign(qa.p,{x:-65+78*Math.sin(-4.3),z:-860,heading:0,course:0,speed:0}))
 await key('n')
 await page.waitForFunction(()=>qa.scene.fog.color.getHex()===0x09152e)
 await wait(350)
 assert.equal((await inspect()).lights,2)
 await shot('polar-road')
 await page.evaluate(()=>Object.assign(qa.p,{x:0,z:-48,heading:0,course:0,speed:0}))
 await wait(900)
 await shot('polar-ice')
 // Sample the same strip of ice in both modes, before the first scan pulse.
 const deltas=await page.evaluate(()=>{
   const {p,camera,draw,renderer}=qa
   const gl=renderer.getContext(),mode=p.mode
   const sample=()=>{
     draw(0)
     return [65,115,146,183].map(d=>{
       const ndc=camera.position.clone().set(p.x,0,p.z-d).project(camera)
       const x=Math.round((1+ndc.x)*gl.drawingBufferWidth*.5)
       const y=Math.round((1+ndc.y)*gl.drawingBufferHeight*.5)
       const rgb=new Uint8Array(9*4)
       gl.readPixels(x-4,y,9,1,gl.RGBA,gl.UNSIGNED_BYTE,rgb)
       return rgb.filter((v,i)=>i%4===1).reduce((a,b)=>a+b)/9
     })
   }
   const lit=sample()
   p.armor=.8
   const stowed=sample()
   p.armor=.05
   const halfway=sample()
   p.armor=0
   if(Math.abs(stowed[1]-sample()[1])<35||!(stowed[1]<halfway[1]&&halfway[1]<lit[1]))
     throw Error('Roof beam on ice out of sync with folding projectors')
   p.mode=5
   const dark=sample()
   p.mode=mode
   draw(0)
   return lit.map((v,i)=>Math.round(v-dark[i]))
 })
 console.log('Added green channel at 65/115/146/183 m:',deltas)
 assert(deltas[0]>35&&deltas[1]>35&&deltas[2]>5&&Math.abs(deltas[3])<10)
 await key('n')
 await page.evaluate(()=>{
   const {camera,p}=qa,update=camera.updateProjectionMatrix.bind(camera)
   window.view=[3.3,2.42,-6.3,1.02,33]
   camera.updateProjectionMatrix=function(){
     const [x,y,z,h,fov]=window.view
     this.position.set(p.x+x,p.height+y,p.z+z)
     this.lookAt(p.x,p.height+h,p.z)
     this.fov=fov
     update()
   }
 })
 await page.waitForFunction(()=>qa.scene.fog.color.getHex()===0x3a668d)
 await wait(350)
 await shot('polar-lamps')
 await page.evaluate(()=>window.view=[6.5,1.67,-3.8,1,28])
 await wait(350)
 await shot('polar-side')
 await key('4')
 await page.waitForFunction(()=>qa.p.armor===1)
 await wait(300)
 assert.deepEqual(await inspect(),{lights:0,shields:4,plates:32})
 await shot('polar-armor')
 await key('2')
 await page.waitForFunction(()=>qa.p.armor===0)
 const back=await inspect()
 assert.equal(back.lights,2)
 assert.equal(back.shields,0)
 assert.deepEqual(errors,[])
 console.log('Night driving, roof projectors and four wheel guards passed')
}finally{await b.close()}
