import assert from 'node:assert/strict'
import {Group, PerspectiveCamera, Vector3, Quaternion, Scene} from 'three'
import {rotateView} from './motion.js'
import {makeHand,positionMenu} from './hands.js'

for(const yaw of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  for(const [x,y] of [[0,1],[0,-1],[1,0],[-1,0]]){
    const globe=new Group()
    globe.rotation.set(.33,yaw,0,'YXZ')
    const front=new Vector3(0,0,1).applyQuaternion(globe.quaternion.clone().invert())
    rotateView(globe,x*.1,y*.1)
    front.applyQuaternion(globe.quaternion)
    assert(front.x*x-front.y*y>.099)
  }
}
const panel=new Group(),eye=new PerspectiveCamera(90,1,.01,100)
const head={cameras:[eye],position:eye.position,quaternion:eye.quaternion}
const anchor=new Vector3(-.2,-.18,-.55)
positionMenu(panel,anchor,head,.016)
assert(panel.visible && panel.position.y>anchor.y)
const oldX=panel.position.x
anchor.x+=.1
positionMenu(panel,anchor,head,.016)
assert(panel.position.x>oldX)
eye.rotateY(Math.PI)
positionMenu(panel,anchor,head,.016)
assert(!panel.visible)
eye.quaternion.copy(new Quaternion())
positionMenu(panel,anchor,head,.016)
assert(panel.visible)
positionMenu(panel,null,head,.016)
assert(!panel.visible)
const scene=new Scene(), draw=makeHand(scene)
draw({visible:true,joints:{wrist:{visible:true,position:anchor},'thumb-metacarpal':{visible:true,position:new Vector3(-.12,-.14,-.5)}}})
assert(scene.children[0].visible && scene.children[0].count===2)
draw(null)
assert(!scene.children[0].visible)
console.log('Giro, seguimiento y ocultación correctos')

// Simular la sesión sin visor, con la derecha en la primera ranura de entrada.
const {setupXR}=await import('./xr.js')
const {EventDispatcher}=await import('three')
const xr=new EventDispatcher()
const pointers=[new Group(),new Group()], hands=[new Group(),new Group()]
const wrist={visible:true,position:new Vector3(-.2,-.18,-.55)}
hands[1].joints={wrist}
Object.assign(xr,{
 getHand:i=>hands[i],getController:i=>pointers[i],getControllerGrip:()=>new Group(),getCamera:()=>head
})
const ctx=new Proxy({}, {get:()=>()=>{}})
globalThis.document={querySelector:()=>({insertAdjacentHTML(){}}),createElement:()=>({getContext:()=>ctx})}
const xrScene=new Scene()
let inside=false,stepCount=0
const frame=setupXR({renderer:{xr},scene:xrScene,earth:new Group(),audio:{muted:false},
 state:()=>({inside,index:1}),toggle:()=>{inside=!inside},step:n=>{stepCount+=n},reset:()=>{}})
for(const [i,handedness] of ['right','left'].entries()){
 pointers[i].dispatchEvent({type:'connected',data:{handedness,hand:!!i}})
}
xr.dispatchEvent({type:'sessionstart'})
frame(.016)
const menu=xrScene.children.find(obj=>obj.geometry?.type==='PlaneGeometry')
assert(menu.visible)
function select(x){
 const target=menu.localToWorld(new Vector3(x,.025,0))
 const pointer=pointers[0]
 pointer.position.set(.16,-.19,-.2)
 pointer.quaternion.setFromUnitVectors(new Vector3(0,0,-1),target.sub(pointer.position).normalize())
 frame(.016)
 pointer.dispatchEvent({type:'selectstart'})
 pointer.dispatchEvent({type:'selectend'})
}
select(-.375)
assert(inside)
select(.125)
assert.equal(stepCount,1)
wrist.visible=false
frame(.016)
assert(!menu.visible)
select(-.375)
assert(inside)
console.log('Menú izquierdo y selección derecha correctos')
