export type TutorialKey = 'A' | 'D' | 'LEFT' | 'RIGHT' | 'SPACE' | 'W' | 'UP' | 'S' | 'DOWN'
export type TutorialLesson = { number: number; title: string; instruction: string; controls: TutorialKey[]; panel: Point; panelWidth?: number; panelDepth?: number; hint?: string }
type Completion = { title: string; subtitle: string }
export type Point = { x: number; y: number }
export type Motion = { dx: number; dy: number; period: number; phase?: number; endpointPause?: number; curve?: 'cosine' | 'linear' }
type Named = Point & { id: string }
export type Platform = Named & { w: number; h: number; kind: 'solid' | 'oneway' | 'wall' | 'moving' | 'vanish'; motion?: Motion; disappearDelay?: number; reappearDelay?: number; warningDuration?: number; resetOnDeath?: boolean; visualVariant?: 'solid' | 'moving' | 'vanish' | 'oneway' | 'wall' }
export type Hazard = Named & { w: number; h: number; kind: 'spike' | 'laser'; motion?: Motion; enabled?: boolean; timing?: { active: number; inactive: number; warning?: number; phase?: number } }
export type Pickup = Named & { kind: 'clip' | 'milk'; enabled?: boolean; bobAmplitude?: number; bobPeriod?: number }
export type Decoration = Named & { kind: 'racks' | 'reactor' | 'monitors' | 'camera' | 'cables' | 'crates'; scale?: number; alpha?: number; parallax?: number }
export type Background = { spacing: number; parallax: number; color: string }
export type CheckpointConfig = { id: string; name: string; x: number; y: number; enabled?: boolean; respawn?: Point; activation?: { x: number; y: number }; notes?: string; tutorial?: TutorialLesson }
type Section = { id: string; width: number; solids: Platform[]; hazards: Hazard[]; pickups: Pickup[]; checkpoint?: Point; checkpoints?: CheckpointConfig[]; sign: string; tutorial?: TutorialLesson; name?: string; difficulty?: number; skills?: string[]; notes?: string; spawn?: Point; verticalBounds?: { top: number; bottom: number }; decorations?: Decoration[] }
type Layout = { pursuit?: { speed: number; lead: number; delay: number }; id: string; name: string; version: number; height: number; start: Point; finish: Point; background: Background[]; completion?: Completion; sections: Section[] }
type SectionMarker = { id: string; x: number; width: number; sign: string; tutorial?: TutorialLesson; name?: string; difficulty?: number; skills?: string[]; notes?: string; spawn?: Point; verticalBounds?: { top: number; bottom: number } }
export type Course = Omit<Layout, 'sections'> & {
  width: number; sections: SectionMarker[]; platforms: Platform[]; hazards: Hazard[]; pickups: Pickup[]; checkpoints: Checkpoint[]; decorations: Decoration[]; warnings: string[]
}
export type Checkpoint = Named & { lesson?: TutorialLesson; name?: string; respawn?: Point; activation?: { x: number; y: number }; notes?: string }
const tutorialKeys = new Set<TutorialKey>(['A', 'D', 'LEFT', 'RIGHT', 'SPACE', 'W', 'UP', 'S', 'DOWN'])

