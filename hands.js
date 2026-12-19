import * as T from 'three'

// Las mallas usan los 25 huesos del perfil genérico de WebXR. La corrección
// visual de contacto nunca modifica las posiciones reales del seguimiento.
export async function loadHand(side,bytes){
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
  const loader=new GLTFLoader()
  const asset=bytes ? await loader.parseAsync(bytes,'') : await loader.loadAsync('/hands/'+side+'.glb')
  const mesh=asset.scene.getObjectByProperty('type','SkinnedMesh')
  mesh.frustumCulled=false
  mesh.material=new T.MeshStandardMaterial({color:0xe9aa88,roughness:.72})
  return {group:asset.scene,bones:mesh.skeleton.bones}
}
export function makeHand(scene,load=loadHand) {
  const root=new T.Group()
  scene.add(root)
  root.visible=false
  const models={}
  return function update(hand,side,offset){
    root.visible=false
    if(!hand || !side)return
    if(!models[side]){
      const current=models[side]={}
      load(side).then(asset=>{
        Object.assign(current,asset)
        asset.group.visible=false
        root.add(asset.group)
      }).catch(error=>console.error('No se pudo cargar la mano',error))
    }
    const current=models[side]
    if(!current.bones?.every(b=>hand.joints[b.name]?.visible))return
    for(const entry of Object.values(models))if(entry.group)entry.group.visible=entry===current
    for(const bone of current.bones){
      const joint=hand.joints[bone.name]
      bone.position.copy(joint.position)
      bone.quaternion.copy(joint.quaternion)
    }
    root.position.copy(offset)
    root.visible=true
  }
}

const ndc = new T.Vector3(), local = new T.Vector3(), inverse = new T.Quaternion()
const sight=new T.Ray(), unit=new T.Sphere(new T.Vector3(),1)
const target=new T.Vector3(), entry=new T.Vector3()
export function behindGlobe(eye,anchor,earth){
  if(!earth)return false
  earth.worldToLocal(target.copy(anchor))
  earth.worldToLocal(sight.origin.copy(eye.position))
  sight.direction.subVectors(target,sight.origin).normalize()
  if(unit.containsPoint(sight.origin))entry.copy(sight.origin)
  else if(!sight.intersectSphere(unit,entry)||entry.distanceToSquared(sight.origin)>=target.distanceToSquared(sight.origin))return false
  const cut=earth.cut?.()||0
  // El sector abierto es convexo. La línea de visión tiene que mantenerse dentro del hueco.
  return Math.abs(entry.x)>=entry.z*cut || Math.abs(target.x)>=target.z*cut
}


export function inView(anchor,head,earth) {
  if(!anchor || !head.cameras.length)return false
  local.copy(anchor).sub(head.position).applyQuaternion(inverse.copy(head.quaternion).invert())
  return local.z<-.075 && head.cameras.some(eye=>{
    ndc.copy(anchor).sub(eye.position).applyQuaternion(inverse.copy(eye.quaternion).invert()).applyMatrix4(eye.projectionMatrix)
    return Math.abs(ndc.x)<.98 && Math.abs(ndc.y)<.98 && Math.abs(ndc.z)<=1 && !behindGlobe(eye,anchor,earth)
  })
}

const up=new T.Vector3(), right=new T.Vector3(), normal=new T.Vector3(), basis=new T.Matrix4()
const targetRotation=new T.Quaternion(), origin=new T.Vector3()
export function positionMenu(panel,anchor,head,dt,earth,joints){
  if(!inView(anchor,head,earth)){panel.visible=false;return}
  const index=joints?.['index-finger-phalanx-proximal']
  const pinky=joints?.['pinky-finger-phalanx-proximal']
  targetRotation.copy(head.quaternion)
  if(index?.visible&&pinky?.visible){
    up.lerpVectors(index.position,pinky.position,.5).sub(joints.wrist.position).normalize()
    right.subVectors(index.position,pinky.position).normalize()
    normal.crossVectors(right,up).normalize()
    if(normal.dot(local.subVectors(head.position,anchor))<0)normal.negate()
    right.crossVectors(up,normal).normalize()
    if(right.lengthSq()>.9)targetRotation.setFromRotationMatrix(basis.makeBasis(right,up,normal))
  }
  // Ancho físico constante de 24 cm. La perspectiva determina el tamaño aparente.
  origin.set(.055,.108,.023).applyQuaternion(targetRotation).add(anchor)
  const amount=panel.visible?1-Math.exp(-dt*48):1
  panel.position.lerp(origin,amount)
  panel.quaternion.slerp(targetRotation,amount)
  panel.scale.setScalar(.24)
  panel.visible=true
  panel.updateMatrixWorld()
}
