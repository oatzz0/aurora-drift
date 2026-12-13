// All audio, including the stereo reverb and the score, is synthesized locally.
const clamp = x => Math.max(0, Math.min(1, x || 0))
const pitch = note => 440 * 2 ** ((note - 69) / 12)
const rand = (a, b) => a + (b - a) * Math.random()

// Eight slow beats per harmony. The two upper voices move independently of
// the bass. The glass melody can float over any of these chords in D major.
const chords = [
  [38, 57, 64, 66], [40, 57, 59, 64], [35, 54, 57, 62], [43, 50, 59, 66],
  [42, 50, 57, 64], [33, 52, 59, 62], [40, 55, 59, 66], [43, 50, 57, 62],
  [35, 54, 62, 69], [33, 52, 59, 64], [42, 50, 57, 66], [43, 50, 59, 64],
  [40, 55, 59, 62], [33, 54, 59, 62], [43, 50, 59, 66], [33, 54, 62, 64]
]
const phrases = [
  [[1, 69], [2.5, 71], [3, 76], [5, 74]],
  [[2, 69], [4.5, 66]],
  [[.5, 62], [1, 66], [2.5, 69], [5, 71]],
  [[3, 69], [3.5, 64], [6, 62]],
  [[1.5, 76], [2, 78], [4, 74]],
  [[.5, 71], [2.5, 69], [4, 64], [6, 66]],
  [[1, 66], [1.5, 62], [3, 59], [5.5, 64]],
  [[2, 62], [4, 69]]
]
const cooldowns = { enter: 1, complete: 3, scan: .42, found: .4, boost: .45, hit: .32, land: .3 }

