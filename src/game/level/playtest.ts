import type { Course, Point } from './course.ts'
import { respawnPoint } from './progress.ts'

export type PlaytestStart = { spawn: Point; checkpoint: number }
export function checkpointStart(course: Course, id: string): PlaytestStart {
  const checkpoint = course.checkpoints.findIndex(item => item.id === id)
  if (checkpoint < 0) throw new Error('Unknown checkpoint: ' + id)
  return { spawn: respawnPoint(course, checkpoint), checkpoint }
}
export function sectionStart(course: Course, id: string): PlaytestStart {
  const section = course.sections.find(item => item.id === id)
  if (!section) throw new Error('Unknown section: ' + id)
  const checkpoint = course.checkpoints.findIndex(item => item.x >= section.x && item.x < section.x + section.width)
  if (section.spawn) return { spawn: section.spawn, checkpoint: -1 }
  if (checkpoint >= 0) return { spawn: respawnPoint(course, checkpoint), checkpoint }
  if (section === course.sections[0]) return { spawn: course.start, checkpoint: -1 }
  throw new Error('Section ' + id + ' needs a spawn or checkpoint')
}
