import { movement as p } from '../../config/physicsConfig.ts'
import { motionOffset, type Course, type Platform, type Point } from '../level/course.ts'
import { Controller, type Contact, type Input } from './controller.ts'

export const dt = 1 / p.hz
const half = p.bodyWidth / 2
const epsilon = 0.025
const crumbleMs = 330
const restoreMs = 1700

export type Surface = Platform & { base: Platform; disabled: boolean; triggered?: number }
export const near = (player: Point, target: Point, x: number, y: number) =>
  Math.abs(player.x - target.x) < x && Math.abs(player.y - target.y) < y

export class Terrain {
  player: Point
  controller = new Controller()
  surfaces: Surface[]
  elapsed = 0
  private support?: Surface

  private course: Course

  constructor(course: Course) {
    this.course = course
    this.player = { ...course.start }
    this.surfaces = course.platforms.map(base => ({ ...base, base, disabled: false }))
    this.reset(course.start)
  }

  reset(spawn: Point) {
    this.player = { ...spawn }
    const previousTime = this.elapsed
    this.elapsed = 0
    this.controller = new Controller()
    for (const tile of this.surfaces) {
      const preserve = tile.kind === 'vanish' && tile.resetOnDeath === false && tile.triggered !== undefined
      const age = preserve ? previousTime - tile.triggered! : 0
      const disabled = preserve && tile.disabled
      Object.assign(tile, tile.base, { disabled, triggered: preserve ? -age : undefined })
    }
    this.support = this.surfaces.find(tile => this.onTop(tile))
  }

  private onTop(tile: Surface) {
    return !tile.disabled && Math.abs(this.player.y - tile.y) < epsilon &&
      this.player.x + half > tile.x + epsilon && this.player.x - half < tile.x + tile.w - epsilon
  }

  get debugContact(): Contact { return this.contacts() }

  private contacts(): Contact {
    const { x, y } = this.player
    let wall = 0, nearWall = 0
    for (const tile of this.surfaces) {
      if (tile.disabled || tile.kind === 'oneway' || y <= tile.y + epsilon || y - p.bodyHeight >= tile.y + tile.h - epsilon) continue
      const rightGap = tile.x - (x + half)
      const leftGap = (x - half) - (tile.x + tile.w)
      if (rightGap >= 0 && rightGap <= p.wallApproachDistance) nearWall = 1
      if (leftGap >= 0 && leftGap <= p.wallApproachDistance) nearWall = -1
      if (Math.abs(x + half - tile.x) < epsilon) wall = 1
      if (Math.abs(x - half - tile.x - tile.w) < epsilon) wall = -1
    }
    return { ground: !!this.support, wall, nearWall }
  }

  tick(input: Input) {
    this.elapsed += dt * 1000
    let carryX = 0, carryY = 0
    for (const tile of this.surfaces) {
      if (tile.motion) {
        const offset = motionOffset(tile.motion, this.elapsed)
        const x = tile.base.x + offset.x, y = tile.base.y + offset.y
        if (tile === this.support) { carryX = x - tile.x; carryY = y - tile.y }
        tile.x = x
        tile.y = y
      }
      if (tile.triggered !== undefined) {
        const age = this.elapsed - tile.triggered
        const delay = tile.disappearDelay ?? crumbleMs
        const restore = tile.reappearDelay ?? restoreMs
        if (age >= delay + restore && !this.intersects(tile)) { tile.triggered = undefined; tile.disabled = false }
        else if (age >= delay) tile.disabled = true
      }
    }
    if (this.support?.disabled) this.support = undefined

    const state = this.controller
    state.tick(input, this.contacts(), this.support?.kind === 'oneway', dt)
    const walked = state.vx * dt
    const reachedX = this.moveX(walked + carryX)
    if (!reachedX) state.vx = 0

    const riding = this.support
    if (riding && carryY) this.moveY(carryY, riding)
    this.support = undefined
    const reachedY = this.moveY(state.vy * dt)
    if (!reachedY) state.vy = 0
    const support = this.support as Surface | undefined
    if (support?.kind === 'vanish') support.triggered ??= this.elapsed
  }

  private moveX(delta: number) {
    const player = this.player
    const target = Math.max(half, Math.min(this.course.width - half, player.x + delta))
    let x = target
    for (const tile of this.surfaces) {
      if (tile.disabled || tile.kind === 'oneway' || player.y <= tile.y + epsilon || player.y - p.bodyHeight >= tile.y + tile.h - epsilon) continue
      if (delta > 0 && player.x + half <= tile.x + epsilon) x = Math.min(x, tile.x - half)
      if (delta < 0 && player.x - half >= tile.x + tile.w - epsilon) x = Math.max(x, tile.x + tile.w + half)
    }
    player.x = x
    return Math.abs(x - target) < epsilon
  }

  private moveY(delta: number, ignore?: Surface) {
    const player = this.player, target = player.y + delta
    let y = target
    let support: Surface | undefined
    for (const tile of this.surfaces) {
      if (tile === ignore || tile.disabled || player.x + half <= tile.x + epsilon || player.x - half >= tile.x + tile.w - epsilon) continue
      if (delta >= 0 && player.y <= tile.y + epsilon && tile.y <= y) {
        if (tile.kind === 'oneway' && this.controller.drop > 0) continue
        y = tile.y
        support = tile
      } else if (delta < 0 && tile.kind !== 'oneway' && player.y - p.bodyHeight >= tile.y + tile.h - epsilon) {
        y = Math.max(y, tile.y + tile.h + p.bodyHeight)
      }
    }
    player.y = y
    if (!ignore) this.support = support
    return Math.abs(y - target) < epsilon
  }

  intersects(box: { x: number; y: number; w: number; h: number }) {
    const { x, y } = this.player
    return x + half > box.x && x - half < box.x + box.w && y > box.y && y - p.bodyHeight < box.y + box.h
  }
}
