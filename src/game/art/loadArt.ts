import type Phaser from 'phaser'
import { art, artUrl } from './manifest.ts'

export function loadArt(scene: Phaser.Scene) {
  for (const group of Object.values(art)) {
    for (const key of typeof group === 'string' ? [group] : Object.values(group)) {
      scene.load.image(key, artUrl(key))
    }
  }
}