export function loadCourse(value: unknown): Course {
  const level = value as Layout
  const fail = (path: string, message: string): never => { throw new Error('Course ' + path + ': ' + message) }
  const positive = (n: number) => Number.isFinite(n) && n > 0
  const ids = new Set<string>()
  function unique(id: string, path: string) {
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || ids.has(id)) fail(path, 'missing, malformed, or duplicate ID ' + id)
    ids.add(id)
  }
  function point(p: Point, width: number, path: string) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > width || p.y < 0 || p.y > level.height) {
      fail(path, 'coordinates lie outside the section')
    }
  }
  if (!level || !Number.isInteger(level.version) || !positive(level.version) || !positive(level.height)
    || typeof level.name !== 'string' || !Array.isArray(level.sections) || !level.sections.length || !Array.isArray(level.background)) {
    fail('header', 'expected name, positive height and integer version, background layers, and sections')
  }
  if (level.pursuit && (!positive(level.pursuit.speed) || !positive(level.pursuit.lead) || !Number.isFinite(level.pursuit.delay) || level.pursuit.delay < 0)) fail('pursuit', 'expected positive speed and lead, and a nonnegative delay')
  unique(level.id, 'header')
  for (const layer of level.background) {
    if (!layer || !positive(layer.spacing) || !Number.isFinite(layer.parallax) || layer.parallax < 0 || layer.parallax > 1
      || !/^#[a-f0-9]{6}$/i.test(layer.color)) fail('background', 'expected spacing, parallax between 0 and 1, and a hex color')
  }
  let offset = 0
  const sections: SectionMarker[] = [], platforms: Platform[] = [], hazards: Hazard[] = []
  const pickups: Pickup[] = [], checkpoints: Checkpoint[] = [], decorations: Decoration[] = []
  const lessonNumbers = new Set<number>()
  const warnings: string[] = []
  const label = (text: unknown) => typeof text === 'string' && !!text.trim()
  if (level.completion && (!label(level.completion.title) || !label(level.completion.subtitle))) {
    fail('completion', 'expected a title and subtitle')
  }
  for (const section of level.sections) {
    const path = section?.id ?? 'section'
    if (!section || !positive(section.width) || typeof section.sign !== 'string' || !Array.isArray(section.solids)
      || !Array.isArray(section.hazards) || !Array.isArray(section.pickups)) fail(path, 'expected width, sign, and entity arrays')
    unique(section.id, path)
    if (section.difficulty !== undefined && (!Number.isInteger(section.difficulty) || section.difficulty < 1 || section.difficulty > 10)) fail(path, 'difficulty must be 1–10')
    if (section.skills !== undefined && (!Array.isArray(section.skills) || section.skills.some(skill => typeof skill !== 'string' || !skill.trim()))) fail(path, 'invalid skills')
    if (section.checkpoints !== undefined && !Array.isArray(section.checkpoints)) fail(path, 'checkpoints must be an array')
    if (section.spawn) point(section.spawn, section.width, path + '.spawn')
    if (section.verticalBounds && (!Number.isFinite(section.verticalBounds.top) || !Number.isFinite(section.verticalBounds.bottom) || section.verticalBounds.top < 0 || section.verticalBounds.bottom > level.height || section.verticalBounds.top >= section.verticalBounds.bottom)) fail(path, 'invalid vertical bounds')
    const checkpointStart = checkpoints.length
    function makeLesson(lesson: TutorialLesson, anchor: Point, id: string): TutorialLesson {
      if (!Number.isInteger(lesson.number) || lesson.number < 1 || lessonNumbers.has(lesson.number)
        || !label(lesson.title) || !label(lesson.instruction) || lesson.hint !== undefined && !label(lesson.hint)
        || lesson.panelWidth !== undefined && (!Number.isFinite(lesson.panelWidth) || lesson.panelWidth < 220 || lesson.panelWidth > 600)
        || lesson.panelDepth !== undefined && (!Number.isFinite(lesson.panelDepth) || lesson.panelDepth < 0 || lesson.panelDepth > 20)
        || !Array.isArray(lesson.controls) || !lesson.controls.every(key => tutorialKeys.has(key))) {
        fail(id + '.tutorial', 'expected a unique lesson number, title, text, and valid controls')
      }
      const panel = { x: anchor.x + (lesson.panel?.x ?? NaN), y: anchor.y + (lesson.panel?.y ?? NaN) }
      point(panel, section.width, id + '.tutorial.panel')
      lessonNumbers.add(lesson.number)
      return { ...lesson, panel: { x: panel.x + offset, y: panel.y } }
    }
    if (section.tutorial && !section.checkpoint) fail(path + '.tutorial', 'expected a checkpoint')
    const tutorial = section.tutorial && section.checkpoint ? makeLesson(section.tutorial, section.checkpoint, path) : undefined
    sections.push({ id: section.id, x: offset, width: section.width, sign: section.sign, tutorial, name: section.name, difficulty: section.difficulty, skills: section.skills, notes: section.notes, spawn: section.spawn && { x: section.spawn.x + offset, y: section.spawn.y }, verticalBounds: section.verticalBounds })
    function box(entity: Platform | Hazard, kinds: string[]) {
      const id = entity?.id ?? path
      point(entity, section.width, id)
      unique(id, path)
      if (!kinds.includes(entity.kind) || !positive(entity.w) || !positive(entity.h)) fail(id, 'invalid kind or bounds')
      point({ x: entity.x + entity.w, y: entity.y + entity.h }, section.width, id)
      if (entity.kind === 'moving' && !entity.motion) fail(id, 'moving platforms require a path')
      if ('disappearDelay' in entity && (entity.kind !== 'vanish' || typeof entity.disappearDelay !== 'number' || !positive(entity.disappearDelay))) fail(id, 'invalid disappearDelay')
      if ('reappearDelay' in entity && (entity.kind !== 'vanish' || typeof entity.reappearDelay !== 'number' || !positive(entity.reappearDelay))) fail(id, 'invalid reappearDelay')
      if ('resetOnDeath' in entity && (entity.kind !== 'vanish' || typeof entity.resetOnDeath !== 'boolean')) fail(id, 'invalid resetOnDeath')
      if ('warningDuration' in entity && (entity.kind !== 'vanish' || typeof entity.warningDuration !== 'number' || !Number.isFinite(entity.warningDuration) || entity.warningDuration < 0 || entity.warningDuration > (entity.disappearDelay ?? 330))) fail(id, 'invalid warning duration')
      if ('visualVariant' in entity && entity.visualVariant !== undefined && !['solid', 'moving', 'vanish', 'oneway', 'wall'].includes(entity.visualVariant)) fail(id, 'invalid visual variant')
      if (entity.motion) {
        if (!positive(entity.motion.period) || !Number.isFinite(entity.motion.dx) || !Number.isFinite(entity.motion.dy)
          || !['moving', 'laser', 'spike'].includes(entity.kind)
          || (entity.motion.phase !== undefined && (!Number.isFinite(entity.motion.phase) || entity.motion.phase < 0 || entity.motion.phase >= 1))
          || (entity.motion.endpointPause !== undefined && (!Number.isFinite(entity.motion.endpointPause) || entity.motion.endpointPause < 0 || entity.motion.endpointPause * 2 >= entity.motion.period))
          || (entity.motion.curve !== undefined && !['cosine', 'linear'].includes(entity.motion.curve))) fail(id, 'invalid motion path')
        point({ x: entity.x + entity.motion.dx, y: entity.y + entity.motion.dy }, section.width, id)
        point({ x: entity.x + entity.motion.dx + entity.w, y: entity.y + entity.motion.dy + entity.h }, section.width, id)
      }
    }
    for (const solid of section.solids) {
      box(solid, ['solid', 'oneway', 'wall', 'moving', 'vanish'])
      platforms.push({ ...solid, x: solid.x + offset })
    }
    for (const hazard of section.hazards) {
      box(hazard, ['spike', 'laser'])
      if (hazard.enabled !== undefined && typeof hazard.enabled !== 'boolean') fail(hazard.id, 'invalid enabled state')
      if (hazard.timing && (!positive(hazard.timing.active) || !positive(hazard.timing.inactive) || (hazard.timing.warning !== undefined && (!Number.isFinite(hazard.timing.warning) || hazard.timing.warning < 0 || hazard.timing.warning > hazard.timing.inactive)) || (hazard.timing.phase !== undefined && (!Number.isFinite(hazard.timing.phase) || hazard.timing.phase < 0 || hazard.timing.phase >= 1)))) fail(hazard.id, 'invalid hazard timing')
      if (hazard.enabled !== false) hazards.push({ ...hazard, x: hazard.x + offset })
    }
    for (const item of section.pickups) {
      point(item, section.width, item?.id ?? path)
      unique(item.id, path)
      if (!['clip', 'milk'].includes(item.kind)) fail(item.id, 'invalid collectible kind')
      if (item.enabled !== undefined && typeof item.enabled !== 'boolean') fail(item.id, 'invalid enabled state')
      if (item.bobAmplitude !== undefined && (!Number.isFinite(item.bobAmplitude) || item.bobAmplitude < 0)) fail(item.id, 'invalid bob amplitude')
      if (item.bobPeriod !== undefined && !positive(item.bobPeriod)) fail(item.id, 'invalid bob period')
      if (item.enabled !== false) pickups.push({ ...item, x: item.x + offset })
    }
    if (section.checkpoint) {
      point(section.checkpoint, section.width, path)
      const id = section.id + '-autosave'
      unique(id, path)
      checkpoints.push({ ...section.checkpoint, id, x: section.checkpoint.x + offset, lesson: tutorial })
    }
    for (const save of section.checkpoints ?? []) {
      point(save, section.width, path + '.checkpoint')
      unique(save.id, path)
      if (!label(save.name) || (save.enabled !== undefined && typeof save.enabled !== 'boolean')) fail(save.id, 'invalid checkpoint name or enabled state')
      if (save.respawn) point(save.respawn, section.width, save.id + '.respawn')
      if (save.activation && (!positive(save.activation.x) || !positive(save.activation.y))) fail(save.id, 'activation bounds must be positive')
      const lesson = save.tutorial ? makeLesson(save.tutorial, save, save.id) : undefined
      if (save.enabled !== false) checkpoints.push({ ...save, lesson, x: save.x + offset, respawn: save.respawn && { x: save.respawn.x + offset, y: save.respawn.y } })
    }
    if (section.decorations !== undefined && !Array.isArray(section.decorations)) fail(path, 'decorations must be an array')
    for (const item of section.decorations ?? []) {
      point(item, section.width, path + '.decoration'); unique(item.id, path)
      if (!['racks', 'reactor', 'monitors', 'camera', 'cables', 'crates'].includes(item.kind) || (item.scale !== undefined && !positive(item.scale)) || (item.alpha !== undefined && (!Number.isFinite(item.alpha) || item.alpha < 0 || item.alpha > 1)) || (item.parallax !== undefined && (!Number.isFinite(item.parallax) || item.parallax < 0 || item.parallax > 1))) fail(item.id, 'invalid decoration')
      decorations.push({ ...item, x: item.x + offset })
    }
    const ordered = checkpoints.splice(checkpointStart).sort((a, b) => a.x - b.x)
    checkpoints.push(...ordered)
    offset += section.width
  }
  const last = sections[sections.length - 1]
  point(level.start, sections[0].width, 'start')
  point(level.finish, last.width, 'finish')
  for (const save of checkpoints) {
    const spawn = save.respawn ?? save
    if (!platforms.some(tile => tile.kind !== 'moving' && tile.kind !== 'vanish' && Math.abs(tile.y - spawn.y) < 0.1 && spawn.x - 12.5 >= tile.x && spawn.x + 12.5 <= tile.x + tile.w)) warnings.push(save.id + ': respawn has no stable support')
    if (hazards.some(h => !h.motion && spawn.x + 12.5 > h.x && spawn.x - 12.5 < h.x + h.w && spawn.y > h.y && spawn.y - 34 < h.y + h.h)) warnings.push(save.id + ': respawn overlaps hazard')
  }
  return { ...level, warnings, decorations, width: offset, finish: { ...level.finish, x: last.x + level.finish.x }, sections, platforms, hazards, pickups, checkpoints }
}

export function motionOffset(motion: Motion | undefined, ms: number): Point {
  if (!motion) return { x: 0, y: 0 }
  const phase = ((ms / motion.period + (motion.phase ?? 0)) % 1 + 1) % 1
  const pause = (motion.endpointPause ?? 0) / motion.period
  const travel = (1 - 2 * pause) / 2
  const leg = phase < travel ? phase / travel : phase < travel + pause ? 1 : phase < 2 * travel + pause ? 1 - (phase - travel - pause) / travel : 0
  const t = motion.curve === 'linear' ? leg : (1 - Math.cos(leg * Math.PI)) * 0.5
  return { x: motion.dx * t, y: motion.dy * t }
}


export function hazardState(hazard: Hazard, ms: number): 'active' | 'warning' | 'inactive' {
  if (!hazard.timing) return 'active'
  const { active, inactive, warning = 0, phase = 0 } = hazard.timing
  const period = active + inactive
  const time = ((ms + phase * period) % period + period) % period
  return time < active ? 'active' : time >= period - warning ? 'warning' : 'inactive'
}
