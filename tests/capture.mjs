// Record the local WebGL canvas and its Web Audio mix. No microphone access.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1600,height:900}})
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
  await delay(1850)
  await page.mouse.click(550,620)
  await page.waitForSelector('body[data-scene=play]')
  await page.waitForSelector('#message strong:not(:empty)',{timeout:25000})
  await delay(2300)
  await page.keyboard.press('3')
  await page.keyboard.down('w');await page.keyboard.down('d');await page.keyboard.down('e')
  await delay(880);await page.keyboard.up('d')
  await delay(570);await page.keyboard.up('e')
  await page.keyboard.down('Shift')
  await delay(3300);await page.keyboard.up('Shift')
  await page.keyboard.down('a');await delay(750);await page.keyboard.up('a')
  await delay(2470)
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
  await writeFile('tests/capture.webm',Buffer.concat(chunks))
  console.log('Captured',length,'bytes')
}finally{await browser.close()}
