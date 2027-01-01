import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Droplet,
  Heart,
  HeartHandshake,
  Link2,
  MapPin,
  ListChecks,
  PencilLine,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Avatar, Delete, Empty } from './Home'
import { avatarSet, avatarSets } from './lib/avatars'
import { diff, iso, stamp, time, type Gender } from './lib/model'
import { personalImage } from './lib/personalImage'
import { defaultBase, request, useApp, useTask, type Screen, type Session } from './lib/store'
import { trial, trialPermission, invitationLink } from './lib/entry'
import './settings.css'

export function Settings() {
  const {
    me,
    other,
    open,
    session,
    connection,
    start,
    today,
    dates,
    wishes,
    moods,
    rows,
    cycleEnabled,
    cyclePaused,
    cycleSyncFailed,
    sharing,
  } = useApp()
  const hasSamples = !session && rows.some((row) => row.sample)
  const status = !session
    ? '本机空间'
    : connection === 'offline'
      ? '正在重连'
      : other.id
        ? '已配对'
        : '等待另一半'
  const cycleHint = !cycleEnabled
    ? '未开启'
    : cyclePaused
      ? '待撤回'
      : !session
        ? '仅本机'
        : cycleSyncFailed || connection !== 'connected'
          ? '等待同步'
          : other.id
            ? '已分享阶段'
            : '已开启'
  const items = [
    ['dates', CalendarDays, '纪念日', dates.length + ' 个'],
    [
      'wishes',
      ListChecks,
      '心愿单',
      '已完成 ' + wishes.filter((w) => w.data.done).length + ' / ' + wishes.length,
    ],
    ['moods', Smile, '心情日记', moods.length + ' 条'],
    [
      'location',
      MapPin,
      '位置共享',
      !session || !other.id
        ? '配对后可用'
        : sharing.pendingStop
          ? '待撤回'
          : sharing.activeUntil
            ? sharing.authorized
              ? sharing.mode === 'auto'
                ? sharing.runner === 'device'
                  ? '每 2 分钟更新'
                  : '前台自动更新'
                : '共享中 · 手动'
              : '已共享上次位置'
            : sharing.otherAvailable
              ? '对方已共享'
              : '未开启',
    ],
    ['cycle', Droplet, '生理期', cycleHint],
    ['writer', Sparkles, 'AI 灵感', '总结与文案'],
  ] as const
  return (
    <div className="us-layout">
      <section className="card us-portrait">
        <div className="us-top">
          <span className={'us-state' + (session && connection === 'connected' ? ' online' : '')}>
            {status}
          </span>
          <button onClick={() => open('profile')}>
            <PencilLine size={15} />
            编辑资料
          </button>
        </div>
        <div className="us-people">
          <button aria-label="编辑我的头像" aria-describedby="us-my-name" onClick={() => open('profile')}>
            <Avatar id={me.id} />
            <b id="us-my-name">{me.name}</b>
          </button>
          <Heart aria-hidden fill="currentColor" />
          {other.id ? (
            <span>
              <Avatar id={other.id} />
              <b>{other.name}</b>
            </span>
          ) : (
            <button onClick={() => open('pair')}>
              <Avatar id={other.id} />
              <b>邀请加入</b>
            </button>
          )}
        </div>
        <button className="us-since" onClick={() => open('start')}>
          {start ? (
            <span>
              在一起 <strong>{Math.max(0, diff(today, start))}</strong> 天
            </span>
          ) : (
            <span>设置恋爱开始日期</span>
          )}
          <small>
            {start && start.replaceAll('-', '.')}
            <ChevronRight size={15} />
          </small>
        </button>
        <button className="primary" onClick={() => open('pair')}>
          <HeartHandshake />
          {!session ? '邀请另一半' : other.id ? '管理双人空间' : '查看邀请码'}
        </button>
      </section>
      <section className="card us-list">
        <div className="head">
          <h2>我们的记录</h2>
        </div>
        {items
          .filter(([panel]) => panel !== 'cycle' || me.gender === 'female')
          .map(([panel, Icon, title, hint]) => (
            <button
              key={panel}
              aria-label={panel === 'cycle' || panel === 'location' ? title : undefined}
              aria-describedby={
                panel === 'cycle' || panel === 'location' ? 'us-' + panel + '-status' : undefined
              }
              onClick={() => open(panel)}
            >
              <span className={'us-badge us-' + panel}>
                <Icon size={19} />
              </span>
              {title}
              <small id={panel === 'cycle' || panel === 'location' ? 'us-' + panel + '-status' : undefined}>
                {hint}
              </small>
              <ChevronRight />
            </button>
          ))}
      </section>
      <section className="card us-list us-options">
        <button onClick={() => open('privacy')}>
          <ShieldCheck />
          隐私与数据
          <ChevronRight />
        </button>
        {hasSamples && (
          <button onClick={() => open('clear')}>
            <Trash2 />
            清除示例<small>保留个人记录</small>
            <ChevronRight />
          </button>
        )}
      </section>
    </div>
  )
}

