import { spawnSync } from 'node:child_process'

// Each suite creates its own server, database and fresh browser contexts.
// Continue after a failure so one broken flow cannot hide failures in other screens.
const webkit = process.argv.includes('--webkit')
const flows = [
  'navigation',
  'conversation',
  'daily',
  'personal',
  'location',
  'native-location',
  'photoplace',
  'maps',
  'batch',
  'album',
  'footprints',
  'window',
  'play',
  'routines',
  'design',
]
const suites = [
  ...(webkit ? [] : ['e2e', 'v2.e2e', 'upload.e2e']),
  ...flows.map((name) => name + '.e2e'),
  'handset',
]
const failures = []
const engine = webkit ? 'WebKit' : 'Chromium'
for (const suite of suites) {
  console.log('\n' + engine + ' / ' + suite)
  const result = spawnSync(process.execPath, ['tests/' + suite + '.mjs', ...(webkit ? ['--webkit'] : [])], {
    stdio: 'inherit',
    timeout: 180000,
    killSignal: 'SIGKILL',
  })
  if (result.error) console.error(result.error)
  if (result.status !== 0) failures.push(suite)
}
console.log(engine + ' 通过 ' + (suites.length - failures.length) + ' / ' + suites.length + ' 组')
if (failures.length) {
  console.error('未通过 ' + failures.join('、'))
  process.exitCode = 1
}
