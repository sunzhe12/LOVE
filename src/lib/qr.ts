import { create } from 'qrcode/lib/core/qrcode.js'

// All data stays on-device. Coded content is represented only by dark modules.
export function inviteArt(url: string) {
  const { size, data } = create(url, { errorCorrectionLevel: 'M' }).modules
  const n = size + 8
  const filled = (x: number, y: number) =>
    x >= 4 && y >= 4 && x < size + 4 && y < size + 4 && !!data[(y - 4) * size + x - 4]
  let path = '',
    terminal = ''
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (filled(x, y)) path += 'M' + x + ' ' + y + 'h1v1h-1z'
      if (y % 2 === 0)
        terminal += filled(x, y) ? (filled(x, y + 1) ? ' ' : '▄') : filled(x, y + 1) ? '▀' : '█'
    }
    if (y % 2 === 0) terminal += '\n'
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    n * 12 +
    '" height="' +
    n * 12 +
    '" viewBox="0 0 ' +
    n +
    ' ' +
    n +
    '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="#24202b" d="' +
    path +
    '"/></svg>'
  return { svg, terminal }
}
