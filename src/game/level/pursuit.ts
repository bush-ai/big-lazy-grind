export type PursuitConfig = { speed: number; lead: number; delay: number }

export class Pursuit {
  x = 0
  private delay = 0
  private config: PursuitConfig

  constructor(config: PursuitConfig, spawnX: number) {
    this.config = config
    this.reset(spawnX)
  }

  reset(spawnX: number) {
    this.x = spawnX - this.config.lead
    this.delay = this.config.delay
  }

  advance(milliseconds: number) {
    const movingTime = Math.max(0, milliseconds - this.delay)
    this.delay = Math.max(0, this.delay - milliseconds)
    this.x += this.config.speed * movingTime / 1000
  }

  caught(playerX: number, halfWidth: number) {
    return playerX - halfWidth <= this.x
  }
}