const genderOptions = [
  ['unspecified', '未设置'],
  ['female', '女'],
  ['male', '男'],
] as const

function Profile() {
  const {
    me,
    members,
    session,
    avatarPair,
    avatarImage,
    profile,
    pop,
    notify,
    canPersonalize,
    cycleEnabled,
  } = useApp()
  const side = members[0]?.id === me.id ? 0 : 1
  const picker = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(me.name)
  const [gender, setGender] = useState<Gender>(me.gender ?? 'unspecified')
  const [style, setStyle] = useState(avatarPair)
  const [image, setImage] = useState(avatarImage)
  const { run, busy } = useTask()
  const { run: readFile, busy: reading } = useTask()
  const locked = busy || reading
  return (
    <form
      className="flow"
      onSubmit={(e) => {
        e.preventDefault()
        if (locked || !name.trim()) return
        void run(async () => {
          await profile(name.trim(), gender, style, image)
          pop()
          notify('资料已更新')
        })
      }}
    >
      {canPersonalize ? (
        <div>
          <div className="us-avatar-picker">
            <input
              hidden
              type="file"
              aria-label="上传头像"
              ref={picker}
              accept="image/*"
              disabled={locked}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void readFile(async () => setImage(await personalImage(file, 'avatar')))
              }}
            />
            <button
              type="button"
              disabled={locked}
              aria-label="从相册选择"
              onClick={() => picker.current?.click()}
            >
              <img src={image || avatarSet(style).src[side]} alt="头像预览" />
              <span>
                <Camera />
                {reading ? '处理中…' : '从相册选择'}
              </span>
            </button>
            <small>也可选用下方头像，保存后生效</small>
          </div>
          <div role="group" aria-label="预设头像" className="us-avatar-options">
            {avatarSets.map(({ key, title, src }) => (
              <button
                key={key}
                type="button"
                disabled={locked}
                aria-pressed={!image && style === key}
                onClick={() => {
                  setStyle(key)
                  setImage('')
                }}
              >
                <span>
                  <img src={src[side]} alt="" />
                  {!image && style === key && <Check aria-hidden />}
                </span>
                {title}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <small>当前双人服务仅支持修改昵称，请更新服务后设置头像和性别。</small>
      )}
      <label>
        我的昵称
        <input
          disabled={busy}
          maxLength={32}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {canPersonalize && (
        <div className="us-gender">
          <b>
            我的性别 <small>选填 · 不向伴侣展示</small>
          </b>
          <div role="group" aria-label="我的性别" className="segments">
            {genderOptions.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={gender === value ? 'selected' : ''}
                aria-pressed={gender === value}
                disabled={busy}
                onClick={() => setGender(value)}
              >
                {label}
              </button>
            ))}
          </div>
          {cycleEnabled && gender !== 'female' ? (
            <small role="alert">
              保存后将关闭生理期提醒{session && '并撤回阶段分享'}，记录明细仍保留在本机。
            </small>
          ) : gender === 'female' ? (
            <small>
              保存后可在「我们 → 生理期」{cycleEnabled ? '关闭提醒' : '自愿开启提醒'}。
              {session && '开启后仅向伴侣分享当天阶段，'}记录明细只留在本机。
            </small>
          ) : gender === 'unspecified' ? (
            <small>选择「女」并保存后，可在「我们」中设置生理期提醒。</small>
          ) : null}
        </div>
      )}
      <small>
        {session
          ? trial
            ? '体验空间使用 HTTP 传输，请只使用示例照片。'
            : '昵称和头像将同步到双人空间。'
          : '本机资料只保存在当前设备，配对后需单独设置。'}
      </small>
      <button className="primary" disabled={locked || !name.trim()}>
        保存
      </button>
    </form>
  )
}

