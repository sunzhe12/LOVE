import { createRoot } from 'react-dom/client'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, type ReactNode } from 'react'
import {
  House,
  MessageCircle,
  Images,
  Armchair,
  UsersRound,
  Plus,
  Bell,
  Navigation,
  X,
  ChevronLeft,
  WifiOff,
} from 'lucide-react'
import { Provider, useApp, type Tab, type Panel, type Screen } from './lib/store'
import { Home, Cover, History, EditRecord, Mood, RecordMenu, Notices } from './Home'
import { Album } from './Album'
import { Chat, PhotoDetail, Room, Writer } from './Moments'
import { Upload } from './Upload'
import { RoutineEditor } from './Routines'
import { Settings, Account } from './Settings'
import Cycle from './Cycle'
import { MapPanel } from './Maps'
import { LocationPanel } from './Location'
import { LifePanel } from './Life'
import './style.css'
import './life.css'
import './mobile.css'
import './design.css'
import './routines.css'
import { MemoryPanel } from './MemoryWall'
import { WindowPanel, WindowEditor } from './SharedWindow'
import './memory.css'
import { useMobileViewport, usePhoneBack } from './lib/mobile'

const pages = [
  ['home', '首页', House],
  ['chat', '聊天', MessageCircle],
  ['album', '相册', Images],
  ['room', '小屋', Armchair],
  ['us', '我们', UsersRound],
] as const
const titles: Record<Panel, string> = {
  echo: '送个回应',
  scenes: '场景',
  decor: '布置小屋',
  window: '同一扇窗',
  windowEdit: '分享窗景',
  map: '地图',
  collection: '回忆',
  routine: '日常作息',
  keepsakes: '物品墙',
  look: '角色换装',
  add: '记录这一刻',
  moods: '心情日记',
  mood: '分享心情',
  dates: '纪念日',
  date: '添加纪念日',
  wishes: '心愿单',
  wish: '添加心愿',
  cycle: '生理期',
  location: '位置共享',
  cover: '主页背景',
  upload: '记录照片',
  detail: '照片详情',
  writer: 'AI 灵感',
  pair: '双人空间',
  profile: '编辑资料',
  start: '在一起的日子',
  notice: '消息与提醒',
  privacy: '隐私与数据',
  leave: '解散双人空间',
  clear: '清除示例',
  message: '消息详情',
}
function contents(s: Screen) {
  switch (s.panel) {
    case 'window':
      return <WindowPanel />
    case 'windowEdit':
      return <WindowEditor />
    case 'routine':
      return <RoutineEditor {...s} />
    case 'map':
      return <MapPanel {...s} />
    case 'decor':
    case 'scenes':
    case 'collection':
    case 'keepsakes':
      return <MemoryPanel {...s} />
    case 'echo':
    case 'look':
      return <LifePanel {...s} />
    case 'add':
      return <RecordMenu />
    case 'wishes':
    case 'dates':
    case 'moods':
      return <History panel={s.panel} />
    case 'wish':
    case 'date':
    case 'start':
      return <EditRecord {...s} />
    case 'mood':
      return <Mood />
    case 'notice':
      return <Notices />
    case 'cover':
      return <Cover />
    case 'location':
      return <LocationPanel />
    case 'cycle':
      return <Cycle />
    case 'upload':
      return <Upload {...s} />
    case 'detail':
      return <PhotoDetail id={s.id} />
    case 'writer':
      return <Writer {...s} />
    default:
      return <Account {...s} />
  }
}
function Sheet({
  s,
  child,
  top,
  children,
}: {
  s: Screen
  child: boolean
  top: boolean
  children: ReactNode
}) {
  const { pop, dismiss, rows, me } = useApp()
  const readOnly =
    s.id &&
    (s.panel === 'date' || s.panel === 'wish') &&
    rows.some((r) => r.id === s.id && r.memberId !== me.id)
  const body = useRef<HTMLElement>(null)
  useEffect(() => {
    if (top) body.current?.focus({ preventScroll: true })
  }, [top])
  const title =
    s.id && ['date', 'wish', 'upload'].includes(s.panel)
      ? (readOnly ? '查看' : '编辑') +
        ({ date: '纪念日', wish: '心愿', upload: '照片' } as Record<string, string>)[s.panel]
      : titles[s.panel]
  return (
    <div
      className="veil"
      hidden={!top}
      onClick={(e) => {
        if (e.target === e.currentTarget) pop()
      }}
    >
      <section
        data-sheet={s.panel}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-label={title}
        ref={body}
        className="sheet"
      >
        <div className="sheet-top">
          {child && (
            <button className="icon" aria-label="返回" onClick={pop}>
              <ChevronLeft />
            </button>
          )}
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" onClick={dismiss}>
            <X />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  )
}
function App() {
  useMobileViewport()
  usePhoneBack()
  const {
    ready,
    tab,
    navigate,
    stack,
    open,
    pop,
    unread,
    session,
    connection,
    toast,
    viewVersion,
    sharing,
  } = useApp()
  const overlay = stack.length > 0
  const waiting = !!session && !ready && connection === 'offline'
  useEffect(() => {
    document.body.classList.toggle('locked', overlay)
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && overlay) pop()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [stack])
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return
    const listener = NativeApp.addListener('backButton', () => {
      if (overlay) pop()
      else if (tab !== 'home') navigate('home')
      else void NativeApp.minimizeApp()
    })
    return () => {
      void listener.then((handle) => handle.remove())
    }
  }, [tab, stack])
  const page: Record<Tab, ReactNode> = {
    home: <Home />,
    chat: <Chat />,
    album: <Album key={viewVersion} />,
    room: <Room key={viewVersion} />,
    us: <Settings />,
  }
  return (
    <>
      <div className={'app ' + tab + '-page'} inert={overlay}>
        <header>
          <div className="shell bar">
            <button className="brand" onClick={() => navigate('home')}>
              <img src="/mark.svg" alt="" />
              恋屿
            </button>
            <nav aria-label="主要功能" hidden={waiting}>
              {pages.map(([key, label, Icon]) => (
                <button
                  key={key}
                  className={tab === key ? 'active' : ''}
                  aria-current={tab === key ? 'page' : undefined}
                  onClick={() => navigate(key)}
                >
                  <Icon strokeWidth={tab === key ? 2.15 : 1.8} />
                  {label}
                  {key === 'chat' && unread > 0 && <i />}
                </button>
              ))}
            </nav>
            <div className="tools" hidden={waiting}>
              {sharing.activeUntil || sharing.pendingStop || sharing.busy || sharing.otherAvailable ? (
                <button
                  className="icon location-indicator"
                  data-active={!!sharing.activeUntil && !sharing.pendingStop}
                  aria-label="查看位置共享"
                  onClick={() => open('location')}
                >
                  <Navigation />
                </button>
              ) : null}
              <button className="icon" aria-label="消息与提醒" onClick={() => open('notice')}>
                <Bell />
              </button>
              <button className="primary" aria-label="记录" disabled={!ready} onClick={() => open('add')}>
                <Plus />
                <span>记录</span>
              </button>
            </div>
          </div>
        </header>
        {session && ready && connection === 'offline' && (
          <button className="offline" onClick={() => open('pair')}>
            连接中断，正在重试 · 查看连接
          </button>
        )}
        <main className="shell">
          {ready ? (
            page[tab]
          ) : waiting ? (
            <section className="card flow waiting-for-sync">
              <WifiOff aria-hidden />
              <h2>双人记录暂未载入</h2>
              <p>网络恢复后会自动同步，个人记录将在确认身份后显示。</p>
              <button className="primary" onClick={() => open('pair')}>
                查看连接
              </button>
            </section>
          ) : (
            <div className="empty" role="status">
              正在打开恋屿…
            </div>
          )}
        </main>
      </div>
      {stack.map((s, i) => (
        <Sheet key={i + s.panel} s={s} child={i > 0} top={i === stack.length - 1}>
          {contents(s)}
        </Sheet>
      ))}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <Provider>
    <App />
  </Provider>,
)
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
