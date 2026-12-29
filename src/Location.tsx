import { useEffect, useRef, useState } from 'react'
import {
  ChevronRight,
  Clock3,
  Copy,
  LocateFixed,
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
import './location.css'

function Position({ point }: { point: Point }) {
  const { notify } = useApp()
  const coords = point.latitude.toFixed(6) + ', ' + point.longitude.toFixed(6)
  const coarse = point.accuracy > preciseRange
  const locationName = coarse ? '大致位置' : point.address || '已获取坐标'
  return (
    <div className="geo-position">
      <strong>{locationName}</strong>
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
      <p>
        仅在前台约每分钟更新，到时自动停止。服务器管理者可能看到位置。服务器只在内存中保留最新位置，最多 3
        分钟。
      </p>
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
  const { sharing, session, other, me, open, refresh, connection, lastSync } = useApp()
  const { controller, activeUntil, pendingStop, mine, other: partner, busy, error, authorized } = sharing
  const [confirm, setConfirm] = useState(false)
  const [lastPull, pull] = useState(0)
  const { busy: refreshing, run } = useTask()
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
              : '请检查网络并确认双人服务已升级到 V0.2.6 或更高版本。'}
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
            aria-label="刷新对方位置"
            disabled={refreshing}
            onClick={() =>
              run(async () => {
                pull(Date.now())
                await refresh()
              })
            }
          >
            <RefreshCw />
            {refreshing
              ? '刷新中'
              : lastPull && lastSync && lastSync >= lastPull && Date.now() - lastPull < 2500
                ? '已刷新'
                : '刷新'}
          </button>
        </div>
        {partner ? (
          <Position point={partner} />
        ) : (
          <div className="geo-waiting">
            <MapPin />
            <b>暂时没有可查看的位置</b>
            <small>对方开启共享并更新后，这里会显示最新位置。</small>
          </div>
        )}
        {partner && mine && (
          <div className="geo-distance">
            <Navigation />
            {distanceHint(mine, partner)}
          </div>
        )}
        <small className="geo-foot">
          {online ? '刷新只查看已共享的位置，不会启动对方的定位。' : '连接已中断，暂时无法确认最新位置。'}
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
        {mine && <Position point={mine} />}
        {!!activeUntil && !pendingStop && (
          <>
            <small>
              {authorized
                ? '共享至 ' + until + ' · 仅在前台约每分钟更新'
                : '本次共享由其他页面开启或已在本机暂停。可随时停止。'}
            </small>
            {authorized && !mine && <small>上次位置已隐藏，正在等待新位置。</small>}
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
            {authorized && (
              <button
                className="soft"
                disabled={!!busy || !online}
                onClick={() => void controller.publish(true)}
              >
                <LocateFixed />
                {sending ? '定位中…' : '立即更新'}
              </button>
            )}
            <button className="geo-stop" onClick={() => void controller.stop()}>
              停止共享
            </button>
          </div>
        ) : confirm ? (
          <Permission cancel={() => setConfirm(false)} />
        ) : (
          <>
            <p>只在你选择的时间内共享，随时可以停止。</p>
            <button className="primary" disabled={!online} onClick={() => setConfirm(true)}>
              <Navigation />
              开启位置共享
            </button>
          </>
        )}
      </section>
      <small className="geo-note">
        <ShieldCheck />
        <span>
          街道地址由地图服务估算，可能存在偏差。停止后对方下次同步会清除位置，已保存的副本无法收回。
        </span>
      </small>
    </div>
  )
}
