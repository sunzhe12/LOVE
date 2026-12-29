import { useRef, useState, type ReactNode } from 'react'
import {
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  CirclePlus,
  Heart,
  HeartHandshake,
  ListChecks,
  MessageCircle,
  PencilLine,
  Plus,
  Smile,
  Sparkles,
  Droplet,
  Trash2,
  CakeSlice,
  Plane,
} from 'lucide-react'
import { useApp, useTask, type Screen, type Panel } from './lib/store'
import { diff, iso, md, moods, relative, stamp, time, type Entry } from './lib/model'
import { Parallel, Mini } from './Life'
import { trial } from './lib/entry'
import { personalImage } from './lib/personalImage'
import { phaseCopy } from './lib/cycle'
import { gifts } from './lib/life'

export function Avatar({ id }: { id: string }) {
  const { avatar } = useApp()
  return <img className="avatar" src={avatar(id)} alt="" />
}
export function More({ children = '全部', click }: { children?: ReactNode; click: () => void }) {
  return (
    <button className="more" onClick={click}>
      {children}
      <ChevronRight />
    </button>
  )
}
export function Head({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="head">
      <h2>{children}</h2>
      {action}
    </div>
  )
}
export function Empty({ children, click }: { children: ReactNode; click?: () => void }) {
  return click ? (
    <button className="empty" onClick={click}>
      <CirclePlus />
      {children}
    </button>
  ) : (
    <div className="empty">{children}</div>
  )
}
export function Delete({ onDelete }: { onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false)
  const { run, busy } = useTask()
  return confirm ? (
    <div className="row">
      <button className="soft" onClick={() => setConfirm(false)}>
        取消
      </button>
      <button className="danger" disabled={busy} onClick={() => run(onDelete)}>
        确认删除
      </button>
    </div>
  ) : (
    <button className="remove" onClick={() => setConfirm(true)}>
      <Trash2 />
      删除
    </button>
  )
}
function Banner() {
  const { start, today, me, other, open, coverImage, canPersonalize } = useApp()
  return (
    <div className="banner-wrap">
      <button
        className="banner"
        onClick={() => open('start')}
        aria-label="设置在一起的日期"
        data-custom={!!coverImage || undefined}
        style={
          coverImage
            ? {
                backgroundImage:
                  'linear-gradient(90deg, #15110dd9, #17121170 55%, #19110d12), url("' + coverImage + '")',
              }
            : undefined
        }
      >
        <span className="couple">
          <span>{me.name}</span> <Heart fill="currentColor" /> <span>{other.name}</span>
        </span>
        {start ? (
          <>
            <span className="days">
              <span>在一起</span> <b>{Math.max(0, diff(today, start))}</b> 天
            </span>
            <span className="since">
              <CalendarDays />
              {start.replaceAll('-', '.')} 起
            </span>
          </>
        ) : (
          <>
            <strong>相遇的那一天</strong>
            <span className="since">
              <Plus />
              设置恋爱日期
            </span>
          </>
        )}
      </button>
      {canPersonalize && (
        <button className="cover-edit" aria-label="更换主页背景" onClick={() => open('cover')}>
          <Camera size={18} />
        </button>
      )}
    </div>
  )
}

export function Cover() {
  const { coverImage, setCover, session, pop, notify } = useApp()
  const [image, preview] = useState(coverImage)
  const picker = useRef<HTMLInputElement>(null)
  const { busy, run } = useTask()
  return (
    <div className="flow cover-form">
      <img src={image || '/art/tide.webp'} alt="背景预览" />
      <input
        hidden
        type="file"
        accept="image/*"
        aria-label="上传主页背景"
        ref={picker}
        disabled={busy}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void run(async () => preview(await personalImage(file, 'cover')))
        }}
      />
      <div className="row">
        <button className="soft" disabled={busy} onClick={() => picker.current?.click()}>
          <Camera size={17} />
          从相册选择
        </button>
        <button className="soft" disabled={busy || !image} onClick={() => preview('')}>
          恢复默认
        </button>
      </div>
      <small>
        照片会居中裁切，建议使用横图。
        {session ? '图片会保存在双人服务上，只向你的账号显示。' : '只保存在本机，不会带入新配对的空间。'}
        {session && trial && '体验空间使用 HTTP 明文传输，请只用示例照片。'}
      </small>
      <button
        className="primary"
        disabled={busy || image === coverImage}
        onClick={() =>
          run(async () => {
            await setCover(image)
            pop()
            notify(image ? '已更换主页背景' : '已恢复默认背景')
          })
        }
      >
        保存背景
      </button>
    </div>
  )
}

