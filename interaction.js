import {Vector3, Sphere, Ray, Matrix4} from 'three'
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

// Al cambiar el número de manos se toma una nueva referencia sin mover la Tierra.
export function createGrab(center,earth,scale) {
  const initial=new Vector3(), pivot=new Vector3(), midpoint=new Vector3()
  let previousMask=0, separation=0, radius=0
  return (first,second)=>{
    const mask=(first?1:0)+(second?2:0)
    if(!mask){previousMask=0;return false}
    if(mask===3) midpoint.lerpVectors(first,second,.5)
    else midpoint.copy(first||second)
    if(mask!==previousMask){
      initial.copy(center)
      pivot.copy(midpoint)
      radius=earth.scale.x
      separation=mask===3?Math.max(.05,first.distanceTo(second)):0
      previousMask=mask
      return true
    }
    if(mask===3){
      const target=radius*first.distanceTo(second)/separation
      scale(target/earth.scale.x)
    }
    center.copy(initial).add(midpoint).sub(pivot)
    return true
  }
}
