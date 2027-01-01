import type { Sky } from './windowView.ts'

// Both panes look over the same bay. The horizon, shore and distant ridge
// meet at x=360 even when the people have chosen different skies.
const palettes: Record<Sky, string[]> = {
  sun: ['77b4dc', 'c7e5ed', 'fff3cf', '538fac', '91bdd1', '345e66', '2b514e', 'e0bd8c'],
  cloud: ['859db6', 'c8d7e2', 'fff2d9', '6995aa', 'a1b6c2', '46616e', '364d52', 'cab090'],
  rain: ['435972', '849daf', 'c4d1d0', '50768a', '7697a9', '31485e', '223941', '9c9487'],
  snow: ['8c9ebb', 'd2d8e3', 'f4e9df', '8294aa', 'abb5c0', '5f7489', '37485b', 'c3ac91'],
  sunset: ['766ba0', 'ed9992', 'ffdd97', 'a5616a', 'eb9690', '57445d', '403746', 'b66b52'],
  moon: ['152142', '364876', '917a9e', '233459', '4e5d8b', '1a2748', '111e31', '564058'],
}
const cache = new Map<string, string>()
export function scenery(sky: Sky, index: number) {
  const right = index === 1
  const key = sky + (right ? '1' : '0')
  const existing = cache.get(key)
  if (existing) return existing
  const [top, mid, light, water, sea, ridge, ink, wall] = palettes[sky].map((c) => '#' + c)
  const moon = sky === 'moon',
    winter = sky === 'snow',
    dusk = sky === 'sunset'
  const grey = sky === 'cloud' || sky === 'rain' || winter
  const cx = right ? 520 : 188,
    cy = moon ? 155 : dusk ? 273 : 151
  const glow = moon ? '#fff9da' : dusk ? '#fff6b3' : '#fffef3'
  let seed = 42
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const seq = (count: number, fn: (i: number) => string) =>
    Array.from({ length: count }, (_, i) => fn(i)).join('')
  const stars = moon
    ? seq(
        78,
        () =>
          `<circle cx="${(random() * 720).toFixed(0)}" cy="${(random() * 240).toFixed(0)}" r="${(0.5 + random() * 1.3).toFixed(1)}" fill="white" opacity="${(random() * 0.65 + 0.25).toFixed(2)}"/>`,
      )
    : ''
  const clouds = seq(grey ? 12 : 6, (i) => {
    const x = (i % 3) * 270 - 140 + Math.floor(random() * 160),
      y = 50 + Math.floor(random() * 196)
    return `<path fill="${i % 4 === 1 && grey ? ridge : light}" opacity="${grey ? 0.4 : moon ? 0.08 : 0.31}" transform="translate(${x} ${y}) scale(1 ${grey ? 1 : 0.48})" d="M0 4 Q43 -2 77 -25 Q127 -53 163 -21 Q206 -26 227 -8 L340 5 Q209 11 0 4"/>`
  })
  const ripples = seq(62, () => {
    const y = Math.floor(random() * 170 + 350),
      x = Math.floor(random() * 720)
    return `<path stroke="${Math.abs(x - cx) < 52 && !grey ? glow : light}" stroke-opacity="${(random() * 0.6).toFixed(2)}" stroke-width="${(1 + random() * 2).toFixed(1)}" d="M${x} ${y} h${5 + Math.floor(random() * 66)}"/>`
  })
  const village = seq(16, (i) => {
    const x = i < 8 ? i * 33 - 15 : 744 - (i - 8) * 31
    const y = 365 + Math.round((i % 8) * 12 + random() * 44)
    const roof = winter ? '#f4f3f0' : ink
    const windows = seq(
      4,
      (n) =>
        `<rect x="${7 + (n % 2) * 16}" y="${9 + Math.floor(n / 2) * 16}" width="7" height="10" fill="${random() > 0.42 ? '#ffdf91' : ink}"/>`,
    )
    return `<g transform="translate(${x} ${y})"><rect width="38" height="86" fill="${i % 2 ? wall : ridge}"/><path fill="${roof}" d="M-5 1 L16 -19 H43 L60 1Z"/><path fill="${ink}" d="M38 1H57V95H38Z"/>${windows}</g>`
  })
  const trees = seq(39, (i) => {
    const x = i % 2 === 0 ? Math.floor(random() * 210) : 720 - Math.floor(random() * 206)
    const height = Math.round(random() * 100 + 42)
    const y = 510 + Math.floor(random() * 38)
    return `<path transform="translate(${x} ${y}) scale(1 ${height / 100})" fill="${ink}" d="M0 -100 L-12 -65 L-7 -67 L-21 -35 L-14 -38 L-26 4 L29 4 L14 -38 L22 -34 L9 -68 L13 -65Z"/>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1040" viewBox="${right ? 360 : 0} 0 360 520">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".67" stop-color="${mid}"/><stop offset="1" stop-color="${light}"/></linearGradient>
 <linearGradient id="sea" x2="0" y2="1"><stop stop-color="${sea}"/><stop offset="1" stop-color="${water}"/></linearGradient>
 <radialGradient id="shine"><stop stop-color="${glow}" stop-opacity=".67"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
 </defs>
 <rect width="720" height="352" fill="url(#sky)"/>
 ${stars}
 <circle cx="${cx}" cy="${cy}" r="${moon ? 90 : 160}" fill="url(#shine)" opacity="${grey ? 0.26 : 1}"/>
 <circle cx="${cx}" cy="${cy}" r="${moon ? 26 : dusk ? 48 : 31}" fill="${glow}" opacity="${grey ? 0.3 : 1}"/>
 ${clouds}
 <path fill="${ridge}" opacity=".3" d="M0 208L91 284L150 268L245 316L370 283L446 307L585 239L617 253L720 230V355H0Z"/>
 <path fill="${ridge}" opacity=".55" d="M0 274L83 251L238 337L309 319L411 345L524 309L581 301L720 230V354H0Z"/>
 <rect y="348" width="720" height="172" fill="url(#sea)"/>
 <path fill="${ridge}" d="M0 271Q61 259 122 324L243 370L0 382ZM720 267L652 288L575 354L487 369L720 384Z"/>
 <path d="M416 336H466L458 321L437 316L425 322Z" fill="${ridge}" opacity=".45"/>
 ${ripples}
 <path fill="${light}" opacity=".78" d="M290 397L307 400L339 398L332 404H301ZM316 363L319 395H293ZM320 372L333 395H321Z"/>
 <path fill="${ridge}" d="M0 349 Q95 393 175 437 L306 493 L349 520H0ZM720 365L652 397L559 440L393 520H720Z"/>
 ${village}
 <path fill="${ink}" d="M0 403L155 433L316 520H0ZM720 393L521 463L463 520H720Z"/>
 ${trees}
 <path fill="none" stroke="${ink}" opacity=".7" stroke-width="2" stroke-linecap="round" d="M66 199q9 -3 14 6q4 -8 13 -7 M100 183q6 -2 10 4q4 -6 10 -6 M571 232q9 -3 15 6q4 -8 14 -6"/>
 </svg>`
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  cache.set(key, url)
  return url
}
