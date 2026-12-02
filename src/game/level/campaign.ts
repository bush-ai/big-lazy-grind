import type { LevelEntry } from './catalog.ts'
import { readRecord, type Run } from '../../utils/records.ts'

export type Completion = { count: number; first: string | null; latest: string | null }
export type Campaign = { version: 1; completed: Record<string, Completion>; lastSelected: string | null; lastPlayed: string | null }
const key = 'big-lazy:campaign:v1'
const empty = (): Campaign => ({ version: 1, completed: {}, lastSelected: null, lastPlayed: null })

export function readCampaign(entries: LevelEntry[]): Campaign {
  let state = empty()
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      let parsed: unknown
      try { parsed = JSON.parse(raw) } catch { parsed = null }
      if (parsed && typeof parsed === 'object' && 'version' in parsed && parsed.version === 1 && 'completed' in parsed
        && parsed.completed && typeof parsed.completed === 'object' && !Array.isArray(parsed.completed)) {
        const value = parsed as Campaign
        for (const [id, completion] of Object.entries(value.completed)) {
          if (completion && Number.isInteger(completion.count) && completion.count > 0
            && (completion.first === null || typeof completion.first === 'string')
            && (completion.latest === null || typeof completion.latest === 'string')) state.completed[id] = completion
        }
        state.lastSelected = typeof value.lastSelected === 'string' ? value.lastSelected : null
        state.lastPlayed = typeof value.lastPlayed === 'string' ? value.lastPlayed : null
        return state
      }
    }
    // Earlier releases saved completion implicitly as a personal record.
    for (const entry of entries) {
      if (entry.course && readRecord(entry.id, entry.recordVersion)) {
        state.completed[entry.id] = { count: 1, first: null, latest: null }
      }
    }
    if (Object.keys(state.completed).length) writeCampaign(state)
  } catch { /* Storage can be blocked or corrupt. */ }
  return state
}

export function writeCampaign(state: Campaign) {
  try { localStorage.setItem(key, JSON.stringify(state)) } catch { /* Keep playing in memory. */ }
}

export function completeLevel(state: Campaign, entry: LevelEntry, run: Run, now = new Date().toISOString()): Campaign {
  if (entry.status !== 'published' || run.clips < (entry.requirements?.clips ?? 0) || run.milk < (entry.requirements?.milk ?? 0)) return state
  const previous = state.completed[entry.id]
  return { ...state, completed: { ...state.completed, [entry.id]: {
    count: (previous?.count ?? 0) + 1, first: previous?.first ?? now, latest: now,
  } } }
}

export function levelStatus(entry: LevelEntry, state: Campaign): 'coming-soon' | 'unpublished' | 'locked' | 'completed' | 'unlocked' {
  if (entry.status === 'coming-soon') return 'coming-soon'
  if (entry.status === 'draft') return 'unpublished'
  if (state.completed[entry.id]) return 'completed'
  return entry.prerequisites.every(id => !!state.completed[id]) ? 'unlocked' : 'locked'
}

export function resetCampaign(): Campaign {
  const state = empty()
  writeCampaign(state)
  return state
}
