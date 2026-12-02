export type Run = { time: number; deaths: number; clips: number; totalClips: number; milk: number; totalMilk: number; progress: number; lesson?: number }
export type RecordBook = { fastest: number; fewestDeaths: number; mostClips: number; mostMilk: number; fastestAllClips?: number }

const keyFor = (id: string, version: number) => 'big-lazy:' + id + ':v' + version

export function readRecord(id: string, version: number): RecordBook | null {
  try {
    const value: RecordBook = JSON.parse(localStorage.getItem(keyFor(id, version)) ?? 'null')
    return value && [value.fastest, value.fewestDeaths, value.mostClips, value.mostMilk].every(n => Number.isFinite(n) && n >= 0)
      ? value : null
  } catch { return null }
}

export function saveRecord(id: string, version: number, run: Run) {
  const previous = readRecord(id, version)
  const updated: RecordBook = {
    fastest: Math.min(run.time, previous?.fastest ?? Infinity),
    fewestDeaths: Math.min(run.deaths, previous?.fewestDeaths ?? Infinity),
    mostClips: Math.max(run.clips, previous?.mostClips ?? 0),
    mostMilk: Math.max(run.milk, previous?.mostMilk ?? 0),
    fastestAllClips: run.clips === run.totalClips ? Math.min(run.time, previous?.fastestAllClips ?? Infinity) : previous?.fastestAllClips,
  }
  try { localStorage.setItem(keyFor(id, version), JSON.stringify(updated)) } catch { /* Play remains available without storage. */ }
  return { previous, updated }
}

export function formatTime(ms: number) {
  const cs = Math.floor(ms / 10 + 0.00001)
  return String(Math.floor(cs / 6000)).padStart(2, '0') + ':' + String(Math.floor(cs / 100) % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0')
}
