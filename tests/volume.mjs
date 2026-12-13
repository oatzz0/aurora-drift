import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome'})
try {
const page=await browser.newPage()
await page.addInitScript(()=>{
const old=DynamicsCompressorNode.prototype.connect
DynamicsCompressorNode.prototype.connect=function(dst,...args){
 window.measure=this.context.createAnalyser()
 old.call(this,window.measure)
 return old.call(this,dst,...args)
}
})
await page.goto(pathToFileURL('index.html').href)
await page.click('#start')
await page.waitForSelector('body[data-scene=play]')
const data=await page.evaluate(async()=>{
 const out=[]
 for(const [total,music,fx] of [[85,36,0],[85,0,80],[0,36,80],[85,0,0]]){
  for(const [id,v] of Object.entries({totalVol:total,musicVol:music,fxVol:fx})){
   const el=document.getElementById(id);el.value=v;el.dispatchEvent(new Event('input'))
  }
  await new Promise(r=>setTimeout(r,850))
  const values=new Float32Array(measure.fftSize);measure.getFloatTimeDomainData(values)
  out.push(Math.max(...values.map(Math.abs)))
 }
 return out
})
console.log('peak music only / effects only / total zero / both zero',data)
if(data[0]<.0001||data[1]<.0001||data[2]>.0001||data[3]>.0001)throw Error('audio failed')
}finally{await browser.close()}
