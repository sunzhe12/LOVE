import { useEffect, useRef, useState } from 'react'
import {
  ChevronRight,
  Clock3,
  Copy,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { useApp, useTask } from './lib/store'
import { distanceHint, native, preciseRange, type Duration, type Point } from './lib/location'
import { time, iso } from './lib/model'
import { Avatar } from './Home'
import { PlaceMap } from './Maps'
import './location.css'

function Position({ point }: { point: Point }) {
  const { notify } = useApp()
  const coords = point.latitude.toFixed(6) + ', ' + point.longitude.toFixed(6)
  const coarse = point.accuracy > preciseRange
  const locationName = coarse ? '大致位置' : point.address || '最近共享的位置'
  return (
    <div className="geo-position">
      <strong>{locationName}</strong>
      <PlaceMap point={point} label={locationName} />
      <div className="geo-coords">
        <span>{coords}</span>
        <button
          className="icon"
          aria-label="复制经纬度"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(coords)
              notify('已复制经纬度，可粘贴到地图中查看')
            } catch {
              notify('长按经纬度即可复制')
            }
          }}
        >
          <Copy />
        </button>
      </div>
      <small>
        <Clock3 />
        {time(point.updatedAt)} 更新 <span>·</span> 精度约 {Math.max(1, Math.ceil(point.accuracy))} 米
      </small>
      {coarse && <small>定位范围较大，暂不显示街道。可在系统中允许精确位置。</small>}
    </div>
  )
}

function Permission({ cancel }: { cancel: () => void }) {
  const { sharing, other } = useApp()
  const [duration, choose] = useState<Duration>(60)
  const [address, allow] = useState(false)
  const consent = useRef<HTMLDivElement>(null)
  useEffect(() => {
    consent.current?.scrollIntoView({ block: 'start' })
  }, [])
  return (
    <div className="geo-consent" ref={consent}>
      <b>共享多长时间？</b>
      <div className="geo-durations" role="group" aria-label="共享时长">
        {(
          [
            [15, '15 分钟'],
            [60, '1 小时'],
            [480, '8 小时'],
          ] as const
        ).map(([minutes, title]) => (
          <button key={minutes} aria-pressed={duration === minutes} onClick={() => choose(minutes)}>
            {title}
          </button>
        ))}
      </div>
      <p>
        向「{other.name}
        」共享你的经纬度、定位精度、更新时间和可用地址。对方可以单独查看，无需共享自己的位置。
      </p>
      <p>确认时定位一次。共享期间，仅当你打开位置面板或点击「刷新并同步」时更新。不会定时或在后台定位。</p>
      <p>服务器管理者可能看到位置。服务器只在内存里保留最新位置，最多 3 分钟，授权到时自动停止。</p>
      {native && <p>将使用系统地址服务尝试匹配街道，系统地图服务可能处理你的坐标。</p>}
      {sharing.geocoder && (
        <label className="geo-allow">
          <input
            type="checkbox"
            aria-label="使用腾讯地图解析街道地址"
            checked={address}
            onChange={(e) => allow(e.target.checked)}
          />
          <span>
            <b>使用腾讯地图解析街道地址</b>
            <small>可选。{native ? '系统查不到地址时，' : ''}将通过服务器把坐标发给腾讯地图。</small>
          </span>
        </label>
      )}
      {!native && (
        <small>
          {address ? '若没有匹配到街道，仍会共享坐标。' : '当前只共享坐标与精度，不会向地图服务查询地址。'}
        </small>
      )}
      <div className="geo-actions">
        <button className="soft" onClick={cancel}>
          取消
        </button>
        <button
          className="primary"
          onClick={() => {
            cancel()
            void sharing.controller.publish(true, { duration, address: address && sharing.geocoder })
          }}
        >
          确认并共享
        </button>
      </div>
    </div>
  )
}