function serviceBase(input: string) {
  const value = input.trim()
  if (!value) {
    if (Capacitor.isNativePlatform()) throw new Error('请先填写双人空间的 HTTPS 服务地址')
    return ''
  }
  const invalid = new Error('请输入 HTTPS 服务域名，例如 https://love.example.org')
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw invalid
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (
    (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw invalid
  return url.origin
}

function Connect({ prefill }: { prefill?: string }) {
  const { me, auth, open, notify, avatarPair } = useApp()
  const faces = avatarSet(avatarPair).src
  const fromInvite = prefill !== undefined
  const [joining, setJoining] = useState(fromInvite || (trial && !trialPermission()))
  const [name, setName] = useState(trial || fromInvite ? '' : me.name)
  const [invite, setInvite] = useState(prefill ?? '')
  const [endpoint, setEndpoint] = useState(fromInvite ? '' : defaultBase)
  const { run, busy } = useTask()
  const code = invite.replace(/[\s-]/g, '').toUpperCase()
  const needsAddress = Capacitor.isNativePlatform() && !defaultBase
  return (
    <form
      className="flow"
      onSubmit={(e) => {
        e.preventDefault()
        void run(async () => {
          if (joining && !/^[A-HJ-NP-Z2-9]{16}$/.test(code)) throw new Error('请核对 16 位邀请码')
          const base = serviceBase(endpoint)
          const input = { name: name.trim(), ...(joining ? { invite: code } : {}) }
          const result = await request<Omit<Session, 'base'>>(
            joining ? 'join' : 'create',
            input,
            null,
            base,
          )
          if (!result.token || !result.roomId || !result.memberId)
            throw new Error('服务响应异常，请核对地址')
          auth({ ...result, base })
          if (joining) notify('已加入双人空间')
          else open('pair')
        })
      }}
    >
      {(trial || fromInvite) && (
        <div className="trial-hero">
          <div className="paired-faces">
            <img src={faces[0]} alt="" />
            <Heart fill="currentColor" />
            <img src={faces[1]} alt="" />
          </div>
          <h2>{joining ? '加入你们的小屋' : '一起住进恋屿'}</h2>
          <span>
            {joining
              ? prefill === '' && !code
                ? '邀请链接不完整，请向另一半索取 16 位邀请码'
                : prefill
                  ? '邀请码已填好，取个昵称就能加入'
                  : '输入第一台手机显示的邀请码'
              : '创建后，让另一半扫你屏幕上的二维码'}
          </span>
        </div>
      )}
      {(!trial || !!trialPermission()) && (
        <div className="segments">
          {['创建空间', '加入空间'].map((label, i) => (
            <button
              key={label}
              type="button"
              disabled={busy}
              aria-pressed={joining === !!i}
              className={joining === !!i ? 'selected' : ''}
              onClick={() => setJoining(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {!trial && !prefill && (
        <p className="us-note">
          {joining
            ? '请使用另一半发来的邀请码，两台设备需连接同一个服务。'
            : '创建一个空白空间，获得邀请码后私下发给另一半。'}
          本机示例和个人记录会留在此设备，不会自动上传。
        </p>
      )}
      <label>
        我的昵称
        <input
          placeholder="你希望对方怎么称呼你？"
          enterKeyHint={joining && !invite ? 'next' : 'done'}
          autoComplete="nickname"
          required
          maxLength={32}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {joining && (
        <label>
          邀请码
          <input
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={48}
            placeholder="输入 16 位邀请码"
            value={invite}
            onChange={(e) => setInvite(e.target.value)}
          />
        </label>
      )}
      {!trial && (!fromInvite || needsAddress) && (
        <details className="us-server" open={needsAddress || undefined}>
          <summary>服务地址{needsAddress ? '（必填）' : '（自托管）'}</summary>
          <input
            type="url"
            aria-label="服务地址"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required={needsAddress}
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            placeholder={needsAddress ? 'https://love.example.org' : location.origin}
          />
          <small>
            只使用你信任的服务。双人记录将保存在此服务器上。
            {!Capacitor.isNativePlatform() && '留空使用当前网页的服务。'}
          </small>
        </details>
      )}
      {trial && (
        <small className="trial-info">
          同一 Wi-Fi 下的临时空间，内容对两人可见。HTTP
          传输未加密，请只用示例照片。电脑停止服务后清空双人记录。
        </small>
      )}
      <button
        className="primary"
        disabled={busy || !name.trim() || (joining && !code) || (needsAddress && !endpoint.trim())}
      >
        <Link2 />
        {busy ? '连接中…' : joining ? '确认加入' : trial ? '创建体验空间' : '生成邀请码'}
      </button>
    </form>
  )
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    throw new Error('未获得剪贴板权限，请长按文字复制')
  }
}

function InviteArt({ link }: { link: string }) {
  const [img, setImg] = useState('')
  useEffect(() => {
    let current = true
    void import('./lib/qr')
      .then(({ inviteArt }) => {
        if (current) setImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(inviteArt(link).svg))
      })
      .catch(() => {
        if (current) setImg('')
      })
    return () => {
      current = false
    }
  }, [link])
  return img ? (
    <img className="invite-art" alt="第二台手机扫码加入" src={img} />
  ) : (
    <small>也可以手动输入下方邀请码</small>
  )
}
function Pair({ session }: { session: Session }) {
  const { invite = '', expiresAt = 0 } = session
  const { me, other, open, ticket, notify, connection, auth, navigate, refresh, lastSync } = useApp()
  const link = invitationLink(session.base, invite)
  const [confirm, setConfirm] = useState(false)
  const [disconnect, setDisconnect] = useState(false)
  const [now, setNow] = useState(Date.now)
  const { busy, run } = useTask()
  const valid = !!invite && expiresAt > now
  useEffect(() => {
    if (other.id || !valid) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, expiresAt - Date.now() + 20))
    return () => window.clearTimeout(timer)
  }, [other.id, valid, expiresAt])
  useEffect(() => {
    if (connection !== 'offline') setDisconnect(false)
  }, [connection])
  if (connection === 'offline' && disconnect)
    return (
      <div className="flow">
        <h3>只断开本机连接？</h3>
        <p>
          这会移除当前设备的登录凭据。另一半仍能访问共享记录，包括已分享的阶段。断开会停止本机定位，最后的位置可能保留到本次授权结束。若要主动撤回，请先恢复连接并停止位置共享、关闭生理期提醒。断开后无法找回登录凭据，也无法再打开此空间在本机的生理期明细。
        </p>
        <div className="us-confirm">
          <button className="soft" onClick={() => setDisconnect(false)}>
            取消
          </button>
          <button
            className="danger"
            onClick={() => {
              auth(null)
              notify('已返回本机空间，服务端记录仍保留')
            }}
          >
            确认断开
          </button>
        </div>
      </div>
    )
  return (
    <div className="flow">
      {other.id ? (
        <div className="us-ticket">
          <span className="us-linked">
            <Avatar id={me.id} />
            <Heart size={20} fill="currentColor" />
            <Avatar id={other.id} />
          </span>
          <strong>
            {me.name} 和 {other.name} 已配对
          </strong>
          <small>
            你们可以看到彼此的头像、聊天、相册、心情、纪念日、心愿、窗景和小屋动态。个人资料只由本人修改。
          </small>
          {trial && (
            <button className="primary" onClick={() => navigate('home')}>
              开始双人体验
            </button>
          )}
        </div>
      ) : connection === 'offline' ? (
        <p>连接中断，请检查网络。恢复后会自动刷新配对状态。</p>
      ) : (
        <>
          <div className="us-ticket">
            {valid && link && (
              <>
                <b>第二台手机扫这里</b>
                <InviteArt key={link} link={link} />
              </>
            )}
            <small>{valid ? '只可使用一次的邀请码' : '邀请码已失效'}</small>
            {valid && (
              <>
                <code>{invite}</code>
                <small>
                  {trial
                    ? '仅在本次体验服务运行时有效'
                    : '有效期至 ' + iso(expiresAt) + ' ' + time(expiresAt)}
                </small>
              </>
            )}
          </div>
          {valid && (!trial || navigator.clipboard?.writeText !== undefined) && (
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  await copyText(invite)
                  notify('已复制邀请码')
                })
              }
            >
              <Copy />
              复制邀请码
            </button>
          )}
          <p>
            {link
              ? '请用系统相机扫码，在浏览器中打开。只给另一半看此码。'
              : '让另一半在「我们」里点「邀请另一半」，选择「加入空间」并填入邀请码。'}
            加入后，对方可以看到这里已有的全部记录。
          </p>
          {confirm && valid && <p>重新生成后，旧邀请码会立即失效。</p>}
          <button
            className="soft"
            disabled={busy}
            onClick={() => {
              if (valid && !confirm) return setConfirm(true)
              void run(async () => {
                const next = await request<{ invite: string; expiresAt: number }>('invite', {}, session)
                ticket(next)
                setConfirm(false)
                setNow(Date.now())
                notify('邀请码已更新')
              })
            }}
          >
            <RefreshCw />
            {confirm && valid ? '确认换新码' : '重新生成邀请码'}
          </button>
        </>
      )}
      <button
        className="sync-line"
        onClick={() =>
          run(async () => {
            await refresh()
          })
        }
        disabled={busy}
      >
        <RefreshCw />
        {connection === 'offline'
          ? '连接中断 · 点此重试'
          : lastSync
            ? '上次同步 ' + time(lastSync) + ' · 立即刷新'
            : '正在连接…'}
      </button>
      <div className="us-address">
        服务地址 <span>{session.base || location.origin}</span>
      </div>
      {connection === 'offline' ? (
        <button className="remove" onClick={() => setDisconnect(true)}>
          只断开本机连接
        </button>
      ) : (
        <button className="remove" onClick={() => open('leave')}>
          解散双人空间
        </button>
      )}
    </div>
  )
}

function Confirm({ leave }: { leave: boolean }) {
  const { session, auth, clearSamples, pop, notify } = useApp()
  const { busy, run } = useTask()
  return (
    <div className="flow">
      <h3>{leave ? '解散后，两台设备都会失去访问权限。' : '清除本机的示例内容？'}</h3>
      <p>
        {leave
          ? '服务器上的个人资料、照片、聊天和其他双人记录将永久删除，无法找回。此空间的生理期明细留在本机，但解散后无法再打开，请提前另存。本机空间记录不受影响。'
          : '将移除示例日期、心愿、聊天、心情、照片和回应。已删除照片上的回应也会移除，物品墙会重新整理。其他个人记录会保留。'}
      </p>
      <div className="us-confirm">
        <button className="soft" disabled={busy} onClick={pop}>
          取消
        </button>
        <button
          className="danger"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (leave && session) {
                await request('leave', {}, session)
                auth(null)
                notify('已解散，已返回本机空间')
              } else if (!leave && !session) {
                await clearSamples()
                pop()
                notify('示例已清除')
              }
            })
          }
        >
          {leave ? '确认解散' : '确认清除'}
        </button>
      </div>
    </div>
  )
}

