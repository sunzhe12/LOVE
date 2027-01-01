import { useEffect, useRef, useState } from 'react'
import {
  Camera,
  ImagePlus,
  CloudRain,
  CloudSun,
  Sun,
  Moon,
  Snowflake,
  Sunset,
  Expand,
  Shrink,
  Trash2,
  RotateCcw,
} from 'lucide-react'
import { useApp, useTask } from './lib/store'
import { compressPhoto } from './lib/uploadImage'
import {
  daylight,
  framePhoto,
  pairedWindows,
  skyNames,
  windowSource,
  windowTime,
  type Sky,
} from './lib/windowView'
import { scenery } from './lib/windowScenery'
import { WindowWeather } from './WindowWeather'
import './shared-window.css'

const icons = { sun: Sun, cloud: CloudSun, rain: CloudRain, snow: Snowflake, sunset: Sunset, moon: Moon }

function SkyEffect({ sky }: { sky: Sky }) {
  if (sky !== 'rain' && sky !== 'snow' && sky !== 'moon') return null
  return (
    <span className={'glass-fx ' + sky} aria-hidden="true">
      {Array.from({ length: sky === 'moon' ? 6 : 16 }, (_, i) => (
        <i
          key={i}
          style={{
            left: 3 + ((i * 31) % 94) + '%',
            top: sky === 'moon' ? 9 + ((i * 13) % 34) + '%' : undefined,
            animationDelay: -(i * 0.317) + 's',
            animationDuration:
              (sky === 'rain' ? 0.9 : sky === 'snow' ? 5 : 2.4) * (1 + (i % 5) * 0.15) + 's',
          }}
        />
      ))}
    </span>
  )
}

export function WindowPanel() {
  const { members, me, rows, session, canShareWindow, open, remove, connection } = useApp()
  const panes = pairedWindows(rows, members)
  const mine = panes.find((view) => view?.memberId === me.id)
  const [confirm, setConfirm] = useState<number>()
  const [focus, zoom] = useState<number>()
  const { busy, run } = useTask()
  const pending = confirm !== undefined && confirm === mine?.seq
  useEffect(() => {
    if (focus !== undefined && !panes[focus]) zoom(undefined)
    if (!pending) setConfirm(undefined)
  }, [focus, panes[0]?.seq, panes[1]?.seq, pending])
  const offline = !!session && connection === 'offline'
  return (
    <section className="window-panel">
      <div className="window-pair" data-focus={focus}>
        {panes.map((row, i) => {
          const person = members[i]
          const self = person?.id === me.id
          const sample = !row && !session && !self
          const sky = row?.data.sky ?? (sample ? 'sunset' : i === 1 ? 'moon' : 'sun')
          const Icon = icons[sky]
          const moment = row?.data.localTime
          const label = self ? '我' : person?.name || '另一半'
          const caption = row?.data.text
          const image = row ? windowSource(row.data, i) : scenery(sky, i)
          return (
            <figure
              key={i}
              data-testid={'window-pane-' + i}
              className={focus !== undefined && focus !== i ? 'other-pane' : ''}
            >
              <button
                className="window-glass"
                disabled={!row}
                data-empty={!row && !sample}
                onClick={() => zoom(focus === i ? undefined : i)}
                aria-label={(focus === i ? '还原双窗' : '放大窗景') + ' · ' + label}
              >
                <img
                  src={image}
                  alt={row ? label + '的窗外 · ' + skyNames[sky] : sample ? '示例晚霞' : '未分享的窗格'}
                />
                {(row || sample) && !row?.data.image && <SkyEffect sky={sky} />}
                <span className="pane-header">
                  {row || sample ? (
                    <span>
                      <Icon />
                      {skyNames[sky]}
                    </span>
                  ) : (
                    <span>未分享</span>
                  )}
                  {row && (focus === i ? <Shrink /> : <Expand />)}
                </span>
                <span className="pane-caption">
                  {row && <strong>{row.data.city || label + '的窗外'}</strong>}
                  {moment ? (
                    <time dateTime={moment}>
                      {moment.slice(0, 4) !== windowTime().slice(0, 4) ? moment.slice(0, 5) : ''}
                      {moment.slice(5, 10).replace('-', '.')}　{moment.slice(-5)}
                    </time>
                  ) : (
                    <strong>{sample ? '示例窗景' : self ? '我的窗外' : '另一边'}</strong>
                  )}
                </span>
              </button>
              <figcaption>
                <b>{sample ? '试试看' : label}</b>
                {row ? (
                  <p>{caption || skyNames[sky]}</p>
                ) : (
                  <p>
                    {sample
                      ? '配对后就能看见另一半的窗外。'
                      : self
                        ? '选一种天空，或拍下这一刻。'
                        : '这里可以留给另一半。'}
                  </p>
                )}
              </figcaption>
            </figure>
          )
        })}
      </div>
      {focus !== undefined && (
        <button className="soft window-restore" onClick={() => zoom(undefined)}>
          <Shrink />
          回到双窗
        </button>
      )}
      <small className="window-tip">
        {offline
          ? '当前离线，显示上次同步的窗景。'
          : !canShareWindow
            ? '双人服务升级至 V0.2.10 后即可分享窗景。'
            : !session
              ? '本机体验 · 配对后不会自动分享之前的窗景。'
              : panes.some(Boolean)
                ? '显示各自分享时的当地时间，点窗景可放大。'
                : '各自分享一边，不必同时在线。'}
      </small>
      {canShareWindow &&
        (pending && mine ? (
          <div className="window-confirm">
            <p>
              {session ? '撤回后，两边的小屋都将移除你的窗景和留言。' : '确定从本机移除你的窗景和留言？'}
            </p>
            <div className="row split">
              <button className="soft" disabled={busy} onClick={() => setConfirm(undefined)}>
                取消
              </button>
              <button
                className="window-delete"
                disabled={busy || offline}
                onClick={() =>
                  run(async () => {
                    await remove(mine)
                    setConfirm(undefined)
                  })
                }
              >
                确认撤回
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              className="primary"
              onClick={() => {
                zoom(undefined)
                open('windowEdit')
              }}
              disabled={!me.id}
            >
              {mine ? '更新我的窗外' : '分享我的窗外'}
            </button>
            {mine && (
              <button className="window-withdraw" onClick={() => setConfirm(mine.seq)} disabled={busy}>
                <Trash2 />
                撤回我的窗景
              </button>
            )}
          </>
        ))}
    </section>
  )
}

