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
  await pose(-65+78*Math.sin(-901*.005),-901,.012)
  await delay(1200)
  await page.evaluate(()=>{

    const stream=document.querySelector('#world').captureStream(30)
    stream.addTrack(window.mix.stream.getAudioTracks()[0])
    window.recorded=[]
    window.recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:10900000,audioBitsPerSecond:160000})
    window.recorder.ondataavailable=e=>window.recorded.push(e.data)
    window.recorder.start(250)
  })
  await page.keyboard.down('Space');await page.keyboard.down('w')
  await delay(2200);await page.keyboard.up('Space')
  await delay(1800);await key('n');await delay(1250)
  await page.keyboard.up('w')
  await page.keyboard.down('Space');await delay(2100);await page.keyboard.up('Space')
  await key('o');await page.click('#weather');await page.click('#resume')
  await delay(1200);await key('4');await delay(2500)
  await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:321,movementY:48})))
  await delay(2100);await key('2');await key('n')
  await pose(-1870,45+88*Math.sin(-1870*.004),-1.45)
  await page.keyboard.down('w');await delay(3650);await page.keyboard.up('w')
  await delay(800)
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
  await writeFile('tests/country.webm',Buffer.concat(chunks))
  console.log('Captured',length,'bytes')
}finally{await browser.close()}




