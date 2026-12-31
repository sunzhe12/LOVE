import { lazy, Suspense, useEffect, useState } from 'react'
import { ChevronRight, Clock3, LocateFixed, MapPin, Navigation, RefreshCw, UsersRound } from 'lucide-react'
import { useApp, useTask } from './lib/store'
import {
  distanceHint,
  native,
  preciseRange,
  type Duration,
  type Point,
  type ShareMode,
} from './lib/location'
import { time, iso } from './lib/model'
import './location.css'

const SharedMap = lazy(() => import('./SharedMap'))
type Side = 'mine' | 'other'
function Modes({
  mode,
  choose,
  disabled = false,
}: {
  mode: ShareMode
  choose: (mode: ShareMode) => void
  disabled?: boolean
}) {
  return (
    <div className="geo-tabs" role="group" aria-label="我的位置更新方式">
      <button aria-pressed={mode === 'manual'} onClick={() => choose('manual')} disabled={disabled}>
        手动刷新
      </button>
      <button aria-pressed={mode === 'auto'} onClick={() => choose('auto')} disabled={disabled}>
        每 2 分钟
      </button>
    </div>
  )
}
const autoDescription = native
  ? '约每 2 分钟更新一次。锁屏或切到后台也会尝试定位，系统会显示提示。未允许通知时可能仅前台更新。可能增加耗电，系统限制或断网会延迟更新。'
  : '网页在前台时约每 2 分钟更新一次，关闭地图后仍会更新。锁屏或切到后台会暂停，恢复前台后继续。'

function Permission({ cancel, switching }: { cancel: () => void; switching: boolean }) {
  const { sharing, other } = useApp()
  const [mode, chooseMode] = useState<ShareMode>(switching ? 'auto' : 'manual')
  const [duration, choose] = useState<Duration>(60)
  const [address, allow] = useState(false)
  return (
    <div className="geo-consent">
      <h3>{switching ? '开启每 2 分钟自动更新？' : '向「' + other.name + '」共享我的位置'}</h3>
      {!switching && <Modes mode={mode} choose={chooseMode} />}
      <p>
        {mode === 'manual' ? '开启时定位一次，之后仅在你打开位置共享或点刷新时更新。' : autoDescription}
      </p>
      {!switching && (
        <>
          <b>共享时长</b>
          <div className="geo-tabs" role="group" aria-label="共享时长">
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
            另一半和服务器管理者可见位置、精度、时间及地址。服务器仅在内存里保留最后一次位置，直到停止或到期。
          </p>
          {native && <p>系统地址服务会尝试将坐标转换为街道。</p>}
          {sharing.geocoder && (
            <label className="geo-allow">
              <input
                type="checkbox"
                aria-label="使用腾讯地图解析街道地址"
                checked={address}
                onChange={(e) => allow(e.target.checked)}
              />
              <span>
                使用腾讯地图解析街道地址
                <small>选填。{native ? '系统查不到时，' : ''}经服务器将坐标发给腾讯地图。</small>
              </span>
            </label>
          )}
          <small>查看位置时，所选底图服务（OpenStreetMap 或 OpenFreeMap）会收到浏览区域的请求。</small>
        </>
      )}
      {switching && <p>只更新你共享给「{other.name}」的位置。原结束时间保持不变，可随时切回手动。</p>}
      <div className="geo-actions">
        <button className="soft" onClick={cancel}>
          取消
        </button>
        <button
          className="primary"
          onClick={() => {
            cancel()
            if (switching) void sharing.controller.switchMode('auto')
            else
              void sharing.controller.publish(true, {
                duration,
                address: address && sharing.geocoder,
                mode,
              })
          }}
        >
          {switching ? '开启自动更新' : '确认并共享'}
        </button>
      </div>
    </div>
  )
}

function age(point: Point, now: number) {
  const minutes = Math.max(0, Math.floor((now - point.updatedAt) / 60_000))
  if (minutes < 1) return '刚刚更新'
  if (minutes < 60) return minutes + ' 分钟前'
  return Math.floor(minutes / 60) + ' 小时' + (minutes % 60 ? (minutes % 60) + ' 分钟' : '') + '前'
}

