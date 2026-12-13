import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({headless:true, channel:process.env.CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:375,height:667},reducedMotion:'reduce'})
  await page.context().setOffline(true)
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  await page.goto(pathToFileURL('index.html').href)
  await page.locator('#start').tap()
  await page.waitForSelector('body[data-scene=play]')
  for(const [width,height] of [[375,667],[480,320],[844,390],[1024,768]]){
    await page.setViewportSize({width,height})
    const reachable=async selector=>{
      const hit=await page.locator(selector).evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.width>0 && r.height>0 && el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
      })
      assert(hit,width+'x'+height+' cannot touch '+selector)
    }
    if(width===375){
      await page.locator('[data-mode="5"]').tap()
      await page.waitForSelector('body.defending')
      await page.waitForTimeout(1300)
      await page.locator('[data-hold="ArrowUp"]').tap()
      await page.waitForSelector('[data-mode="2"].active')
    }
    await page.locator('[data-mode="4"]').tap()
    await page.waitForTimeout(375)
    for(const btn of ['#help','#trial','#photo','#sound','#radar','[data-hold="KeyE"]','[data-hold="KeyQ"]','[data-hold="ArrowUp"]','[data-mode="4"]','[data-mode="5"]'])await reachable(btn)
    await reachable('#scanner')
    await page.locator('#scanner').tap()
    await page.waitForSelector('#scanner[aria-pressed="true"]')
    await page.waitForSelector('[data-mode="4"].active')
    await page.waitForTimeout(150)
    const clear=await page.evaluate(()=>{
      const a=document.querySelector('#context').getBoundingClientRect()
      return ['#objective','#toolbar','#radar'].every(s=>{
        const b=document.querySelector(s).getBoundingClientRect()
        return a.top>b.bottom||b.top>a.bottom||a.right<b.left||b.right<a.left
      })
    })
    assert(clear,width+'x'+height+' overlap with scan message')
    await page.locator('#scanner').tap()
    await page.waitForSelector('#scanner[aria-pressed="false"]')
    await page.locator('#trial').tap()
    await reachable('#raceStart')
    await page.locator('#raceStart').tap()
    await page.waitForTimeout(120)
    await reachable('#retry')
    await reachable('#quit')
    await page.locator('#quit').tap()
    console.log(width+'×'+height+' touch controls passed')
  }
  assert.deepEqual(issues,[])
}finally{await browser.close()}
