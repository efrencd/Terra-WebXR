import {Vector3, Sphere, Ray, Matrix4, Quaternion} from 'three'
import {layers} from './model.js'

const point=new Vector3(), sphere=new Sphere(new Vector3(),1)
const ray=new Ray(), inverse=new Matrix4()

export function layerAt(radius) {
  const depth=(1-radius)*6371
  return layers.findLastIndex(layer=>depth>=layer[1]-1e-6)
}

// La abertura de la esfera se dibuja en el shader. Descartar los rayos
// que encontrarían la superficie opaca antes de llegar al corte.
export function pointedLayer(earth,caster) {
  if(!earth.cut?.())return -1
  earth.updateWorldMatrix(true,true)
  ray.copy(caster.ray).applyMatrix4(inverse.copy(earth.matrixWorld).invert())
  if(ray.origin.lengthSq()>1) {
    if(!ray.intersectSphere(sphere,point) || point.z<=0 || Math.abs(point.x)>point.z*earth.cut())return -1
  }
  const hit=caster.intersectObjects(earth.faces,false)[0]
  if(!hit)return -1
  return layerAt(Math.min(1,earth.worldToLocal(hit.point).length()))
}

export function touchedLayer(earth,tip,tolerance=.012){
  if(!earth.cut?.())return -1
  let nearest=tolerance/earth.scale.x, result=-1
  for(const [i,face] of earth.faces.entries()){
    face.worldToLocal(point.copy(tip))
    if((i?point.x:-point.x)<-.002 || Math.abs(point.z)>nearest)continue
    const radius=Math.hypot(point.x,point.y)
    if(radius>1+.005/earth.scale.x)continue
    nearest=Math.abs(point.z)
    result=layerAt(Math.min(1,radius))
  }
  return result
}

// Resolver el contacto en metros, en el espacio del planeta. El hueco se
// limita por dos semiplanos y queda libre para alcanzar el núcleo.
export function probe(earth,tip,out,locked=false){
  const radius=earth.scale.x
  const p=earth.worldToLocal(point.copy(tip)).multiplyScalar(radius)
  const length=p.length(), cut=earth.cut?.()||0
  out.layer=-1
  out.surface=false
  out.offset.set(0,0,0)
  out.direction.copy(p).normalize().applyQuaternion(earth.quaternion)
  const gap=length-radius
  const faceDistance=(cut*p.z-Math.abs(p.x))/Math.hypot(1,cut)
  if(cut && !locked && faceDistance>=-.035 && p.z>=-.015){
    const normal=out.normal.set(p.x<0?1:-1,0,cut).normalize()
    p.addScaledVector(normal,-faceDistance)
    const r=p.length()
    if(r<=radius+.004 && faceDistance<=.075 && (faceDistance>=0 || gap<.003)){
      out.layer=layerAt(Math.min(1,r/radius))
      out.gap=faceDistance
      out.contact.copy(p).applyQuaternion(earth.quaternion).add(earth.parent.position)
      out.offset.copy(normal).applyQuaternion(earth.quaternion).multiplyScalar(Math.max(0,.009-faceDistance))
      return
    }
  }
  out.gap=gap
  if((locked||!cut||faceDistance<=0)&&gap<.019){
    out.surface=true
    out.offset.copy(out.direction).multiplyScalar(Math.max(0,.01-gap))
  }
}

export function makeProbe(){
  return {offset:new Vector3(),normal:new Vector3(),direction:new Vector3(),contact:new Vector3(),layer:-1}
}

// Combinar el cambio del eje entre manos con la torsión de las muñecas.
// Medir la torsión por incrementos evita saltos al pasar por los polos.
export function createGrab(center,earth,scale) {
  const initial=new Vector3(), pivot=new Vector3(), midpoint=new Vector3()
  const axis=new Vector3(), prior=new Vector3(), swing=new Quaternion(), twist=new Quaternion()
  const delta=new Quaternion(), previous=[new Quaternion(),new Quaternion()]
  let mask=0, separation=0, radius=0
  return (first,second,q0,q1)=>{
    const next=(first?1:0)+(second?2:0)
    if(!next){mask=0;return false}
    if(next===3) midpoint.lerpVectors(first,second,.5)
    else midpoint.copy(first||second)
    if(next!==mask){
      initial.copy(center)
      pivot.copy(midpoint)
      radius=earth.scale.x
      if(next===3){
        separation=Math.max(.06,first.distanceTo(second))
        prior.subVectors(second,first).normalize()
        if(q0)previous[0].copy(q0)
        if(q1)previous[1].copy(q1)
      }
      mask=next
      return true
    }
    if(mask===3){
      const size=first.distanceTo(second)
      if(size<.045){mask=0;return true}
      scale(radius*size/separation/earth.scale.x)
      axis.subVectors(second,first).normalize()
      swing.setFromUnitVectors(prior,axis)
      let roll=0,count=0
      for(let i=0;i<2;i++){
        const q=i?q1:q0
        if(!q)continue
        delta.copy(previous[i]).invert().premultiply(q)
        previous[i].copy(q)
        const projection=delta.x*axis.x+delta.y*axis.y+delta.z*axis.z
        roll+=2*Math.atan2(projection*Math.sign(delta.w),Math.abs(delta.w))
        count++
      }
      twist.setFromAxisAngle(axis,roll/Math.max(count,1))
      earth.quaternion.premultiply(swing).premultiply(twist).normalize()
      prior.copy(axis)
    }
    center.copy(initial).add(midpoint).sub(pivot)
    return true
  }
}
