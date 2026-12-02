import type Phaser from 'phaser'
import type { Pose } from '../physics/controller.ts'
import { art } from '../art/manifest.ts'

export type MookPose = Pose | 'double'
const mook = art.character
const frames: Record<MookPose, readonly string[]> = {
  idle: [mook.idle], run: [mook.runA, mook.runB, mook.runC, mook.runB],
  jump: [mook.jump], double: [mook.double], fall: [mook.fall],
  slide: [mook.slide], wallJump: [mook.wallJump], land: [mook.land],
  death: [mook.death], victory: [mook.idle],
}

export function makeMook(scene: Phaser.Scene) {
  for (const [pose, textures] of Object.entries(frames)) {
    scene.anims.create({ key: pose, frames: textures.map(key => ({ key })), frameRate: 14, repeat: textures.length > 1 ? -1 : 0 })
  }
  return scene.add.sprite(0, 0, mook.idle).setOrigin(0.5, 109 / 116).setScale(0.56).setDepth(7)
}

export function poseMook(hero: Phaser.GameObjects.Sprite, pose: MookPose, clock: number, vx: number) {
  const idle = pose === 'idle' || pose === 'victory'
  const breath = idle ? Math.sin(clock / 230) * 0.014 : 0
  const squash = pose === 'land' ? 0.056 : 0
  hero.play(pose, true)
    .setScale(0.56 * (1 + squash * 0.6), 0.56 * (1 + breath - squash))
    .setRotation(pose === 'double' ? Math.sign(vx) * 0.08 : 0)
}
