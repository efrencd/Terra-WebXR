import * as T from 'three'
import {createElement,Globe,Layers,Mouse,Plus,Minus,Locate,Pause,Play,Square,Info,X,Volume2,VolumeX} from 'lucide'
import {createEarth,layers,depth} from './model'
import {setupXR} from './xr'
import {rotateView,createInertia} from './motion'
import {createAmbience} from './ambience'
import {pointedLayer} from './interaction'
const audio=createAmbience()
const reduced=matchMedia('(prefers-reduced-motion)')
const $=s=>document.querySelector(s)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.01,100)
const renderer=new T.WebGLRenderer({canvas:$('#space'),alpha:true,antialias:true})
renderer.xr.enabled=true
renderer.xr.setReferenceSpaceType('local')
const earth=createEarth()
scene.add(earth)
const inertia=createInertia(earth),before=new T.Quaternion()
let inside=false,opening=0,zoom=1,index=3,running=!reduced.matches
const clamp=T.MathUtils.clamp
function orientation(){inertia.stop();earth.rotation.set(.33,inside?-.41:.08,0,'YXZ')}
function reset(){zoom=1;orientation();layout()}
function scale(s){zoom=clamp(zoom*s,renderer.xr.isPresenting ? .25 : .58,renderer.xr.isPresenting?4:2.6);layout()}
function rotate(x,y,view){rotateView(earth,x,y,view)}
function narrate(i){
 if(!inside||i<0)return
 choose(i)
 audio.guide(index)
}
function choose(i){
 if((i+6)%6!==index)audio.stop()
 index=(i+6)%6;earth.select(index)
 Array.from($('#layers').children).forEach((el,k)=>el.classList.toggle('on',k===index))
 $('article').innerHTML='<span>'+depth(index)+' de profundidad</span><p>'+layers[index][3]+'</p>'
}
function mode(on){
 if(on!==inside){earth.preview(-1);inside=on;audio.stop();if(renderer.xr.isPresenting)orientation();else reset()}
 $('aside').hidden=!on
 $('#sound').hidden=!on
 $('#spin').hidden=on
 $('#outside').setAttribute('aria-pressed',!on)
 $('#inside').setAttribute('aria-pressed',on)
}
function button(selector,icon,fn){
 const b=$(selector);b.prepend(createElement(icon));b.onclick=fn
}
layers.forEach(([name,,color],i)=>{
 const b=document.createElement('button')
 b.innerHTML='<i style="--color:'+color+'"></i>'+name
 b.onclick=()=>narrate(i);$('#layers').append(b)
})
button('#guide',Volume2,()=>narrate(index))
button('#outside',Globe,()=>mode(false));button('#inside',Layers,()=>{audio.unlock();mode(true)})
function soundButton(){
 const b=$('#sound')
 b.replaceChildren(createElement(audio.muted?VolumeX:Volume2))
 b.title=audio.muted?'Activar ambiente':'Silenciar ambiente'
 b.setAttribute('aria-label',b.title)
 b.onclick=()=>{audio.toggle();soundButton()}
}
soundButton()
button('#plus',Plus,()=>scale(1.16));button('#minus',Minus,()=>scale(1/1.16))
button('#reset',Locate,reset);$('small').prepend(createElement(Mouse))
function spin(){
 const b=$('#spin');b.replaceChildren(createElement(running?Pause:Play))
 b.title=running?'Pausar giro':'Girar';b.setAttribute('aria-label',b.title)
 b.onclick=()=>{running=!running;spin()}
}
spin()
const dialog=$('dialog')
function show(html){$('section').innerHTML=html;dialog.showModal()}
button('#close',X,()=>dialog.close())
button('#info',Info,()=>show(`<h2>Explora la Tierra</h2>
<p>Arrastra para girar. Usa la rueda o dos dedos para cambiar el tamaño. En Interior, toca el corte o el nombre de una capa para escuchar la audioguía. Repite el toque para detenerla. El giro automático se detiene al abrir el corte.</p>
<p>En Meta Quest, levanta la mano izquierda y pulsa el menú con el índice derecho. Desliza un índice sobre el globo para girarlo. Haz pinza para moverlo. Con dos pinzas, separa o junta las manos para cambiar el tamaño. Inclina las manos o gira las muñecas para orientar el planeta. Con mandos, usa los botones laterales para agarrar.</p>
<p>Acerca el índice al corte para ver el nombre. Toca una capa o selecciona Guía en el menú. El ambiente solo suena a menos de 25 cm del globo o al ampliar mucho la vista. La corteza es silenciosa. El movimiento de las capas y el audio son ilustrativos.</p>
<p>Modelo esférico de 6371 km de radio. Las profundidades son aproximadas. El corte usa una corteza continental uniforme de 35 km. Los colores interiores son ilustrativos y la luz y las nubes son simuladas.</p>
<p>Manos articuladas · <a href="https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets" target="_blank">WebXR Input Profiles</a> · <a href="/hands/LICENSE.md" target="_blank">MIT</a>.</p>
<p>Geología · <a href="https://pubs.usgs.gov/gip/dynamic/inside.html" target="_blank">USGS</a> y <a href="https://www.uh.edu/~geos2j/physical/C1pp.pdf#page=22" target="_blank">Universidad de Houston</a>.</p>
<p>Mapas adaptados de <a href="https://www.solarsystemscope.com/textures/" target="_blank">Solar System Scope</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank">CC BY 4.0</a>.</p>`))
function sky(){
 const c=$('#sky'),ctx=c.getContext('2d'),w=c.width=innerWidth*2,h=c.height=innerHeight*2
 let seed=4
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 function glow(x,y,r,color){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent')
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)
 }
 ctx.globalCompositeOperation='lighter'
 for(let i=0;i<w*h/405;i++){
 const x=rand()*w,y=rand()*h,s=rand()**8
 ctx.fillStyle='rgba(185,210,255,'+(.16+rand()*.65)+')'
 ctx.beginPath();ctx.arc(x,y,.5+s*1.35,0,7);ctx.fill()
 if(s>.88)glow(x,y,rand()*10+3,rand()>.82?'#ffbf7399':'#498bff88')
 }
 glow(0,h*.056,w*.23,'#ae572f66');glow(0,h*.056,w*.076,'#ff9948bb');glow(0,h*.056,w*.029,'#ffe294')
}
function layout(){
 if(renderer.xr.isPresenting){earth.position.set(0,0,0);earth.scale.setScalar(.32*zoom);return}
 const w=innerWidth,h=innerHeight,small=w<=850||h<=580,stack=inside&&small&&h>580
 const size=Math.min(h*(stack?.43:.805),w*(inside&&!stack?.57:w<600?.80:.9))
 const distance=Math.hypot(1,h/size/Math.tan(Math.PI/10))
 camera.position.set(0,0,distance);camera.quaternion.identity();camera.aspect=w/h;camera.updateProjectionMatrix()
 const unit=2*distance*Math.tan(Math.PI/10)/h
 earth.position.set((inside&&!stack?w*.105:w<600?-w*.04:0)*unit,(stack?h*.194:h*.053)*unit,0)
 earth.scale.setScalar(Math.min(zoom,distance-.18))
}
function resize(){if(!renderer.xr.isPresenting){renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false);sky();layout()}}
window.onresize=resize;choose(index);mode(false);orientation();resize()
const canvas=$('#space'),points=new Map()
const caster=new T.Raycaster()
let tap=null, lastDrag=0
const hint=document.createElement('span')
hint.id='layer-hint';hint.hidden=true;document.body.append(hint)
function clearHint(){hint.hidden=true;hint.textContent='';earth.preview(-1)}
canvas.onpointerleave=clearHint
canvas.onpointerdown=e=>{
 clearHint();inertia.stop();lastDrag=e.timeStamp
 tap=points.size?null:e
 canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,e)}
