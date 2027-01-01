import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const lock = JSON.parse(read('package-lock.json'))
const parts = [
  '恋屿 / Heartnest — third-party notices',
  [
    'Maps, imagery and optional weather',
    'Weather illustrations adapted from weather codes · Open-Meteo · https://open-meteo.com/ · CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/',
    'City search · GeoNames · https://www.geonames.org/ · via https://open-meteo.com/en/docs/geocoding-api',
    'Leaflet · https://leafletjs.com/ · Streets © OpenStreetMap contributors · https://www.openstreetmap.org/copyright',
    'OpenFreeMap · https://openfreemap.org/ · © OpenMapTiles · https://openmaptiles.org/ · Data © OpenStreetMap contributors',
    'Earth texture · Blue Marble (NASA Earth Observatory) · three-globe 2.45.7 example/img/earth-blue-marble.jpg · https://github.com/vasturiano/three-globe',
    read('public/art/earth-license.txt').trimEnd(),
    'Paired avatars and keepsakes',
    'Shore · Ryan Jacobson on Unsplash · https://unsplash.com/photos/_hFUm0Q5ZNI',
    'https://unsplash.com/license',
    'Ink · Pablo Stanley · Open Peeps · https://www.openpeeps.com/ · CC0 1.0',
    'Pets and memory wall · Microsoft Fluent UI Emoji · https://github.com/microsoft/fluentui-emoji',
    read('public/art/fluent-emoji-license.txt').trimEnd(),
  ].join('\n'),
]
const licenses = new Map()
for (const [dir, meta] of Object.entries(lock.packages)) {
  if (!dir) continue
  // Production dependency closure plus the service worker runtime.
  if (
    meta.dev &&
    !['node_modules/qrcode', 'node_modules/dijkstrajs'].includes(dir) &&
    !/^node_modules\/workbox-(core|precaching|routing|strategies|sw|window|cacheable-response|expiration)$/.test(
      dir,
    )
  )
    continue
  const name = dir.split('node_modules/').pop()
  const path = readdirSync(dir).find((file) => /^license(\..*)?$/i.test(file))
  let license
  if (path) license = read(dir + '/' + path)
  else if (name.startsWith('@tensorflow/')) {
    license = read(dir + '/dist/index.js').split('*/')[0] + '*/\n' + read('public/vision/LICENSE')
  } else if (name === 'seedrandom') license = read(dir + '/seedrandom.js').split('*/')[0] + '*/'
  else if (name === 'murmurhash-js') license = read(dir + '/README.md').split('## License (MIT)')[1]
  else if (name === 'tr46')
    license =
      'Copyright Sebastian Mayr\n' +
      read('node_modules/react/LICENSE').slice(
        read('node_modules/react/LICENSE').indexOf('Permission is hereby granted'),
      )
  else throw Error('No attribution for ' + name)
  const text = license.trim()
  if (!licenses.has(text)) licenses.set(text, [])
  licenses.get(text).push(name + ' ' + meta.version + ' · ' + meta.license)
}
for (const [license, packages] of licenses) parts.push(packages.join('\n') + '\n\n' + license)
parts.push(read('public/vision/NOTICE') + '\n' + read('public/vision/LICENSE'))
writeFileSync(
  'public/third-party.txt',
  parts.join('\n\n-------------------------------------------------------------\n\n'),
)
