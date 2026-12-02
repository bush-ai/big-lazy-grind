import type Phaser from 'phaser'
import { gameView } from '../../config/gameConfig.ts'
import { hazardState, motionOffset, type Course, type Hazard } from '../level/course.ts'
import type { Surface } from '../physics/terrain.ts'
import { art } from './manifest.ts'
import { typefaces } from '../../config/typography.ts'

type Tile = Phaser.GameObjects.TileSprite
type Image = Phaser.GameObjects.Image
type Group = Phaser.GameObjects.Container
const aqua = 0x72faed
const magenta = 0xff50ac

function splitPlatform(scene: Phaser.Scene, key: string) {
  const texture = scene.textures.get(key)
  const { width, height } = texture.getSourceImage()
  const cap = Math.round(width * 0.15)
  texture.add('left', 0, 0, 0, cap, height)
  texture.add('middle', 0, cap, 0, width - cap * 2, height)
  texture.add('right', 0, width - cap, 0, cap, height)
}

export class FactoryVisuals {
  private layers: { image: Tile; y: number; parallax: number }[] = []
  private platforms: { view: Group; surface: Surface }[]
  private hazards: { view: Group; hazard: Hazard }[]
  private pickups: Image[]
  private signs: Image[]
  private goal: Image
  private halo: Phaser.GameObjects.Graphics
  private width = gameView.width

  constructor(private scene: Phaser.Scene, private course: Course, surfaces: Surface[]) {
    this.backdrop()
    const skin = art.platform
    for (const key of [skin.floating, skin.moving, skin.vanish]) splitPlatform(scene, key)
    this.platforms = surfaces.map(surface => ({ surface, view: this.platform(surface) }))
    this.hazards = course.hazards.map(hazard => ({ hazard, view: this.hazard(hazard) }))
    this.pickups = course.pickups.map(item => scene.add.image(item.x, item.y, art.pickup[item.kind]).setDepth(5)
      .setScale(item.kind === 'clip' ? 0.71 : 0.76))
    this.signs = course.checkpoints.map(save => scene.add.image(save.x, save.y, art.checkpoint.off)
      .setDepth(1).setOrigin(0.5, 1))
    this.goal = scene.add.image(course.finish.x, course.finish.y, art.goal.off).setOrigin(0.5, 1).setDepth(1)
    this.halo = scene.add.graphics().setDepth(3)
    scene.add.text(course.finish.x, course.finish.y - 160, 'PUBLISH', {
      fontFamily: typefaces.display, fontSize: '15px', color: '#bafff7', shadow: { offsetX: 2, offsetY: 2, color: '#f55499', blur: 0, fill: true },
      backgroundColor: '#111b30', padding: { x: 9, y: 4 },
    }).setOrigin(0.5, 0.5).setDepth(1)
    for (const save of course.checkpoints) {
      scene.add.text(save.x, save.y - 79, save.name ?? (save.lesson ? 'TRAINING STATION' : 'AUTOSAVE'), {
        fontFamily: typefaces.display, fontSize: '9px', color: '#c3d5e9', backgroundColor: '#111b30', padding: { x: 5, y: 2 },
      }).setOrigin(0.5, 0.5).setDepth(1)
    }
  }

  private backdrop() {
    const { scene, course } = this
    const { width, height } = gameView
    scene.add.rectangle(0, 0, width, height, 0x0a1020).setOrigin(0).setScrollFactor(0).setDepth(-10)
    const specs = [
      { key: art.background.sky, y: -10, h: 365, alpha: 0.74, p: 0.16, tint: 0xbabed7 },
      { key: art.background.city, y: 105, h: 321, alpha: 0.76, p: 0.38, tint: 0x95aec4 },
      { key: art.background.factory, y: 286, h: 283, alpha: 0.52, p: 0.65, tint: 0x92a2bb },
    ]
    specs.forEach((spec, index) => {
      const layer = course.background[index]
      const image = scene.add.tileSprite(0, spec.y, width, spec.h, spec.key).setOrigin(0).setScrollFactor(0)
        .setDepth(-9 + index).setAlpha(spec.alpha).setTint(spec.tint)
      this.layers.push({ image, y: spec.y, parallax: layer?.parallax ?? spec.p })
    })
    for (const item of course.decorations) {
      scene.add.image(item.x, item.y, art.environment[item.kind]).setOrigin(0.5, 1).setDepth(-2)
        .setScale(item.scale ?? 1).setAlpha(item.alpha ?? 0.45).setScrollFactor(item.parallax ?? 1)
    }
    const props = art.environment
    const series = [props.racks, props.monitors, props.reactor, props.crates, props.camera]
    for (const [index, section] of course.sections.entries()) {
      const save = course.checkpoints.find(point => point.x >= section.x && point.x < section.x + section.width)
      const base = save?.y ?? 456
      const prop = series[index % series.length]
      scene.add.image(section.x + section.width * 0.62, base - 15, prop).setOrigin(0.5, 1)
        .setDepth(-3).setScrollFactor(0.9, 0.83).setAlpha(0.42).setTint(0x6d82a1)
      scene.add.image(section.x + section.width * 0.33, base - 321, props.cables).setOrigin(0.5, 0)
        .setDepth(-3).setScrollFactor(0.91, 0.84).setAlpha(0.34).setTint(0x7083a4)
      if (section.sign) {
        scene.add.text(section.x + 34, 86, section.sign, {
          fontFamily: typefaces.display, fontSize: '13px', color: '#9eaec9', backgroundColor: '#111b30', padding: { x: 10, y: 7 },
        }).setDepth(1)
      }
    }
  }

