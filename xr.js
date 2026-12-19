import * as T from 'three'
import {makeHand,positionMenu} from './hands.js'
import {createGrab,pointedLayer,touchedLayer} from './interaction.js'
import {layers,depth} from './model.js'
export function setupXR({renderer,narrate,audio,soundButton,scene,earth,rotate,scale,reset,resize,show,toggle,step,state}){
 const xr=renderer.xr,btn=document.querySelector('#xr')
 btn.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 28 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 3H24Q27 3 27 6V14Q27 17 24 17H20C17 17 17 13 14 13S11 17 8 17H4Q1 17 1 14V6Q1 3 4 3Z"/></svg>')
 let mode,session,last=''
 async function detect(){
 for(const type of ['immersive-ar','immersive-vr']){
 if(await navigator.xr?.isSessionSupported(type).catch(()=>false)){mode=type;break}
 }
 if(mode==='immersive-vr')btn.lastChild.textContent='Realidad virtual'
 }
 detect()
 btn.onclick=async()=>{
 if(!mode)return show('<h2>Realidad mixta</h2><p>Abre esta dirección en el navegador de tus Meta Quest y pulsa Realidad mixta. Permite el acceso a la sesión inmersiva cuando el visor lo solicite.</p><p>Este navegador no indica compatibilidad con WebXR inmersivo. Puedes explorar aquí el modelo en 3D.</p>')
 try{
 audio.unlock()
 session=await navigator.xr.requestSession(mode,{optionalFeatures:['hand-tracking']})
 await xr.setSession(session)
 }catch(e){if(session)await session.end().catch(()=>{});show('<h2>Sesión interrumpida</h2><p>Revisa los permisos de realidad espacial del navegador y vuelve a intentarlo.</p>')}
 }
 const rig=new T.Group();scene.add(rig);rig.visible=false
 const palm=new T.Vector3()
 const grab=createGrab(rig.position,earth,scale)
 function center(){
   const head=xr.getCamera()
   rig.position.set(0,-.05,-.86).applyQuaternion(head.quaternion).add(head.position)
   reset()
 }
 const canvas=document.createElement('canvas')
 canvas.width=1200;canvas.height=510
 const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const panel=new T.Mesh(new T.PlaneGeometry(1,510/1200),new T.MeshBasicMaterial({
   map,transparent:true,depthTest:false,depthWrite:false
 }))
 panel.visible=false
 panel.renderOrder=10
 scene.add(panel)
 const actions=[toggle,()=>step(-1),()=>step(1),()=>{audio.toggle();soundButton()},
   ()=>scale(.88),()=>scale(1/.88),center,()=>session.end(),()=>narrate(state().index)]
 let hover=-1
 function draw(){
   const {inside,index}=state(),key=[inside,index,hover,audio.muted,audio.current].join(':')
   if(key===last)return
   last=key
   ctx.clearRect(0,0,1200,510)
   ctx.fillStyle='#061225f5'
   ctx.beginPath();ctx.roundRect(0,0,1200,510,54);ctx.fill()
   ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.font='bold 54px Arial';ctx.fillStyle='#8af6e5'
   ctx.fillText(inside?layers[index][0]+'  ·  '+depth(index):'TerraXR   ·   Superficie',inside?447:600,70,850)
   if(inside){
     ctx.fillStyle=hover===8?'white':'#8af6e5'
     ctx.beginPath();ctx.roundRect(910,12,280,108,38);ctx.fill()
     ctx.fillStyle='#061225'
     ctx.fillText(audio.current>=0?'Detener':'▶ Guía',1050,68,248)
   }
   const labels=[inside?'Superficie':'Interior','‹ Capa','Capa ›',audio.muted?'Sin fondo':'Ambiente','−','+','Centrar','Salir']
   labels.forEach((label,i)=>{
     ctx.fillStyle=i===hover?'white':i===0?'#8af6e5':'#253447'
     const x=i%4*300,y=130+Math.floor(i/4)*190
     ctx.beginPath();ctx.roundRect(x+10,y+10,280,166,40);ctx.fill()
     ctx.font='bold '+([4,5].includes(i)?84:50)+'px Arial'
     ctx.fillStyle=i===0||i===hover?'#021019':(!inside&&[1,2].includes(i))?'#82909e':'white'
     ctx.fillText(label,x+150,y+94,245)
   })
   map.needsUpdate=true
 }
 const ray=new T.Raycaster(),controllers=[]
 const sphere=new T.Sphere(rig.position,1),point=new T.Vector3(),movement=new T.Vector3()
 const inverse=new T.Quaternion()
 function menuHit(input){
   if(!panel.visible || input.source?.handedness!=='right')return null
   const left=controllers.find(c=>c.source?.handedness==='left')
   if(!left || (left.source.hand && (!left.hand.visible || !left.hand.joints.wrist?.visible || !left.hand.joints['middle-finger-phalanx-proximal']?.visible)))return null
   return ray.intersectObject(panel,false)[0]
 }
 function keyAt(hit){
   const x=hit.uv.x*1200,y=(1-hit.uv.y)*510-130
   if(y<0&&x>=900&&state().inside)return 8
   if(y<0||y>=380||x>=1200)return -1
   const k=Math.floor(x/300)+4*Math.floor(y/190)
   return !state().inside&&[1,2].includes(k)?-1:k
 }
 for(let i=0;i<2;i++){
   const pointer=xr.getController(i), grip=xr.getControllerGrip(i), hand=xr.getHand(i)
   const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,-1)]),
     new T.LineBasicMaterial({color:0x83ffef}))
   pointer.add(line)
   scene.add(pointer,grip,hand)
   const input={pointer,grip,hand,line,update:makeHand(scene),source:null,drag:null,hold:null,pinch:new T.Vector3(),menu:false,contact:false,dwell:0}
   controllers.push(input)
   pointer.addEventListener('connected',e=>{input.source=e.data})
   pointer.addEventListener('disconnected',()=>{
     input.source=null;release(input);input.update(null)
   })
   pointer.addEventListener('selectstart',()=>{
     if(!input.source||!pointer.visible||input.drag||controllers.some(c=>c.hold))return
     pointer.updateMatrixWorld()
     ray.setFromXRController(pointer)
     const hit=menuHit(input)
     if(hit){
       const k=keyAt(hit)
       input.menu=true
       if(k>=0)actions[k]()
       return
     }
     sphere.radius=earth.scale.x
     if(input.source.hand&&fingers(input)&&input.pinch.distanceTo(rig.position)<sphere.radius+.085)return
     if(ray.ray.intersectsSphere(sphere)){
       input.layer=state().inside?pointedLayer(earth,ray):-1
       input.travel=0
       input.distance=ray.ray.origin.distanceTo(rig.position)
       input.drag=ray.ray.at(input.distance,new T.Vector3())
     }
   })
   pointer.addEventListener('selectend',()=>{
     if(input.drag&&input.travel<.024&&input.layer>=0&&!input.contact)narrate(input.layer)
     input.drag=null;input.menu=false
   })
   pointer.addEventListener('squeezestart',()=>{
     if(!input.source||input.source.hand||!grip.visible)return
     ray.setFromXRController(pointer)
     sphere.radius=earth.scale.x
     if(grip.position.distanceTo(rig.position)<sphere.radius+.1||controllers.some(c=>c.hold)||ray.ray.intersectsSphere(sphere)){
       input.drag=null;input.hold=grip.position
     }
   })
   pointer.addEventListener('squeezeend',()=>{input.hold=null})
 }
 function release(input){
   input.drag=null;input.hold=null;input.menu=false;input.contact=false;input.dwell=0
 }
 function fingers(input){
   const {hand}=input
   const tip=hand.joints['index-finger-tip'],thumb=hand.joints['thumb-tip']
   if(!hand.visible||!hand.joints.wrist?.visible||!tip?.visible||!thumb?.visible)return false
   input.pinch.lerpVectors(tip.position,thumb.position,.5)
   input.aperture=tip.position.distanceTo(thumb.position)
   return true
 }
 function updateHold(input){
   if(!input.source?.hand){
     if(!input.grip.visible)input.hold=null
     return
   }
   if(!fingers(input)){input.hold=null;input.contact=false;input.dwell=0;return}
   if(input.aperture>.035)input.hold=null
   if(input.menu||input.aperture>.022||input.hold||input.drag)return
   if(input.pinch.distanceTo(rig.position)<=earth.scale.x+.085 || controllers.some(c=>c.hold)){
     input.drag=null
     input.hold=input.pinch
   }
 }
 function touch(input,dt){
   const tip=input.hand.joints['index-finger-tip']
   if(!state().inside||!input.hand.visible||!input.hand.joints.wrist?.visible||!tip?.visible||!input.hand.joints['thumb-tip']?.visible||input.aperture<.035||input.menu||input.drag){
     input.dwell=0
     return
   }
   const layer=touchedLayer(earth,tip.position,input.contact ? .028 : .014)
   if(layer<0){input.contact=false;input.dwell=0;return}
   if(input.contact)return
   if(input.candidate!==layer){input.candidate=layer;input.dwell=0}
   input.dwell+=dt
   if(input.dwell>=.075){input.contact=true;narrate(layer)}
 }
 xr.addEventListener('sessionstart',()=>{
   rig.visible=true;rig.position.set(0,-.05,-.86);rig.add(earth);reset()
   scene.background=mode==='immersive-vr'?new T.Color(0x030916):null
 })
 xr.addEventListener('sessionend',()=>{
   panel.visible=false;rig.visible=false;scene.add(earth);scene.background=null;session=null
   grab(null,null);audio.stop()
   controllers.forEach(input=>{release(input);input.update(null);input.line.visible=false})
   requestAnimationFrame(()=>{reset();resize()})
 })
 return dt=>{
   const head=xr.getCamera()
   let anchor=null
   for(const input of controllers){
     const {hand,source,grip,pointer}=input
     input.update(source?.hand?hand:null)
     if(source?.handedness!=='left')continue
     if(source.hand){
       const wrist=hand.joints.wrist
       const knuckle=hand.joints['middle-finger-phalanx-proximal']
       if(hand.visible&&wrist?.visible&&knuckle?.visible)anchor=palm.lerpVectors(wrist.position,knuckle.position,.5)
     }else if(grip.visible)anchor=grip.position
     else if(pointer.visible&&!source.gripSpace)anchor=pointer.position
   }
   for(const input of controllers)updateHold(input)
   const holding=grab(controllers[0].hold,controllers[1].hold)
   if(holding){
     for(const input of controllers){
       input.drag=null;input.line.visible=false;input.dwell=0;input.contact=true
     }
     panel.visible=false
     return
   }
   for(const input of controllers)if(input.source?.hand)touch(input,dt)
   positionMenu(panel,session && session.visibilityState!=='visible'?null:anchor,head,dt,earth)
   hover=-1
   sphere.radius=earth.scale.x
   for(const input of controllers){
     const {pointer,line,source}=input
     if(!source||!pointer.visible){input.drag=null;line.visible=false;continue}
     pointer.updateMatrixWorld()
     ray.setFromXRController(pointer)
     const hit=menuHit(input)
     if(hit&&!input.drag)hover=keyAt(hit)
     line.visible=source.handedness!=='left'||!!input.drag
     line.scale.z=hit?.distance??(ray.ray.intersectSphere(sphere,point)?.distanceTo(ray.ray.origin)??1.15)
     if(input.drag){
       ray.ray.at(input.distance,point)
       movement.subVectors(point,input.drag).applyQuaternion(inverse.copy(head.quaternion).invert())
       input.travel+=movement.length()
       rotate(movement.x*3,-movement.y*3,head.quaternion)
       input.drag.copy(point)
     }
   }
   if(panel.visible)draw()
 }
}
