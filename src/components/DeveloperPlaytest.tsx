import { useEffect, useRef, useState } from 'react'
import type Phaser from 'phaser'
import { levels, type LevelEntry } from '../game/level/catalog.ts'
import { uploadLine } from '../game/level/uploadLine.ts'
import { checkpointStart, sectionStart, type PlaytestStart } from '../game/level/playtest.ts'
import { GameAudio } from '../game/systems/audio.ts'
import type { DevEvent, Factory } from '../game/scenes/Factory.ts'
import type { Course } from '../game/level/course.ts'
import { ensureGameFonts } from '../utils/fonts.ts'

type Interval = { attempts: number; deaths: number; clears: number; times: number[]; causes: Record<string, number>; positions: Record<string, number> }
type Diagnostics = Record<string, Interval>
const reference: LevelEntry = { id: uploadLine.id, name: uploadLine.name, number: 0, description: 'Development reference', difficulty: 4, skills: [], order: 999, status: 'draft', prerequisites: [], recordVersion: 1, course: uploadLine }
const available = [...levels.filter(item => item.course), reference]
const audio = new GameAudio()
const storageKey = 'big-lazy:dev:selection:v1'
const reportKey = 'big-lazy:dev:diagnostics:v1'

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* The current session remains usable. */ }
}
function blank(): Interval { return { attempts: 0, deaths: 0, clears: 0, times: [], causes: {}, positions: {} } }
function intervalName(course: Course, index: number) {
  return course.checkpoints[index]?.id ?? 'level-start'
}