canvas.onpointerup=e=>{
 if(e.timeStamp-lastDrag>100)inertia.stop()
 if(!inside || tap?.pointerId!==e.pointerId)return
 caster.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
 narrate(pointedLayer(earth,caster))
 tap=null
}
canvas.onlostpointercapture=e=>points.delete(e.pointerId)
canvas.onpointermove=e=>{
 const old=points.get(e.pointerId)
 if(!old){
   if(!inside||e.pointerType!=='mouse')return
   caster.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
   const i=pointedLayer(earth,caster)
   if(i<0)return clearHint()
   inertia.stop()
   hint.textContent=layers[i][0];hint.hidden=false;earth.preview(i)
   hint.style.left=Math.min(e.clientX+18,innerWidth-hint.offsetWidth-8)+'px'
   hint.style.top=Math.max(8,e.clientY-45)+'px'
   return
 }
 if(tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>6)tap=null
 const other=[...points.values()].find(p=>p!==old)
 if(other){const dist=p=>Math.max(1,Math.hypot(other.clientX-p.clientX,other.clientY-p.clientY));scale(dist(e)/dist(old))}
 else {
   before.copy(earth.quaternion)
   rotate((e.clientX-old.clientX)*.006,(e.clientY-old.clientY)*.006)
   inertia.track(before,Math.max(.008,(e.timeStamp-lastDrag)/1000))
   lastDrag=e.timeStamp
 }
 points.set(e.pointerId,e)
}
canvas.onwheel=e=>scale(Math.exp(-e.deltaY*.001))
const xr=setupXR({renderer,narrate,audio,soundButton,scene,earth,rotate,scale,reset,resize,show,toggle:()=>mode(!inside),step:n=>choose(index+n),state:()=>({inside,index})})
let previous=0, elapsed=0, lastGuide=-2
renderer.setAnimationLoop(time=>{
 if(lastGuide!==audio.current){
   lastGuide=audio.current
   $('#guide').replaceChildren(createElement(lastGuide<0?Volume2:Square),lastGuide<0?'Escuchar guía':'Detener guía')
 }
 const dt=clamp((time-previous)/1000,0,.05);previous=time
 opening=clamp(opening+dt*(inside?1.7:-1.7),0,1)
 if(!reduced.matches&&opening>0)elapsed+=dt
 earth.animate(elapsed)
 earth.open(opening*opening*(3-2*opening))
 if(renderer.xr.isPresenting)xr(dt)
 else if(!reduced.matches&&!points.size&&!dialog.open)inertia.coast(dt)
 audio.update(earth,renderer.xr.isPresenting?renderer.xr.getCamera():camera,renderer.xr.isPresenting,inside,index)
 if(!inside&&running&&!points.size&&!renderer.xr.isPresenting&&!dialog.open)rotate(dt*.016,0)
 renderer.render(scene,camera)
})
