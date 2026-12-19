import * as T from 'three'

const digits = ['thumb','index-finger','middle-finger','ring-finger','pinky-finger']
const chains = digits.map(name=>['wrist', ...['metacarpal','phalanx-proximal',
  ...(name==='thumb'?[]:['phalanx-intermediate']),'phalanx-distal','tip'].map(part=>name+'-'+part)])
const geometry = new T.SphereGeometry(1,12,8)
const material = new T.MeshMatcapMaterial({color:0x91f7ef})
const z = new T.Vector3(0,0,1)
const shape = new T.Object3D(), direction = new T.Vector3()

// Una sola llamada de dibujo por mano. Las posiciones de WebXR ya están en el espacio local de la sesión.
export function makeHand(scene) {
  const mesh = new T.InstancedMesh(geometry,material,52)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  function part(a,b,radius,palm=false){
    direction.subVectors(b,a)
    const length = direction.length()
    shape.position.lerpVectors(a,b,.5)
    shape.scale.set(radius,radius,length*.5+(palm?.012:radius*.68))
    if(length>.0001) shape.quaternion.setFromUnitVectors(z,direction.normalize())
    shape.updateMatrix()
    mesh.setMatrixAt(mesh.count++,shape.matrix)
  }
  function update(hand) {
    mesh.visible = !!hand?.visible && !!hand.joints.wrist?.visible
    if(!mesh.visible)return
    mesh.count=0
    const joints=hand.joints
    for(const chain of chains){
      for(let i=1;i<chain.length;i++){
        const a=joints[chain[i-1]], b=joints[chain[i]]
        if(!a?.visible||!b?.visible)continue
        const radius=T.MathUtils.clamp(b.jointRadius||.009,.006,.012)
        part(a.position,b.position,i<=2?.014:radius,i<=2)
        part(b.position,b.position,radius*1.08)
      }
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  return update
}

const ndc = new T.Vector3(), local = new T.Vector3(), inverse = new T.Quaternion()
const sight=new T.Ray(), unit=new T.Sphere(new T.Vector3(),1)
const target=new T.Vector3(), entry=new T.Vector3()
function behindGlobe(eye,anchor,earth){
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

export function positionMenu(panel,anchor,head,dt,earth) {
  if(!anchor) {panel.visible=false;return}
  inverse.copy(head.quaternion).invert()
  local.copy(anchor).sub(head.position).applyQuaternion(inverse)
  // Una mano puede seguir siendo rastreada fuera del campo de visión.
  const visible = local.z < -.08 && head.cameras.some(eye=>{
    ndc.copy(anchor).sub(eye.position).applyQuaternion(inverse.copy(eye.quaternion).invert()).applyMatrix4(eye.projectionMatrix)
    return Math.abs(ndc.x)<=1 && Math.abs(ndc.y)<=1 && Math.abs(ndc.z)<=1 && !behindGlobe(eye,anchor,earth)
  })
  if(!visible){panel.visible=false;return}
  const distance=Math.max(.31,-local.z)
  const width=T.MathUtils.clamp(distance*.62,.205,.36)
  const eye=head.cameras[0].projectionMatrix.elements
  const xLimit=Math.max(0,distance*.85/eye[0]-width*.5)
  const yLimit=Math.max(0,distance*.85/eye[5]-width*.21)
  local.x=T.MathUtils.clamp(local.x+width*.28,-xLimit,xLimit)
  const offset=width*.21+.095
  // Histéresis para evitar saltos al mantener la mano cerca del borde superior.
  if(!panel.visible || local.y < yLimit-.105) panel.userData.below=false
  if(local.y > yLimit-.045) panel.userData.below=true
  local.y=T.MathUtils.clamp(local.y+(panel.userData.below?-offset:offset),-yLimit,yLimit)
  local.z=-distance
  local.applyQuaternion(head.quaternion).add(head.position)
  panel.position.lerp(local,panel.visible?1-Math.exp(-dt*28):1)
  panel.quaternion.copy(head.quaternion)
  panel.scale.setScalar(width)
  panel.visible=true
  panel.updateMatrixWorld()
}

