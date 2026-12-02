import type { Course, Point } from './course.ts'
import { near } from '../physics/terrain.ts'

export function nextCheckpoint(course: Course, current: number, player: Point) {
  return course.checkpoints.findIndex((save, index) => index > current && (
    save.activation ? near(player, save, save.activation.x, save.activation.y) : save.lesson ? Math.abs(player.x - save.x) < 33 && player.y <= save.y + 24 : near(player, save, 33, 83)
  ))
}

export function respawnPoint(course: Course, checkpoint: number): Point {
  const save = course.checkpoints[checkpoint]
  const { x, y } = save?.respawn ?? save ?? course.start
  return { x, y }
}

export function reachedPublishing(course: Course, player: Point) {
  return near(player, course.finish, 35, 64)
}
