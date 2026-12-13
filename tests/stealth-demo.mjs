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
  await page.goto(pathToFileURL('index.html').href)
  await page.waitForSelector('body[data-scene=home]')
  await page.waitForTimeout(1150)
  await page.screenshot({path:'cover.jpg',quality:96})
  await page.evaluate(()=>{
    document.getElementById('sound').click()
    document.getElementById('sound').click()
    const stream=document.querySelector('#world').captureStream(30)
    stream.addTrack(window.mix.stream.getAudioTracks()[0])
    window.recorded=[]
    window.recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:10900000,audioBitsPerSecond:160000})
    window.recorder.ondataavailable=e=>window.recorded.push(e.data)
    window.recorder.start(250)
  })
  const delay=n=>page.waitForTimeout(n)
  await page.click('#start')
  await page.waitForSelector('body[data-scene=play]')
  const key=k=>page.keyboard.press(k)
  const pan=(x,y=0)=>page.evaluate(([movementX,movementY])=>document.dispatchEvent(new MouseEvent('mousemove',{movementX,movementY})),[x,y])
  await key('2')
  await page.mouse.wheel(0,-390)
  await pan(145,145)
  await delay(600)
  await page.keyboard.down('Shift')
  await delay(1500)
  await page.keyboard.up('Shift')
  await delay(1200)
  for(let i=0;i<32;i++){await pan(11,-1);await delay(29)}

  await delay(420);await key('4');await page.waitForSelector('body.defending')
  await delay(3500)
  await page.keyboard.down('w')
  await delay(2570)
  await page.keyboard.up('w')
  await key('3');await page.keyboard.down('a');await page.keyboard.down('e')
  await delay(620);await page.keyboard.up('a')
  await delay(620);await page.keyboard.up('e')
  await page.keyboard.down('Shift')
  await page.waitForFunction(()=>parseInt(document.querySelector('#percent').textContent)<=6)
  await delay(350)
  await page.keyboard.up('Shift')
  await delay(1200);await key('4');await delay(8300)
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
  await writeFile('tests/amber.webm',Buffer.concat(chunks))
  console.log('Captured',length,'bytes')
}finally{await browser.close()}


