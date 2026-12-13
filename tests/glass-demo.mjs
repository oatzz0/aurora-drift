// Capture the composed browser view, including the HTML instruments, and
// the game's audio bus. No microphone or screen sharing permissions needed.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:810}})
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
  const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k)
  const shot=name=>page.screenshot({path:'tests/shots/'+name+'.jpg',quality:96})
  const until=fn=>page.waitForFunction(fn,null,{timeout:14000})
  const cdp=await page.context().newCDPSession(page)
  const frames=[]
  cdp.on('Page.screencastFrame',({sessionId,data,metadata})=>{
    cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
    frames.push({at:metadata.timestamp,bytes:Buffer.from(data,'base64')})
  })
  await delay(520)
  await shot('glass-cruise')
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:94,maxWidth:1440,maxHeight:810,everyNthFrame:1})
  await page.evaluate(()=>{
    window.recorded=[]
    window.recorder=new MediaRecorder(window.mix.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:160000})
    window.recorder.ondataavailable=e=>window.recorded.push(e.data)
    window.recorder.start(250)
  })
  await delay(580)
  await key('2')
  await page.evaluate(()=>qa.sim.choose(6))
  await down('w');await down('a');await delay(138);await up('a')
  await delay(420);await key('u')
  await delay(620);await shot('glass-drive')
  await down('Shift');await delay(1080);await up('Shift')
  await key('3');await down('e')
  await delay(1900);await up('e')
  await delay(820);await shot('glass-flight')
  await key('u')
  await down('Shift');await delay(670);await up('Shift')
  await until(()=>qa.p.z< -750)
  await up('w');await down('Space')
  await delay(450);await shot('glass-reverse')
  await until(()=>qa.p.speed===0);await up('Space')
  await delay(510);await shot('glass-hover')
  await key('u');await delay(640);await shot('glass-scan')
  await delay(670);await key('u')
  await delay(280);await key('4')
  await until(()=>qa.p.mode===5&&qa.p.scan>.8)
  await delay(660);await shot('glass-stealth');await delay(780)
  await cdp.send('Page.stopScreencast')
  const audio=await page.evaluate(async()=>{
    await new Promise(r=>{window.recorder.onstop=r;window.recorder.stop()})
    const reader=new FileReader()
    return new Promise(r=>{
      reader.onload=()=>r(reader.result.split(',')[1])
      reader.readAsDataURL(new Blob(window.recorded))
    })
  })
  await writeFile('tests/glass-audio.webm',Buffer.from(audio,'base64'))
  const duration=frames.at(-1).at-frames[0].at
  console.log(frames.length,'frames,',duration.toFixed(2),'seconds')
  const video=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0','-i','tests/glass-audio.webm','-c:v','libx264','-pix_fmt','yuv420p','-crf','18','-preset','veryfast','-c:a','aac','-movflags','+faststart','Glass-demo.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(video,'close')
  let j=0
  for(let n=0;n/30<=duration;n++){
    while(j+1<frames.length&&frames[j+1].at-frames[0].at<=n/30)j++
    if(!video.stdin.write(frames[j].bytes))await once(video.stdin,'drain')
  }
  video.stdin.end()
  if((await done)[0]!==0)throw Error('Encoding failed')
}finally{await browser.close()}
