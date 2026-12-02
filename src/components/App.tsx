import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { art, artUrl } from '../game/art/manifest.ts'
import type { Course } from '../game/level/course.ts'
import { levels, shutdownTrial, shutdownHard, type LevelEntry } from '../game/level/catalog.ts'
import { completeLevel, levelStatus, readCampaign, resetCampaign, writeCampaign } from '../game/level/campaign.ts'
import { GameAudio } from '../game/systems/audio.ts'
import { formatTime, readRecord, saveRecord, type Run } from '../utils/records.ts'
import type { Factory } from '../game/scenes/Factory.ts'
import { ensureGameFonts } from '../utils/fonts.ts'

const audio = new GameAudio()
const assetBase = import.meta.env.BASE_URL + 'assets/'

function MusicControls() {
  const player = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(() => preference('music-muted', false))
  const [volume, setVolume] = useState(() => {
    try {
      const saved = localStorage.getItem('big-lazy-ui-music-volume')
      const value = saved === null ? 0.35 : Number(saved)
      return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.35
    } catch { return 0.35 }
  })
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    const element = player.current
    if (!element) return
    element.volume = volume
    element.muted = muted
    try {
      localStorage.setItem('big-lazy-ui-music-volume', String(volume))
      localStorage.setItem('big-lazy-ui-music-muted', JSON.stringify(muted))
    } catch { /* Music works without storage. */ }
    if (muted) { element.pause(); setBlocked(false); return }
    const start = () => { void element.play().then(() => setBlocked(false)).catch(() => setBlocked(true)) }
    start()
    window.addEventListener('pointerdown', start, { once: true })
    window.addEventListener('keydown', start, { once: true })
    return () => {
      window.removeEventListener('pointerdown', start)
      window.removeEventListener('keydown', start)
    }
  }, [muted, volume])

  return <div className="music-controls">
    <audio ref={player} src={assetBase + 'audio/music4.mp3'} loop preload="metadata" />
    <button className="quiet" aria-pressed={!muted} onClick={() => { if (blocked && !muted) { void player.current?.play().then(() => setBlocked(false)).catch(() => setBlocked(true)) } else setMuted(value => !value) }}>{muted ? 'Music off' : blocked ? 'Start music' : 'Music on'}</button>
    <label>Volume <input aria-label="Music volume" type="range" min="0" max="1" step="0.01" value={volume} onChange={event => setVolume(Number(event.target.value))} /></label>
  </div>
}

function Branding({ onClick }: { onClick?: () => void }) {
  const content = <><img src={assetBase + 'branding/logo.jpg'} alt="" /><span>BushAI</span></>
  return onClick
    ? <button className="branding branding-home" aria-label="Return to Level Select" title="Return to Level Select" onClick={onClick}>{content}</button>
    : <div className="branding">{content}</div>
}

const developerOverride = import.meta.env.DEV && new URLSearchParams(location.search).get('dev') === '1'
const DeveloperPlaytest = developerOverride ? lazy(() => import('./DeveloperPlaytest.tsx')) : null

function preference(key: string, fallback: boolean) {
  try { return JSON.parse(localStorage.getItem('big-lazy-ui-' + key) ?? String(fallback)) === true }
  catch { return fallback }
}

function Controls() {
  return <div className="controls">
    <div><kbd>A</kbd><kbd>D</kbd><span>Move</span></div>
    <div><kbd>SPACE</kbd><span>Jump twice in air</span></div>
    <div><kbd>S</kbd><span>Drop through</span></div>
    <div><kbd>R</kbd><span>Restart</span></div>
    <div><kbd>ESC</kbd><span>Pause</span></div>
    <p>Arrow keys also work. Hold jump for height. Hold toward a wall to slide. Press jump to kick away, then steer toward the other wall.</p>
  </div>
}

