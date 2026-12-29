import { useRef, useState, useEffect, useMemo, lazy, Suspense } from 'react'
import {
  CalendarDays,
  Globe2,
  Armchair,
  ImagePlus,
  Search,
  Grid2X2,
  LayoutDashboard,
  X,
  ChevronRight,
  MapPin,
  SquareArrowOutUpRight,
} from 'lucide-react'
import { useApp } from './lib/store'
import { Head, Empty } from './Home'
import { actions, relative } from './lib/model'
import { souvenirs, souvenirFor, venueArt, venueFor, venues, type Venue } from './lib/memory'
import { destinations } from './lib/footprints'
import type { Photo } from './lib/life'
import './album.css'

const Globe = lazy(() => import('./FootprintGlobe'))
const modes = [
  ['时间', CalendarDays],
  ['地点', Globe2],
  ['场景', Armchair],
] as const
type Mode = (typeof modes)[number][0]
type Group = { id: string; title: string; items: Photo[]; venue?: Venue; located?: boolean }
function groupsFor(photos: Photo[], mode: Mode) {
  if (mode === '地点') {
    const { places, unplaced } = destinations(photos)
    const groups: Group[] = places.map((site) => ({
      id: site.id,
      title: site.point.name,
      items: site.photos,
      located: true,
    }))
    if (unplaced.length) groups.push({ id: '', title: '未添加地点', items: unplaced })
    return { groups, places }
  }
  const groups = new Map<string, Group>()
  for (const photo of photos) {
    const venue = mode === '场景' ? venueFor(souvenirFor(photo.data)) : undefined
    const id = venue ?? photo.data.date.slice(0, 7)
    const current = groups.get(id)
    if (current) current.items.push(photo)
    else
      groups.set(id, {
        id,
        title: venue ? venues[venue] : id.replace('-', ' 年 ') + ' 月',
        items: [photo],
        venue,
      })
  }
  return { groups: Array.from(groups.values()), places: [] }
}

export function Album() {
  const { photos, open, today, roomId, navigate } = useApp()
  const target = useRef<HTMLButtonElement>(null)
  const headings = useRef(new Map<string, HTMLDivElement>())
  const [mode, switchMode] = useState<Mode>('时间')
  const [filter, setFilter] = useState('')
  const [mosaic, setMosaic] = useState(() => localStorage.getItem('album-view') !== 'grid')
  useEffect(() => {
    if (roomId) target.current?.scrollIntoView({ block: 'center' })
  }, [roomId])
  function toggleView() {
    localStorage.setItem('album-view', mosaic ? 'grid' : 'mosaic')
    setMosaic(!mosaic)
  }
  const query = filter.trim().toLowerCase()
  const { count, groups, places } = useMemo(() => {
    const matches = query
      ? photos.filter(({ data }) => {
          const { date, text, label, action, place } = data
          const item = souvenirFor(data)
          return [
            text,
            label,
            date,
            relative(date, today),
            actions[action],
            souvenirs[item],
            venues[venueFor(item)],
            place?.name ?? '',
          ].some((s) => s.toLowerCase().includes(query))
        })
      : photos
    return { count: matches.length, ...groupsFor(matches, mode) }
  }, [query, mode, photos, today])
  function jump(id: string) {
    const ref = headings.current.get(id)
    ref?.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
    ref?.focus({ preventScroll: true })
  }
  return (
    <section className={'album' + (mosaic ? ' mosaic' : '')}>
      <Head
        action={
          <button className="primary" onClick={() => open('upload')}>
            <ImagePlus />
            添加照片
          </button>
        }
      >
        时光相册
      </Head>
      <div className="album-modes" role="group" aria-label="相册分组">
        {modes.map(([title, Icon]) => (
          <button key={title} aria-pressed={mode === title} onClick={() => switchMode(title)}>
            <Icon />
            {title}
          </button>
        ))}
      </div>
      <div className="row album-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label="搜索相册"
          placeholder="搜索照片或地点"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <small>{count} 张</small>
        <button
          className="icon"
          aria-label={mosaic ? '切换到网格视图' : '切换到拼图视图'}
          onClick={toggleView}
        >
          {mosaic ? <Grid2X2 /> : <LayoutDashboard />}
        </button>
      </div>
      {mode === '地点' && (!query || count > 0) && (
        <Suspense fallback={<div className="fp-placeholder">正在展开足迹…</div>}>
          <Globe sites={places} jump={jump} />
        </Suspense>
      )}
      {mode === '场景' && count > 0 && (
        <div className="scene-summary">
          <span>按照片的纪念物归类</span>
          <button onClick={() => open('keepsakes')}>
            物品墙
            <ChevronRight />
          </button>
        </div>
      )}
      {groups.map(({ id, title, items, venue, located }) => (
        <div
          key={mode + id}
          className="album-group"
          data-mode={mode}
          tabIndex={-1}
          ref={(node) => {
            if (node) headings.current.set(id, node)
            else headings.current.delete(id)
          }}
        >
          {venue ? (
            <div className="album-destination">
              <img src={venueArt(venue)} alt="" />
              <div>
                <h3>{title}</h3>
                <small>
                  {Array.from(new Set(items.map((p) => souvenirs[souvenirFor(p.data)]))).join(' · ')} ·{' '}
                  {items.length} 张
                </small>
              </div>
              <button
                className="soft"
                aria-label={'去' + title + '重温'}
                onClick={() => navigate('room', items[0].id)}
              >
                重温
                <ChevronRight />
              </button>
            </div>
          ) : located ? (
            <div className="album-destination">
              <MapPin />
              <div>
                <h3>{title}</h3>
                <small>
                  {items.length} 张{items[0].sample ? ' · 示例' : ''}
                </small>
              </div>
              <button
                className="soft"
                aria-label={'查看地图 · ' + title}
                onClick={() => open('map', { id, mapFor: 'photo' })}
              >
                地图
                <SquareArrowOutUpRight />
              </button>
            </div>
          ) : (
            <h3>{title}</h3>
          )}
          <div className="grid">
            {items.map((row) => (
              <button
                key={row.id}
                ref={row.id === roomId ? target : undefined}
                className={row.id === roomId ? 'located' : undefined}
                onClick={() => open('detail', { id: row.id })}
              >
                <img loading="lazy" src={row.data.image} alt={row.data.text || row.data.date} />
                <b>{row.data.text || row.data.label}</b>
                <small>{relative(row.data.date, today)}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
      {!count &&
        (query ? (
          <button className="empty" onClick={() => setFilter('')}>
            <X />
            没有找到照片，清空搜索
          </button>
        ) : (
          <Empty click={() => open('upload')}>添加第一张照片</Empty>
        ))}
    </section>
  )
}
