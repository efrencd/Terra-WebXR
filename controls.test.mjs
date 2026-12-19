import assert from 'node:assert/strict'
import {Group, PerspectiveCamera, Vector3, Quaternion, Scene} from 'three'
import {rotateView} from './motion.js'
import {loadHand,makeHand,positionMenu} from './hands.js'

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
import {readFileSync} from 'node:fs'
const assets={}
for(const side of ['left','right']){
 const bytes=readFileSync('public/hands/'+side+'.glb')
 const asset=assets[side]=await loadHand(side,Uint8Array.from(bytes).buffer)
 assert.equal(asset.bones.length,25)
 const scene=new Scene(), draw=makeHand(scene,async()=>asset)
 const hand={visible:true,joints:Object.fromEntries(asset.bones.map(b=>[b.name,{visible:true,position:b.position.clone(),quaternion:b.quaternion.clone()}]))}
 draw(hand,side,new Vector3())
 await Promise.resolve()
 draw(hand,side,new Vector3(.01,0,0))
 assert(scene.children[0].visible && scene.children[0].position.x===.01)
 hand.joints.wrist.visible=false
 draw(hand,side,new Vector3())
 assert(!scene.children[0].visible)
 draw(null)
 assert(!scene.children[0].visible)
}
console.log('Mallas y seguimiento correctos')

// Simular la sesión sin visor, con la derecha en la primera ranura de entrada.
const {setupXR}=await import('./xr.js')
const {EventDispatcher}=await import('three')
const xr=new EventDispatcher()
const pointers=[new Group(),new Group()], hands=[new Group(),new Group()]
const wrist={visible:true,position:new Vector3(-.2,-.18,-.55)}
hands[1].joints={wrist,'index-finger-tip':wrist,'thumb-tip':{visible:true,position:new Vector3(-.25,-.18,-.55)},'middle-finger-phalanx-proximal':wrist}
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
const frame=setupXR({renderer:{xr},load:async side=>assets[side],narrate:i=>spoken.push(i),scene:xrScene,earth,audio:{muted:false},scale:s=>earth.scale.multiplyScalar(s),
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
 hand.joints.wrist??={visible:true,position:new Vector3(.13,0,-.36)}
 hand.joints['middle-finger-phalanx-proximal']??=hand.joints.wrist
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
for(let n=0;n<16;n++)frame(.016)
assert(center.distanceTo(start.addScalar(.1))<1e-6)
pinch(1,-.05,.1,-.5)
frame(.016)
pinch(0,.40,.1,-.5)
pinch(1,-.20,.1,-.5)
frame(.016)
for(let n=0;n<16;n++)frame(.016)
assert(Math.abs(earth.scale.x-.64)<1e-6)
pinch(0,.175,.1,-.5)
pinch(1,.025,.1,-.5)
frame(.016)
for(let n=0;n<16;n++)frame(.016)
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
for(let f=0;f<15;f++)frame(.016)
for(const [i,r] of [.998,.97,.92,.72,.35,.1].entries()){
 tip.copy(earth.faces[1].localToWorld(new Vector3(r,0,0)))
 for(let n=0;n<12;n++)frame(.016)
 assert.equal(spoken.length,i+1)
 assert.equal(spoken[i],i)
 tip.set(0,0,-.05)
 frame(.016)
}
console.log('Un toque sostenido solo reproduce una explicación')

// Vista previa, contacto y retirada con el mundo en reposo.
const {probe,makeProbe,createGrab}=await import('./interaction.js')
const {createInertia}=await import('./motion.js')
const sprite=xrScene.children.find(o=>o.isSprite)
const face=earth.faces[1]
const contact=face.localToWorld(new Vector3(.65,0,0))
const normal=new Vector3(0,0,1).transformDirection(face.matrixWorld)
tip.copy(contact).addScaledVector(normal,.035)
for(let i=0;i<15;i++)frame(.016)
assert(sprite.visible)
assert.equal(spoken.length,6)
tip.copy(contact)
for(let i=0;i<10;i++)frame(.016)
assert.equal(spoken.length,7)
tip.set(.25,.05,-.3)
frame(.016)
assert(!sprite.visible)

// Pulsar con el índice sin eventos de gatillo y sin repetir mientras siga en contacto.
assert(menu.visible && menu.material.depthTest)
const button=menu.localToWorld(new Vector3(.125,.025,.02))
tip.copy(button)
for(let i=0;i<12;i++)frame(.016)
assert.equal(stepCount,2)
tip.set(.25,.05,-.3)
frame(.016)
const width=menu.scale.x
wrist.position.z=-.38
frame(.016)
assert.equal(menu.scale.x,width)
wrist.position.z=-.55
frame(.016)
console.log('Vista previa, guía, tamaño físico y pulsación directa correctos')

earth.cut=()=>0
const hit=makeProbe()
const outward=new Vector3(0,0,1)
tip.copy(center).addScaledVector(outward,.13)
probe(earth,tip,hit)
assert(hit.surface)
assert(Math.abs(tip.clone().add(hit.offset).distanceTo(center)-.17)<1e-6)
frame(.016)
const prior=earth.quaternion.clone()
tip.x+=.028
frame(.016)
assert(prior.angleTo(earth.quaternion)>.1)
const released=earth.quaternion.clone()
tip.z+=.08
frame(.016)
assert(released.angleTo(earth.quaternion)>.001)
const ball=new Group(),spin=createInertia(ball)
spin.track(ball.quaternion.clone().setFromAxisAngle(outward,.05),.016)
spin.coast(.016)
const firstAngle=ball.quaternion.angleTo(new Quaternion())
for(let i=0;i<240;i++)spin.coast(.016)
const resting=ball.quaternion.clone()
spin.coast(.016)
assert(firstAngle>0&&resting.angleTo(ball.quaternion)<1e-6)
console.log('Contacto en superficie e inercia correctos')

const origin=new Vector3()
for(const axis of [new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)]){
 const object=new Group()
 const grab=createGrab(origin,object,s=>object.scale.multiplyScalar(s))
 const a=new Vector3(-.2,0,0),b=new Vector3(.2,0,0)
 const q=new Quaternion()
 grab(a,b,q,q)
 q.setFromAxisAngle(axis,.55)
 grab(a.applyQuaternion(q).multiplyScalar(1.3),b.applyQuaternion(q).multiplyScalar(1.3),q,q)
 assert(object.quaternion.angleTo(q)<1e-6)
 assert(Math.abs(object.scale.x-1.3)<1e-6)
}
console.log('Rotación en tres ejes y escala simultánea correctas')