function FactoryArt() {
  return <div className="factory-art" aria-hidden="true" style={{ backgroundImage: `linear-gradient(90deg, #10182a 5%, #10182ae8 45%, #10182a66 100%), url("${assetBase}branding/banner-backdrop.jpg")` }}>
    <img className="art-skyline" src={artUrl(art.background.city)} alt="" />
    <div className="art-rail rail-one" /><div className="art-rail rail-two" />
    <div className="rack rack-one" /><div className="rack rack-two" /><div className="rack rack-three" />
    <div className="art-tile tile-one" /><div className="art-tile tile-two" /><div className="art-tile tile-three" />
    <div className="art-clip clip-one">▶</div><div className="art-clip clip-two">▶</div>
    <img className="art-mook" src={artUrl(art.portrait)} alt="" />
    <div className="art-laser" />
  </div>
}

export function App() {
  return <><MusicControls /><AppContent /></>
}

function AppContent() {
  const [campaign, setCampaign] = useState(() => readCampaign(levels))
  const [selected, setSelected] = useState<LevelEntry | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [developer, setDeveloper] = useState(false)
  const officialLevels = levels.filter(item => item.status === 'published' && !item.tutorial)
  const campaignComplete = officialLevels.length === 4 && officialLevels.every(item => !!campaign.completed[item.id])

  if (developer && DeveloperPlaytest) return <Suspense fallback={<p>Loading playtest tools…</p>}><DeveloperPlaytest onExit={() => setDeveloper(false)} /></Suspense>

  function select(entry: LevelEntry) {
    const status = levelStatus(entry, campaign)
    if (!entry.course || !['unlocked', 'completed'].includes(status)) return
    audio.unlock()
    const next = { ...campaign, lastSelected: entry.id, lastPlayed: entry.id }
    writeCampaign(next)
    setCampaign(next)
    setSelected(entry)
  }

  if (selected?.course) return <CourseApp key={selected.id} course={selected.course} entry={selected}
    onComplete={run => setCampaign(previous => {
      if ([shutdownTrial.id, shutdownHard.id].includes(selected.id)) return previous
      const next = completeLevel(previous, selected, run)
      writeCampaign(next)
      return next
    })}
    onMenu={() => setSelected(null)}
    onNext={() => {
      const next = levels.find(entry => entry.order > selected.order && ['unlocked', 'completed'].includes(levelStatus(entry, campaign)))
      if (next) select(next)
    }}
    hasNext={!([shutdownTrial.id, shutdownHard.id].includes(selected.id)) && levels.some(entry => entry.order > selected.order && ['unlocked', 'completed'].includes(levelStatus(entry, campaign)))} campaignComplete={campaignComplete} />

  const official = officialLevels
  return <main className="shell">
    <header className="mast"><Branding /><span className="course-label">Level Select</span></header>
    <section className="hero-panel select-hero"><FactoryArt /><div className="hero-content">
      <p className="overline">BushAI presents</p><h1>BIG LAZY<span>THE GRIND</span></h1>
      <p className="tagline">They call him lazy. Prove them wrong.</p>
    </div></section>
    <section className="level-select">
      <div className="select-heading"><h2>Choose a level</h2><span>{official.filter(entry => campaign.completed[entry.id]).length} / {official.length} campaign levels complete</span></div>
      {levels.filter(entry => entry.status !== 'draft').map(entry => {
        const status = levelStatus(entry, campaign)
        const record = readRecord(entry.id, entry.recordVersion)
        const playable = status === 'unlocked' || status === 'completed'
        return <article className="panel level-card" key={entry.id}>
          <div className="level-card-main"><p className="overline">{entry.tutorial ? 'Tutorial' : 'Level ' + entry.number} · Difficulty {entry.difficulty}/10</p>
            <h3>{entry.name}</h3><p>{entry.description}</p>
            {status === 'locked' && <p>Complete {entry.prerequisites.map(id => levels.find(item => item.id === id)?.name ?? id).join(', ')} to unlock.</p>}
            <span className="level-status">{status === 'coming-soon' ? 'Coming Soon' : status}</span>
          </div>
          <div className="level-card-records">{record ? <dl>
            <div><dt>Best time</dt><dd>{formatTime(record.fastest)}</dd></div><div><dt>Deaths</dt><dd>{record.fewestDeaths}</dd></div>
            <div><dt>Clips</dt><dd>{record.mostClips}</dd></div><div><dt>Milk</dt><dd>{record.mostMilk}</dd></div>
          </dl> : <p>No personal best yet</p>}</div>
          <button className={playable ? 'primary' : 'secondary'} disabled={!playable} onClick={() => select(entry)}>{status === 'completed' ? 'Replay' : status === 'coming-soon' ? 'Coming Soon' : status === 'locked' ? 'Locked' : 'Play'}</button>
        </article>
      })}
      <div className="select-heading experimental-heading"><h2>Experimental game types</h2><span>Available anytime</span></div>
      {[shutdownTrial, shutdownHard].map((entry, index) => <article className="panel level-card" key={entry.id}>
        <div className="level-card-main"><p className="overline">Shutdown chase ? {index === 0 ? 'Easy' : 'Hard'}</p><h3>{entry.name}</h3><p>{entry.description}</p></div>
        <button className="primary" onClick={() => select(entry)}>Play</button>
      </article>)}
      <div className="reset-progress">{confirmReset ? <><span>Reset campaign progress? Personal records will remain.</span>
        <button className="secondary" onClick={() => { setCampaign(resetCampaign()); setConfirmReset(false) }}>Confirm reset</button>
        <button className="quiet" onClick={() => setConfirmReset(false)}>Cancel</button></> :
        <button className="quiet" onClick={() => setConfirmReset(true)}>Reset campaign progress</button>}</div>
    </section>
    <section className="panel"><h2>Controls</h2><Controls />{DeveloperPlaytest && <button className="quiet dev-entry" onClick={() => setDeveloper(true)}>Developer Playtest</button>}</section>
  </main>
}

