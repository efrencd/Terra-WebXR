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
  window.spoken=[]
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    if(!this.loop)window.spoken.push(this.buffer.duration)
    return start.apply(this,args)
  }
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
for(const side of ['left','right']){
 const model=await p.request.get(new URL('/hands/'+side+'.glb',p.url()).href)
 assert(model.ok() && (await model.body()).subarray(0,4).toString()==='glTF')
}
await snap(1)
await p.click('#spin');await p.click('#inside');await snap(2)
const normal=await level()
assert(normal<.0001,'Ambiente audible desde lejos')
await p.click('#plus',{clickCount:6})
const near=await level()
await p.click('#sound')
const silent=await level()
console.log({normal,near,silent})
assert(near>.0001 && silent<.0001,'Fallo de volumen espacial o silencio')
await p.click('#sound')
for(let i=0;i<6;i++){
  await p.locator('#layers button').nth(i).click()
  await p.waitForFunction(count=>window.spoken.length===count,i+1,{timeout:5000})
  await p.getByRole('button',{name:'Detener guía'}).waitFor({timeout:3000})
  await p.click('#guide')
  await p.getByRole('button',{name:'Escuchar guía'}).waitFor({timeout:3000})
  if(i===0)assert((await level())<.0001,'La corteza debe ser silenciosa')
}
console.log('Pistas',await p.evaluate(()=>window.spoken))
await p.click('#reset')
await p.mouse.move(720,335)
await p.waitForSelector('#layer-hint:visible',{timeout:3000})
assert.equal(await p.locator('#layer-hint').textContent(),'Núcleo interno')
await p.mouse.click(720,335)
await p.waitForFunction(()=>window.spoken.length===7,null,{timeout:4000})
await p.click('#guide')
await p.getByRole('button',{name:'Núcleo interno',exact:true}).click()
console.log(await p.locator('article').innerText());await p.click('#guide')
await p.setViewportSize({width:390,height:844});await snap(3)
for(const id of ['plus','minus','reset','outside','info','close','xr','close'])await p.click('#'+id,{timeout:4000})
await p.mouse.move(180,400);await p.mouse.down();await p.mouse.move(255,420);await p.mouse.up()
assert((await level())<.0001)
assert.deepEqual(errors,[])
console.log('OK')
}finally{await browser.close();await server?.close()}