export function LocationPanel() {
  const { sharing, session, other, me, open, connection } = useApp()
  const { controller, activeUntil, pendingStop, mine, other: partner, busy, error, authorized } = sharing
  const [confirm, setConfirm] = useState(false)
  const [updated, setUpdated] = useState(false)
  const { busy: refreshing, run } = useTask()
  useEffect(() => {
    if (!sharing.supported) return
    const leave = controller.enter()
    void run(() => controller.refresh(false))
    return leave
  }, [controller, sharing.supported])
  useEffect(() => {
    if (!updated) return
    const timer = setTimeout(() => setUpdated(false), 2000)
    return () => clearTimeout(timer)
  }, [updated])
  const online = connection === 'connected'
  const sending = !!busy && busy !== 'stop'
  const state = pendingStop
    ? '等待撤回'
    : sending
      ? '正在定位…'
      : !activeUntil
        ? '未开启'
        : authorized
          ? '共享中'
          : '本机未更新'
  const until = (iso(activeUntil) === iso() ? '' : '明天 ') + time(activeUntil)
  if (!session || !other.id || !controller.secure || !sharing.supported) {
    const unpaired = !session || !other.id
    return (
      <div className="flow geo-empty">
        <span>
          <UsersRound />
        </span>
        <h3>
          {unpaired ? '配对后再分享位置' : !controller.secure ? '请使用安全连接' : '位置共享暂不可用'}
        </h3>
        <p>
          {unpaired
            ? '只有配对成功的两个人可以互相查看。你们各自选择何时开启，未开启时不会请求定位。'
            : !controller.secure
              ? '双人服务需使用 HTTPS。浏览器也需通过 HTTPS 打开，局域网 HTTP 体验页无法共享位置。'
              : '请检查网络并确认双人服务已升级到 V0.2.7 或更高版本。'}
        </p>
        <button className="soft" onClick={() => open('pair')}>
          {unpaired ? '前往双人空间' : '查看连接'}
          <ChevronRight />
        </button>
      </div>
    )
  }
  return (
    <div className="geo-panel">
      <section className="geo-card geo-partner" data-testid="location-other">
        <div className="geo-head">
          <Avatar id={other.id} />
          <b>{other.name}</b>
          <button
            className="geo-refresh"
            aria-label={authorized ? '刷新并同步' : '刷新对方位置'}
            disabled={!online || refreshing || !!busy}
            onClick={() =>
              run(async () => {
                setUpdated(false)
                await controller.refresh(true)
                setUpdated(true)
              })
            }
          >
            <RefreshCw />
            {refreshing ? '刷新中' : updated && !error ? '已刷新' : authorized ? '刷新并同步' : '刷新'}
          </button>
        </div>
        {partner ? (
          <Position point={partner} />
        ) : (
          <div className="geo-waiting">
            <MapPin />
            <b>{sharing.otherAvailable ? '有新的位置可查看' : '暂时没有可查看的位置'}</b>
            <small>
              {sharing.otherAvailable
                ? '点击上方刷新，查看对方最近一次共享的位置。'
                : '位置 3 分钟后自动隐藏。请等对方再次打开位置面板或刷新。'}
            </small>
          </div>
        )}
        {partner && mine && (
          <div className="geo-distance">
            <Navigation />
            {distanceHint(mine, partner)}
          </div>
        )}
        <small className="geo-foot">
          {!online
            ? '连接已中断，暂时无法确认最新位置。'
            : authorized
              ? '刷新会同步你的位置，不会启动对方的定位。'
              : '刷新只查看对方已共享的位置，不会启动任何一方的定位。'}
        </small>
      </section>
      <section className="geo-card geo-me" data-testid="location-mine">
        <div className="geo-head">
          <Avatar id={me.id} />
          <b>我的位置</b>
          <span className="geo-state" data-on={!!activeUntil && !pendingStop}>
            {state}
          </span>
        </div>
        {!!activeUntil && !pendingStop && (
          <>
            <small>
              {authorized
                ? '共享至 ' + until + ' · 仅在打开本页或刷新时更新'
                : '本次共享由其他页面开启或已在本机暂停。可随时停止。'}
            </small>
            {authorized && !mine && !sending && !refreshing && (
              <small>上次位置已隐藏，点「刷新并同步」可再次分享。</small>
            )}
            {authorized && sharing.useTencent && <small>已允许腾讯地图解析地址</small>}
          </>
        )}
        {error && (
          <p className="geo-error" role="alert">
            {error}
          </p>
        )}
        {pendingStop ? (
          <button className="soft" disabled={busy === 'stop'} onClick={() => void controller.stop()}>
            {busy === 'stop' ? '正在撤回…' : '重试撤回'}
          </button>
        ) : activeUntil || sending ? (
          <div className="geo-actions">
            <button className="geo-stop" onClick={() => void controller.stop()}>
              停止共享
            </button>
          </div>
        ) : confirm ? (
          <Permission cancel={() => setConfirm(false)} />
        ) : (
          <>
            <p>只在你选择的时间内共享，每次位置保留 3 分钟，随时可以停止。</p>
            <button className="primary" disabled={!online} onClick={() => setConfirm(true)}>
              <Navigation />
              开启位置共享
            </button>
          </>
        )}
        {mine && <Position point={mine} />}
      </section>
      <small className="geo-note">
        <ShieldCheck />
        <span>
          每次位置最多显示 3 分钟，地址可能有偏差。停止后对方下次同步会清除位置，已保存的副本无法收回。
        </span>
      </small>
    </div>
  )
}
