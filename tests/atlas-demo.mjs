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
  const place=(id,range,offset=0)=>page.evaluate(([id,range,offset])=>{
    qa.sim.choose(id)
    const {p}=qa
    Object.assign(p,{x:p.focus.x+offset,z:p.focus.z+range,heading:0,course:0,speed:0})
  },[id,range,offset])
  await place(17,162)
  await page.mouse.wheel(0,-330)
  await delay(1150)
  await page.evaluate(()=>{

    const stream=document.querySelector('#world').captureStream(30)
    stream.addTrack(window.mix.stream.getAudioTracks()[0])
    window.recorded=[]
    window.recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:10900000,audioBitsPerSecond:160000})
    window.recorder.ondataavailable=e=>window.recorded.push(e.data)
    window.recorder.start(250)
  })
  const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k)
  await delay(470)
  await down('Shift');await delay(2060);await up('Shift')
  await delay(1050)
  await key('3')
  await down('e');await delay(1750);await up('e')
  await down('a');await delay(650);await up('a')
  await delay(190)
  await down('d');await delay(650);await up('d')
  await delay(390)
  await down('Space');await delay(1630);await up('Space')
  await delay(740)
  await page.mouse.wheel(0,330)
  await page.evaluate(()=>{
    qa.sim.mode(2)
    Object.assign(qa.p,{speed:0,landing:false,height:0,targetHeight:0,flight:0,podSpan:0,stow:null})
  })
  for(const id of [10,11,12,13,14,16,15]){
    await place(id,id===10?85:70,id===10?3:-6)
    await delay(id===10||id===15?3450:2240)
  }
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
  await writeFile('tests/atlas.webm',Buffer.concat(chunks))
  console.log('Captured',length,'bytes')
}finally{await browser.close()}
