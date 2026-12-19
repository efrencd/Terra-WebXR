import * as T from 'three'
import {makeHand,positionMenu,inView,behindGlobe} from './hands.js'
import {createGrab,pointedLayer,makeProbe,probe} from './interaction.js'
import {createInertia} from './motion.js'
import {layers,depth} from './model.js'
export function setupXR({renderer,load,narrate,audio,soundButton,scene,earth,rotate,scale,reset,resize,show,toggle,step,state}){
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
 const inertia=createInertia(earth),before=new T.Quaternion(),turn=new T.Quaternion()
 scene.add(new T.HemisphereLight(0xfff6ee,0x829bc1,1.65))
 const key=new T.DirectionalLight(0xfff3e5,1.8)
 key.position.set(-2,3,2);scene.add(key)
 const grab=createGrab(rig.position,earth,scale)
 function center(){
   const head=xr.getCamera()
   rig.position.set(0,-.05,-.86).applyQuaternion(head.quaternion).add(head.position)
   inertia.stop();reset()
 }
 const canvas=document.createElement('canvas')
 canvas.width=1200;canvas.height=510
 const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const panel=new T.Mesh(new T.PlaneGeometry(1,510/1200),new T.MeshBasicMaterial({
   map,transparent:true,depthTest:true,depthWrite:true,alphaTest:.1
 }))
 panel.visible=false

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
   const hit=ray.intersectObject(panel,false)[0]
   if(hit&&behindGlobe({position:ray.ray.origin},hit.point,earth))return null
   return hit
 }
 function keyAt(hit){
   const x=hit.uv.x*1200,y=(1-hit.uv.y)*510-130
   if(y<0&&y>=-130&&x>=900&&x<=1200&&state().inside)return 8
   if(y<0||y>=380||x>=1200||x<0)return -1
   const k=Math.floor(x/300)+4*Math.floor(y/190)
   return !state().inside&&[1,2].includes(k)?-1:k
 }
 for(let i=0;i<2;i++){
   const pointer=xr.getController(i), grip=xr.getControllerGrip(i), hand=xr.getHand(i)
   const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,-1)]),
     new T.LineBasicMaterial({color:0x83ffef}))
   pointer.add(line)
   scene.add(pointer,grip,hand)
   const input={pointer,grip,hand,line,update:makeHand(scene,load),source:null,anchor:new T.Vector3(),probe:makeProbe(),previous:new T.Vector3(),drag:null,hold:null,pinch:new T.Vector3(),menu:false,contact:false,dwell:0}
   controllers.push(input)
   pointer.addEventListener('connected',e=>{input.source=e.data})
   pointer.addEventListener('disconnected',()=>{
     input.source=null;release(input);input.update(null)
   })
   pointer.addEventListener('selectstart',()=>{
     if(!input.source||input.source.hand||!pointer.visible||input.drag||controllers.some(c=>c.hold))return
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
 const labelCanvas=document.createElement('canvas')
 labelCanvas.width=768;labelCanvas.height=144
 const labelCtx=labelCanvas.getContext('2d'),texture=new T.CanvasTexture(labelCanvas)
 texture.colorSpace=T.SRGBColorSpace
 const label=new T.Sprite(new T.SpriteMaterial({map:texture,depthWrite:false}))
 label.visible=false
 scene.add(label)
 const contactCheck=new T.Vector3(),towards=new T.Vector3(),up=new T.Vector3(),local=new T.Vector3()
 let preview=-1,press=false,owner=null
 function highlight(index,position,head){
   earth.preview?.(index)
   label.visible=index>=0
   if(!label.visible){preview=-1;return}
   if(index!==preview){
     labelCtx.clearRect(0,0,768,144)
     labelCtx.fillStyle='#061225f5'
     labelCtx.beginPath();labelCtx.roundRect(4,4,760,136,68);labelCtx.fill()
     labelCtx.strokeStyle='#8af6e5';labelCtx.lineWidth=6;labelCtx.stroke()
     labelCtx.fillStyle='#fff';labelCtx.font='bold 62px Arial'
     labelCtx.textAlign='center';labelCtx.textBaseline='middle'
     labelCtx.fillText(layers[index][0],384,74,696)
     texture.needsUpdate=true
     preview=index
   }
   const distance=position.distanceTo(head.position)
   const width=T.MathUtils.clamp(distance*.34,.115,.26)
   up.set(0,1,0).applyQuaternion(head.quaternion)
   towards.subVectors(head.position,position).normalize()
   label.scale.set(width,width*144/768,1)
   label.position.copy(position).addScaledVector(up,width*.32).addScaledVector(towards,Math.min(.08,distance*.25))
 }
 function release(input){
   input.drag=null;input.hold=null;input.menu=false;input.contact=false;input.dwell=0
   input.touching=false;input.valid=false;input.probe.offset.set(0,0,0)
   if(owner===input)owner=null
 }
 function track(input,head,frameTime){
   const {source,hand,grip,pointer}=input
   input.cooldown=Math.max(0,(input.cooldown||0)-frameTime)
   input.valid=false
   if(!source || (session && (session.visibilityState!=='visible'||!Array.from(session.inputSources).includes(source))))return
   if(!source.hand){
     if(!grip.visible)input.hold=null
     input.valid=grip.visible||pointer.visible
     input.anchor.copy(grip.visible?grip.position:pointer.position)
     return
   }
   const j=hand.joints,wrist=j.wrist,middle=j['middle-finger-phalanx-proximal']
   const tip=j['index-finger-tip'],thumb=j['thumb-tip']
   if(!hand.visible||!wrist?.visible||!middle?.visible||!tip?.visible||!thumb?.visible)return
   if(session && !Array.from(source.hand.keys()).every(name=>j[name]?.visible))return
   input.anchor.lerpVectors(wrist.position,middle.position,.5)
   if(!inView(input.anchor,head))return
   if(!input.hold && input.anchor.distanceTo(rig.position)>earth.scale.x && behindGlobe(head,input.anchor,earth))return
   input.valid=true
   input.tip=tip.position
   input.aperture=tip.position.distanceTo(thumb.position)
   input.pinch.lerpVectors(tip.position,thumb.position,.5)
   if(input.aperture>.041)input.hold=null
   else if(input.hold)input.hold.lerp(input.pinch,.68)
 }
 const correction=new T.Vector3(), radial=new T.Vector3()
 function renderHand(input,head){
   const show=input.valid && input.source?.hand && inView(input.anchor,head,earth)
   if(!show){input.update(null);return}
   // Trasladar la malla completa, conservando la forma y el gesto de los dedos.
   // En el corte manda el índice, para que se pueda alcanzar el núcleo.
   correction.copy(input.probe.offset)
   if(!earth.cut?.() || input.probe.surface){
     const joints=input.hand.joints
     for(const name in joints){
       const joint=joints[name]
       if(!joint.visible)continue
       radial.subVectors(joint.position,rig.position).add(correction)
       const length=radial.length()
       const penetration=earth.scale.x+(joint.jointRadius||.009)-length
       if(penetration>0 && length>.0001)correction.addScaledVector(radial,penetration/length)
     }
   }
   input.update(input.hand,input.source.handedness,correction)
 }
 function updateGrabs(){
   // Evaluar ambas manos antes de procesar contactos o pulsaciones.
   const near=input=>input.pinch.distanceTo(rig.position)<earth.scale.x+.12
   const canHold=input=>input.valid&&input.source.hand&&input.aperture<.025
   const grabbing=controllers.some(input=>input.hold || (canHold(input)&&near(input)))
   if(!grabbing)return
   for(const input of controllers){
     if(!canHold(input))continue
     if(!input.hold)input.hold=input.pinch.clone()

   }
 }
 function poke(input,head){
   if(!panel.visible||!input?.valid||input.cooldown>0||!input.source.hand||input.aperture<.035){
     press=false;return false
   }
   panel.worldToLocal(local.copy(input.tip))
   const z=local.z*panel.scale.x
   if(z>.03 || z<-.045 || Math.abs(local.x)>.5 || Math.abs(local.y)>.2125){
     press=false;return false
   }
   local.z=0;panel.localToWorld(point.copy(local))
   if(behindGlobe(head,point,earth))return false
   const k=keyAt({uv:{x:local.x+.5,y:local.y*1200/510+.5}})
   hover=k
   if(!press&&k>=0&&z<=.009&&z>=-.018){
     press=true;inertia.stop();actions[k]()
   }
   return true
 }
 function interact(input,dt,head){
   const p=input.probe
   probe(earth,input.tip,p,input.touching)
   if(input.cooldown>0||input.aperture<.035){input.touching=false;input.dwell=0;return false}
   if(p.surface){
     if(p.gap<=.011 || input.touching){
       if(!input.touching){
         inertia.stop()
         input.touching=true
       }else{
         turn.setFromUnitVectors(input.previous,p.direction)
         if(turn.angleTo(identity)<.42)earth.quaternion.premultiply(turn).normalize()
       }
       input.previous.copy(p.direction)
       input.dwell=0;input.contact=false
       return true
     }
   }
   input.touching=false
   if(!state().inside || p.layer<0 || behindGlobe(head,contactCheck.copy(p.contact).lerp(head.position,.003),earth)){
     input.contact=false;input.dwell=0;return false
   }
   highlight(p.layer,p.contact,head)
   inertia.stop()
   if(p.gap>.025)input.contact=false
   if(input.candidate!==p.layer){input.candidate=p.layer;input.dwell=0}
   if(p.gap<=.012&&!input.contact){
     input.dwell+=dt
     if(input.dwell>=.12){input.contact=true;narrate(p.layer)}
   }else input.dwell=0
   return true
 }
 const identity=new T.Quaternion()
 xr.addEventListener('sessionstart',()=>{
   rig.visible=true;rig.position.set(0,-.05,-.86);rig.add(earth);reset()
   scene.background=mode==='immersive-vr'?new T.Color(0x030916):null
 })
 xr.addEventListener('sessionend',()=>{
   panel.visible=false;rig.visible=false;scene.add(earth);scene.background=null;session=null
   grab(null,null);audio.stop();inertia.stop();highlight(-1)
   controllers.forEach(input=>{release(input);input.update(null);input.line.visible=false})
   requestAnimationFrame(()=>{reset();resize()})
 })
 const wristQ=input=>input.source?.hand?input.hand.joints.wrist.quaternion:input.grip.quaternion
 return dt=>{
   const head=xr.getCamera()
   before.copy(earth.quaternion)
   let left,right
   if(session && !xr.getFrame()?.getViewerPose(xr.getReferenceSpace())){
     for(const input of controllers){release(input);input.update(null);input.line.visible=false}
     grab(null,null);inertia.stop();panel.visible=false;press=false;highlight(-1)
     return
   }
   hover=-1
   for(const input of controllers){
     input.probe.offset.set(0,0,0)
     input.line.visible=false
     track(input,head,dt)
     if(!input.valid){release(input);input.update(null);continue}
     if(input.source.handedness==='left')left=input
     if(input.source.handedness==='right')right=input
   }
   updateGrabs()
   const [a,b]=controllers
   const holding=grab(a.hold,b.hold,wristQ(a),wristQ(b))
   if(holding){
     for(const input of controllers){
       input.cooldown=.16;input.drag=null;input.touching=false;input.dwell=0;input.contact=true
       if(input.valid&&input.source.hand)probe(earth,input.tip,input.probe)
       renderHand(input,head)
     }
     if(a.hold&&b.hold)inertia.track(before,dt)
     else inertia.stop()
     panel.visible=false;press=false;owner=null;highlight(-1)
     return
   }
   positionMenu(panel,left?.anchor,head,dt,earth,left?.source.hand?left.hand.joints:null)
   const pressing=poke(right,head)
   let active=false
   label.visible=false
   if(pressing&&owner===right){owner=null;right.touching=false;right.dwell=0}
   const previousOwner=owner
   if(owner&&!interact(owner,dt,head))owner=null
   for(const input of controllers){
     if(!input.valid||!input.source.hand||input===owner||input===previousOwner)continue
     if(pressing&&input===right){input.touching=false;input.dwell=0;continue}
     if(!owner && interact(input,dt,head))owner=input
     else if(owner)probe(earth,input.tip,input.probe)
   }
   if(!label.visible)highlight(-1)
   active=!!owner
   sphere.radius=earth.scale.x
   for(const input of controllers){
     const {pointer,line,source}=input
     renderHand(input,head)
     if(!input.valid||source.hand||!pointer.visible){input.drag=null;continue}
     pointer.updateMatrixWorld()
     ray.setFromXRController(pointer)
     const hit=menuHit(input)
     if(hit&&!input.drag)hover=keyAt(hit)
     line.visible=source.handedness!=='left'||!!input.drag
     line.scale.z=hit?.distance??(ray.ray.intersectSphere(sphere,point)?.distanceTo(ray.ray.origin)??1.15)
     if(input.drag&&!owner){
       ray.ray.at(input.distance,point)
       movement.subVectors(point,input.drag).applyQuaternion(inverse.copy(head.quaternion).invert())
       input.travel+=movement.length()
       rotate(movement.x*3,-movement.y*3,head.quaternion)
       input.drag.copy(point)
       active=true
     }
   }
   if(active)inertia.track(before,dt)
   else inertia.coast(dt)
   if(panel.visible)draw()
 }
}
