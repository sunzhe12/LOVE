import { Check, ChevronRight, Images } from 'lucide-react'
import { useApp, type Screen } from './lib/store'
import type { Souvenir } from './lib/model'
import { DecorPanel } from './room/DecorPanel'
import { artFor, keepsake, souvenirs, venues, venueArt } from './lib/memory'
import { Empty } from './Home'

const trips = [
  ['home', '在家过两个人的日常'],
  ['beach', '吹吹海风，看帆船经过'],
  ['mall', '一起逛橱窗，看看甜点'],
  ['garden', '摇一摇花枝，等一场花雨'],
  ['camp', '搭好帐篷，围着篝火追萤火虫'],
  ['cafe', '在街角喝一杯热咖啡'],
  ['concert', '伴着舞台灯光跳支舞'],
] as const

function Scenes({ venue, visit }: Screen) {
  const { life, pop } = useApp()
  return (
    <div className="destinations">
      {trips.map(([id, line]) => {
        const item = keepsake[id]
        const count = item && life.wall.get(item)?.length
        return (
          <button
            key={id}
            aria-label={venues[id]}
            aria-pressed={venue === id}
            onClick={() => {
              pop()
              visit?.(id)
            }}
          >
            <img className="venue-icon" alt="" src={venueArt(id)} />
            <span className="grow">
              <b>{venues[id]}</b>
              <small>{count ? '重温最近的照片 · 共 ' + count + ' 张' : line}</small>
            </span>
            {venue === id ? <Check /> : <ChevronRight />}
          </button>
        )
      })}
    </div>
  )
}

function Collection({ item }: { item: Souvenir }) {
  const { life, open, me, other } = useApp()
  const photos = life.wall.get(item)
  if (!photos) return <Empty>这组照片已移除或换了纪念物</Empty>
  const dates = new Map<string, typeof photos>()
  for (const photo of photos) {
    const group = dates.get(photo.data.date)
    if (group) group.push(photo)
    else dates.set(photo.data.date, [photo])
  }
  return (
    <div className="flow">
      <div className="collection-title">
        <img alt="" src={artFor(item)} />
        <div>
          <h2>{souvenirs[item]}</h2>
          <small>
            {dates.size} 天 · {photos.length} 张照片
          </small>
        </div>
      </div>
      {Array.from(dates, ([date, items]) => (
        <section className="memory-day" key={date}>
          <h3>{date.replaceAll('-', '.')}</h3>
          {items.map((p) => {
            const echo = life.echoes.get(p.id)
            return (
              <button key={p.id} className="line" onClick={() => open('detail', { id: p.id })}>
                <img loading="lazy" src={p.data.image} alt="" />
                <span className="grow">
                  <b>{p.data.text || p.data.label || '那天的照片'}</b>
                  <small>
                    {p.memberId === me.id ? '我' : other.name}拍的{echo ? ' · 已回应' : ''}
                  </small>
                </span>
                <ChevronRight />
              </button>
            )
          })}
        </section>
      ))}
    </div>
  )
}

function Wall({ souvenir }: Screen) {
  const { life, open, photos } = useApp()
  if (!photos.length)
    return (
      <div className="flow empty-wall">
        <img src={artFor('shell')} alt="" />
        <h3>第一件纪念物，会是什么？</h3>
        <p>存一张照片，写下「一起去海边」，这里就会多一枚贝壳。</p>
        <button className="primary" onClick={() => open('upload')}>
          <Images />
          添加照片
        </button>
      </div>
    )
  // Display each type once, in order of its most recent photo. Highlight the
  // current keepsake when opening from an older photo in the album.
  const groups = Array.from(life.wall)
  if (souvenir) groups.sort(([a], [b]) => Number(b === souvenir) - Number(a === souvenir))
  return (
    <div className="flow">
      <div className="wall-count">
        <b>{life.wall.size} 件纪念物</b>
        <small>来自相册的 {photos.length} 张照片</small>
      </div>
      <div className="memory-wall">
        {groups.map(([key, items]) => (
          <button
            key={key}
            data-testid={'item-' + key}
            aria-current={souvenir === key || undefined}
            onClick={() =>
              items.length === 1
                ? open('detail', { id: items[0].id })
                : open('collection', { souvenir: key })
            }
          >
            <span className="on-shelf">
              <img alt="" src={artFor(key)} />
            </span>
            <b>{souvenirs[key]}</b>
            <small>{items.length} 张</small>
          </button>
        ))}
      </div>
      <small>点纪念物翻看照片。相同的纪念物会放在一起，可在编辑自己的照片时更换。</small>
    </div>
  )
}

export function MemoryPanel(s: Screen) {
  if (s.panel === 'decor') return <DecorPanel {...s} />
  if (s.panel === 'scenes') return <Scenes {...s} />
  if (s.panel === 'collection' && s.souvenir) return <Collection item={s.souvenir} />
  return <Wall {...s} />
}
