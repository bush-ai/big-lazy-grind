import type { Input } from '../physics/controller.ts'

const left = ['KeyA', 'ArrowLeft']
const right = ['KeyD', 'ArrowRight']
const jump = ['KeyW', 'ArrowUp', 'Space']
const down = ['KeyS', 'ArrowDown']
const controls = new Set([...left, ...right, ...jump, ...down, 'Escape', 'KeyR'])

export class Keyboard {
  private held = new Set<string>()
  private jumpEdge = false
  private downEdge = false
  private abort = new AbortController()

  constructor(pause: () => void, restart: () => void) {
    const options = { signal: this.abort.signal }
    window.addEventListener('keydown', event => {
      if (!controls.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof HTMLButtonElement && (event.code === 'Space' || event.code === 'Enter')) return
      event.preventDefault()
      if (event.repeat || this.held.has(event.code)) return
      const wasJump = this.any(jump), wasDown = this.any(down)
      if (event.code === 'Escape') { pause(); return }
      if (event.code === 'KeyR') { restart(); return }
      this.held.add(event.code)
      if (!wasJump && jump.includes(event.code)) this.jumpEdge = true
      if (!wasDown && down.includes(event.code)) this.downEdge = true
    }, options)
    window.addEventListener('keyup', event => { this.held.delete(event.code) }, options)
    window.addEventListener('blur', () => { this.clear() }, options)
  }

  private any(keys: string[]) { return keys.some(key => this.held.has(key)) }

  sample(): Input {
    const result = { direction: Number(this.any(right)) - Number(this.any(left)), jump: this.jumpEdge, held: this.any(jump), drop: this.downEdge || this.any(down) }
    this.jumpEdge = this.downEdge = false
    return result
  }

  clear() { this.held.clear(); this.jumpEdge = this.downEdge = false }
  destroy() { this.abort.abort() }
}
