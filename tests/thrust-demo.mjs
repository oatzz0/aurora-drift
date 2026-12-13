// Record the local WebGL canvas and its Web Audio mix. No microphone access.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('pageerror',e=>console.error(e))
  await page.addInitScript(()=>{
    const connect=DynamicsCompressorNode.prototype.connect
    DynamicsCompressorNode.prototype.connect=function(node,...rest){
      if(node===this.context.destination){
        window.mix=this.context.createMediaStreamDestination()
        connect.call(this,window.mix)
      }
      return connect.call(this,node,...rest)
    }
  })
  await page.goto(pathToFileURL('tests/qa.html').href)
  await page.waitForSelector('body[data-scene=home]')
  await page.waitForTimeout(1150)
  const delay=n=>page.waitForTimeout(n)
  await page.click('#start')
  await page.waitForSelector('body[data-scene=play]')
  const key=k=>page.keyboard.press(k)
  await key('2')
  const pose=(x,z,heading)=>page.evaluate(([x,z,heading])=>{Object.assign(qa.p,{x,z,heading,course:heading,speed:0})},[x,z,heading])
  await pose(-220*1.34,-90*1.34,Math.atan2(220,-90))
  await page.mouse.wheel(0,-330)
  await delay(1200)
  await page.evaluate(()=>{

    const stream=document.querySelector('#world').captureStream(30)
    stream.addTrack(window.mix.stream.getAudioTracks()[0])
    window.recorded=[]
    window.recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:10900000,audioBitsPerSecond:160000})
    window.recorder.ondataavailable=e=>window.recorded.push(e.data)
    window.recorder.start(250)
  })
  const until=fn=>page.waitForFunction(fn,null,{timeout:12000})
  await delay(560)
  await page.keyboard.down('Shift')
  await until(()=>qa.p.jump>0)
  await page.keyboard.up('Shift')
  const pan=(movementX,movementY)=>page.evaluate(([movementX,movementY])=>document.dispatchEvent(new MouseEvent('mousemove',{movementX,movementY})),[movementX,movementY])
  await delay(890)
  for(let i=0;i<15;i++){await pan(-20,9);await delay(28)}
  await until(()=>qa.p.liftJet>.4)
  await until(()=>qa.p.height===0)
  await page.keyboard.down('Space');await page.keyboard.down('d')
  await delay(1280);await page.keyboard.up('d');await page.keyboard.up('Space')
  await key('3')
  await page.keyboard.down('w');await delay(2340)
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  await until(()=>qa.p.speed===0)
  await page.keyboard.up('Space')
  await delay(470)
  for(let i=0;i<22;i++){await pan(19,-2);await delay(26)}
  await delay(860)
  await key('2')
  await until(()=>qa.p.height===0)
  await delay(2900)
  const length=await page.evaluate(async()=>{
    await new Promise(r=>{window.recorder.onstop=r;window.recorder.stop()})
    window.recording=new Blob(window.recorded)
    return window.recording.size
  })
  const chunks=[]
  for(let i=0;i<length;i+=524288){
    const data=await page.evaluate(i=>new Promise(r=>{
      const reader=new FileReader()
      reader.onload=()=>r(reader.result.split(',')[1])
      reader.readAsDataURL(window.recording.slice(i,i+524288))
    }),i)
    chunks.push(Buffer.from(data,'base64'))
  }
  await writeFile('tests/thrust.webm',Buffer.concat(chunks))
  console.log('Captured',length,'bytes')
}finally{await browser.close()}








