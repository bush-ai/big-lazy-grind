import { movement as p } from '../../config/physicsConfig.ts'

export type Input = { direction: number; jump: boolean; held: boolean; drop: boolean }
export type Contact = { ground: boolean; wall: number; nearWall?: number }
export type Pose = 'idle' | 'run' | 'jump' | 'fall' | 'slide' | 'wallJump' | 'land' | 'death' | 'victory'

function approach(value: number, goal: number, amount: number) {
  return value < goal ? Math.min(goal, value + amount) : Math.max(goal, value - amount)
}

export class Controller {
  vx = 0
  vy = 0
  face = 1
  pose: Pose = 'idle'
  drop = 0
  private coyote = 0
  private buffered = 0
  private wallGrace = 0
  private wall = 0
  private momentum = 0
  private lock = 0
  private double = true
  get airJumpAvailable() { return this.double }
  private cut = false
  private grounded = false
  private land = 0

  tick(input: Input, contact: Contact, canDrop: boolean, dt: number) {
    const ms = dt * 1000
    const dropping = input.drop && canDrop
    const ground = contact.ground && !dropping
    if (ground && !this.grounded) this.land = 95
    this.grounded = ground
    this.land -= ms
    this.drop = dropping ? p.dropMs : Math.max(0, this.drop - ms)
    this.coyote = dropping ? 0 : ground ? p.coyoteMs : Math.max(0, this.coyote - ms)
    this.buffered = input.jump ? p.bufferMs : Math.max(0, this.buffered - ms)
    this.momentum = Math.max(0, this.momentum - ms)
    this.wallGrace = contact.wall ? p.wallGraceMs : Math.max(0, this.wallGrace - ms)
    if (contact.wall) this.wall = contact.wall
    this.lock = Math.max(0, this.lock - ms)
    if (ground) {
      this.double = true
      this.cut = false
      this.lock = 0
      this.momentum = 0
    }
    if (!this.lock) {
      const accel = ground
        ? input.direction ? p.groundAcceleration : p.groundBrake
        : input.direction ? p.airAcceleration : p.airBrake
      if (ground || input.direction || !this.momentum) this.vx = approach(this.vx, input.direction * p.speed, accel * dt)
      if (input.direction) this.face = input.direction
    }

    let jumped = false
    let wallJumped = false
    if (this.buffered && (this.coyote || this.wallGrace || this.double) && !dropping) {
      if (this.coyote) {
        this.vy = -p.jump
        this.coyote = 0
      } else if (this.wallGrace && !this.lock) {
        this.vx = -this.wall * p.wallJumpX
        this.face = -this.wall
        this.vy = -p.wallJumpY
        this.lock = p.wallLockMs
        this.wallGrace = 0
        this.momentum = p.wallMomentumMs
        wallJumped = true
      } else if (this.double && contact.nearWall === input.direction && input.direction !== 0 &&
        this.buffered > p.bufferMs - p.wallApproachBufferMs) {
        // Give a jump pressed just before reaching the wall a chance to become a wall jump.
        return this.fall(input, contact, ground, dt)
      } else if (this.double) {
        this.vy = -p.doubleJump
        this.double = false
      } else return this.fall(input, contact, ground, dt)
      this.buffered = 0
      this.grounded = false
      this.cut = !wallJumped
      jumped = true
    }
    if (dropping) this.vy = Math.max(100, this.vy)
    this.fall(input, contact, ground && !jumped, dt)
  }

  private fall(input: Input, contact: Contact, ground: boolean, dt: number) {
    if (this.cut && !input.held && this.vy < 0) {
      this.vy *= p.jumpCut
      this.cut = false
    }
    const sliding = !ground && this.vy > 0 && !!contact.wall && input.direction === contact.wall && !input.drop
    this.vy = Math.min(sliding ? p.wallSlide : p.maxFall, this.vy + (this.vy < 0 ? p.gravity : p.fallGravity) * dt)
    this.pose = ground ? this.land > 0 ? 'land' : Math.abs(this.vx) > 15 ? 'run' : 'idle'
      : this.lock ? 'wallJump' : sliding ? 'slide' : this.vy < 0 ? 'jump' : 'fall'
  }
}
