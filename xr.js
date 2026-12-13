import * as T from 'three'
import {layers,depth} from './model'
export function setupXR({renderer,scene,earth,rotate,scale,reset,resize,show,toggle,step,state}){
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
 session=await navigator.xr.requestSession(mode,{optionalFeatures:['hand-tracking']})
 await xr.setSession(session)
 }catch(e){if(session)await session.end().catch(()=>{});show('<h2>Sesión interrumpida</h2><p>Revisa los permisos de realidad espacial del navegador y vuelve a intentarlo.</p>')}
 }
 const rig=new T.Group();scene.add(rig);rig.visible=false
 const c=document.createElement('canvas');c.width=1440;c.height=264
 const ctx=c.getContext('2d'),map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const panel=new T.Mesh(new T.PlaneGeometry(1.02,.187),new T.MeshBasicMaterial({map,transparent:true}))
 panel.position.set(0,-.46,0);rig.add(panel)
 const actions=[toggle,()=>step(-1),()=>step(1),()=>scale(.88),()=>scale(1/.88),()=>session.end()]
 function draw(){
 const {inside,index}=state(),key=inside+':'+index;if(key===last)return;last=key
 ctx.clearRect(0,0,c.width,c.height)
 ctx.fillStyle='#061225ee';ctx.beginPath();ctx.roundRect(0,0,1440,264,40);ctx.fill()
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 40px Arial';ctx.fillStyle='#8af6e5'
 ctx.fillText(inside?layers[index][0]+'   ·   '+depth(index):'TerraXR   ·   Apunta y arrastra con el gatillo',720,68)
 ;[inside?'Superficie':'Interior','‹ Capa','Capa ›','−','+','Salir'].forEach((label,i)=>{
 ctx.fillStyle=i===0?'#8af6e5':'#253447';ctx.beginPath();ctx.roundRect(i*240+10,134,220,108,38);ctx.fill()
 ctx.fillStyle=i===0?'black':(!inside&&(i===1||i===2))?'#82909e':'white';ctx.fillText(label,i*240+120,188,198)
 })
 map.needsUpdate=true
 }
 const ray=new T.Raycaster(),controllers=[]
 for(let i=0;i<2;i++){
 const hand=xr.getController(i);scene.add(hand);controllers.push(hand)
 const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,-1)]),new T.LineBasicMaterial({color:0x83ffef}))
 hand.add(line);line.visible=false
 hand.addEventListener('connected',()=>line.visible=true)
 hand.addEventListener('disconnected',()=>{line.visible=false;hand.drag=null})
 hand.addEventListener('selectstart',()=>{
 ray.setFromXRController(hand)
 const hit=ray.intersectObject(panel)[0]
 if(hit){
 const k=Math.min(5,Math.floor(hit.uv.x*6))
 if(hit.uv.y<.51&&(state().inside||![1,2].includes(k)))actions[k]()
 }else if(ray.ray.intersectsSphere(new T.Sphere(rig.position,earth.scale.x)))hand.drag=ray.ray.at(1.15,new T.Vector3())
 })
 hand.addEventListener('selectend',()=>hand.drag=null)
 }
 xr.addEventListener('sessionstart',()=>{
 rig.visible=true;rig.position.set(0,-.04,-1.15);rig.add(earth);reset()
 scene.background=mode==='immersive-vr'?new T.Color(0x030916):null
 })
 xr.addEventListener('sessionend',()=>{
 rig.visible=false;scene.add(earth);scene.background=null;session=null
 controllers.forEach(h=>h.drag=null);requestAnimationFrame(()=>{reset();resize()})
 })
 return ()=>{
 draw()
 for(const hand of controllers){
 if(!hand.visible)continue
 ray.setFromXRController(hand)
 hand.children[0].scale.z=ray.intersectObject(panel)[0]?.distance??(ray.ray.intersectSphere(new T.Sphere(rig.position,earth.scale.x),new T.Vector3())?.distanceTo(ray.ray.origin)??1.15)
 if(hand.drag){
 const next=ray.ray.at(1.15,new T.Vector3())
 rotate((next.x-hand.drag.x)*3,(hand.drag.y-next.y)*3);hand.drag=next
 }
 }
 }
}

