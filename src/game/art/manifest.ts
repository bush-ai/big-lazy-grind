export const art = {
  character: {
    idle: 'characters/mook-idle', runA: 'characters/mook-run-a', runB: 'characters/mook-run-b', runC: 'characters/mook-run-c',
    jump: 'characters/mook-jump', double: 'characters/mook-double', fall: 'characters/mook-fall', slide: 'characters/mook-slide',
    wallJump: 'characters/mook-wall-jump', land: 'characters/mook-land', death: 'characters/mook-death',
  },
  portrait: 'characters/portrait',
  platform: {
    deck: 'platforms/ground-deck', panels: 'platforms/ground-panels', floating: 'platforms/floating',
    wall: 'platforms/wall', wallPanel: 'platforms/wall-panel', oneWay: 'platforms/oneway',
    moving: 'platforms/moving', vanish: 'platforms/vanish',
  },
  hazard: { spikes: 'hazards/spike-strip', emitter: 'hazards/emitter', movingEmitter: 'hazards/moving-emitter', beam: 'hazards/beam' },
  pickup: { clip: 'collectibles/clip', milk: 'collectibles/milk' },
  checkpoint: { off: 'checkpoints/inactive', on: 'checkpoints/active' },
  goal: { off: 'goals/publish', on: 'goals/publish-active' },
  background: { sky: 'backgrounds/sky', city: 'backgrounds/city', factory: 'backgrounds/factory' },
  environment: {
    racks: 'environment/racks', reactor: 'environment/reactor', monitors: 'environment/monitors',
    camera: 'environment/camera', cables: 'environment/cables', crates: 'environment/crates',
  },
  effect: {
    jump: 'effects/jump', double: 'effects/double', land: 'effects/land', spark: 'effects/spark',
    energy: 'effects/energy', death: 'effects/death', complete: 'effects/complete',
  },
} as const

export function artUrl(key: string) {
  return import.meta.env.BASE_URL + 'assets/' + key + '.png'
}