  private platform(surface: Surface) {
    const { scene } = this
    const { w, h } = surface
    const kind = surface.visualVariant ?? surface.kind
    const skin = art.platform
    const view = scene.add.container(surface.x, surface.y).setDepth(4)
    const edge = scene.add.graphics()
    if (kind === 'solid' && h >= 65) {
      view.add(scene.add.tileSprite(0, 0, w, h, skin.panels).setOrigin(0))
      view.add(scene.add.tileSprite(0, 0, w, Math.min(h, 22), skin.deck).setOrigin(0))
    } else if (kind === 'wall') {
      const wall = scene.textures.get(skin.wallPanel).getSourceImage()
      view.add(scene.add.tileSprite(0, 0, w, h, skin.wallPanel).setOrigin(0).setTileScale(w / wall.width, 1))
      view.add(scene.add.image(0, 0, skin.wall).setOrigin(0).setDisplaySize(w, Math.min(44, h)))
      edge.fillStyle(aqua, 0.66).fillRect(0, 1, 2, h - 1).fillRect(w - 2, 1, 2, h - 1)
    } else if (kind === 'oneway') {
      const ledge = scene.textures.get(skin.oneWay).getSourceImage()
      view.add(scene.add.tileSprite(0, 0, w, h, skin.oneWay).setOrigin(0).setTileScale(1, h / ledge.height))
    } else {
      const key = kind === 'moving' ? skin.moving : kind === 'vanish' ? skin.vanish : skin.floating
      const { width, height } = scene.textures.get(key).getSourceImage()
      const scale = h / height
      const cap = Math.min(w / 3, Math.round(width * 0.15) * scale)
      view.add([
        scene.add.image(0, 0, key, 'left').setOrigin(0).setDisplaySize(cap, h),
        scene.add.tileSprite(cap, 0, w - 2 * cap, h, key, 'middle').setOrigin(0).setTileScale(scale, scale),
        scene.add.image(w - cap, 0, key, 'right').setOrigin(0).setDisplaySize(cap, h),
      ])
    }
    const top = kind === 'vanish' ? 0xe390ff : kind === 'moving' ? 0xffd28a : aqua
    if (kind === 'oneway') {
      edge.fillStyle(0x89d6fe)
      for (let x = 0; x < w; x += 15) edge.fillRect(x, 0, Math.min(8, w - x), 1.6)
    } else edge.fillStyle(top, 0.9).fillRect(0, 0, w, 1.7)
    view.add(edge)
    return view
  }

