import Phaser from 'phaser'
import { cameraConfig as camera, gameView } from '../../config/gameConfig.ts'
import { movement } from '../../config/physicsConfig.ts'
import { hazardState, motionOffset, type Course, type TutorialLesson, type Point } from '../level/course.ts'
import { nextCheckpoint, reachedPublishing, respawnPoint } from '../level/progress.ts'
import { Pursuit } from '../level/pursuit.ts'
import { dt, near, Terrain } from '../physics/terrain.ts'
import { makeMook, poseMook } from '../entities/mook.ts'
import { loadArt } from '../art/loadArt.ts'
import { FactoryEffects } from '../art/effects.ts'
import { FactoryVisuals } from '../art/factoryVisuals.ts'
import { art } from '../art/manifest.ts'
import { typefaces } from '../../config/typography.ts'
import { Keyboard } from '../systems/keyboard.ts'
import type { GameAudio } from '../systems/audio.ts'
import type { Run } from '../../utils/records.ts'

export type Bridge = {
  hud: (run: Run) => void
  finished: (run: Run) => void
  published: (run: Run) => void
  pause: () => void
  restart: () => void
  audio: GameAudio
  shake: () => boolean
  dev?: { spawn: Point; checkpoint: number; debug: () => boolean; event: (event: DevEvent) => void }
}

export type DevEvent =
  | { type: 'death'; x: number; y: number; hazard: string | null; checkpoint: number; time: number }
  | { type: 'checkpoint'; checkpoint: number; time: number }
  | { type: 'finish'; checkpoint: number; time: number }

const cyan = 0x69f8e2, pink = 0xf55499

export class Factory extends Phaser.Scene {
  private terrain: Terrain
  private lessonPanels = new Map<number, Phaser.GameObjects.Container>()
  private keys!: Keyboard
  private hero!: Phaser.GameObjects.Sprite
  private probe!: Phaser.GameObjects.Rectangle
  private hazardBodies!: Phaser.Physics.Arcade.StaticGroup
  private hazardPositions: { x: number; y: number }[] = []
  private debugGraphics?: Phaser.GameObjects.Graphics
  private debugEntities: Phaser.GameObjects.Text[] = []
  private visuals!: FactoryVisuals
  private effects!: FactoryEffects
  private doubleUntil = 0
  private nextSlideSpark = 0
  private checkpoint = -1
  private collected = new Set<string>()
  private secured = new Set<string>()
  private runTime = 0
  private clock = 0
  private deaths = 0
  private respawn = 0
  private victory = 0
  private publishedRun?: Run
  private nextHud = 0
  private furthest = 0
  private bank = 0
  private pursuit?: Pursuit
  private pursuitGraphic?: Phaser.GameObjects.Graphics
  private paused = false
  private look = 0
  private viewX = 0
  private viewY = 0

  constructor(private course: Course, private bridge: Bridge) {
    super('factory')
    this.terrain = new Terrain(course)
  }

  preload() { loadArt(this) }

