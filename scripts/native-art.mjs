import sharp from 'sharp'
import { readdir, writeFile } from 'node:fs/promises'
const android = 'android/app/src/main/res/'
const ios = 'ios/App/App/Assets.xcassets/'
async function draw(width, height, size, transparent = false) {
  const mark = await sharp('public/mark.svg').resize(Math.round(size)).png().toBuffer()
  const base = sharp({
    create: { width, height, channels: 4, background: transparent ? '#ffffff00' : '#faf9f6' },
  })
  return base
    .composite([{ input: mark }])
    .png()
    .toBuffer()
}
for (const path of await readdir(android)) {
  const folder = android + path + '/'
  if (path.startsWith('mipmap-') && !path.includes('anydpi')) {
    for (const file of await readdir(folder)) {
      if (!file.endsWith('.png')) continue
      const { width: w } = await sharp(folder + file).metadata()
      const adaptive = file.includes('foreground')
      await writeFile(folder + file, await draw(w, w, w * (adaptive ? 0.61 : 0.77), adaptive))
    }
  }
  if (path.startsWith('drawable') && (await readdir(folder)).includes('splash.png')) {
    const file = folder + 'splash.png'
    const { width, height } = await sharp(file).metadata()
    await writeFile(file, await draw(width, height, Math.min(width, height) * 0.24))
  }
}
for (const size of [192, 512, 1024]) {
  await writeFile(
    size === 1024 ? 'scripts/icon.png' : 'public/app-' + size + '.png',
    await draw(size, size, 0.78 * size),
  )
}
await sharp('scripts/icon.png')
  .removeAlpha()
  .toFile(ios + 'AppIcon.appiconset/AppIcon-512@2x.png')
const splash = await draw(2732, 2732, 355)
for (const file of await readdir(ios + 'Splash.imageset')) {
  if (file.endsWith('.png')) await writeFile(ios + 'Splash.imageset/' + file, splash)
}
