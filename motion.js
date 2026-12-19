import {Vector3, Quaternion} from 'three'

const axis = new Vector3()
const delta = new Quaternion()

// El eje del arrastre está en el plano de la vista, independientemente de la cara visible.
export function rotateView(object, dx, dy, view) {
  const angle = Math.hypot(dx, dy)
  if (!angle) return
  axis.set(dy, dx, 0).normalize()
  if (view) axis.applyQuaternion(view)
  object.quaternion.premultiply(delta.setFromAxisAngle(axis, angle)).normalize()
}

export function createInertia(earth){
  const velocity=new Vector3(), sample=new Vector3(), frame=new Quaternion()
  return {
    stop(){velocity.set(0,0,0)},
    track(before,dt){
      if(dt<=0)return
      frame.copy(before).invert().premultiply(earth.quaternion)
      if(frame.w<0)frame.set(-frame.x,-frame.y,-frame.z,-frame.w)
      sample.set(frame.x,frame.y,frame.z)
      const angle=2*Math.atan2(sample.length(),frame.w)
      velocity.lerp(sample.setLength(Math.min(3,angle/dt)),1-Math.exp(-dt*22))
    },
    coast(dt){
      const speed=velocity.length()
      if(speed<.035)return
      frame.setFromAxisAngle(sample.copy(velocity).normalize(),speed*dt)
      earth.quaternion.premultiply(frame).normalize()
      velocity.multiplyScalar(Math.exp(-dt*1.65))
    }
  }
}
