import * as T from 'three'
export const layers=[
 ['Corteza',0,'#e3ce98','Roca sólida. La oceánica, basáltica, suele medir 6–7 km. La continental ronda los 35 km y puede alcanzar 70 km. El Moho marca su base.'],
 ['Manto superior',35,'#9b4936','Por encima de la transición domina la peridotita sólida. La parte rígida y la corteza forman la litosfera. Debajo, la astenosfera se deforma lentamente.'],
 ['Zona de transición',410,'#ed7950','En esta parte del manto superior, la presión transforma el olivino en wadsleyita y después en ringwoodita, minerales más densos.'],
 ['Manto inferior',660,'#ba3020','Roca sólida rica en bridgmanita y ferropericlasa. Fluye a escala geológica. Su base heterogénea, D″, limita con el núcleo.'],
 ['Núcleo externo',2890,'#ff9716','Hierro líquido con níquel y elementos ligeros. El movimiento de este metal conductor genera el campo magnético terrestre.'],
 ['Núcleo interno',5150,'#fff5b0','La enorme presión mantiene sólida esta aleación rica en hierro a pesar de las temperaturas de miles de grados.']
]
export const depth=i=>layers[i][1]+' – '+(layers[i+1]?.[1]??6371)+' km'
const vertexShader=`
varying vec3 p,n,v;
varying vec2 st;
void main(){
 p=position; st=uv+vec2(.25,0.);
 n=normalize(mat3(modelMatrix)*normal);
 vec4 world=modelMatrix*vec4(position,1.);
 v=cameraPosition-world.xyz;
 gl_Position=projectionMatrix*viewMatrix*world;
}`
const head=`varying vec3 p,n,v; varying vec2 st; uniform float opening;`
export function createEarth(){
 const globe=new T.Group(), loader=new T.TextureLoader()
 function texture(name){
  const t=loader.load('/'+name+'.jpg')
  t.wrapS=T.RepeatWrapping;t.anisotropy=4;return {value:t}
 }
 const opening={value:0},selected={value:-1},clock={value:0},hovered={value:-1}
 const maps={day:texture('daymap'),night:texture('nightmap'),cloud:texture('clouds')}
 function mesh(geo,fragment,opts={}){
  const m=new T.Mesh(geo,new T.ShaderMaterial({vertexShader,fragmentShader:head+fragment,uniforms:{...maps,opening,selected,clock,hovered},...opts}))
  globe.add(m);return m
 }
 mesh(new T.SphereGeometry(1,256,160),`
 uniform sampler2D day,night,cloud;
 void main(){
 if(p.z>0. && abs(p.x)<p.z*opening) discard;
 vec3 N=normalize(n),V=normalize(v),L=normalize(vec3(-.84,.56,.38));
 float sun=dot(N,L),rim=1.-max(0.,dot(N,V));
 vec3 land=texture2D(day,st).rgb;
 float ocean=smoothstep(.04,.25,land.b-land.r);
 land=mix(land,land*vec3(.46,.79,1.02),ocean);
 land*=mix(vec3(1.),vec3(1.13,1.01,.8),smoothstep(.0,.16,land.r-land.b)); float clouds=texture2D(cloud,st).r;
 float shade=texture2D(cloud,st+vec2(-.001,.001)).r;
 vec3 albedo=mix(land*(1.-.38*shade),vec3(1.),smoothstep(.015,.87,clouds));
 float spec=pow(max(0.,dot(reflect(-L,N),V)),38.)*ocean;
 vec3 col=(albedo*1.25+spec*vec3(.55,.52,.45))*sqrt(max(.0,sun))*smoothstep(-.05,.23,sun) + albedo*vec3(.04,.065,.115);
 vec3 lights=texture2D(night,st).rgb;
 col+=max(lights-vec3(.075),0.)*vec3(2.4,1.91,1.16)*(1.-smoothstep(-.23,.12,sun))*(1.-.65*clouds);
 col+=vec3(.085,.38,.99)*pow(rim,2.6)*smoothstep(-.55,.45,sun);
 col+=vec3(.35,.68,1.)*pow(rim,10.)*smoothstep(-.4,.4,sun);
 gl_FragColor=vec4(col,1.);
 }`)
 mesh(new T.SphereGeometry(1.095,160,100),`
 void main(){
 float h=length(cross(normalize(v),normalize(n)*1.095))-1.;
 float light=smoothstep(-.53,.65,dot(normalize(n),normalize(vec3(-.84,.56,.15))));
 gl_FragColor=vec4(.08,.47,1.,exp(-max(h,0.)*49.)*light*(1.-smoothstep(0.,.1,opening)));
 }`,{side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 const faces=[-1,1].map(side=>{
 const face=mesh(new T.CircleGeometry(1,256,side===1?-Math.PI/2:Math.PI/2,Math.PI),`
 uniform float selected,clock,hovered;
 float hash(vec2 x){return fract(sin(dot(mod(x,235.),vec2(12.9898,78.233)))*43758.54);}
 float noise(vec2 x){
 vec2 a=floor(x),b=fract(x); b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
 }
 void main(){
 float r=length(p.xy),d=(1.-r)*6371.;
 float id=0.,t=0.;vec3 c=vec3(1.);
 ${layers.map((l,i)=>`if(d>=${l[1]}.){
 id=${i}.; t=(d-${l[1]}.)/${(layers[i+1]?.[1]??6371)-l[1]}.;
 c=vec3(${new T.Color(l[2]).convertLinearToSRGB().toArray().join(',')});}`).join('\n')}
 // El flujo mueve solo la textura para conservar los límites sísmicos.
 float speed=id==4.?0.42:(id==5.?0.055:0.09+id*.022);
 float phase=clock*speed;
 vec2 q=p.xy*9.;
 vec2 flow=vec2(sin(q.y*1.6+phase),cos(q.x*1.3-phase));
 q+=flow*(id==4.?.32:(id==0.||id==5.?.018:.105));
 q+=noise(q)*1.8;
 float f=noise(q)*.36+noise(q*4.)*.29+noise(q*15.)*.2+noise(q*65.)*.15;
 c*=.64+.62*f+.22*t;
 c+=vec3(1.,.51,.1)*pow(t,4.)*.45;
 c+=vec3(.085,.044,.014)*sin(phase*1.8+f*10.+r*19.);
 if(id==5.)c+=vec3(.19,.17,.08);
 c*=.89+.15*dot(normalize(n),vec3(-1.,0.,0.));
 if(hovered>=0.){if(id==hovered)c=mix(c,vec3(1.,.98,.68),.47)+vec3(.11,.13,.09);else c*=.69;}
 else if(id==selected)c+=vec3(.11,.1,.07)+.25*pow(abs(t*2.-1.),12.);
 gl_FragColor=vec4(c,1.);
 }`,{side:T.DoubleSide})
 return face
 })
 globe.preview=i=>hovered.value=i
 globe.faces=faces
 globe.cut=()=>opening.value
 globe.animate=seconds=>clock.value=seconds
 globe.open=x=>{
  opening.value=Math.tan(x*.69)
  faces.forEach((face,i)=>{face.visible=x>0;face.rotation.y=(i?-1:1)*(Math.PI/2-x*.69)})
 }
 globe.select=i=>selected.value=i
 return globe
}
