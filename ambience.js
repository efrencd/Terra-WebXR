import {Vector3, Quaternion} from 'three'

// Paisaje sonoro sintetizado. La posición se expresa en metros respecto a la cabeza.
export function createAmbience() {
  let context, output, source, filter, bass, shimmer
  let muted = false, previous = -1, active = false
  const position = new Vector3(), inverse = new Quaternion()

  function unlock() {
    if (!window.AudioContext) return
    if (!context) {
      context = new AudioContext()
      output = context.createGain()
      output.gain.value = 0
      source = new PannerNode(context, {
        panningModel:'HRTF', distanceModel:'inverse', refDistance:0.36, rolloffFactor:1.35
      })
      source.connect(output).connect(context.destination)

      // Ruido filtrado con una respiración lenta y dos resonancias graves.
      const noise = context.createBufferSource()
      noise.buffer = context.createBuffer(1, context.sampleRate * 6, context.sampleRate)
      const samples = noise.buffer.getChannelData(0)
      for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1
      noise.loop = true
      filter = new BiquadFilterNode(context, {type:'lowpass', frequency:240, Q:3})
      noise.connect(filter).connect(source)
      noise.start()
      function tone(hz, volume, destination) {
        const osc = new OscillatorNode(context, {frequency:hz})
        osc.connect(new GainNode(context,{gain:volume})).connect(destination)
        osc.start()
        return osc
      }
      bass = tone(65, .063, source)
      shimmer = tone(98, .032, source)
      tone(.09, 1.4, shimmer.frequency)
      tone(.135, 38, filter.frequency)
    }
    context.resume().catch(()=>{})
  }

  function update(earth, camera, immersive, open, index) {
    if (!context) return
    const now = context.currentTime
    const audible = open && !muted && (!document.hidden || immersive)
    if (active !== audible) {
      active = audible
      output.gain.setTargetAtTime(active ? .75 : 0, now, .13)
    }
    if (!active) return
    if (previous !== index) {
      previous = index
      const hz = [110,98,87.31,73.42,55,65.41][index]
      bass.frequency.setTargetAtTime(hz, now, .45)
      shimmer.frequency.setTargetAtTime(hz*1.505, now, .45)
      filter.frequency.setTargetAtTime([610,450,360,240,330,170][index], now, .4)
    }
    earth.getWorldPosition(position)
    position.sub(camera.position).applyQuaternion(inverse.copy(camera.quaternion).invert())
    if (!immersive) position.multiplyScalar(.4 / earth.scale.x)
    source.positionX.value = position.x
    source.positionY.value = position.y
    source.positionZ.value = position.z
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && context) {
      output.gain.setTargetAtTime(0, context.currentTime, .08)
      active = false
    }
  })
  return {unlock, update, get muted(){return muted}, toggle(){muted = !muted; if (!muted) unlock()}}
}

