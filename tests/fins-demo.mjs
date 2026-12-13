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
  // Inspection cameras are local to the car and leave the release camera alone.
  await page.evaluate(()=>{
    const {camera,p}=qa,update=camera.updateProjectionMatrix.bind(camera)
    const views={
      spoiler:[[.43,2.33,5.49],[.06,1.41,2.02],33],
      tip:[[2.43,1.84,3.41],[1.05,1.535,2.14],30],
      pod:[[3.73,1.47,2.98],[2.59,.93,1.35],33],
      flight:[[.19,2.14,7.8],[0,.95,1],32]
    }
    window.view='spoiler'
    const angles=camera.rotation.clone()
    const point=coords=>camera.position.clone().fromArray(coords).applyEuler(angles).add({x:p.x,y:p.height,z:p.z})
    camera.updateProjectionMatrix=function(){
      const [eye,aim,fov]=views[window.view]
      angles.set(p.pitch+.005*p.climb,-p.heading,p.bank,'YXZ')
      this.position.copy(point(eye))
      this.lookAt(point(aim))
      this.fov=fov
      update()
    }
    Object.assign(p,{x:375,z:105,speed:0,heading:0,course:0})
  })
  await delay(350)
  if(process.argv.includes('--still')){
    await key('o')
    for(const [name,view,wingCycle,flapRight,brakeFlap] of [
      ['nested','spoiler',0],['swing','spoiler',.32],['level','spoiler',.64],
      ['down','spoiler',.795],['upright','spoiler',1],['hinge','tip',1],
      ['closed','pod',0,0,0],['turn','pod',0,.75,0],['brake','pod',0,1,1],
      ['air','flight',0,0,0],['right','flight',0,.75,0],['reverse','flight',0,1,1]
    ]){
      const data=await page.evaluate(([view,wingCycle,flapRight,brakeFlap])=>{
        window.view=view
        Object.assign(qa.p,{wingCycle})
        if(flapRight!=null)Object.assign(qa.p,{height:24,targetHeight:24,flight:1,podSpan:1,podTilt:0,flapRight,flapLeft:brakeFlap,brakeFlap,reverseJet:brakeFlap})
        qa.draw(0)
        return qa.canv.toDataURL('image/jpeg',.95).split(',')[1]
      },[view,wingCycle,flapRight,brakeFlap])
      await writeFile('tests/shots/fins-'+name+'.jpg',Buffer.from(data,'base64'))
    }
  }else{
    await page.evaluate(()=>{

      const stream=document.querySelector('#world').captureStream(30)
      stream.addTrack(window.mix.stream.getAudioTracks()[0])
      window.recorded=[]
      window.recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:10900000,audioBitsPerSecond:160000})
      window.recorder.ondataavailable=e=>window.recorded.push(e.data)
      window.recorder.start(250)
    })
    const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k)
    const until=fn=>page.waitForFunction(fn,null,{timeout:8000})
    const view=v=>page.evaluate(v=>window.view=v,v)
    await delay(550)
    await down('Shift');await until(()=>qa.p.wingCycle===1);await up('Shift')
    await delay(310)
    await down('Space');await until(()=>qa.p.wingCycle<1)
    await until(()=>qa.p.wingCycle===0)
    await delay(750);await up('Space')
    await view('flight');await key('3')
    await until(()=>qa.p.flight>.999)
    await delay(510)
    await down('a');await delay(540);await up('a')
    await delay(480)
    await view('pod')
    await delay(580)
    await down('d');await delay(750);await up('d')
    await delay(580);await down('Shift')
    await delay(980);await up('Shift')
    await down('Space');await delay(670)
    await view('flight')
    await until(()=>qa.p.speed===0)
    await delay(950);await up('Space')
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
    await writeFile('tests/fins.webm',Buffer.concat(chunks))
    console.log('Captured',length,'bytes')
  }
}finally{await browser.close()}