export default function DeveloperPlaytest({ onExit }: { onExit: () => void }) {
  const saved = read<{ level: string; section: string; checkpoint: string }>(storageKey, { level: available[0].id, section: '', checkpoint: '' })
  const [level, setLevel] = useState(saved.level)
  const entry = available.find(item => item.id === level) ?? available[0]
  const course = entry.course!
  const [section, setSection] = useState(saved.section)
  const [checkpoint, setCheckpoint] = useState(saved.checkpoint)
  const [debug, setDebug] = useState(false)
  const debugRef = useRef(debug)
  debugRef.current = debug
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [paused, setPaused] = useState(false)
  const [start, setStart] = useState<PlaytestStart>({ spawn: course.start, checkpoint: -1 })
  const [session, setSession] = useState(0)
  const [diagnostics, setDiagnostics] = useState<Diagnostics>(() => read(reportKey, {}))
  const diagnosticsRef = useRef(diagnostics)
  const currentRef = useRef({ checkpoint: -1, started: 0 })
  const initialRef = useRef(start)
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<Factory | null>(null)
  const game = useRef<Phaser.Game | null>(null)

  function updateReport(update: (records: Diagnostics) => void) {
    const records = structuredClone(diagnosticsRef.current)
    update(records)
    diagnosticsRef.current = records
    setDiagnostics(records)
    save(reportKey, records)
  }
  function key(index: number) { return course.id + ' / ' + intervalName(course, index) }
  function begin(point: PlaytestStart) {
    audio.unlock()
    setError('')
    setPaused(false)
    initialRef.current = point
    setStart(point)
    currentRef.current = { checkpoint: point.checkpoint, started: 0 }
    updateReport(records => { const item = records[key(point.checkpoint)] ??= blank(); item.attempts++ })
    setRunning(true)
    setSession(value => value + 1)
  }

  useEffect(() => {
    if (!running || !host.current) return
    let disposed = false
    const parent = host.current
    void Promise.all([import('phaser'), import('../game/scenes/Factory.ts'), import('../config/gameConfig.ts')]).then(async ([{ default: Phaser }, { Factory }, { gameView }]) => {
      await ensureGameFonts()
      if (disposed) return
      const event = (event: DevEvent) => {
        if (event.type === 'death') {
          updateReport(records => {
            const item = records[key(event.checkpoint)] ??= blank()
            item.deaths++; item.attempts++
            const cause = event.hazard ?? 'fall'
            item.causes[cause] = (item.causes[cause] ?? 0) + 1
            const position = Math.round(event.x / 20) * 20 + ', ' + Math.round(event.y / 20) * 20
            item.positions[position] = (item.positions[position] ?? 0) + 1
          })
          currentRef.current.started = event.time
        } else {
          updateReport(records => {
            const item = records[key(currentRef.current.checkpoint)] ??= blank()
            item.clears++; item.times.push(Math.round(event.time - currentRef.current.started))
            if (event.type === 'checkpoint') (records[key(event.checkpoint)] ??= blank()).attempts++
          })
          currentRef.current = { checkpoint: event.checkpoint, started: event.time }
        }
      }
      const factory = new Factory(course, {
        hud: () => {}, published: () => {}, finished: () => setRunning(false),
        pause: () => setPaused(value => !value), restart: () => begin(initialRef.current),
        audio, shake: () => false, dev: { ...start, debug: () => debugRef.current, event },
      })
      scene.current = factory
      parent.focus()
      game.current = new Phaser.Game({
        type: Phaser.AUTO, parent, width: gameView.width, height: gameView.height, backgroundColor: '#0b1022',
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, fps: 120 } },
        input: { keyboard: false, mouse: false, touch: false }, scene: factory,
      })
    }).catch(() => setError('Unable to initialize the game.'))
    return () => { disposed = true; scene.current = null; game.current?.destroy(true); game.current = null }
  }, [running, session, course])

  useEffect(() => { scene.current?.setPaused(paused) }, [paused])
  useEffect(() => { save(storageKey, { level, section, checkpoint }) }, [level, section, checkpoint])

  function launch(kind: 'section' | 'checkpoint' | 'level') {
    try {
      const point = kind === 'checkpoint' ? checkpointStart(course, checkpoint) : kind === 'section' ? sectionStart(course, section) : { spawn: course.start, checkpoint: -1 }
      begin(point)
    } catch (e) { setError(e instanceof Error ? e.message : 'Invalid start') }
  }

  function report() {
    const lines = ['Big Lazy playtest report', 'Level: ' + course.name + ' (' + course.id + ')']
    for (const [name, item] of Object.entries(diagnostics).filter(([name]) => name.startsWith(course.id + ' / '))) {
      const checkpointId = name.slice(name.indexOf(' / ') + 3)
      const point = course.checkpoints.find(cp => cp.id === checkpointId)
      const section = course.sections.find(s => point && point.x >= s.x && point.x < s.x + s.width)
      lines.push('', 'Interval from: ' + checkpointId, 'Section: ' + (section?.id ?? 'level-start'),
        'Attempts: ' + item.attempts + ' | Deaths: ' + item.deaths + ' | Clears: ' + item.clears,
        'Clear times (ms): ' + (item.times.join(', ') || 'none'),
        'Death causes: ' + (Object.entries(item.causes).map(([name, count]) => name + ' (' + count + ')').join(', ') || 'none'),
        'Death positions (20px buckets): ' + (Object.entries(item.positions).map(([name, count]) => name + ' (' + count + ')').join(', ') || 'none'))
    }
    return lines.join('\n')
  }
  async function copy() {
    try { await navigator.clipboard.writeText(report()); setStatus('Playtest report copied.') }
    catch { setStatus(report()) }
  }

  return <main className="shell">
    <header className="mast"><strong>Developer Playtest</strong><span className="course-label">Local development</span><button className="quiet" onClick={onExit}>Exit</button></header>
    <section className="panel dev-controls">
      <label>Level <select value={entry.id} onChange={event => { setLevel(event.target.value); setSection(''); setCheckpoint(''); setRunning(false) }}>{available.map(item => <option key={item.id} value={item.id}>{item.name} ({item.status})</option>)}</select></label>
      <label>Section <select value={section} onChange={event => setSection(event.target.value)}><option value="">Select section</option>{course.sections.map(item => <option value={item.id} key={item.id}>{item.name ?? item.id}</option>)}</select></label>
      <label>Checkpoint <select value={checkpoint} onChange={event => setCheckpoint(event.target.value)}><option value="">Select checkpoint</option>{course.checkpoints.map(item => <option value={item.id} key={item.id}>{item.name ?? item.id}</option>)}</select></label>
      <div className="dev-actions">
        <button className="primary" onClick={() => launch('level')}>Start level</button>
        <button className="secondary" disabled={!section} onClick={() => launch('section')}>Start section</button>
        <button className="secondary" disabled={!checkpoint} onClick={() => launch('checkpoint')}>Start checkpoint</button>
        <button className="secondary" disabled={!running} onClick={() => begin({ spawn: currentRef.current.checkpoint < 0 ? initialRef.current.spawn : checkpointStart(course, course.checkpoints[currentRef.current.checkpoint].id).spawn, checkpoint: currentRef.current.checkpoint })}>Restart interval</button>
        <button className="secondary" disabled={!running || !section} onClick={() => launch('section')}>Restart section</button>
        <button className="quiet" onClick={() => setDebug(value => !value)}>Debug {debug ? 'on' : 'off'}</button>
        <button className="quiet" onClick={() => window.location.reload()}>Reload configuration</button>
        {running && <button className="quiet" onClick={() => setRunning(false)}>Stop run</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
    {running && <div className="game-frame"><div className="game-viewport" ref={host} tabIndex={-1} />{paused && <div className="overlay"><button className="primary" onClick={() => setPaused(false)}>Resume</button></div>}</div>}
    <section className="panel dev-report"><h2>Playtest diagnostics</h2><pre>{report()}</pre>
      <div className="dev-actions"><button className="secondary" onClick={copy}>Copy Playtest Report</button>
        <button className="quiet" onClick={() => { diagnosticsRef.current = {}; setDiagnostics({}); save(reportKey, {}) }}>Reset diagnostics</button></div>
      {status && <p role="status">{status}</p>}
    </section>
  </main>
}