function CourseApp({ course, entry, onComplete, onMenu, onNext, hasNext, campaignComplete }: {
  course: Course; entry: LevelEntry; onComplete: (run: Run) => void; onMenu: () => void; onNext: () => void; hasNext: boolean; campaignComplete: boolean
}) {
  const campaignLevels = levels.filter(item => item.status === 'published' && !item.tutorial)
  const campaignClips = campaignLevels.reduce((sum, item) => sum + (readRecord(item.id, item.recordVersion)?.mostClips ?? 0), 0)
  const campaignMilk = campaignLevels.reduce((sum, item) => sum + (readRecord(item.id, item.recordVersion)?.mostMilk ?? 0), 0)
  const campaignClipTotal = campaignLevels.reduce((sum, item) => sum + (item.course?.pickups.filter(pickup => pickup.kind === 'clip').length ?? 0), 0)
  const campaignMilkTotal = campaignLevels.reduce((sum, item) => sum + (item.course?.pickups.filter(pickup => pickup.kind === 'milk').length ?? 0), 0)
  const clips = course.pickups.filter(item => item.kind === 'clip').length
  const milk = course.pickups.length - clips
  const lessons = course.checkpoints.flatMap(checkpoint => checkpoint.lesson ? [checkpoint.lesson] : [])
  const empty: Run = { time: 0, deaths: 0, clips: 0, totalClips: clips, milk: 0, totalMilk: milk, progress: 0, lesson: lessons[0]?.number }
  const completion = course.completion ?? { title: 'CONTENT PUBLISHED', subtitle: '' }
  const [screen, setScreen] = useState<'menu' | 'game' | 'results'>('game')
  const [runId, setRunId] = useState(0)
  const [run, setRun] = useState(empty)
  const [paused, setPaused] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [muted, setMuted] = useState(() => preference('muted', false))
  const [shake, setShake] = useState(() => preference('shake', true))
  const [records, setRecords] = useState(() => readRecord(course.id, entry.recordVersion))
  const [comparison, setComparison] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const [failure, setFailure] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<Factory | null>(null)
  const gameSettings = useRef({ shake, paused })
  const canPause = useRef(true)
  gameSettings.current = { shake, paused }

  useEffect(() => {
    audio.muted = muted
    try {
      localStorage.setItem('big-lazy-ui-muted', JSON.stringify(muted))
      localStorage.setItem('big-lazy-ui-shake', JSON.stringify(shake))
    } catch { /* Settings are usable even if storage is disabled. */ }
  }, [muted, shake])

  useEffect(() => {
    if (screen !== 'game' || !host.current) return
    const parent = host.current
    let destroy: (() => void) | undefined
    let disposed = false
    void Promise.all([import('phaser'), import('../game/scenes/Factory.ts'), import('../config/gameConfig.ts')]).then(async ([{ default: Phaser }, { Factory }, { gameView }]) => {
      await ensureGameFonts()
      if (disposed) return
      const factory = new Factory(course, {
        hud: setRun,
        published: result => {
          canPause.current = false
          setPublishing(true)
          const { previous, updated } = saveRecord(course.id, entry.recordVersion, result)
          onComplete(result)
          setRecords(updated)
          setComparison(!previous ? 'First clear recorded' : result.time < previous.fastest ? 'New fastest time' :
            result.time === previous.fastest ? 'Matched your fastest time' : '+' + formatTime(result.time - previous.fastest) + ' from your fastest time')
        },
        finished: result => {
          setRun(result)
          setScreen('results')
        },
        pause: () => { if (canPause.current) setPaused(value => !value) },
        restart: () => { if (canPause.current) start() },
        audio,
        shake: () => gameSettings.current.shake,
      })
      const game = new Phaser.Game({
        type: Phaser.AUTO, parent, width: gameView.width, height: gameView.height, backgroundColor: '#0b1022',
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, fps: 120 } },
        input: { keyboard: false, mouse: false, touch: false },
        scene: factory,
      })
      scene.current = factory
      factory.setPaused(gameSettings.current.paused)
      destroy = () => game.destroy(true)
    }).catch(() => { if (!disposed) setFailure('The game could not initialize. Try restarting the course.') })
    return () => { disposed = true; scene.current = null; destroy?.() }
  }, [screen, runId, course])

  useEffect(() => {
    scene.current?.setPaused(paused)
    if (screen === 'game' && !paused) host.current?.focus()
  }, [paused, screen, runId])
  useEffect(() => {
    if (screen !== 'game') return
    const onBlur = () => { if (canPause.current) setPaused(true) }
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [screen])

  function start() {
    audio.unlock()
    canPause.current = true
    setPaused(false)
    setPublishing(false)
    setFailure('')
    setCopyStatus('')
    setRun(empty)
    setRunId(id => id + 1)
    setScreen('game')
  }

  function resume() {
    audio.unlock()
    setPaused(false)
    host.current?.focus()
  }

  async function copyResults() {
    const text = 'Big Lazy: The Grind • ' + course.name + ' | ' + formatTime(run.time) + ' | ' + run.deaths + ' deaths | ' + run.clips + '/' + run.totalClips + ' clips | ' + run.milk + '/' + run.totalMilk + ' milk • Presented by BushAI'
    try {
      await navigator.clipboard.writeText(text)
      setCopyStatus('Results copied')
    } catch {
      setCopyStatus(text)
    }
  }

  const lesson = lessons.find(item => item.number === run.lesson)
  const toggles = <div className="toggles">
    <button className="quiet" aria-pressed={!muted} onClick={() => setMuted(value => !value)}>Sound {muted ? 'off' : 'on'}</button>
    <button className="quiet" aria-pressed={shake} onClick={() => setShake(value => !value)}>Shake {shake ? 'on' : 'off'}</button>
  </div>

  return <main className={'shell screen-' + screen}>
    <header className="mast"><Branding onClick={screen === 'game' ? onMenu : undefined} /><span className="course-label">{course.name}</span>{screen === 'game' && <button className="quiet pause-button" aria-label="Pause game" disabled={publishing} onClick={() => setPaused(true)}>Pause</button>}</header>
    {screen === 'game' && <div className="game-nav"><button className="quiet game-home-button" onClick={onMenu}>HOME</button></div>}
    {screen === 'menu' && <>
      <section className="hero-panel">
        <FactoryArt />
        <div className="hero-content">
          <p className="overline">BushAI presents</p>
          <h1>BIG LAZY<span>THE GRIND</span></h1>
          <p className="tagline">They call him lazy. Prove them wrong.</p>
          <div className="course-options">
            <button className="primary" onClick={start}>{course.name}</button>
            
          </div>
        </div>
      </section>
      <div className="menu-bottom">
        <section className="panel"><h2>Controls</h2><Controls /></section>
        <section className="panel records"><h2>Personal bests</h2>
          {records && course.completion && <p className="certification">{completion.subtitle}</p>}
          <dl><div><dt>Time</dt><dd>{records ? formatTime(records.fastest) : '—'}</dd></div>
            <div><dt>Deaths</dt><dd>{records?.fewestDeaths ?? '—'}</dd></div><div><dt>Clips</dt><dd>{records ? records.mostClips + '/' + clips : '—'}</dd></div></dl>
          {records?.fastestAllClips !== undefined && <p>All clips · {formatTime(records.fastestAllClips)}</p>}
        </section>
      </div>
      <footer>{toggles}</footer>
    </>}
    {screen === 'game' && <>
      <div className="game-frame">
        <div className="hud">
          {lesson && <div className="lesson-hud"><span>TRAINING {String(lesson.number).padStart(2, '0')} / {String(lessons.length).padStart(2, '0')}</span><b>{lesson.title}</b></div>}
          <span><em>CLIPS</em> {run.clips}/{run.totalClips}</span><strong>{formatTime(run.time)}</strong><span><em>DEATHS</em> {run.deaths}</span><span><em>MILK</em> {run.milk}</span></div>
        <progress aria-label="Course progress" max={1} value={run.progress} />
        <div className="game-viewport" ref={host} tabIndex={-1} aria-label="Platforming course" />
        {publishing && <div className="publish-message" role="status"><div><span>{completion.title}</span>{completion.subtitle && <b>{completion.subtitle}</b>}</div></div>}
        {(paused || failure) && <div className="overlay"><section className="dialog" role="dialog" aria-modal="true" aria-label={failure ? 'Game error' : 'Paused'}>
          <h2>{failure ? 'Game error' : 'Paused'}</h2>
          {failure ? <p>{failure}</p> : <button autoFocus className="primary" onClick={resume}>Resume</button>}
          <button className="secondary" onClick={start}>Restart course</button>
          <button className="secondary" onClick={onMenu}>Return to Level Select</button>
          {toggles}
        </section></div>}
      </div>
      {lesson && <aside className="compact-lesson" aria-label={lesson.title}>
        <p>{lesson.instruction}</p>
        {lesson.controls.length > 0 && <div>{lesson.controls.map(key => <kbd key={key}>{key}</kbd>)}</div>}
        {lesson.hint && <small>{lesson.hint}</small>}
      </aside>}
      <div className="game-footer"><Controls /></div>
    </>}
    {screen === 'results' && <section className="result panel">
      <p className="overline">{course.name}</p><h1>{completion.title}</h1>
      {completion.subtitle && <p className="certified">{completion.subtitle}</p>}
      {campaignComplete && entry.number === 4 && <section className="campaign-finish"><strong>ALL LEVELS COMPLETED</strong><p>Who's lazy now?</p><p>{campaignLevels.length} campaign levels complete | Best collection across levels: {campaignClips}/{campaignClipTotal} clips, {campaignMilk}/{campaignMilkTotal} milk</p><ol>{campaignLevels.map(item => { const record = readRecord(item.id, item.recordVersion); return <li key={item.id}>{item.name}{record ? ` - ${formatTime(record.fastest)}, ${record.fewestDeaths} deaths` : ` - no record`}</li> })}</ol></section>}
      <div className="result-time">{formatTime(run.time)}</div><p className="comparison">{comparison}</p>
      <dl><div><dt>Deaths</dt><dd>{run.deaths}</dd></div><div><dt>Clips</dt><dd>{run.clips}/{run.totalClips}</dd></div><div><dt>Milk bottles</dt><dd>{run.milk}/{run.totalMilk}</dd></div></dl>
      <div className="result-actions"><button className="primary" onClick={start}>{course.completion ? 'Replay ' + course.name : 'Play Again'}</button><button className="secondary" onClick={onMenu}>Return to Level Select</button>{hasNext && <button className="secondary" onClick={onNext}>Next Level</button>}<button className="secondary" onClick={copyResults}>Copy Results</button></div>
      {copyStatus && <p className="copy-status" role="status">{copyStatus}</p>}
    </section>}
  </main>
}






