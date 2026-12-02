/** Loads the display/body fonts before Phaser creates its canvas text. */
export async function ensureGameFonts(): Promise<void> {
  if (!('fonts' in document) || !document.fonts) return
  const fontSet = document.fonts
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.all([
        fontSet.load('400 24px "Bungee"', 'BIG LAZY PUBLISH'),
        fontSet.load('400 20px "Nunito Sans"', 'Instructions and supporting text'),
        fontSet.load('700 20px "Nunito Sans"', 'Checkpoint active'),
      ]).then(() => fontSet.ready).catch(() => undefined),
      new Promise<void>(resolve => { timeout = setTimeout(resolve, 2500) }),
    ])
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}
