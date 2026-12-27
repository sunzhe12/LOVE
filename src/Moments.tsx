import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ChevronRight,
  Cat,
  Clock3,
  Library,
  PersonStanding,
  Grid2X2,
  LayoutDashboard,
  Search,
  Shirt,
  Sprout,
  Copy,
  Heart,
  ImagePlus,
  Moon,
  PencilLine,
  RotateCcw,
  Send,
  Sparkles,
  Sun,
  WandSparkles,
  X,
  House,
  Smile,
} from 'lucide-react'
import { actions, draft, iso, relative, stamp, tasks, time, type Action, type Task } from './lib/model'
import { useApp, useTask, request, type Screen } from './lib/store'
import { Avatar, Delete, Empty, Head } from './Home'
import { DailyCaption } from './Routines'
import { atHome, type Daily } from './lib/routines'
import { PhotoLife, Mini, SwitchPerson } from './Life'
import { gifts, objects, actionKeys } from './lib/life'
const Scene = lazy(() => import('./room/RoomScene'))

const questions = [
  '这周哪一个小瞬间让你想到我了？',
  '如果明天两个人都放假，你想带我去哪儿？',
  '我们一起做过最傻、也最开心的事是什么？',
  '哪一顿饭，是你想和我再吃一遍的？',
  '有没有一种我还不知道的方式，可以让你感觉被爱？',
  '想给一年后的我们留一句什么话？',
  '如果用一张照片代表我们的今天，你会拍什么？',
  '小时候的你最喜欢用什么方式庆祝生日？',
  '最近想和我一起学会哪件小事？',
  '你希望下次见面时，我们先做什么？',
]
export function Chat() {
  const {
    me,
    other,
    messages,
    session,
    sendMessage,
    sending: busy,
    stack,
    unread,
    markChatRead,
    open,
    connection,
    chatDraft: text,
    setChatDraft: setText,
  } = useApp()
  const [newBelow, setNewBelow] = useState(false)
  const follow = useRef(true)
  const input = useRef<HTMLInputElement>(null)
  const [question, setQuestion] = useState(
    () => Math.floor(Date.parse(iso()) / 86400000) % questions.length,
  )
  const [asking, setAsking] = useState(false)
  const [emoji, setEmoji] = useState(false)
  const board = useRef<HTMLDivElement>(null)
  function toLatest() {
    if (board.current) board.current.scrollTop = board.current.scrollHeight
    follow.current = true
    setNewBelow(false)
  }
  useEffect(() => {
    if (follow.current || messages[0]?.memberId === me.id) toLatest()
    else setNewBelow(true)
  }, [messages[0]?.id])
  useEffect(() => {
    const el = board.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      if (follow.current) toLatest()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const read = () => {
      if (follow.current) markChatRead()
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [stack.length, unread, messages[0]?.id, newBelow])
  const withQuestion = (text ? text + ' ' : '') + questions[question]
  return (
    <section className="card chat-box">
      <button className="peer" onClick={() => open('pair')}>
        <Avatar id={other.id} />
        <b>{other.name}</b>
        <small>
          {!session
            ? '本机体验 · 去配对'
            : !other.id
              ? '等待加入'
              : connection === 'offline'
                ? '已断开'
                : '双人空间'}
        </small>
        <ChevronRight />
      </button>
      <div
        className="messages"
        ref={board}
        role="log"
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 65
          if (follow.current) setNewBelow(false)
        }}
      >
        {!messages.length && <Empty>和 {other.name} 说点什么吧</Empty>}
        {messages
          .slice()
          .reverse()
          .map((row, i, list) => {
            const mine = row.memberId === me.id
            const at = session ? row.updatedAt : stamp(row)
            const date = iso(at)
            return (
              <div key={row.id}>
                {(!i || date !== iso(session ? list[i - 1].updatedAt : stamp(list[i - 1]))) && (
                  <div className="day">{relative(date)}</div>
                )}
                <div className={'bubble-row ' + (mine ? 'mine' : '')}>
                  <Avatar id={row.memberId} />
                  <div>
                    <button className="bubble" onClick={() => open('message', { id: row.id })}>
                      {row.data.text}
                    </button>
                    <small>{time(at)}</small>
                  </div>
                </div>
              </div>
            )
          })}
      </div>
      {newBelow && (
        <button className="down-message" onClick={toLatest}>
          ↓ 查看最新消息
        </button>
      )}
      {asking && (
        <div className="icebreaker">
          <div className="row between">
            <b>今天的小问题</b>
            <button aria-label="收起小问题" onClick={() => setAsking(false)}>
              <X />
            </button>
          </div>
          <p>{questions[question]}</p>
          <div className="row">
            <button onClick={() => setQuestion((question + 1) % questions.length)}>
              <RotateCcw />
              换一个
            </button>
            <button
              disabled={busy || withQuestion.length > 1500}
              onClick={() => {
                setText(withQuestion)
                setAsking(false)
                input.current?.focus()
              }}
            >
              放入输入框
            </button>
          </div>
        </div>
      )}
      {emoji && (
        <div className="emojis">
          {['🥰', '❤️', '😘', '🥺', '🤗', '💕', '🌷', '🎉', '🍰', '🐈'].map((v) => (
            <button
              key={v}
              disabled={busy || text.length + v.length > 1500}
              onClick={() => setText(text + v)}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      <form
        className="compose"
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault()
          if (busy || !text.trim()) return
          setEmoji(false)
          setAsking(false)
          void sendMessage()
        }}
      >
        <button
          type="button"
          className="icon"
          onClick={() => {
            setEmoji(!emoji)
            setAsking(false)
          }}
          aria-label="表情"
          aria-expanded={emoji}
          disabled={busy}
        >
          <Smile />
        </button>
        <input
          ref={input}
          enterKeyHint="send"
          aria-label="聊天内容"
          placeholder="说点悄悄话…"
          autoComplete="off"
          value={text}
          maxLength={1500}
          onChange={(e) => setText(e.target.value)}
          readOnly={busy}
        />
        <button
          type="button"
          className="icon pink"
          onClick={() => {
            setAsking(!asking)
            setEmoji(false)
          }}
          aria-label="今天的小问题"
          aria-expanded={asking}
          disabled={busy}
          title="今天的小问题"
        >
          <Heart />
        </button>
        <button
          className="primary"
          onPointerDown={(e) => {
            if (document.activeElement === input.current) e.preventDefault()
          }}
          disabled={!text.trim() || busy}
          aria-label="发送"
        >
          {busy ? <Clock3 /> : <Send />}
        </button>
      </form>
    </section>
  )
}

export function Album() {
  const { photos, open, today } = useApp()
  const [filter, setFilter] = useState('')
  const [mosaic, setMosaic] = useState(() => localStorage.getItem('album-view') !== 'grid')
  function toggleView() {
    localStorage.setItem('album-view', mosaic ? 'grid' : 'mosaic')
    setMosaic(!mosaic)
  }
  const query = filter.trim().toLowerCase()
  const groups = new Map<string, typeof photos>()
  let count = 0
  for (const photo of photos) {
    const { date, text, label, action } = photo.data
    if (
      query &&
      ![text, label, date, relative(date, today), actions[action]].some((value) =>
        value.toLowerCase().includes(query),
      )
    )
      continue
    const month = date.slice(0, 7)
    const group = groups.get(month)
    if (group) group.push(photo)
    else groups.set(month, [photo])
    count++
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
      <div className="row album-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label="搜索相册"
          placeholder="搜索照片、日期或场景"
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
      {Array.from(groups, ([group, items]) => (
        <div key={group} className="album-group">
          <h3>{group.replace('-', ' 年 ')} 月</h3>
          <div className="grid">
            {items.map((row) => (
              <button key={row.id} onClick={() => open('detail', { id: row.id })}>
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
export function PhotoDetail({ id }: { id?: string }) {
  const { photos, me, session, navigate, open, pop, remove } = useApp()
  const item = photos.find((p) => p.id === id)
  if (!item) return <Empty>照片已删除</Empty>
  const { data } = item
  const editable = !session || item.memberId === me.id
  return (
    <div className="flow">
      <img className="full-photo" src={data.image} alt={data.text || '相册照片'} />
      <div>
        <small>
          {data.date} · {data.label}
        </small>
        <p>{data.text}</p>
      </div>
      <PhotoLife photo={item} />
      <button className="primary" onClick={() => navigate('room', id)}>
        <House />
        去小屋看「{actions[data.action]}」
      </button>
      <button
        className="soft"
        onClick={() => open('writer', { task: 'caption', text: data.text || data.label, id })}
      >
        <WandSparkles />
        帮我写照片文案
      </button>
      {editable && (
        <div className="row between">
          <button onClick={() => open('upload', { id })}>
            <PencilLine />
            编辑
          </button>
          <Delete
            onDelete={async () => {
              await remove(item)
              pop()
            }}
          />
        </div>
      )}
    </div>
  )
}
function useRoomTime() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: number
    const update = () => {
      window.clearTimeout(timer)
      setNow(new Date())
      timer = window.setTimeout(update, 60000 - (Date.now() % 60000) + 20)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}
function RoomClock({ now, night, toggle }: { now: Date; night: boolean; toggle: () => void }) {
  const date = (n: number) => String(n).padStart(2, '0')
  return (
    <div className="room-time">
      <span>
        {date(now.getMonth() + 1)}.{date(now.getDate())} <small>周{'日一二三四五六'[now.getDay()]}</small>
      </span>
      <time dateTime={now.toISOString()}>{time(now.getTime())}</time>
      <button aria-label={night ? '切换白天' : '切换夜晚'} onClick={toggle}>
        {night ? '夜晚' : '白天'}
        {night ? <Moon /> : <Sun />}
      </button>
    </div>
  )
}
export function Room() {
  const { photos, roomId, lesson, open, navigate, life, me, other, looks, members, rows, notify } = useApp()
  const now = useRoomTime()
  const [living, setLiving] = useState(!roomId && !lesson)
  const [focus, setFocus] = useState<0 | 1>()
  const [trialPair, stagePair] = useState<Daily>()
  const [catCall, callCat] = useState(0)
  const viewport = useRef<HTMLDivElement>(null)
  const [choice, choose] = useState(roomId)
  const preview = lesson && life.active(lesson) ? lesson : undefined
  const photo = preview ? undefined : life.images.get(choice) || life.latest
  const [custom, setCustom] = useState<Action>()
  const [replay, setReplay] = useState(0)
  const [night, setNight] = useState(() => sessionStorage.getItem('room-light') === 'night')
  const controls = useRef<HTMLDivElement>(null)
  function showControls() {
    // On short phones the photo and response cards alone can fill the viewport.
    const target = controls.current?.querySelector<HTMLElement>('.actions, .end-preview')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    const dayColor = meta?.getAttribute('content') ?? '#faf9f6'
    sessionStorage.setItem('room-light', night ? 'night' : 'day')
    if (night) meta?.setAttribute('content', '#1b1b1e')
    return () => meta?.setAttribute('content', dayColor)
  }, [night])
  const daily = living && !preview ? (trialPair ?? atHome(rows, members, now)) : undefined
  const sceneKey = daily ? daily.join('-') : 'memory'
  useEffect(() => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      viewport.current?.animate?.([{ opacity: 0.25 }, { opacity: 1 }], {
        duration: 350,
        easing: 'ease-out',
      })
  }, [sceneKey])
  function switchScene(next: boolean) {
    setLiving(next)
    setFocus(undefined)
    stagePair(undefined)
    setCustom(undefined)
  }
  function schedule() {
    open('routine', {
      daily,
      showDaily: (next) => {
        switchScene(true)
        stagePair(next)
        returnToRoom()
      },
    })
  }
  function summon() {
    setFocus(undefined)
    callCat((n) => n + 1)
    notify('小猫听见了')
  }
  const action = preview || custom || photo?.data.action || 'hug'
  const echo = photo && life.echoes.get(photo.id)
  const linked = life.companion(echo)
  const gift = custom ? undefined : echo?.data.gift || (preview || photo ? life.active(action) : undefined)
  const playingAction = daily || gift ? undefined : action
  const learned = !!gift && !echo
  const from = echo ? echo.memberId : members.find((m) => m.id !== photo?.memberId)?.id
  const pending =
    life.pending ||
    actionKeys.find((a) => !life.memberVote(me.id, a) && life.memberVote(other.id, a)?.state === 'yes')
  const giftObject = { tea: '一杯茶', flower: '一朵花', star: '一颗星星' }
  const caption = preview
    ? '「' + actions[action] + '」场景预演'
    : gift && learned
      ? '习惯动画 · ' + gifts[gift]
      : gift && echo
        ? (from === me.id ? '我送出了' : other.name + '送来') + giftObject[gift]
        : '一起' + actions[action]
  function replayScene() {
    setReplay((x) => x + 1)
  }
  function returnToRoom() {
    if (window.scrollY > 0 && matchMedia('(max-width:830px)').matches)
      window.scrollTo({
        top: 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    replayScene()
  }
  function play(key: Action) {
    switchScene(false)
    setCustom(key)
    returnToRoom()
  }
  return (
    <section className={'room-layout ' + (night ? 'night' : '')}>
      <div className="stage">
        <div className="room-title">
          <button
            className="icon"
            data-testid="keepsakes-open"
            aria-label="回忆架"
            title="回忆架"
            onClick={() => open('keepsakes')}
          >
            <Library />
          </button>
          <button aria-label="双人空间" className="studio-faces" onClick={() => open('pair')}>
            <Avatar id={me.id} />
            <Avatar id={other.id} />
          </button>
          <button
            className="icon"
            data-testid="look-open"
            aria-label="换装"
            title="换装"
            onClick={() => open('look')}
          >
            <Shirt />
          </button>
        </div>
        <RoomClock now={now} night={night} toggle={() => setNight(!night)} />
        {!preview && (
          <div className="scene-picker" role="group" aria-label="小屋模式">
            <button aria-pressed={!!daily} onClick={() => switchScene(true)}>
              日常
            </button>
            <button aria-pressed={!daily} onClick={() => switchScene(false)}>
              回忆
            </button>
          </div>
        )}
        <div className="scene" data-activity={sceneKey} data-closeup={focus}>
          <div className="scene-viewport" ref={viewport}>
            <Suspense fallback={<div className="empty">正在布置小屋…</div>}>
              <Scene
                action={action}
                daily={daily}
                catCall={catCall}
                focus={daily ? focus : undefined}
                replay={replay}
                night={night}
                photo={photo?.data.image}
                onTap={focus === undefined ? replayScene : () => setFocus(undefined)}
                keepsakes={life.keepsakes}
                onKeepsake={(id) => open('detail', { id })}
                companionPhoto={linked?.data.image}
                appearance={looks}
                gift={daily ? undefined : gift}
                giftFrom={members[0]?.id === from ? 0 : 1}
                learned={learned}
              />
            </Suspense>
          </div>
        </div>
        {daily ? (
          <div className="life-now">
            <DailyCaption pair={daily} focus={focus} setFocus={setFocus} />
            {trialPair ? (
              <button className="exit-trial" onClick={() => switchScene(true)}>
                结束试演，回到日常
              </button>
            ) : (
              <small>{focus === undefined ? '角色日常 · 点名字近看' : '点空处回到全景'}</small>
            )}
          </div>
        ) : (
          <div className="studio-caption">
            {photo && !custom && <span>{time(stamp(echo || photo))}</span>}
            <h2 aria-live="polite" title={caption}>
              {caption}
            </h2>
          </div>
        )}
        <div className="room-tools">
          {daily ? (
            <button onClick={schedule} data-testid="routine-open">
              <Clock3 />
              作息
            </button>
          ) : (
            <button onClick={returnToRoom}>
              <RotateCcw />
              重播
            </button>
          )}
          <button onClick={summon} data-testid="cat-call">
            <Cat />
            唤猫
          </button>
          <button data-testid="habits-open" onClick={() => open('habits')}>
            <Sprout />
            小习惯{pending && <i />}
          </button>
          <button onClick={showControls} aria-controls="studio-controls">
            <PersonStanding />
            动作
          </button>
          <button onClick={() => open('upload')}>
            <ImagePlus />
            添加照片
          </button>
        </div>
      </div>
      <div className="card controls" id="studio-controls" ref={controls} tabIndex={-1}>
        <div className="wide-modes">
          {!preview && (
            <button
              className="soft"
              onClick={() => {
                switchScene(!daily)
                returnToRoom()
              }}
            >
              {daily ? '回忆' : '日常'}
            </button>
          )}
          {daily && <DailyCaption pair={daily} focus={focus} setFocus={setFocus} />}
          {daily && trialPair && (
            <button className="exit-trial" onClick={() => switchScene(true)}>
              结束试演，回到日常
            </button>
          )}
        </div>
        <small className="room-gestures">
          拖动旋转 · 点物件看回忆 · {focus === undefined ? '点空处重播' : '点空处回到全景'}
        </small>
        {photo && (
          <button className="line focus-photo" onClick={() => open('detail', { id: photo.id })}>
            <img alt="" src={photo.data.image} />
            <span className="grow">
              <b>{photo.data.text || photo.data.date}</b>
              <small>
                {objects[photo.data.action][0]} ·{' '}
                {echo
                  ? (echo.memberId === me.id ? '我' : other.name) + '的回应'
                  : photo.memberId === me.id
                    ? photo.data.label
                    : '送个回应'}
              </small>
            </span>
            <ChevronRight />
          </button>
        )}
        {gift && (
          <button
            className="line showing"
            onClick={() => (learned ? open('habits', { action }) : open('detail', { id: photo?.id }))}
          >
            <Mini item={gift} />
            <span className="grow">
              {learned ? (
                <b data-testid="room-learned">小屋习惯 · {gifts[gift]}</b>
              ) : (
                <b data-testid="room-echo">{echo?.data.text || gifts[gift]}</b>
              )}
              <small>
                {learned
                  ? preview
                    ? '习惯预演 · 不会生成回应'
                    : '双方教会的动画'
                  : (echo?.sample ? '示例 · ' : '') + gifts[gift] + (linked ? ' · 双人相框' : '')}
              </small>
            </span>
            {linked && <img alt="" src={linked.data.image} />}
          </button>
        )}
        <Head>{preview ? '习惯预演' : '试试其他动作'}</Head>
        {preview ? (
          <button className="soft end-preview" onClick={() => navigate('room')}>
            结束预演，回到小屋
          </button>
        ) : (
          <>
            <div className="actions" role="group" aria-label="双人动作" tabIndex={-1}>
              {(Object.keys(actions) as Action[]).map((k) => (
                <button
                  key={k}
                  aria-pressed={k === playingAction}
                  className={k === playingAction ? 'selected' : ''}
                  onClick={() => play(k)}
                >
                  {actions[k]}
                </button>
              ))}
            </div>
            <Head>换一段回忆</Head>
            {photo ? (
              <>
                <div className="reel">
                  {photos.slice(0, 24).map((p) => (
                    <button
                      key={p.id}
                      className={p.id === photo.id ? 'chosen' : ''}
                      onClick={() => {
                        choose(p.id)
                        switchScene(false)
                        returnToRoom()
                      }}
                    >
                      <img alt={p.data.text || p.data.date} src={p.data.image} />
                    </button>
                  ))}
                </div>
                {custom && (
                  <button
                    className="soft"
                    onClick={() => {
                      setCustom(undefined)
                      returnToRoom()
                    }}
                  >
                    回到照片原来的动作
                  </button>
                )}
                {photos.length > 24 && (
                  <button className="soft" onClick={() => navigate('album')}>
                    选择更早的照片
                  </button>
                )}
              </>
            ) : (
              <Empty click={() => open('upload')}>用照片匹配小屋动作</Empty>
            )}
          </>
        )}
        <SwitchPerson />
      </div>
    </section>
  )
}
const hints: Record<Task, string> = {
  summary: '想回顾哪些共同经历？',
  post: '分享一件值得纪念的事…',
  caption: '用几句话介绍照片里的画面…',
  plan: '想做什么？写上城市、预算和可用时间会更具体。',
}
export function Writer(s: Screen) {
  const { session, wishes, photos, notify, open, save, pop, me } = useApp()
  const target = photos.find((r) => r.id === s.id && (!session || r.memberId === me.id))
  const [revision] = useState(target?.seq)
  const result = useRef<HTMLTextAreaElement>(null)
  const [task, setTask] = useState<Task>(s.task || 'summary')
  const [text, setText] = useState(s.text || '')
  const [output, setOutput] = useState<string>()
  const [remote, enable] = useState(false)
  const [kind, setKind] = useState('')
  const { busy, run } = useTask()
  useEffect(() => {
    if (session)
      request<{ ai: boolean }>('status', undefined, session)
        .then((v) => enable(v.ai))
        .catch(() => enable(false))
  }, [session])
  function insert(line: string) {
    setText((t) => (t ? t + '\n' + line : line).slice(0, 4000))
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      notify('已复制文案')
    } catch {
      // Clipboard access is unavailable on a local Wi-Fi preview over HTTP.
      if (!result.current) return
      result.current.focus()
      result.current.select()
      notify('无法自动复制，请长按选中的文案复制')
    }
  }
  function generate(ai: boolean) {
    if (!text.trim()) return
    void run(async () => {
      const value = ai
        ? (await request<{ text: string }>('ai', { task, text }, session)).text
        : draft(task, text)
      setOutput(value)
      setKind(ai ? '模型生成' : '本地模板')
    })
  }
  return (
    <div className="flow">
      <div className="segments">
        {(Object.keys(tasks) as Task[]).map((t) => (
          <button
            key={t}
            className={t === task ? 'selected' : ''}
            aria-pressed={t === task}
            onClick={() => {
              if (task === t) return
              setTask(t)
              setOutput(undefined)
            }}
            disabled={busy}
          >
            {tasks[t]}
          </button>
        ))}
      </div>
      <textarea
        rows={4}
        placeholder={hints[task]}
        maxLength={4000}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="suggestions">
        {task === 'summary' && photos.length > 0 && (
          <button
            disabled={busy}
            onClick={() =>
              insert(
                photos
                  .slice(0, 7)
                  .map((p) => p.data.date + ' ' + (p.data.text || p.data.label))
                  .join('\n'),
              )
            }
          >
            ＋ 最近照片的描述
          </button>
        )}
        {(task === 'plan' ? wishes : photos).slice(0, 3).map(
          (p) =>
            p.data.text && (
              <button key={p.id} disabled={busy} onClick={() => insert(p.data.text)}>
                ＋ {p.data.text.slice(0, 16)}
              </button>
            ),
        )}
      </div>
      <small>
        {remote
          ? '点击「发送给模型」只发送上方文字。照片原图、聊天和经期记录不会自动发送。'
          : session
            ? '服务端未启用模型或暂不可用，仍可使用本地模板。'
            : '当前为本机空间，可用本地模板。连接已配置模型的双人空间即可使用 AI。'}
      </small>
      <div className="row split">
        <button
          className={remote ? 'soft' : 'primary'}
          disabled={busy || !text.trim()}
          onClick={() => generate(false)}
        >
          <WandSparkles />
          用本地模板
        </button>
        {remote && (
          <button className="primary" disabled={busy || !text.trim()} onClick={() => generate(true)}>
            <Sparkles />
            {busy ? '创作中…' : '发送给模型'}
          </button>
        )}
      </div>
      {!session && (
        <button className="soft" onClick={() => open('pair')}>
          连接双人空间
        </button>
      )}
      {output !== undefined && (
        <>
          <label>
            {kind} · 可编辑
            <textarea
              ref={result}
              rows={6}
              value={output}
              readOnly={busy}
              onChange={(e) => setOutput(e.target.value)}
            />
          </label>
          <button className="soft" disabled={busy || !output.trim()} onClick={() => copy(output)}>
            <Copy />
            复制
          </button>
          {task === 'caption' && revision !== undefined && revision !== target?.seq && (
            <small role="alert">照片已更新或删除，请先复制文案，再返回相册核对。</small>
          )}
          {target && task === 'caption' && revision === target.seq && (
            <button
              className="primary"
              disabled={busy || !output.trim()}
              onClick={() =>
                run(async () => {
                  if (output.trim().length > 500) throw new Error('照片文案最多 500 字，请先精简内容')
                  await save('photo', { ...target.data, text: output.trim() }, target.id, {
                    ifSeq: revision,
                  })
                  pop()
                  notify('已更新照片文案，保留原动作')
                })
              }
            >
              替换照片文案
            </button>
          )}
          {task === 'plan' && (
            <button
              disabled={busy || !output.trim()}
              onClick={() =>
                output.trim().length > 500
                  ? notify('心愿最多 500 字，请先精简计划')
                  : open('wish', { text: output.trim() })
              }
            >
              添加到心愿单
            </button>
          )}
        </>
      )}
    </div>
  )
}
