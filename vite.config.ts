import { defineConfig } from 'vite'

// GitHub Pages serves this repository beneath /big-lazy-grind/. Use an
// absolute base there so Phaser's runtime-loaded public textures resolve from
// the repository root even when the page URL is normalized by the browser.
// Keep local development at / so `npm run dev` works without a subpath.
const runtime = globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }
const base = runtime.process?.env?.GITHUB_ACTIONS === 'true' ? '/big-lazy-grind/' : '/'

export default defineConfig({ base })
