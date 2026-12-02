import type Phaser from 'phaser'
import { art } from './manifest.ts'

type Effect = keyof typeof art.effect

export class FactoryEffects {
  private particles: Phaser.GameObjects.Particles.ParticleEmitter
  private flashes: { image: Phaser.GameObjects.Image; time: number; duration: number; scale: number }[] = []

  constructor(private scene: Phaser.Scene) {
    this.particles = scene.add.particles(0, 0, art.effect.spark, {
      emitting: false, speed: { min: 38, max: 135 }, lifespan: { min: 180, max: 340 },
      scale: { start: 0.18, end: 0 }, gravityY: 145, tint: [0x9affff, 0xf690c8, 0x9cd6ff],
      blendMode: 'ADD', maxParticles: 96,
    }).setDepth(8)
  }

  burst(kind: Effect, x: number, y: number, duration: number, scale: number, count = 0, flip = false) {
    const grounded = kind === 'land' || kind === 'jump' || kind === 'energy' || kind === 'complete'
    const flash = this.scene.add.image(x, y, art.effect[kind]).setOrigin(0.5, grounded ? 0.87 : 0.5)
      .setScale(scale).setAlpha(0.85).setFlipX(flip).setDepth(6)
    this.flashes.push({ image: flash, time: 0, duration, scale })
    if (count) this.particles.explode(count, x, grounded ? y - 11 : y)
  }

  pause(paused: boolean) {
    if (paused) this.particles.pause()
    else this.particles.resume()
  }

  update(delta: number) {
    this.flashes = this.flashes.filter(flash => {
      flash.time += delta
      const progress = flash.time / flash.duration
      if (progress >= 1) {
        flash.image.destroy()
        return false
      }
      flash.image.setScale(flash.scale * (0.82 + progress * 0.29)).setAlpha((1 - progress) * 0.86)
      return true
    })
  }
}
