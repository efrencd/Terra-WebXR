import {Vector3, Quaternion} from 'three'

export function proximity(gap) {
  const x = Math.max(0, Math.min(1, 1-gap/.25))
  return x*x*(3-2*x)
}

// Paisaje sonoro sintetizado. La posición se expresa en metros respecto a la cabeza.
export function createAmbience() {
  let context, output, source, filter, bass, shimmer
  let muted = false, previous = -1, gain = 0
  const position = new Vector3(), inverse = new Quaternion()

  const tracks = new Map()
  let narration, current = -1, generation = 0
  function stop(){
    generation++
    current = -1
    if(narration){narration.onended=null; narration.stop(); narration=null}
  }
  async function guide(index){
    const wasPlaying=current===index
    stop()
    if(wasPlaying)return
    unlock()
    if(!context)return
    current=index
    const id=generation
    try {
      if(!tracks.has(index)) tracks.set(index, fetch('/guia/'+index+'.mp3')
        .then(r=>r.arrayBuffer()).then(b=>context.decodeAudioData(b)))
      const buffer=await tracks.get(index)
      if(id!==generation)return
      narration=context.createBufferSource()
      narration.buffer=buffer
      narration.connect(context.destination)
      narration.onended=()=>{if(id===generation){current=-1;narration=null}}
      narration.start()
    } catch(e) {
      tracks.delete(index)
      if(id===generation)stop()
      console.error('Error de audioguía',e)
    }
  }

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
    earth.getWorldPosition(position)
    position.sub(camera.position).applyQuaternion(inverse.copy(camera.quaternion).invert())
    const radius=earth.scale.x
    const gap=immersive ? position.length()-radius : (2.6-radius)*.28
    const enabled=open && index>0 && !muted && current<0 && (!document.hidden || immersive)
    const target=enabled ? .33*proximity(gap) : 0
    if (Math.abs(target-gain)>.001 || (target===0 && gain!==0)) {
      gain=target
      output.gain.setTargetAtTime(gain, now, gain ? .065 : .025)
    }
    if (!gain) return
    if (previous !== index) {
      previous = index
      const hz = [0,98,87.31,73.42,55,65.41][index]
      bass.frequency.setTargetAtTime(hz, now, .45)
      shimmer.frequency.setTargetAtTime(hz*1.505, now, .45)
      filter.frequency.setTargetAtTime([0,450,360,240,330,170][index], now, .4)
    }
    // Aplicar la atenuación desde el borde incluso al ampliar el globo.
    position.setLength(.36+Math.max(0,gap))
    source.positionX.value = position.x
    source.positionY.value = position.y
    source.positionZ.value = position.z
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && context) {
      output.gain.setTargetAtTime(0, context.currentTime, .08)
      gain = 0
    }
  })
  return {unlock, update, guide, stop, get current(){return current}, get muted(){return muted}, toggle(){muted = !muted; if (!muted) unlock()}}
}

