import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import {preview} from 'vite'
const server=process.argv[2]?null:await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:1200,height:750}})
const errors=[]
p.on('pageerror',e=>errors.push(String(e)))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await p.addInitScript(()=>{
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(destination,...args){
    if(destination===this.context.destination && !window.meter){
      window.meter=this.context.createAnalyser()
      connect.call(this,window.meter)
    }
    return connect.call(this,destination,...args)
  }
})
async function level(){
  await p.waitForTimeout(1000)
  return p.evaluate(async()=>{
    const samples=new Float32Array(window.meter.fftSize)
    let power=0
    for(let i=0;i<8;i++){
      window.meter.getFloatTimeDomainData(samples)
      power+=samples.reduce((sum,v)=>sum+v*v,0)/samples.length
      await new Promise(resolve=>setTimeout(resolve,50))
    }
    return Math.sqrt(power/8)
  })
}
await p.goto(process.argv[2]||server.resolvedUrls.local[0])
const snap=async n=>{await p.waitForTimeout(1400);await p.screenshot({path:'qa'+n+'.png'})}
await snap(1)
await p.click('#spin');await p.click('#inside');await snap(2)
const normal=await level()
assert(normal>.0001,'Sin ambiente sonoro')
await p.click('#plus',{clickCount:3})
const near=await level()
await p.click('#sound')
const silent=await level()
console.log({normal,near,silent})
assert(near>normal*1.1 && silent<normal*.06,'Fallo de volumen espacial o silencio')
await p.click('#sound')
await p.click('#reset')
await p.getByText('Núcleo interno',{exact:true}).click()
console.log(await p.locator('article').innerText())
await p.setViewportSize({width:390,height:844});await snap(3)
for(const id of ['plus','minus','reset','outside','info','close','xr','close'])await p.click('#'+id,{timeout:4000})
await p.mouse.move(180,400);await p.mouse.down();await p.mouse.move(255,420);await p.mouse.up()
assert((await level())<.0001)
assert.deepEqual(errors,[])
console.log('OK')
}finally{await browser.close();await server?.close()}
