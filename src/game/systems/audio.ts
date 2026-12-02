export class GameAudio {
  private context?: AudioContext
  muted = false

  unlock() {
    try {
      this.context ||= new AudioContext()
      void this.context.resume().catch(() => {})
    } catch { /* Audio can be unavailable in embedded browsers. */ }
  }

  play(kind: 'clip' | 'milk' | 'death' | 'save' | 'win') {
    if (!this.context || this.muted || this.context.state !== 'running') return
    const ctx = this.context
    const notes = { clip: [660, 988], milk: [523, 784, 1047], death: [175, 90], save: [392, 587, 784], win: [392, 523, 659, 784, 1047] }[kind]
    notes.forEach((frequency, index) => {
      const time = ctx.currentTime + index * 0.065
      const oscillator = ctx.createOscillator(), gain = ctx.createGain()
      oscillator.type = kind === 'death' ? 'triangle' : 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.001, time)
      gain.gain.exponentialRampToValueAtTime(0.12, time + 0.014)
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16)
      oscillator.connect(gain).connect(ctx.destination)
      oscillator.start(time)
      oscillator.stop(time + 0.17)
    })
  }
}
