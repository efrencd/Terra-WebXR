import { chromium } from 'playwright'
import {preview} from 'vite'
const server=process.argv[2]?null:await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:1200,height:750}})
p.on('pageerror',e=>console.error(e));p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
await p.goto(process.argv[2]||server.resolvedUrls.local[0])
const snap=async n=>{await p.waitForTimeout(1400);await p.screenshot({path:'qa'+n+'.png'})}
await snap(1)
await p.click('#spin');await p.click('#inside');await snap(2)
await p.getByText('Núcleo interno',{exact:true}).click()
console.log(await p.locator('article').innerText())
await p.setViewportSize({width:390,height:844});await snap(3)
for(const id of ['plus','minus','reset','outside','info','close','xr','close'])await p.click('#'+id,{timeout:4000})
await p.mouse.move(180,400);await p.mouse.down();await p.mouse.move(255,420);await p.mouse.up()
console.log('OK')
}finally{await browser.close();await server?.close()}