  private hazard(hazard: Hazard) {
    const { scene } = this
    const { w, h } = hazard
    const view = scene.add.container(hazard.x, hazard.y).setDepth(5)
    if (hazard.kind === 'spike') {
      const texture = scene.textures.get(art.hazard.spikes).getSourceImage()
      const sections = Math.max(1, Math.round(w / 100))
      const bed = scene.add.rectangle(0, 0, w, h, magenta, 0.18).setOrigin(0)
      const spikes = scene.add.tileSprite(0, 0, w, h, art.hazard.spikes).setOrigin(0)
        .setTileScale(w / (texture.width * sections), h / texture.height)
      view.add([bed, spikes])
    } else {
      const beam = scene.add.image(0, 0, art.hazard.beam).setOrigin(0).setDisplaySize(w, h)
      const emitter = scene.add.image(0, h / 2, hazard.motion ? art.hazard.movingEmitter : art.hazard.emitter)
        .setOrigin(0.72, 0.5).setScale(hazard.motion ? 0.68 : 0.77)
      const end = scene.add.rectangle(w - 3, 0, 3, h, 0xffb7e0).setOrigin(0)
      const fringe = scene.add.rectangle(0, -2, w, h + 4, magenta, 0.14).setOrigin(0)
      if (hazard.motion) {
        const rail = scene.add.graphics().setDepth(0)
        const { dx, dy } = hazard.motion
        rail.lineStyle(4, 0x394862, 0.82).lineBetween(hazard.x, hazard.y + h / 2, hazard.x + dx, hazard.y + dy + h / 2)
        rail.lineStyle(1, 0xb578a8, 0.72).lineBetween(hazard.x, hazard.y + h / 2, hazard.x + dx, hazard.y + dy + h / 2)
      }
      view.add([emitter, fringe, beam, end])
    }
    return view
  }

  render(scrollX: number, scrollY: number, clock: number, motionTime: number, active: number, collected: Set<string>, complete: boolean) {
    const visible = (x: number, width = 90) => x + width >= scrollX - 100 && x <= scrollX + this.width + 100
    for (const layer of this.layers) {
      layer.image.tilePositionX = scrollX * layer.parallax
      layer.image.y = layer.y - scrollY * layer.parallax * 0.32
    }
    for (const { surface, view } of this.platforms) {
      view.setVisible(visible(surface.x, surface.w)).setPosition(surface.x, surface.y)
      const warning = surface.warningDuration ?? surface.disappearDelay ?? 330
      const warn = surface.triggered !== undefined && motionTime - surface.triggered >= (surface.disappearDelay ?? 330) - warning
      view.setAlpha(surface.disabled ? 0.13 : warn ? 0.68 + Math.sin(clock / 19) * 0.28 : 1)
    }
    for (const { hazard, view } of this.hazards) {
      const offset = motionOffset(hazard.motion, motionTime)
      const state = hazardState(hazard, motionTime)
      view.setPosition(hazard.x + offset.x, hazard.y + offset.y).setVisible(visible(hazard.x + offset.x, hazard.w))
      view.setAlpha(state === 'active' ? 1 : state === 'warning' ? 0.35 + Math.sin(clock / 90) * 0.2 : 0.13)
    }
    this.halo.clear()
    for (const [index, item] of this.course.pickups.entries()) {
      const sprite = this.pickups[index]
      const shown = !collected.has(item.id) && visible(item.x)
      sprite.setVisible(shown)
      if (!shown) continue
      const pulse = Math.sin(clock * Math.PI * 2 / (item.bobPeriod ?? (210 * Math.PI * 2)) + item.x)
      sprite.y = item.y + pulse * (item.bobAmplitude ?? 3)
      this.halo.fillStyle(item.kind === 'clip' ? magenta : aqua, 0.055 + (pulse + 1) * 0.024).fillCircle(item.x, sprite.y, 19)
    }
    for (const [index, save] of this.course.checkpoints.entries()) {
      const terminal = this.signs[index]
      const key = index <= active ? art.checkpoint.on : art.checkpoint.off
      terminal.setVisible(visible(save.x))
      if (terminal.texture.key !== key) terminal.setTexture(key)
      if (index === active && terminal.visible) {
        const pulse = Math.sin(clock / 240)
        this.halo.lineStyle(1.5, aqua, 0.34 + pulse * 0.13).strokeEllipse(save.x, save.y - 23, 62 + pulse * 4, 10)
        if (save.lesson && !complete) {
          const x = save.x + 39 + pulse * 5
          this.halo.fillStyle(aqua, 0.72).fillTriangle(x, save.y - 26, x, save.y - 13, x + 10, save.y - 19)
        }
      }
    }
    const { x, y } = this.course.finish
    const goalKey = complete ? art.goal.on : art.goal.off
    this.goal.setVisible(visible(x, 160))
    if (this.goal.texture.key !== goalKey) this.goal.setTexture(goalKey)
    if (this.goal.visible) {
      const alpha = complete ? 0.46 : 0.20 + Math.sin(clock / 250) * 0.09
      this.halo.lineStyle(2, aqua, alpha).strokeRoundedRect(x - 48, y - 127, 96, 63, 6)
    }
  }
}
