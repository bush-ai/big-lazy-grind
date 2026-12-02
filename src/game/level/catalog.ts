import overdrive from '../../config/levels/shutdown-overdrive.json' with { type: 'json' }
import shutdown from '../../config/levels/shutdown-sprint.json' with { type: 'json' }
import training from '../../config/levels/training.json' with { type: 'json' }
import firstShift from '../../config/levels/first-shift.json' with { type: 'json' }
import algorithm from '../../config/levels/level-2.json' with { type: 'json' }
import deadlineDay from '../../config/levels/level-3.json' with { type: 'json' }
import neverEnding from '../../config/levels/level-4.json' with { type: 'json' }
import { loadCourse, type Course } from './course.ts'

export type LevelEntry = {
  id: string; name: string; number: number; description: string; difficulty: number; skills: string[]; order: number
  status: 'published' | 'draft' | 'coming-soon'; prerequisites: string[]; recordVersion: number; course?: Course
  tutorial?: boolean; requirements?: { clips?: number; milk?: number }
}

export const trainingGrounds = loadCourse(training)
export const comingSoon = { title: 'Level 5', label: 'Coming Soon' }

export function validateCatalog(entries: LevelEntry[]): LevelEntry[] {
  const byId = new Map<string, LevelEntry>()
  for (const entry of entries) {
    if (!/^[a-z0-9-]+$/.test(entry.id) || byId.has(entry.id)) throw new Error('Duplicate or invalid level ID: ' + entry.id)
    if (!entry.name || !Number.isInteger(entry.number) || entry.number < 0 || !Number.isInteger(entry.recordVersion) || entry.recordVersion < 1
      || !Number.isFinite(entry.order) || !Number.isInteger(entry.difficulty) || entry.difficulty < 1 || entry.difficulty > 10
      || !Array.isArray(entry.prerequisites) || !Array.isArray(entry.skills)
      || !['published', 'draft', 'coming-soon'].includes(entry.status)) throw new Error('Invalid catalog entry: ' + entry.id)
    if (entry.course && entry.course.id !== entry.id) throw new Error('Course ID differs from catalog: ' + entry.id)
    if (entry.status === 'published' && !entry.course) throw new Error('Published level has no course: ' + entry.id)
    if (entry.requirements && [entry.requirements.clips, entry.requirements.milk].some(n => n !== undefined && (!Number.isInteger(n) || n < 0))) throw new Error('Invalid completion requirements: ' + entry.id)
    byId.set(entry.id, entry)
  }
  const visited = new Set<string>(), visiting = new Set<string>()
  function visit(id: string) {
    if (visiting.has(id)) throw new Error('Circular level prerequisites: ' + id)
    if (visited.has(id)) return
    const entry = byId.get(id)
    if (!entry) throw new Error('Unknown prerequisite: ' + id)
    visiting.add(id); entry.prerequisites.forEach(visit); visiting.delete(id); visited.add(id)
  }
  entries.forEach(entry => visit(entry.id))
  return [...entries].sort((a, b) => a.order - b.order)
}

export const levels = validateCatalog([
  { id: trainingGrounds.id, name: trainingGrounds.name, number: 0, description: 'Learn the fundamentals in Training Grounds.', difficulty: 2,
    skills: ['Movement', 'Jumping', 'Wall jumps'], order: 0, status: 'published', prerequisites: [], recordVersion: 4, course: trainingGrounds, tutorial: true },
  { id: 'level-1', name: 'The First Shift', number: 1, description: 'Clock in for your first real shift at the Bush content factory.', difficulty: 5,
    skills: ['Flowing jumps', 'Precision', 'Moving platform timing'], order: 1, status: 'published', prerequisites: [trainingGrounds.id], recordVersion: 6, course: loadCourse(firstShift) },
  { id: 'level-2', name: 'The Algorithm', number: 2, description: 'Route your clips through an unstable digital network.', difficulty: 7,
    skills: ['Rhythm', 'Moving platforms', 'Disappearing platforms'], order: 2, status: 'published', prerequisites: ['level-1'], recordVersion: 7, course: loadCourse(algorithm) },
  { id: 'level-3', name: 'Deadline Day', number: 3, description: 'Climb, descend and keep the overloaded factory moving.', difficulty: 9,
    skills: ['Vertical movement', 'Wall jumps', 'Timed moving transfers'], order: 3, status: 'published', prerequisites: ['level-2'], recordVersion: 5, course: loadCourse(deadlineDay) },
  { id: 'level-4', name: 'The Never-Ending Grind', number: 4, description: 'One final run through the content reactor.', difficulty: 10,
    skills: ['Combined mastery', 'Timing', 'Wall jumps'], order: 4, status: 'published', prerequisites: ['level-3'], recordVersion: 5, course: loadCourse(neverEnding) },
])




export const shutdownTrial: LevelEntry = { id: 'shutdown-sprint', name: 'Shutdown Sprint', number: 0, description: 'Stay ahead of the factory shutdown in this experimental course.', difficulty: 5, skills: ['Momentum', 'Precision'], order: 0, status: 'published', prerequisites: [], recordVersion: 2, course: loadCourse(shutdown) }

export const shutdownHard: LevelEntry = { id: 'shutdown-overdrive', name: 'Shutdown Overdrive', number: 0, description: 'Outrun a faster shutdown across narrow, collapsing platforms.', difficulty: 10, skills: ['Precision', 'Momentum'], order: 0, status: 'published', prerequisites: [], recordVersion: 2, course: loadCourse(overdrive) }