  create() {
    this.keys = new Keyboard(this.bridge.pause, this.bridge.restart)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.keys.destroy())
    const { course } = this
    const cam = this.cameras.main
    cam.setBackgroundColor('#0b1022')
    cam.setBounds(0, 0, course.width, Math.max(course.height, gameView.height))
    this.visuals = new FactoryVisuals(this, course, this.terrain.surfaces)
    if (this.bridge.dev) this.debugGraphics = this.add.graphics().setDepth(20)
    this.probe = this.add.rectangle(0, 0, movement.bodyWidth, movement.bodyHeight).setVisible(false)
    this.physics.add.existing(this.probe)
    const body = this.probe.body as Phaser.Physics.Arcade.Body
    body.moves = false
    this.hazardBodies = this.physics.add.staticGroup()
    for (const hazard of course.hazards) {
      const rect = this.add.rectangle(hazard.x + hazard.w / 2, hazard.y + hazard.h / 2, hazard.w, hazard.h).setVisible(false)
      this.hazardBodies.add(rect)
      this.hazardPositions.push({ x: hazard.x, y: hazard.y })
    }
    this.effects = new FactoryEffects(this)
    if (course.pursuit) {
      this.pursuit = new Pursuit(course.pursuit, course.start.x)
      this.pursuitGraphic = this.add.graphics().setDepth(8)
    }
    this.hero = makeMook(this)
    course.checkpoints.forEach((save, index) => {
      if (save.lesson) this.lessonPanels.set(index, this.makeLessonPanel(save.lesson))
    })
    if (this.bridge.dev) {
      this.terrain.reset(this.bridge.dev.spawn)
      this.checkpoint = this.bridge.dev.checkpoint
      this.lessonPanels.get(this.checkpoint)?.setVisible(true)
      this.resetPursuit(this.bridge.dev.spawn.x)
    } else this.activateCheckpoint(nextCheckpoint(course, -1, course.start))
    if (this.checkpoint < 0) this.resetPursuit(this.terrain.player.x)
    this.syncHero()
    this.track(0, true)
    this.paint()
    this.bridge.hud(this.stats())
    if (this.paused) this.setPaused(true)
  }

  setPaused(value: boolean) {
    this.paused = value
    if (!this.keys) return
    this.keys.clear()
    if (value) this.anims.pauseAll()
    else this.anims.resumeAll()
    this.effects?.pause(value)
  }

  update(_time: number, delta: number) {
    if (this.paused) return
    this.bank += Math.min(delta, 100) / 1000
    while (this.bank >= dt) {
      this.bank -= dt
      this.step()
    }
    this.syncHero()
    const save = this.course.checkpoints[this.checkpoint]
    const panel = this.lessonPanels.get(this.checkpoint)
    if (save && panel) panel.setVisible(Math.abs(this.terrain.player.x - save.x) < 145)
    this.track(Math.min(delta, 100) / 1000)
    this.effects.update(Math.min(delta, 100))
    this.paint()
    this.drawDebug()
  }

  private step() {
    const { course } = this
    if (this.publishedRun) {
      if (this.victory <= 0) return
      this.victory -= dt * 1000
      if (this.victory <= 0) this.bridge.finished(this.publishedRun)
      return
    }
    this.runTime += dt * 1000
    this.clock += dt * 1000
    if (this.runTime >= this.nextHud) {
      this.nextHud = this.runTime + 55
      this.bridge.hud(this.stats())
    }
    if (this.respawn > 0) {
      this.respawn -= dt * 1000
      if (this.respawn <= 0) {
        this.terrain.reset(this.checkpoint < 0 && this.bridge.dev ? this.bridge.dev.spawn : respawnPoint(course, this.checkpoint))
        this.resetPursuit(this.terrain.player.x)
        this.collected = new Set(this.secured)
        this.keys.sample()
        this.track(0, true)
        this.hero.setVisible(true)
        const { x, y } = this.terrain.player
        this.effects.burst('energy', x, y, 255, 0.49, 6)
      }
      return
    }

    const { controller, player } = this.terrain
    const previousPose = controller.pose
    const airJump = controller.airJumpAvailable
    this.terrain.tick(this.keys.sample())
    const pose = controller.pose
    if (airJump && !controller.airJumpAvailable) {
      this.doubleUntil = this.clock + 155
      this.effects.burst('double', player.x, player.y - 5, 190, 0.64, 5, controller.face < 0)
    } else if (pose === 'wallJump' && previousPose !== 'wallJump') {
      this.effects.burst('jump', player.x - controller.face * 9, player.y - 9, 170, 0.48, 5, controller.face < 0)
    } else if (pose === 'jump' && previousPose !== 'jump' && previousPose !== 'wallJump') {
      this.effects.burst('jump', player.x, player.y + 2, 160, 0.43)
    } else if (pose === 'land' && ['fall', 'jump', 'wallJump', 'slide'].includes(previousPose)) {
      this.effects.burst('land', player.x, player.y, 165, 0.53, 2, controller.face < 0)
    }
    if (pose === 'slide' && this.clock >= this.nextSlideSpark) {
      this.nextSlideSpark = this.clock + 115
      this.effects.burst('spark', player.x + controller.face * 12, player.y - 15, 125, 0.27, 2)
    }
    this.pursuit?.advance(dt * 1000)
    const body = this.probe.body as Phaser.Physics.Arcade.Body
    body.reset(player.x, player.y - movement.bodyHeight / 2)
    const hazards = this.hazardBodies.getChildren()
    course.hazards.forEach((hazard, index) => {
      const offset = motionOffset(hazard.motion, this.terrain.elapsed)
      const target = hazards[index] as Phaser.GameObjects.Rectangle
      ;(target.body as Phaser.Physics.Arcade.StaticBody).enable = hazardState(hazard, this.terrain.elapsed) === 'active'
      const x = hazard.x + offset.x, y = hazard.y + offset.y
      const previous = this.hazardPositions[index]
      if (x !== previous.x || y !== previous.y) {
        target.setPosition(x + hazard.w / 2, y + hazard.h / 2)
        ;(target.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject()
        previous.x = x
        previous.y = y
      }
    })
    if (player.y > course.height + 70 || this.pursuit?.caught(player.x, movement.bodyWidth / 2) || this.physics.overlap(this.probe, this.hazardBodies)) {
      const collision = course.hazards.find(h => hazardState(h, this.terrain.elapsed) === 'active' && this.terrain.intersects({ ...h, x: h.x + motionOffset(h.motion, this.terrain.elapsed).x, y: h.y + motionOffset(h.motion, this.terrain.elapsed).y }))
      this.bridge.dev?.event({ type: 'death', x: player.x, y: player.y, hazard: collision?.id ?? null, checkpoint: this.checkpoint, time: this.runTime })
      this.deaths++
      this.respawn = gameView.respawnMs
      this.effects.burst('death', player.x, player.y - 14, 260, 0.86, 16)
      this.bridge.audio.play('death')
      if (this.bridge.shake()) this.cameras.main.shake(115, 0.0024)
      return
    }

    this.furthest = Math.max(this.furthest, player.x)
    for (const item of course.pickups) {
      if (this.collected.has(item.id) || !near({ x: player.x, y: player.y - 18 }, item, 24, 25)) continue
      this.collected.add(item.id)
      this.effects.burst('spark', item.x, item.y, 230, 0.92, 10)
      this.bridge.audio.play(item.kind)
    }
    this.activateCheckpoint(nextCheckpoint(course, this.checkpoint, player))
    if (reachedPublishing(course, player)) {
      this.furthest = course.finish.x
      this.publishedRun = this.stats()
      this.victory = gameView.victoryMs
      this.bridge.hud(this.publishedRun)
      this.bridge.dev?.event({ type: 'finish', checkpoint: this.checkpoint, time: this.runTime })
      this.bridge.published(this.publishedRun)
      this.bridge.audio.play('win')
      this.effects.burst('complete', course.finish.x, course.finish.y, 640, 1.65, 45)
    }
  }

  private activateCheckpoint(index: number) {
    if (index < 0) return
    this.lessonPanels.get(this.checkpoint)?.setVisible(false)
    this.lessonPanels.get(index)?.setVisible(true)
    this.bridge.dev?.event({ type: 'checkpoint', checkpoint: index, time: this.runTime })
    this.checkpoint = index
    this.resetPursuit(this.course.checkpoints[index].x)
    this.secured = new Set(this.collected)
    const save = this.course.checkpoints[index]
    this.effects.burst('energy', save.x, save.y, 390, 0.89, 9)
    this.bridge.audio.play('save')
    this.bridge.hud(this.stats())
  }

  private resetPursuit(spawnX: number) {
    this.pursuit?.reset(spawnX)
  }

  private drawDebug() {
    const g = this.debugGraphics
    if (!g) return
    g.clear()
    if (!this.bridge.dev?.debug()) { this.debugLabel?.setVisible(false); this.debugEntities.forEach(item => item.setVisible(false)); return }
    let count = 0
    const tag = (id: string, x: number, y: number) => {
      if (x < this.viewX - 100 || x > this.viewX + gameView.width + 100 || y < this.viewY - 50 || y > this.viewY + gameView.height + 50) return
      const text = this.debugEntities[count] ??= this.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', backgroundColor: '#091020' }).setDepth(21)
      text.setText(id).setPosition(x, y).setVisible(true); count++
    }
    const { player, controller } = this.terrain
    g.lineStyle(1, 0x70ff93).strokeRect(player.x - movement.bodyWidth / 2, player.y - movement.bodyHeight, movement.bodyWidth, movement.bodyHeight)
    for (const tile of this.terrain.surfaces) {
      if (tile.disabled) continue
      g.lineStyle(1, 0x5ecfff, 0.8).strokeRect(tile.x, tile.y, tile.w, tile.h)
      tag(tile.id, tile.x, tile.y)
      if (tile.motion) g.lineStyle(1, 0xffd079).lineBetween(tile.base.x, tile.base.y, tile.base.x + tile.motion.dx, tile.base.y + tile.motion.dy)
    }
    for (const hazard of this.course.hazards) {
      const offset = motionOffset(hazard.motion, this.terrain.elapsed)
      g.lineStyle(1, 0xff4f96).strokeRect(hazard.x + offset.x, hazard.y + offset.y, hazard.w, hazard.h)
      tag(hazard.id, hazard.x + offset.x, hazard.y + offset.y)
      if (hazard.motion) g.lineBetween(hazard.x, hazard.y, hazard.x + hazard.motion.dx, hazard.y + hazard.motion.dy)
    }
    for (let i = count; i < this.debugEntities.length; i++) this.debugEntities[i].setVisible(false)
    const contact = this.terrain.debugContact
    const section = this.course.sections.find(item => player.x >= item.x && player.x < item.x + item.width)
    const checkpoint = this.course.checkpoints[this.checkpoint]
    const label = this.debugLabel ??= this.add.text(8, 8, '', { fontFamily: 'monospace', fontSize: '12px', color: '#ffffff', backgroundColor: '#07101ee8', padding: { x: 8, y: 6 } }).setScrollFactor(0).setDepth(21)
    label.setVisible(true).setText([this.course.id + ' / ' + (section?.id ?? 'outside'), 'Checkpoint: ' + (checkpoint?.id ?? 'start'), 'Position: ' + Math.round(player.x) + ', ' + Math.round(player.y), 'Velocity: ' + Math.round(controller.vx) + ', ' + Math.round(controller.vy), 'State: ' + controller.pose + ' | ground: ' + contact.ground + ' | wall: ' + contact.wall + ' | double: ' + controller.airJumpAvailable].join('\n'))
  }

  private debugLabel?: Phaser.GameObjects.Text

  private makeLessonPanel(lesson: TutorialLesson) {
    const { x, y } = lesson.panel
    const fontFamily = typefaces.body
    const panelWidth = lesson.panelWidth ?? 451
    const compact = panelWidth < 320
    const textWidth = panelWidth - 32
    const number = this.add.text(14, 10, String(lesson.number).padStart(2, '0'), { fontFamily: typefaces.display, fontSize: compact ? '25px' : '29px', color: '#70f6e4' })
    const title = this.add.text(compact ? 58 : 70, 17, lesson.title, { fontFamily: typefaces.display, fontSize: compact ? '15px' : '20px', color: '#eef5fc', shadow: { offsetX: 2, offsetY: 2, color: '#f55499', blur: 0, fill: true } })
    const body = this.add.text(16, 59, lesson.instruction, { fontFamily, fontSize: compact ? '17px' : '21px', color: '#edf5ff', wordWrap: { width: textWidth } })
    let line = 64 + body.height
    const details: Phaser.GameObjects.Text[] = []
    if (lesson.controls.length) {
      let left = 16
      for (const key of lesson.controls) {
        const chip = this.add.text(left, line, key, { fontFamily: typefaces.mono, fontSize: '14px', color: '#a6fff2', backgroundColor: '#233d51', padding: { x: 7, y: 3 } })
        details.push(chip)
        left += chip.width + 6
      }
      line += 29
    }
    if (lesson.hint) {
      const hint = this.add.text(16, line, lesson.hint, { fontFamily, fontSize: compact ? '14px' : '16px', color: '#bfcde2', wordWrap: { width: textWidth } })
      details.push(hint)
      line += hint.height + 3
    }
    const plate = this.add.graphics().fillStyle(0x080f20, 0.97).fillRoundedRect(0, 0, panelWidth, line + 11, 6)
    plate.fillStyle(0x263c57, 0.85).fillRoundedRect(3, 3, panelWidth - 6, 47, 5)
    plate.fillStyle(0x19273e, 0.95).fillRect(4, 42, panelWidth - 8, 7)
    plate.lineStyle(1, 0x528293).strokeRoundedRect(0, 0, panelWidth, line + 11, 6)
    plate.fillStyle(pink).fillRect(0, 13, 3, 28).fillRect(panelWidth - 44, 0, 32, 2)
    plate.fillStyle(cyan).fillRect(16, 50, panelWidth - 32, 1)
    const indicator = this.add.image(panelWidth - 28, 24, art.pickup.clip).setScale(0.48).setAlpha(0.8)
    return this.add.container(x, y, [plate, number, title, body, indicator, ...details]).setDepth(lesson.panelDepth ?? 2).setVisible(false)
  }

  private stats(): Run {
    const { course } = this
    let clips = 0, totalClips = 0, milk = 0, totalMilk = 0
    for (const item of course.pickups) {
      if (item.kind === 'clip') {
        totalClips++
        if (this.collected.has(item.id)) clips++
      } else {
        totalMilk++
        if (this.collected.has(item.id)) milk++
      }
    }
    return { time: this.runTime, deaths: this.deaths, clips, totalClips, milk, totalMilk,
      progress: Math.min(1, this.furthest / course.finish.x),
      lesson: course.checkpoints[this.checkpoint]?.lesson?.number }

  }

  private syncHero() {
    const { player, controller } = this.terrain
    const pose = this.publishedRun ? 'victory' : this.respawn > 0 ? 'death'
      : controller.pose === 'jump' && this.clock < this.doubleUntil ? 'double' : controller.pose
    const wallOffset = pose === 'slide' ? -4 * controller.face : 0
    this.hero.setPosition(player.x + wallOffset, player.y).setFlipX(controller.face < 0)
    poseMook(this.hero, pose, this.clock, controller.vx)
    if (this.respawn > 0) this.hero.setVisible(this.respawn > 125)
  }

  private track(seconds: number, snap = false) {
    const { course } = this
    const { player, controller } = this.terrain
    const lerp = (rate: number) => snap ? 1 : 1 - Math.exp(-seconds * rate)
    this.look += ((snap ? 0 : controller.vx / movement.speed * camera.lookAhead) - this.look) * lerp(4)
    const targetX = player.x + this.look - gameView.width * camera.offsetX
    const targetY = player.y - gameView.height * camera.offsetY
    const follow = (position: number, target: number, dead: number, rate: number, cap: number) => {
      const difference = target - position
      const correction = snap ? difference : Math.sign(difference) * Math.max(0, Math.abs(difference) - dead)
      return Phaser.Math.Clamp(position + correction * lerp(rate), 0, Math.max(0, cap))
    }
    this.viewX = follow(this.viewX, targetX, camera.deadX, camera.responseX, course.width - gameView.width)
    this.viewY = follow(this.viewY, targetY, camera.deadY, camera.responseY, course.height - gameView.height)
    this.cameras.main.setScroll(this.viewX, this.viewY)
  }

  private paint() {
    this.visuals.render(this.viewX, this.viewY, this.clock, this.terrain.elapsed, this.checkpoint, this.collected, !!this.publishedRun)
    if (this.pursuitGraphic && this.pursuit) {
      const pursuitX = this.pursuit.x
      const g = this.pursuitGraphic.clear()
      const left = Math.max(0, this.viewX - 10)
      if (pursuitX > left) g.fillStyle(0xc62967, 0.22).fillRect(left, this.viewY, pursuitX - left, gameView.height)
      g.fillStyle(0xff4f96, 0.28).fillRect(pursuitX - 12, this.viewY, 24, gameView.height)
      g.fillStyle(0xff96c5, 0.95).fillRect(pursuitX - 2, this.viewY, 4, gameView.height)
    }
  }
}