export function createSound() {
  let ctx, vehicleBus, master, room, music, repeat, noise, padWave
  let motor, motorLevel, drift, air, whistle, tread, slip, turbine
  let output, scoreBus, musicLevel=.36, effectsLevel=.8, totalLevel=.85
  let muted = false, suspendTimer, clock
  let bar = 0, nextBar = 0, lastInput = -1, lastMix = -1
  let motion = {}, load = 0
  const played = new Map()

  function gain(output, level) {
    const node = ctx.createGain()
    node.gain.value = level
    node.connect(output)
    return node
  }

  function pan(output, position) {
    if (!ctx.createStereoPanner || !position) return output
    const node = ctx.createStereoPanner()
    node.pan.value = position
    node.connect(output)
    return node
  }

  function filter(output, type, hz, q) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    node.connect(output)
    return node
  }

  function field(output, hz, q, position) {
    const level = gain(pan(output, position), 0)
    const band = filter(level, 'bandpass', hz, q)
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(band)
    source.start(0, rand(0, noise.duration))
    return (at, volume, frequency, tau = .12) => {
      level.gain.setTargetAtTime(volume, at, tau)
      band.frequency.setTargetAtTime(frequency, at, tau * 1.2)
    }
  }

  function makeSpace() {
    // A short predelay preserves the first sound of each key. The distant
    // part of the reflection loses high frequencies as it decays.
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 3), ctx.sampleRate)
    for (let side = 0; side < 2; side++) {
      const data = ir.getChannelData(side)
      let low = 0
      for (let i = Math.floor(.033 * ctx.sampleRate); i < data.length; i++) {
        const t = i / data.length
        low += (rand(-1, 1) - low) * (.55 - t * .5)
        data[i] = low * (1 - t) ** 4
      }
    }
    const reverb = ctx.createConvolver()
    reverb.buffer = ir
    room = gain(reverb, .56)
    reverb.connect(scoreBus)

    // Place echo and reverb before the music fader so muting also silences tails.
    repeat = ctx.createDelay()
    repeat.delayTime.value = .708
    const echo = filter(gain(scoreBus, .26), 'lowpass', 2700, .6)
    repeat.connect(echo)
    echo.connect(gain(repeat, .36))
    echo.connect(room)
  }

  function build() {
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.knee.value = 12
    limiter.ratio.value = 8
    limiter.attack.value = .004
    limiter.release.value = .22
    limiter.connect(ctx.destination)
    output = gain(limiter, 0)
    master = gain(output, effectsLevel)
    scoreBus = gain(output, musicLevel)
    makeSpace()
    music = gain(scoreBus, 1)
    music.connect(room)
    music.connect(repeat)

    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 5.7), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = rand(-1, 1)
    vehicleBus = gain(master, 1)
    drift = field(master, 180, .64, -.44)
    air = field(vehicleBus, 950, .86, .51)
    whistle = field(vehicleBus, 520, 9, .15)
    tread = field(vehicleBus, 320, .78, .08)
    slip = field(vehicleBus, 2000, .72, -.14)
    turbine = field(vehicleBus, 300, 2, 0)

    const wave = values => ctx.createPeriodicWave(new Float32Array(values.length), new Float32Array(values))
    padWave = wave([0, 1, .31, .13, .036, .016])
    motorLevel = gain(vehicleBus, 0)
    motor = ctx.createOscillator()
    motor.setPeriodicWave(wave([0, 1, .55, .24, .12, .05, .028]))
    motor.connect(motorLevel)
    motor.start()
  }

  // A single envelope for bell partials, transients and pitch sweeps.
  function envelope(out, at, volume, attack, duration) {
    const amp = gain(out, 0)
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(volume, at + attack)
    amp.gain.exponentialRampToValueAtTime(.00001, at + duration)
    return amp
  }

  function tone(out, at, hz, end, volume, duration, attack = .012) {
    const oscillator = ctx.createOscillator()
    oscillator.frequency.setValueAtTime(hz, at)
    if (hz !== end) oscillator.frequency.exponentialRampToValueAtTime(end, at + duration * .5)
    oscillator.connect(envelope(out, at, volume, attack, duration))
    oscillator.start(at)
    oscillator.stop(at + duration)
  }

  function burst(at, hz, end, volume, duration, attack = .004) {
    const band = filter(envelope(master, at, volume, attack, duration), 'bandpass', hz, .86)
    band.frequency.setValueAtTime(hz, at)
    band.frequency.exponentialRampToValueAtTime(end, at + duration * .65)
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.connect(band)
    source.start(at, rand(0, noise.duration - duration), duration)
  }

  function bell(at, note, volume, length, position = 0, out = music) {
    const voice = gain(pan(out, position), volume)
    const hz = pitch(note)
    tone(voice, at, hz, hz, 1, length, .021)
    tone(voice, at, hz * 2.005, hz * 2, .21, length * .56)
    tone(voice, at, hz * 4.04, hz * 4.02, .075, length * .22, .004)
  }

  function pad(at, note, level, position, duration) {
    const voice = gain(pan(music, position), 0)
    voice.gain.setValueAtTime(0, at)
    voice.gain.linearRampToValueAtTime(level, at + rand(1.7, 3.4))
    voice.gain.linearRampToValueAtTime(level * .62, at + duration - .8)
    voice.gain.linearRampToValueAtTime(0, at + duration + 2.8)
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(padWave)
    osc.frequency.value = pitch(note)
    osc.detune.setValueAtTime(rand(-3, 3), at)
    osc.detune.linearRampToValueAtTime(rand(-4, 4), at + duration)
    osc.connect(voice)
    osc.start(at)
    osc.stop(at + duration + 2.81)
  }

  function score() {
    if (document.hidden || muted) return
    const now = ctx.currentTime
    if (now - lastInput > .55 && lastMix >= 0) {
      // The game can be paused without stopping the sky or the soundtrack.
      mix(now, {})
      lastMix = -1
    }
    if (now + .6 < nextBar) return
    const beat = 60 / 64
    const at = Math.max(now + .04, nextBar)
    const chord = chords[bar % chords.length]
    const flying = clamp(motion.flight)
    chord.forEach((note, i) => {
      pad(at + .14 * i, note, [.058, .034, .026, .017][i], [0, -.5, .5, -.24][i], beat * 8)
    })
    if (flying > .3) {
      pad(at + 1, chord[1] + 12, .022 * flying, .6, beat * 8)
      if (bar % 4 === 3 && !motion.scan) {
        for (let i = 1; i <= 3; i++) {
          bell(at + (1 + i * .5) * beat, chord[i] + 12, .03 * flying, 7, (i - 2) * .68)
        }
      }
    }
    // Pairs of motifs separated by rests leave space for wind and gameplay.
    if (bar % 4 !== 3 && (bar % 2 === 0 || Math.random() < (motion.cruise ? .8 : .46))) {
      const phrase = phrases[(bar + 3 * Math.floor(bar / 8)) % phrases.length]
      for (const [offset, note] of phrase) {
        bell(at + offset * beat + rand(-.035, .035), note, rand(.026, .048), rand(6, 9), rand(-.48, .48))
      }
    }
    nextBar = at + 8 * beat
    bar++
  }

  function mix(t, state) {
    vehicleBus.gain.setTargetAtTime(state.mode===5||state.storm?.lock ? .08 : 1, t, .09)
    const burn=clamp(state.burn)
    const speed = clamp(Math.abs(state.speed) / 54)
    const drive = clamp(Math.abs(state.throttle))
    const steer = clamp(Math.abs(state.steer))
    const flight = clamp(state.flight)
    const ground = (1 - flight) * Math.sqrt(speed)
    const skid = clamp((state.brake ? .92 : 0) + steer * speed * 1.52)
    const gust = .5 + .31 * Math.sin(.41 * t) + .19 * Math.sin(.73 * t + .8)
    const breeze = .5 + .5 * Math.sin(.62 * t + 1.2 * Math.sin(.4 * t))
    const wind = (state.storm?.enabled?1.25:0) + speed + .44 * flight + .25 * clamp(state.height / 90)
    drift(t, .12 + gust * .09 + wind * .083, 142 + gust * 76 + wind * 94, .35)
    air(t, .023 + breeze * .024 + wind * .033, 750 + breeze * 520 + wind * 480, .27)
    whistle(t, .067 * gust ** 3, 426 + 68 * gust + 22 * wind, .55)
    tread(t, ground * (.18 + .04 * Math.sin(t * 13)), 220 + speed * 270, .077)
    slip(t, burn*.18+ground * (.034 + .118 * skid), 1580 + 890 * skid, .092)
    const jets=clamp(state.liftJet)+clamp(state.reverseJet)+(state.burst?.8:0)+.3*(state.charge||0)
    turbine(t, flight * (.17 + .09 * drive)+.18*jets, 215 + 135 * speed + drive * 60+155*jets)
    // The motor is most distinct as the accelerator is pressed and then
    // settles under the music, even when the driver holds full throttle.
    const attack = Math.max(0, drive - load)
    load += (drive - load) * (1 - Math.exp(-Math.min(1, t - lastMix) / (attack ? .82 : .15)))
    const power = (.009 + .039*burn + .02 * speed + .017 * drive + .007 * flight + .038 * attack) * (state.cruise ? .78 : 1)
    motorLevel.gain.setTargetAtTime(power, t, .13)
    motor.frequency.setTargetAtTime(39 + burn*(108+6*Math.sin(t*17)) + speed * 76 + drive * 8 + flight * (19 + 1.2 * Math.sin(t * 4)), t, .115)
    music.gain.setTargetAtTime(1 + flight * .18 + (state.cruise ? .14 : 0) - .34 * clamp(state.scan), t, .7)
  }

  function update(dt, state = {}) {
    if (!ctx || muted || document.hidden) return
    const t = ctx.currentTime
    if (t - lastMix < .032) return
    motion = state
    mix(t, state)
    lastInput = lastMix = t
  }

  function play(event) {
    if (!ctx || muted || document.hidden) return
    const t = ctx.currentTime + .006
    if (t - (played.get(event) ?? -Infinity) < (cooldowns[event] ?? .09)) return
    played.set(event, t)
    switch (event) {
      case 'enter':
        burst(t, 180, 1340, .22, 3.6, .95)
        tone(master, t, 53, 73.42, .11, 3.4, .19)
        bell(t + .08, 62, .083, 6.4, -.18, master)
        bell(t + .32, 69, .052, 6.8, .18, master)
        break
      case 'mode':
        tone(master, t, 440, 587, .055, .16)
        tone(master, t + .05, 880, 880, .043, .38)
        break
      case 'scan':
        burst(t, 340, 2900, .145, 1.44, .21)
        tone(master, t, 294, 1175, .052, .78, .075)
        bell(t + .24, 86, .063, 2.45, 0, master)
        break
      case 'found':
        ;[69, 74, 78, 83].forEach((n, i) => bell(t + i * .15, n, .079 - i * .009, 4, i * .18 - .27, master))
        break
      case 'complete':
        burst(t, 280, 1600, .19, 4.2, .58)
        ;[50, 57, 62, 66, 69, 76, 78, 81, 86].forEach((n, i) => {
          bell(t + i * .19, n, .086 - i * .005, 9.6, Math.sin(i * 2) * .6, master)
        })
        break
      case 'servo':
        burst(t, 610, 1800, .033, .42, .032)
        tone(master,t,170,395,.018,.49,.06)
        break
      case 'latch':
        burst(t, 2600, 550, .064, .09)
        tone(master,t+.015,210,95,.052,.12)
        break
      case 'alert':
        tone(master,t,790,810,.066,.16)
        tone(master,t+.18,790,995,.053,.19)
        break
      case 'hailTap':
        burst(t,3300,880,.053,.066,.003)
        tone(master,t,720,349,.018,.083,.004)
        break
      case 'powerLoss':
        burst(t,1860,174,.36,.48,.006)
        tone(master,t,560,43,.13,1.05)
        break
      case 'charging':
        tone(master,t,237,349,.042,.24)
        break
      case 'armed':
        tone(master,t,660,880,.047,.12)
        tone(master,t+.1,990,1100,.039,.21)
        break
      case 'super':
        burst(t,134,2200,.42,2.7,.067)
        tone(master,t,42,205,.127,1.9,.03)
        break
      case 'boost':
        burst(t, 240, 1780, .46, 1.95, .1)
        tone(master, t, 54, 181, .115, 1.33, .064)
        break
      case 'hit':
      case 'land': {
        const hard = event === 'hit'
        tone(master, t, hard ? 141 : 93, 34, hard ? .28 : .19, .56, .005)
        burst(t, hard ? 970 : 390, 126, .6, .58)
        burst(t + .07, 2560, 654, hard ? .18 : .09, .82)
        break
      }
      case 'photo':
        burst(t, 3500, 1200, .32, .093)
        burst(t + .084, 1550, 450, .36, .14)
        tone(master, t + .084, 450, 146, .064, .095, .002)
        break
      case 'map':
        burst(t, 630, 2020, .16, .42, .037)
        tone(master, t, 294, 440, .071, .32)
        break
    }
  }

  function visibility() {
    if (!ctx) return
    clearTimeout(suspendTimer)
    clearInterval(clock)
    if (muted || document.hidden) {
      output.gain.setTargetAtTime(0, ctx.currentTime, .014)
      suspendTimer = setTimeout(() => ctx.suspend().catch(() => {}), 100)
    } else {
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      output.gain.setTargetAtTime(totalLevel, ctx.currentTime, .065)
      score()
      clock = setInterval(score, 280)
    }
  }

  function start() {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext
      if (!Context) return
      try {
        ctx = new Context()
        build()
        document.addEventListener('visibilitychange', visibility)
      } catch {
        ctx?.close().catch(() => {})
        ctx = null
        return
      }
    }
    visibility()
  }

  function setMuted(value) {
    muted = Boolean(value)
    visibility()
  }

  function volume(total,score,fx){
    totalLevel=clamp(total)
    musicLevel=clamp(score)
    effectsLevel=clamp(fx)
    if(!ctx)return
    const t=ctx.currentTime
    output.gain.setTargetAtTime(muted||document.hidden?0:totalLevel,t,.024)
    scoreBus.gain.setTargetAtTime(musicLevel,t,.024)
    master.gain.setTargetAtTime(effectsLevel,t,.024)
  }
  return { start, setMuted, volume, update, play }
}