export function WindowEditor() {
  const { members, me, rows, session, canShareWindow, save, connection, pop } = useApp()
  const index = members.findIndex((m) => m.id === me.id)
  const own = pairedWindows(rows, members)[index]
  const [version, setVersion] = useState(own?.seq ?? 0)
  const [sky, setSky] = useState<Sky>(own?.data.sky ?? daylight(new Date().getHours()))
  const [city, setCity] = useState(own?.data.city ?? '')
  const [text, setText] = useState(own?.data.text ?? '')
  const [image, setImage] = useState(own?.data.image ?? '')
  const preview = useRef<HTMLImageElement>(null)
  const [fresh, setFresh] = useState(false)
  const [position, adjust] = useState(50)
  const [axis, setAxis] = useState<'x' | 'y'>('x')
  const drag = useRef<{ x: number; y: number; start: number; id: number } | undefined>(undefined)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const { busy, run } = useTask()
  const input = useRef<HTMLInputElement>(null)
  const photoId = useRef(0)
  const blocked = busy || reading
  const stale = (own?.seq ?? 0) !== version
  const offline = session && connection === 'offline'
  const Icon = icons[sky]
  useEffect(
    () => () => {
      photoId.current++
    },
    [],
  )
  function choose(camera: boolean) {
    const field = input.current
    if (!field || blocked) return
    setError('')
    if (camera) field.setAttribute('capture', 'environment')
    else field.removeAttribute('capture')
    field.click()
  }
  async function read(file: File) {
    const id = ++photoId.current
    setReading(true)
    try {
      const url = await compressPhoto(file)
      if (id === photoId.current) {
        setImage(url)
        setFresh(true)
        adjust(50)
      }
    } catch (e) {
      if (id === photoId.current) setError(e instanceof Error ? e.message : '暂时无法读取照片')
    } finally {
      if (id === photoId.current) setReading(false)
    }
  }
  function reload() {
    setVersion(own?.seq ?? 0)
    setSky(own?.data.sky ?? daylight(new Date().getHours()))
    setFresh(false)
    setImage(own?.data.image ?? '')
    setText(own?.data.text ?? '')
    setCity(own?.data.city ?? '')
    setError('')
  }
  function submit() {
    if (blocked || stale || offline || index < 0 || !canShareWindow) return
    void run(async () => {
      setError('')
      try {
        await save(
          'windowView',
          {
            sky,
            image: fresh ? framePhoto(preview.current, position) : image,
            city: city.trim(),
            text: text.trim(),
            localTime: windowTime(),
          },
          'windowView_' + me.id,
          { ifSeq: version },
        )
        pop()
      } catch (e) {
        setError(e instanceof Error ? e.message : '未能确认保存，请稍后重试')
      }
    })
  }
  return (
    <div className="window-editor">
      <div className="window-chooser">
        <div
          className="window-glass"
          role={fresh ? 'slider' : undefined}
          tabIndex={fresh ? 0 : undefined}
          aria-label={fresh ? '移动照片取景' : undefined}
          aria-valuenow={fresh ? Math.round(position) : undefined}
          aria-orientation={fresh ? (axis === 'x' ? 'horizontal' : 'vertical') : undefined}
          onKeyDown={(e) => {
            if (!fresh || blocked || !['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key))
              return
            e.preventDefault()
            adjust((x) =>
              Math.max(0, Math.min(100, x + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 5 : -5))),
            )
          }}
          onPointerDown={(e) => {
            if (!fresh || blocked || !e.isPrimary) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: position }
          }}
          onLostPointerCapture={() => {
            drag.current = undefined
          }}
          onPointerMove={(e) => {
            const el = preview.current,
              d = drag.current
            if (!fresh || blocked || !el || !d || d.id !== e.pointerId) return
            const scale = Math.max(el.clientWidth / el.naturalWidth, el.clientHeight / el.naturalHeight)
            const extra =
              axis === 'x'
                ? el.naturalWidth * scale - el.clientWidth
                : el.naturalHeight * scale - el.clientHeight
            if (extra > 1)
              adjust(
                Math.max(
                  0,
                  Math.min(
                    100,
                    d.start - (100 * (axis === 'x' ? e.clientX - d.x : e.clientY - d.y)) / extra,
                  ),
                ),
              )
          }}
        >
          <img
            ref={preview}
            src={image || scenery(sky, index)}
            alt="我的窗景预览"
            draggable={false}
            onLoad={(e) =>
              setAxis(e.currentTarget.naturalWidth * 13 > e.currentTarget.naturalHeight * 9 ? 'x' : 'y')
            }
            style={{ objectPosition: position + '% ' + position + '%' }}
          />
          {!image && <SkyEffect sky={sky} />}
          <span className="pane-header">
            <span>
              <Icon />
              {skyNames[sky]}
            </span>
          </span>
        </div>
        <div className="window-pick">
          <strong>我的{index === 1 ? '右' : '左'}半扇窗</strong>
          <small>
            {reading
              ? '正在本机处理照片…'
              : image
                ? fresh
                  ? axis === 'x'
                    ? '左右拖动照片，选好取景。'
                    : '上下拖动照片，选好取景。'
                  : '可以更换照片或改用插画。'
                : '可以只分享天空，也可以换上照片。'}
          </small>
          <input
            type="file"
            ref={input}
            hidden
            accept="image/*"
            aria-label="选择窗景照片"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file) void read(file)
            }}
          />
          <button className="soft" disabled={blocked} onClick={() => choose(true)}>
            <Camera />
            拍照
          </button>
          <button className="soft" disabled={blocked} onClick={() => choose(false)}>
            <ImagePlus />
            从相册选
          </button>
          {image && (
            <button
              className="restore-sky"
              disabled={blocked}
              onClick={() => {
                setFresh(false)
                setImage('')
                setError('')
              }}
            >
              <RotateCcw />
              改用插画
            </button>
          )}
        </div>
      </div>
      <div className="sky-row" role="group" aria-label="窗外天气">
        {(Object.keys(skyNames) as Sky[]).map((key) => {
          const Symbol = icons[key]
          return (
            <button key={key} disabled={blocked} onClick={() => setSky(key)} aria-pressed={key === sky}>
              <Symbol />
              {skyNames[key]}
            </button>
          )
        })}
      </div>
      <label>
        城市 <small>可选</small>
        <input
          aria-label="城市"
          maxLength={24}
          value={city}
          disabled={blocked}
          onChange={(e) => setCity(e.target.value)}
          placeholder="例如杭州，不需要定位"
        />
      </label>
      <WindowWeather city={city} sky={sky} onChoose={setSky} disabled={blocked} />
      <label>
        窗边留言 <small>{text.length}/80</small>
        <textarea
          aria-label="窗边留言"
          placeholder="这场雨落到你那边了吗？"
          rows={2}
          value={text}
          maxLength={80}
          disabled={blocked}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <small>
        {session ? '确认后另一半可见你的窗景、城市、留言和本机当地时间。' : '仅保存在本机。'}
        每人保留最新一幅，更新会替换旧窗景，不会存入相册。
      </small>
      {error && <p role="alert">{error}</p>}
      {stale ? (
        <div className="window-confirm">
          <p role="alert">你的窗景已在别处更新。请先复制想保留的文字，再载入最新内容。</p>
          <button className="soft" onClick={reload} disabled={blocked}>
            载入最新窗景
          </button>
        </div>
      ) : (
        <>
          {offline && <small role="status">网络已断开，请联网后再试。</small>}
          <button
            className="primary"
            onClick={submit}
            disabled={blocked || !!offline || index < 0 || !canShareWindow}
          >
            {busy ? '正在保存…' : '放到窗上'}
          </button>
        </>
      )}
    </div>
  )
}