function CycleReminders() {
  const { cycleEnabled, cyclePaused, cycleStatus, partnerStatus, cycleSyncFailed, today, other, open } =
    useApp()
  const own =
    cycleEnabled && !cyclePaused && cycleStatus?.data.day === today && !cycleSyncFailed
      ? phaseCopy[cycleStatus.data.phase]
      : undefined
  const theirs = partnerStatus?.data.day === today ? phaseCopy[partnerStatus.data.phase] : undefined
  return (
    <>
      {own && (
        <button className="care-note" data-testid="cycle-self" onClick={() => open('cycle')}>
          <Droplet size={18} />
          <span>
            <b>{own.label}</b>
            {own.self}
          </span>
          <ChevronRight size={16} />
        </button>
      )}
      {cyclePaused && (
        <button className="care-note" onClick={() => open('cycle')}>
          分享尚未确认撤回，点此查看
        </button>
      )}
      {cycleEnabled && !cyclePaused && cycleSyncFailed && (
        <button className="care-note" onClick={() => open('cycle')}>
          <Droplet size={18} />
          今日阶段尚未更新，点此查看
        </button>
      )}
      {theirs && (
        <div className="care-note" data-testid="cycle-partner">
          <HeartHandshake size={18} />
          <span>
            <b>
              {other.name} · {theirs.label}
            </b>
            {theirs.partner}
          </span>
        </div>
      )}
    </>
  )
}
function TodayMood() {
  const { me, other, moods: history, open, today, navigate } = useApp()
  return (
    <section className="card moods">
      <Head
        action={
          <button className="soft mini" onClick={() => open('mood')}>
            <PencilLine />
            写心情
          </button>
        }
      >
        <button onClick={() => open('moods')}>
          今日心情 <ChevronRight />
        </button>
      </Head>
      {[me, other].map((person) => {
        const item = history.find((r) => r.memberId === person.id && iso(stamp(r)) === today)
        return (
          <button
            className="mood-line"
            key={person.id}
            onClick={() =>
              item
                ? open('moods')
                : !person.id
                  ? open('pair')
                  : person === me
                    ? open('mood')
                    : navigate('chat')
            }
          >
            <Avatar id={person.id} />
            <span className="mood-text">
              <span className="name">
                {person.name}
                <small>{item ? time(stamp(item)) : ''}</small>
              </span>
              <span>
                {item
                  ? item.data.text || '今天的心情是' + item.data.mood
                  : !person.id
                    ? '邀请另一半加入'
                    : person === me
                      ? '写下此刻的心情吧'
                      : '今天还没分享，去聊聊天'}
              </span>
            </span>
            <span className="face">
              {item ? moods[item.data.mood] || '💗' : <Smile />}
              <em>{item?.data.mood}</em>
            </span>
          </button>
        )
      })}
    </section>
  )
}
export function DateRow({ item }: { item: Entry<'date'> & { left: number } }) {
  const { open } = useApp()
  const { text, date, yearly } = item.data
  const Icon = text.includes('生日') ? CakeSlice : text.includes('旅行') ? Plane : Heart
  return (
    <button className="date-line" onClick={() => open('date', { id: item.id })}>
      <span className={'tile ' + (Icon === CakeSlice ? 'peach' : Icon === Plane ? 'lilac' : '')}>
        <Icon />
      </span>
      <span className="grow">
        <b>{text}</b>
        <small>{yearly ? '每年 ' + md(date) : date.replaceAll('-', '.')}</small>
        {yearly && date.endsWith('-02-29') && <small>平年按 2月28日计算</small>}
      </span>
      <span className="remaining">
        {item.left === 0 ? (
          '就是今天'
        ) : (
          <>
            {item.left < 0 ? '已过' : '还有'} <strong>{Math.abs(item.left)}</strong> 天
          </>
        )}
      </span>
    </button>
  )
}
function WishRow({ item }: { item: Entry<'wish'> }) {
  const { open, save, notify, me } = useApp()
  const mine = item.memberId === me.id
  const { run, busy } = useTask()
  return (
    <div className={'wish-line ' + (item.data.done ? 'done' : '')}>
      <button
        className="icon"
        disabled={busy || !mine}
        aria-label={
          !mine
            ? item.data.done
              ? '对方的心愿已完成'
              : '对方的心愿待完成'
            : item.data.done
              ? '取消完成'
              : '完成心愿'
        }
        onClick={() =>
          run(async () => {
            await save('wish', { ...item.data, done: !item.data.done }, item.id, { ifSeq: item.seq })
            notify(item.data.done ? '已移回待完成' : '又实现了一个心愿！')
          })
        }
      >
        <span>{item.data.done && <Check />}</span>
      </button>
      <button className="grow" onClick={() => open('wish', { id: item.id })}>
        <b>{item.data.text}</b>
        {item.data.date && <small>{item.data.date}</small>}
        {!mine && <small>对方的心愿 · 只读</small>}
      </button>
      <button
        className="icon pink"
        aria-label="生成约会计划"
        onClick={() => open('writer', { task: 'plan', text: item.data.text })}
      >
        <Sparkles />
      </button>
    </div>
  )
}
export function Home() {
  const { open, navigate, dates, photos, session, members, other, connection, cycleEnabled } = useApp()
  const quick: [Panel, string, typeof CalendarDays][] = [
    ['dates', '纪念日', CalendarDays],
    ['wishes', '心愿单', ListChecks],
    cycleEnabled ? ['cycle', '生理期', Droplet] : ['moods', '心情日记', Smile],
    ['writer', 'AI 灵感', Sparkles],
  ]
  return (
    <div className="dashboard">
      <div className="home-lead">
        <Banner />
        <CycleReminders />
        {(trial || (session && members.length === 1)) && (
          <button className="connection-note" onClick={() => open('pair')}>
            <HeartHandshake />
            <span>
              {session
                ? connection === 'offline'
                  ? '连接中断 · 查看详情'
                  : other.id
                    ? '已与' + other.name + '配对'
                    : '展示邀请二维码'
                : '双手机体验 · 开始配对'}
            </span>
            {trial && <small>临时体验</small>}
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="card shortcuts">
        {quick.map(([key, title, Icon]) => (
          <button key={key} onClick={() => open(key)}>
            <span>
              <Icon strokeWidth={1.7} />
            </span>
            {title}
          </button>
        ))}
      </div>

      <section className="card moments">
        <Head action={<More click={() => navigate('album')}>全部相册</More>}>最近瞬间</Head>
        {photos.length ? (
          <div className="strip">
            {photos.slice(0, 3).map((p) => (
              <button key={p.id} onClick={() => open('detail', { id: p.id })}>
                <img src={p.data.image} alt={p.data.text || '相册照片'} />
                <b>{p.data.text || p.data.label || '一起的时光'}</b>
                <small>{relative(p.data.date)}</small>
              </button>
            ))}
          </div>
        ) : (
          <Empty click={() => open('upload')}>添加第一张照片</Empty>
        )}
      </section>
      <div className="aside">
        <Parallel />
        <TodayMood />
        <section className="card reminders">
          <Head action={<More click={() => open('dates')} />}>纪念日</Head>
          {dates.length ? (
            dates.slice(0, 2).map((item) => <DateRow key={item.id} item={item} />)
          ) : (
            <Empty click={() => open('date')}>添加纪念日</Empty>
          )}
        </section>
      </div>
      {!session && !trial && (
        <button className="local-note" onClick={() => open('pair')}>
          <HeartHandshake />
          {session ? '邀请另一半加入双人空间' : '本机空间 · 邀请另一半'}
          <ChevronRight />
        </button>
      )}
    </div>
  )
}
export function RecordMenu() {
  const { open, navigate, cycleEnabled } = useApp()
  const items = [
    ['upload', '照片', Camera],
    ['mood', '心情', Smile],
    ['date', '纪念日', CalendarDays],
    ['wish', '心愿', ListChecks],
    ['cycle', '生理期', Droplet],
    ['writer', 'AI 灵感', Sparkles],
  ] as const
  return (
    <div className="choices">
      {items
        .filter(([key]) => key !== 'cycle' || cycleEnabled)
        .map(([key, title, Icon]) => (
          <button key={key} onClick={() => open(key)}>
            <Icon />
            {title}
          </button>
        ))}
      <button onClick={() => navigate('chat')}>
        <MessageCircle />
        发消息
      </button>
    </div>
  )
}
export function Notices() {
  const { dates, open, other, life } = useApp()
  const replies = [...life.echoes.values()]
    .filter((r) => r.memberId === other.id)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 3)
  return (
    <div className="flow">
      <CycleReminders />
      {replies.length > 0 && (
        <>
          <h3>最近收到的回应</h3>
          {replies.map((echo) => (
            <button
              className="line compact-post"
              key={echo.id}
              onClick={() => open('detail', { id: echo.data.photoId })}
            >
              <Mini item={echo.data.gift} />
              <span className="grow">
                <b>{echo.data.text || gifts[echo.data.gift]}</b>
                <small>
                  {echo.sample ? '示例 · ' : ''}
                  {relative(iso(echo.updatedAt))} · {gifts[echo.data.gift]}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </>
      )}
      <h3>即将到来</h3>
      {dates
        .filter((d) => d.left >= 0)
        .slice(0, 5)
        .map((item) => (
          <DateRow key={item.id} item={item} />
        ))}
      {!dates.some((d) => d.left >= 0) && <Empty click={() => open('date')}>添加纪念日</Empty>}
    </div>
  )
}
export function History({ panel }: { panel: 'moods' | 'wishes' | 'dates' }) {
  const { moods: history, wishes, dates, me, other, open, remove } = useApp()
  const [filter, setFilter] = useState(0)
  const show = wishes.filter((x) => !filter || x.data.done === (filter === 2))
  const [next, label] = (
    { moods: ['mood', '写心情'], wishes: ['wish', '添加心愿'], dates: ['date', '添加纪念日'] } as const
  )[panel]
  return (
    <div className="flow">
      <button
        className="primary"
        onClick={() => {
          // New wishes are always unfinished. Make the new row visible on return.
          if (filter === 2) setFilter(0)
          open(next)
        }}
      >
        <Plus />
        {label}
      </button>
      {panel === 'moods' ? (
        history.map((item) => (
          <article className="entry" key={item.id}>
            <div className="row">
              <Avatar id={item.memberId} />
              <b>{(item.memberId === me.id ? me : other).name}</b>
              <span>
                {moods[item.data.mood]} {item.data.mood}
              </span>
            </div>
            <p>{item.data.text}</p>
            <div className="row between">
              <small>
                {iso(stamp(item))} · {time(stamp(item))}
              </small>
              {item.memberId === me.id && <Delete onDelete={() => remove(item)} />}
            </div>
          </article>
        ))
      ) : panel === 'dates' ? (
        dates.map((d) => <DateRow key={d.id} item={d} />)
      ) : (
        <>
          <div className="segments">
            {['全部', '想做的事', '已完成'].map((s, i) => (
              <button
                key={s}
                aria-pressed={filter === i}
                className={filter === i ? 'selected' : ''}
                onClick={() => setFilter(i)}
              >
                {s}
              </button>
            ))}
          </div>
          {show.map((w) => (
            <WishRow key={w.id} item={w} />
          ))}
        </>
      )}
      {!(panel === 'moods' ? history : panel === 'dates' ? dates : show).length && (
        <Empty>这里还没有记录</Empty>
      )}
    </div>
  )
}
export function EditRecord({ panel, id, text: prefill }: Screen) {
  const { wishes, dates, start, rows, today, save, notify, pop, open, remove, me, other } = useApp()
  const current = (panel === 'date' ? dates : wishes).find((r) => r.id === id)
  // Keep the version the draft was based on, even when a sync refreshes current.
  const version = panel === 'start' ? rows.find((r) => r.kind === 'couple')?.seq : current?.seq
  const [baseVersion, setBaseVersion] = useState(version)
  const deleted = !!id && !current
  const changed = deleted || version !== baseVersion
  const [text, setText] = useState(current?.data.text || prefill || '')
  const [date, setDate] = useState(
    current?.data.date ?? (panel === 'start' ? start || today : panel === 'wish' ? '' : today),
  )
  const [yearly, setYearly] = useState(current?.kind === 'date' ? current.data.yearly : true)
  const { run, busy } = useTask()
  const dateError =
    date && (date.length !== 10 || date < '1900-01-01')
      ? '请选择 1900 年至 9999 年之间的日期'
      : panel === 'start' && date > today
        ? '恋爱开始日期不能晚于今天'
        : ''
  if (current && current.memberId !== me.id)
    return (
      <div className="flow record-readonly">
        <small>{other.name} 创建 · 仅本人可修改</small>
        <b>{current.data.text}</b>
        <p>
          {current.data.date || '暂未定日期'}
          {current.kind === 'date'
            ? current.data.yearly
              ? ' · 每年重复'
              : ''
            : current.data.done
              ? ' · 已完成'
              : ' · 待完成'}
        </p>
        {current.kind === 'wish' && (
          <button
            className="soft"
            onClick={() => open('writer', { task: 'plan', text: current.data.text })}
          >
            <Sparkles />
            帮我做计划
          </button>
        )}
      </div>
    )
  function reload() {
    setBaseVersion(version)
    setText(current?.data.text ?? '')
    setDate(current?.data.date ?? start ?? today)
    if (current?.kind === 'date') setYearly(current.data.yearly)
  }
  return (
    <div className="flow">
      {panel === 'wish' && (
        <label>
          一起想做的事
          <textarea
            value={text}
            rows={3}
            disabled={busy}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder="比如，去大理看日落"
          />
        </label>
      )}
      {panel === 'date' && (
        <label>
          纪念日名称
          <input
            value={text}
            disabled={busy}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder="比如，第一次见面"
          />
        </label>
      )}
      <label>
        {panel === 'wish' ? '计划日期（选填）' : panel === 'start' ? '恋爱开始日期' : '日期'}
        <input
          type="date"
          value={date}
          disabled={busy}
          min="1900-01-01"
          max={panel === 'start' ? today : '9999-12-31'}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      {dateError && <small role="alert">{dateError}</small>}
      {panel === 'date' && (
        <label className="check">
          <input
            type="checkbox"
            disabled={busy}
            checked={yearly}
            onChange={(e) => setYearly(e.target.checked)}
          />
          每年重复
        </label>
      )}
      {panel === 'start' && <p>从这天开始计算我们一起度过的天数。当天记为第 0 天。</p>}
      {panel === 'wish' && text.trim() && (
        <button className="soft" disabled={busy} onClick={() => open('writer', { task: 'plan', text })}>
          <Sparkles />
          帮我做计划
        </button>
      )}
      {changed && !busy && (
        <>
          <p role="status">
            {deleted
              ? '这条记录已被删除，当前草稿无法保存。'
              : '这条记录已有更新。请先复制想保留的内容，再载入最新记录。'}
          </p>
          {!deleted && (
            <button className="soft" onClick={reload}>
              放弃草稿并载入最新记录
            </button>
          )}
        </>
      )}
      <button
        className="primary"
        disabled={
          busy ||
          changed ||
          !!dateError ||
          (panel !== 'start' && !text.trim()) ||
          (panel !== 'wish' && !date)
        }
        onClick={() =>
          run(async () => {
            const options = { ifSeq: baseVersion ?? 0 }
            if (panel === 'start') await save('couple', { date }, 'couple', options)
            else if (panel === 'wish')
              await save(
                'wish',
                { text: text.trim(), date, done: current?.kind === 'wish' && current.data.done },
                id,
                options,
              )
            else await save('date', { text: text.trim(), date, yearly }, id, options)
            pop()
            notify('已保存')
          })
        }
      >
        保存
      </button>
      {current && !changed && !busy && (
        <Delete
          onDelete={() =>
            run(async () => {
              await remove(current)
              pop()
            })
          }
        />
      )}
    </div>
  )
}
export function Mood() {
  const { save, notify, pop, session } = useApp()
  const [mood, setMood] = useState('开心')
  const [text, setText] = useState('')
  const { busy, run } = useTask()
  return (
    <div className="flow">
      <div className="mood-grid">
        {Object.entries(moods).map(([name, emoji]) => (
          <button
            key={name}
            disabled={busy}
            aria-pressed={name === mood}
            className={name === mood ? 'selected' : ''}
            onClick={() => setMood(name)}
          >
            <span>{emoji}</span>
            {name}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        maxLength={500}
        disabled={busy}
        aria-label="心情备注"
        placeholder="想说点什么？（选填）"
        onChange={(e) => setText(e.target.value)}
      />
      <button
        className="primary"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await save('mood', { mood, text: text.trim() })
            pop()
            notify('心情已记录')
          })
        }
      >
        {session ? '分享给另一半' : '记录在本机'}
      </button>
    </div>
  )
}