export function LocationPanel() {
  const { sharing, session, other, me, open, connection, avatar } = useApp()
  const {
    controller,
    activeUntil,
    pendingStop,
    mine,
    other: partner,
    busy,
    error,
    authorized,
    mode,
    runner,
  } = sharing
  const [confirm, setConfirm] = useState<'start' | 'auto' | null>(null)
  const [focus, setFocus] = useState<Side | null>(null)
  const [now, tick] = useState(Date.now)
  const { busy: refreshing, run } = useTask()
  useEffect(() => {
    if (!sharing.supported) return
    const leave = controller.enter()
    void run(() => controller.refresh(false))
    const clock = setInterval(() => tick(Date.now()), 15000)
    return () => {
      clearInterval(clock)
      leave()
    }
  }, [controller, sharing.supported])
  const online = connection === 'connected'
  const selected = focus && sharing[focus]
  useEffect(() => {
    if (!selected) setFocus(null)
  }, [!!selected])
  useEffect(() => {
    if ((confirm === 'auto' && !authorized) || (confirm === 'start' && activeUntil)) setConfirm(null)
  }, [confirm, authorized, activeUntil])
  const until = (iso(activeUntil) === iso() ? '' : '明天 ') + time(activeUntil)
  if (!session || !other.id || !controller.secure || !sharing.supported) {
    const unpaired = !session || !other.id
    return (
      <div className="flow geo-empty">
        <UsersRound />
        <h3>
          {unpaired ? '配对后再分享位置' : !controller.secure ? '请使用安全连接' : '位置共享暂不可用'}
        </h3>
        <p>
          {unpaired
            ? '配对成功后，你们可以各自选择何时共享。未开启时不会请求定位。'
            : !controller.secure
              ? '请使用 HTTPS 双人服务。局域网 HTTP 体验页无法共享位置。'
              : '请检查网络，并确认双人服务已升级到 V0.2.8 或更高版本。'}
        </p>
        <button className="soft" onClick={() => open('pair')}>
          {unpaired ? '前往双人空间' : '查看连接'}
          <ChevronRight />
        </button>
      </div>
    )
  }
  if (confirm) return <Permission switching={confirm === 'auto'} cancel={() => setConfirm(null)} />
  const people = {
    mine: { name: me.name, avatar: avatar(me.id) },
    other: { name: other.name, avatar: avatar(other.id) },
  }
  const available = !!mine || !!partner
  const sending = busy === 'start' || busy === 'update'
  const waiting = refreshing || sending || busy === 'mode'
  return (
    <div className="geo-panel">
      <div className="geo-stage">
        {available ? (
          <Suspense fallback={<div className="geo-idle">正在展开地图…</div>}>
            <SharedMap
              mine={mine}
              other={partner}
              me={people.mine}
              partner={people.other}
              focus={focus}
              onFocus={setFocus}
            />
          </Suspense>
        ) : (
          <div className="geo-idle">
            <span>
              <MapPin />
            </span>
            <b>{waiting ? '正在获取位置…' : '暂时没有共享位置'}</b>
            <small>一方开启后，位置会显示在这里</small>
          </div>
        )}
        {mine && partner && !selected && (
          <span className="geo-distance">
            <Navigation />
            {distanceHint(mine, partner)}
          </span>
        )}
      </div>
      <div className="geo-dock">
        <div className="geo-legend">
          {(['mine', 'other'] as const).map((side) => {
            const point = sharing[side]
            const name = side === 'mine' ? '我' : other.name
            return (
              <button
                key={side}
                className="geo-person"
                data-side={side}
                data-testid={'location-' + side}
                disabled={!point}
                aria-pressed={side === focus}
                onClick={() => setFocus(side === focus ? null : side)}
              >
                <span>
                  <i />
                  {name}
                </span>
                <small data-old={point && now - point.updatedAt > 300000}>
                  {point
                    ? age(point, now)
                    : side === 'mine' && pendingStop
                      ? '等待撤回'
                      : (side === 'mine' ? activeUntil : sharing.otherUntil)
                        ? '等待更新'
                        : '未共享'}
                </small>
              </button>
            )
          })}
          <button
            className="geo-refresh"
            aria-label={authorized ? '刷新并同步' : '刷新对方位置'}
            disabled={!online || refreshing || !!busy}
            onClick={() => run(() => controller.refresh(true))}
          >
            <RefreshCw className={waiting ? 'geo-spinning' : ''} />
            {waiting ? '更新中' : '刷新'}
          </button>
        </div>
        {selected && (
          <div className="geo-detail" aria-live="polite">
            <LocateFixed />
            <div>
              <b>{selected.accuracy > preciseRange ? '大致位置' : selected.address || '上次共享的位置'}</b>
              <small>
                {iso(selected.updatedAt) !== iso() ? '昨天 ' : ''}
                {time(selected.updatedAt)} 更新 · 精度约 {Math.max(1, Math.ceil(selected.accuracy))} 米
              </small>
            </div>
          </div>
        )}
        {(!online || error) && (
          <p className="geo-error" role="alert">
            {error || '已离线，地图显示上次收到的位置。'}
          </p>
        )}
        {pendingStop ? (
          <button className="soft" disabled={busy === 'stop'} onClick={() => void controller.stop()}>
            {busy === 'stop' ? '正在撤回…' : '重试撤回'}
          </button>
        ) : activeUntil || sending ? (
          <>
            <div className="geo-actions">
              {authorized && (
                <Modes
                  mode={mode}
                  disabled={busy === 'mode' || (!online && mode === 'manual')}
                  choose={(next) => {
                    if (next === mode) return
                    if (next === 'auto') setConfirm('auto')
                    else void controller.switchMode('manual')
                  }}
                />
              )}
              <button className="geo-stop" onClick={() => void controller.stop()}>
                停止共享
              </button>
            </div>
            {!!activeUntil && (
              <small className="geo-until">
                <Clock3 />
                {!authorized
                  ? sharing.legacy
                    ? '旧版共享，请停止后重新开启'
                    : '本页未获更新授权'
                  : mode === 'manual'
                    ? '打开或刷新时同步'
                    : runner === 'device'
                      ? '自动更新中'
                      : runner === 'starting'
                        ? '正在启动自动更新'
                        : '仅前台自动更新'}{' '}
                · 至 {until}
              </small>
            )}
          </>
        ) : (
          <button className="primary" disabled={!online} onClick={() => setConfirm('start')}>
            <Navigation />
            开启位置共享
          </button>
        )}
      </div>
    </div>
  )
}
