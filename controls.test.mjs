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
hands[1].joints={wrist,'middle-finger-phalanx-proximal':wrist}
Object.assign(xr,{
 getHand:i=>hands[i],getController:i=>pointers[i],getControllerGrip:()=>new Group(),getCamera:()=>head
})
const ctx=new Proxy({}, {get:()=>()=>{}})
globalThis.document={querySelector:()=>({insertAdjacentHTML(){}}),createElement:()=>({getContext:()=>ctx})}
const xrScene=new Scene()
let inside=false,stepCount=0
const spoken=[]
const earth=new Group()
earth.scale.setScalar(.32)
const frame=setupXR({renderer:{xr},narrate:i=>spoken.push(i),scene:xrScene,earth,audio:{muted:false},scale:s=>earth.scale.multiplyScalar(s),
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

const {proximity}=await import('./ambience.js')
const {touchedLayer,pointedLayer}=await import('./interaction.js')
const {CircleGeometry, Mesh, MeshBasicMaterial, DoubleSide, Raycaster}=await import('three')
assert.equal(proximity(.25),0)
assert.equal(proximity(1),0)
assert(proximity(.04)>proximity(.15))
wrist.visible=true
wrist.position.set(0,0,-1.4)
frame(.016)
assert(!menu.visible,'La Tierra debe ocultar la mano')
wrist.position.set(-.2,-.18,-.55)
frame(.016)
assert(menu.visible)
hands[1].visible=false
frame(.016)
assert(!menu.visible)
hands[1].visible=true
const center=earth.parent.position
function pinch(i,x,y,z,open=false){
 const hand=hands[i]
 hand.joints??={}
 hand.joints.wrist??={visible:true,position:new Vector3(x,y,z)}
 hand.joints['thumb-tip']={visible:true,position:new Vector3(x,y,z)}
 hand.joints['index-finger-tip']={visible:true,position:new Vector3(x+(open ? .07 : 0),y,z)}
}
pointers[0].dispatchEvent({type:'connected',data:{handedness:'right',hand:true}})
pinch(0,.15,0,-.6)
frame(.016)
assert(!menu.visible)
const start=center.clone()
pinch(0,.25,.1,-.5)
frame(.016)
assert(center.distanceTo(start.addScalar(.1))<1e-6)
pinch(1,-.05,.1,-.5)
frame(.016)
pinch(0,.40,.1,-.5)
pinch(1,-.20,.1,-.5)
frame(.016)
assert(Math.abs(earth.scale.x-.64)<1e-6)
pinch(0,.175,.1,-.5)
pinch(1,.025,.1,-.5)
frame(.016)
assert(Math.abs(earth.scale.x-.16)<1e-6)
const before=center.clone()
pinch(0,.175,.1,-.5,true)
frame(.016)
assert(center.distanceTo(before)<1e-6)
pinch(1,.025,.1,-.5,true)
frame(.016)
assert(center.distanceTo(before)<1e-6)
assert(menu.visible)
console.log('Ocultación, agarre, escala y proximidad correctos')

earth.cut=()=>Math.tan(.69)
earth.faces=[-1,1].map(side=>{
 const face=new Mesh(new CircleGeometry(1,256,side===1?-Math.PI/2:Math.PI/2,Math.PI),new MeshBasicMaterial({side:DoubleSide}))
 face.rotation.y=-side*(Math.PI/2-.69)
 earth.add(face)
 return face
})
earth.rotation.set(.33,-.41,0,'YXZ')
for(const [i,r] of [.998,.97,.92,.72,.35,.1].entries()){
 for(const [j,face] of earth.faces.entries()){
  const p=face.localToWorld(new Vector3((j?1:-1)*r,0,0))
  assert.equal(touchedLayer(earth,p),i)
  const direction=new Vector3(0,0,-1).applyQuaternion(earth.quaternion)
  const caster=new Raycaster(p.clone().addScaledVector(direction,-2),direction)
  assert.equal(pointedLayer(earth,caster),i)
  const hidden=new Raycaster(p.clone().addScaledVector(direction,2),direction.clone().negate())
  assert.equal(pointedLayer(earth,hidden),-1)
 }
}
console.log('Seis capas identificadas en ambas caras del corte')
const tip=hands[0].joints['index-finger-tip'].position
tip.set(0,0,-.05)
frame(.016)
for(const [i,r] of [.998,.97,.92,.72,.35,.1].entries()){
 tip.copy(earth.faces[1].localToWorld(new Vector3(r,0,0)))
 for(let n=0;n<12;n++)frame(.016)
 assert.equal(spoken.length,i+1)
 assert.equal(spoken[i],i)
 tip.set(0,0,-.05)
 frame(.016)
}
console.log('Un toque sostenido solo reproduce una explicación')