function Message({ id }: { id?: string }) {
  const { messages, me, other, session, pop, notify, remove } = useApp()
  const { run } = useTask()
  const item = messages.find((m) => m.id === id)
  if (!item) return <Empty>消息已删除</Empty>
  const mine = item.memberId === me.id
  const at = session ? item.updatedAt : stamp(item)
  return (
    <div className="flow">
      <div className="us-sender">
        <Avatar id={item.memberId} />
        <b>{mine ? me.name : other.name}</b>
        <small>
          {iso(at)} {time(at)}
        </small>
      </div>
      <p className="us-note us-text">{item.data.text}</p>
      <button
        className="soft"
        onClick={() =>
          run(async () => {
            await copyText(item.data.text)
            notify('消息已复制')
          })
        }
      >
        <Copy />
        复制消息
      </button>
      {mine && (
        <>
          {session && <small>删除后，对方也将看不到这条消息。</small>}
          <Delete
            onDelete={async () => {
              await remove(item)
              pop()
              notify('消息已删除')
            }}
          />
        </>
      )}
    </div>
  )
}

function Privacy() {
  const { open } = useApp()
  const [notices, show] = useState('')
  return (
    <div className="flow us-privacy">
      <div>
        <h3>本机空间</h3>
        <p>
          示例和本机记录只保存在当前应用或浏览器中。清除应用数据或卸载可能导致丢失，请另存重要照片和文字。
        </p>
      </div>
      <div>
        <h3>双人空间</h3>
        <p>
          昵称、头像、恋爱日期、聊天、照片、心情、纪念日、心愿、照片回应、纪念物选择、角色外观和作息会保存到所选服务器，另一半加入后可获取。个人首页背景和选填的性别也会保存在服务器上，只向本人返回。双人空间未做端到端加密，服务器管理者也可能读取这些资料。
        </p>
      </div>
      <div>
        <h3>生理期</h3>
        <p>
          生理期默认关闭。在「编辑资料」中选择「女」并保存后，可在「我们」中自愿开启。经期起止日期、流量和备注只存本机，按空间和身份分开保存。
        </p>
        <p>
          在双人空间开启后，服务器会同步当天日期和阶段，分别为你们显示提醒。关闭功能或更改性别后停止分享，已保存的副本无法远程撤回。本机记录和登录凭据没有独立密码保护，请妥善保管设备。
        </p>
      </div>
      <div>
        <h3>位置共享</h3>
        <p>
          仅在配对后由本人限时开启。位置、精度、地址和更新时间可被另一半与所选服务器的管理者看到。默认手动模式在开启、打开面板或主动刷新时定位。经本人确认后可改为约每
          2
          分钟自动更新，原生应用在系统允许时会在后台继续，网页仅在前台更新。服务器只在内存中保留最近一次位置，撤回送达或授权到期即清除。对方已保存的副本无法收回。
        </p>
        <p>
          原生应用会尝试用系统地址服务查找街道，可能由系统地图服务处理坐标。只有另行同意时，才会把坐标交给腾讯地图解析。应用不会把位置送给写作模型。打开地图或选点时，所选地图服务（OpenStreetMap
          或 OpenFreeMap）会收到浏览区域的图块请求。
        </p>
        <p>
          照片打卡单独选择，地名和经纬度随照片保存。配对后另一半也能查看。停止位置共享不影响打卡，可编辑自己的照片移除地点。
        </p>
      </div>
      <div>
        <h3>同一扇窗</h3>
        <p>
          每人保留一幅窗景。确认后，照片或所选天空、填写的城市和留言、分享时的本机时间会同步到双人空间。更新会替换旧内容，你也可以单独撤回自己的一侧。不会自动存入相册或发送给写作模型。
        </p>
        <p>
          窗景不读取设备位置。只有主动点「查询城市」后才会向 Open-Meteo
          发送输入的城市名，选定候选城市后使用大致市中心查询天气。该服务也能看到网络地址。天气仅供这次选择参考，不会在后台更新。
        </p>
      </div>
      <div>
        <h3>照片与写作</h3>
        <p>照片在设备上匹配小屋动作。在线写作只提交你确认的文字给模型服务，请先删去隐私信息。</p>
      </div>
      <div>
        <h3>删除与恢复</h3>
        <p>
          任意一方都能解散空间并删除服务器上的双人记录。已保存的副本无法远程删除。当前没有账号找回功能，切勿随意清除已配对设备的应用数据。
        </p>
      </div>
      <details
        onToggle={(e) => {
          if (e.currentTarget.open && !notices)
            void fetch('/third-party.txt')
              .then((r) => r.text())
              .then(show)
              .catch(() => show('暂时无法打开，请查看项目内 public/third-party.txt。'))
        }}
      >
        <summary>开源软件许可</summary>
        <pre className="notices">{notices || '正在载入…'}</pre>
      </details>
      <button className="soft" onClick={() => open('pair')}>
        双人空间
        <ChevronRight />
      </button>
    </div>
  )
}

export function Account({ panel, id, invite }: Screen) {
  const { session } = useApp()
  switch (panel) {
    case 'profile':
      return <Profile />
    case 'pair':
      return session ? <Pair session={session} /> : <Connect key={invite} prefill={invite} />
    case 'leave':
    case 'clear':
      return <Confirm leave={panel === 'leave'} />
    case 'message':
      return <Message id={id} />
    case 'privacy':
      return <Privacy />
    default:
      return null
  }
}
