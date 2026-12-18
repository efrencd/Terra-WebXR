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

