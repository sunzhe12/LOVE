import { createContext, useContext, useState, useEffect, useRef, useMemo, type ReactNode } from 'react'
import { openDB } from 'idb'
import { routineId, type Daily, type Routine } from './routines'
import { diaryKey, todayPhase, type Period } from './cycle'
import { avatarSet, avatarSets } from './avatars'
import { localChanges, projectLife, defaultLooks, type Look } from './life'
import { clearRoomDrafts, clearPhotoDrafts, currentSession, scopeFor } from './uploadDraft'
import { trial, trialPermission, readEntry, startInvite } from './entry'
import {
  type Souvenir,
  type Gender,
  type Kind,
  type Entry,
  type Member,
  type Data,
  type Task,
  iso,
  seed,
  uid,
  stamp,
  until,
} from './model'

import type { Venue } from './memory'
import { native, type LocationSnapshot } from './location'
import { useSharing } from './sharing'
export type Tab = 'home' | 'chat' | 'album' | 'room' | 'us'
export type Panel =
  | 'echo'
  | 'collection'
  | 'scenes'
  | 'decor'
  | 'window'
  | 'windowEdit'
  | 'map'
  | 'routine'
  | 'keepsakes'
  | 'look'
  | 'add'
  | 'moods'
  | 'mood'
  | 'dates'
  | 'date'
  | 'wishes'
  | 'wish'
  | 'cover'
  | 'cycle'
  | 'location'
  | 'upload'
  | 'detail'
  | 'writer'
  | 'pair'
  | 'profile'
  | 'start'
  | 'notice'
  | 'privacy'
  | 'leave'
  | 'clear'
  | 'message'
export type Screen = {
  panel: Panel
  daily?: Daily
  showDaily?: (next?: Daily) => void
  companion?: string
  returnToEcho?: boolean
  invite?: string
  souvenir?: Souvenir
  venue?: Venue
  visit?: (next: Venue) => void
  id?: string
  task?: Task
  text?: string
}
export type Session = {
  token: string
  roomId: string
  memberId: string
  invite?: string
  expiresAt?: number
  base: string
}
type Changes = {
  members: Member[]
  records: Entry[]
  cursor: number
  hasMore: boolean
  location?: LocationSnapshot
  decor?: boolean
  windowViews?: boolean
  memoryWall?: boolean
  photoPlaces?: boolean
  routines?: boolean
  personalization?: boolean
}
const db = openDB('heartnest', 1, {
  upgrade(d) {
    d.createObjectStore('local', { keyPath: 'id' })
    d.createObjectStore('private')
  },
})
export const privateDB = async () => await db
const localMembers = (): Member[] => [
  {
    id: 'me',
    name: localStorage.getItem('myName') || '小桃',
    gender: (localStorage.getItem('myGender') as Gender) || 'unspecified',
  },
  { id: 'him', name: localStorage.getItem('theirName') || '阿屿' },
]
async function loadLocal() {
  const tx = (await db).transaction(['local', 'private'], 'readwrite')
  if (!(await tx.objectStore('private').get('started'))) {
    for (const item of seed()) await tx.objectStore('local').put(item)
    await tx.objectStore('private').put(true, 'started')
  }
  const rows: Entry[] = await tx.objectStore('local').getAll()
  await tx.done
  return rows
}
export class RequestError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}
export const defaultBase: string = trial ? '' : import.meta.env.VITE_API_ORIGIN || ''
function isCurrent(session?: Session | null) {
  return currentSession(scopeFor(session ?? null, 'me'), session?.token)
}
export async function request<T>(
  path: string,
  body?: unknown,
  session?: Session | null,
  base = session?.base ?? defaultBase,
): Promise<T> {
  if (session && !isCurrent(session)) throw Error('当前空间已切换，请重新打开页面')
  let result: Response
  let value
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), path === 'ai' ? 65000 : 18000)
  try {
    result = await fetch(base + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(path === 'create' && trial && !base && trialPermission()
          ? { 'X-Heartnest-Trial': trialPermission() }
          : {}),
        ...(session ? { Authorization: 'Bearer ' + session.token } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
      redirect: 'error',
    })
    value = await result.json().catch(() => null)
    if (controller.signal.aborted) throw controller.signal.reason
  } catch {
    if (controller.signal.aborted) throw new Error('请求超时，请稍后重试')
    throw new Error('连接失败，请检查网络和服务地址')
  } finally {
    clearTimeout(timeout)
  }
  if (!value) throw new Error('服务暂不可用，请检查地址')
  if (!result.ok) throw new RequestError(value.code, value.error || '请求失败')
  return value
}
export function merge(current: Entry[], rows: Entry[]) {
  const values = new Map(current.map((item) => [item.id, item]))
  for (const row of rows) if ((values.get(row.id)?.seq ?? -1) <= row.seq) values.set(row.id, row)
  return [...values.values()]
}
type WriteOptions = { createOnly?: boolean; createdAt?: number; ifSeq?: number }
async function writeLocal(inputRows: Entry[] | 'clear-samples', options: WriteOptions = {}) {
  const tx = (await db).transaction('local', 'readwrite')
  // Another tab may have turned a sample into a personal record while this tab was open.
  const snapshot: Entry[] | undefined = inputRows === 'clear-samples' ? await tx.store.getAll() : undefined
  const changes =
    inputRows === 'clear-samples'
      ? (snapshot ?? []).filter((r) => r.sample).map((r) => ({ ...r, deleted: true }))
      : inputRows
  const related = changes.some((x) => x.kind === 'echo' || (x.deleted && x.kind === 'photo'))
  if (inputRows !== 'clear-samples' && changes.length === 1) {
    const input = changes[0]
    const prev: Entry | undefined = await tx.store.get(input.id)
    if (prev && prev.kind !== input.kind) throw Error('该记录标识已被占用')
    if (!shared.has(input.kind) && (input.memberId !== 'me' || (prev && prev.memberId !== 'me')))
      throw Error('只能修改自己的内容')
    if (input.kind === 'cycleStatus' && !input.deleted && localStorage.getItem('myGender') !== 'female')
      throw Error('请先确认个人资料')
    if (options.createOnly && prev) {
      if (
        prev.kind === input.kind &&
        prev.memberId === input.memberId &&
        JSON.stringify(prev.data) === JSON.stringify(input.data)
      )
        return [prev]
      throw new RequestError('CONFLICT', '同一照片的内容已变化，请刷新后核对')
    }
    // Sample IDs have version zero, but must not be recreated after another tab cleared them.
    if (
      options.ifSeq !== undefined &&
      (options.ifSeq !== (prev?.seq ?? 0) || (!prev && input.id.startsWith('sample-')))
    )
      throw new RequestError('CONFLICT', '这条记录已经更新，请刷新后重试')
  }
  const result = related ? localChanges(snapshot ?? (await tx.store.getAll()), changes) : changes
  for (const r of result) {
    if (r.deleted) await tx.store.delete(r.id)
    else await tx.store.put(r)
  }
  await tx.done
  return result
}
const shared = new Set<Kind>(['couple'])
const personal = new Set<Kind>(['avatar', 'cover', 'look', 'cycleStatus', 'routine', 'decor', 'windowView'])
function useStore() {
  const [session, setSession] = useState<Session | null>(() =>
    JSON.parse(localStorage.getItem('session') || 'null'),
  )
  const sharing = useSharing(session, request)
  const [all, setAll] = useState<Entry[]>([])
  const [members, setMembers] = useState<Member[]>(() => (session ? [] : localMembers()))
  const [today, setToday] = useState(iso())
  const [ready, setReady] = useState(false)
  const [windowSupport, setWindowSupport] = useState(false)
  const [decorSupport, setDecorSupport] = useState(false)
  const [routineSupport, setRoutineSupport] = useState(false)
  const [connection, setConnection] = useState<'offline' | 'connected' | 'loading'>('loading')
  const [tab, setTab] = useState<Tab>('home')
  const [stack, setStack] = useState<Screen[]>(() =>
    !session && (trial || startInvite !== undefined) ? [{ panel: 'pair', invite: startInvite }] : [],
  )
  const refreshNow = useRef<() => Promise<void>>(async () => {})
  const [lastSync, synced] = useState<number>()
  const [chatDraft, updateDraft] = useState('')
  const [sending, setSending] = useState(false)
  const outgoing = useRef<{ id: string; text: string; createdAt: number; busy: boolean } | null>(null)
  const [viewVersion, newView] = useState(0)
  const [roomId, setRoomId] = useState('')
  const [wallSupport, setWallSupport] = useState(false)
  const [placeSupport, setPlaceSupport] = useState(false)
  const [toast, setToast] = useState('')
  const [personalSupport, setPersonalSupport] = useState(false)
  const [cycleRevision, refreshDiary] = useState(0)
  const [cycleSyncFailed, setCycleSyncFailed] = useState(false)
  const [seen, setSeen] = useState(
    Number(localStorage.getItem('seen-' + (session?.roomId || 'local')) || 0),
  )
  const timer = useRef(0)
  const active = useRef(session?.token)
  const myId = session?.memberId || 'me'
  const diary = diaryKey(session)
  const consentKey = 'share:' + diary
  const cycleChanged = () => refreshDiary((n) => n + 1)
  const canPersonalize = !session || personalSupport
  function notify(text: string) {
    setToast(text)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3200)
  }
  function pop() {
    // A slow save may finish after its sheet was closed and a different one opened.
    setStack((old) => (old.at(-1) === stack.at(-1) ? old.slice(0, -1) : old))
  }
  function returnWithPhoto(id: string) {
    setStack((old) =>
      old.at(-1) === stack.at(-1) && old.at(-1)?.returnToEcho && old.at(-2)?.panel === 'echo'
        ? [...old.slice(0, -2), { ...old[old.length - 2], companion: id }]
        : old,
    )
  }
  function dismiss() {
    setStack((old) => (old.at(-1) === stack.at(-1) ? [] : old))
  }
  function open(panel: Panel, options: Omit<Screen, 'panel'> = {}) {
    // Don't let a previous confirmation obscure the next sheet's controls.
    setToast('')
    setStack((old) => {
      const previous = old.at(-2)
      return panel === 'detail' && previous?.panel === panel && previous.id === options.id
        ? old.slice(0, -1)
        : [...old, { panel, ...options }]
    })
  }
  function navigate(target: Tab, id = '') {
    if (target === 'room' || (target === 'album' && id)) newView((v) => v + 1)
    setStack([])
    setTab(target)
    setRoomId(id)
    window.scrollTo(0, 0)
  }
  function removeObsoleteDrafts(changes: Entry[]) {
    const removed = changes.filter((row) => row.deleted && row.kind === 'photo').map((r) => r.id)
    if (removed.length) void clearPhotoDrafts(session?.roomId || 'local', removed)
  }
  function auth(next: Session | null) {
    if (!isCurrent(session)) return
    if (session && next?.token !== session.token) {
      sharing.controller.forget()
      localStorage.removeItem(consentKey)
    }
    if (next) localStorage.setItem('session', JSON.stringify(next))
    else localStorage.removeItem('session')
    if (session && session.roomId !== next?.roomId) void clearRoomDrafts(session.roomId)
    setChatDraft('')
    synced(undefined)
    setPersonalSupport(false)
    setCycleSyncFailed(false)
    active.current = next?.token
    setReady(false)
    setWindowSupport(false)
    setDecorSupport(false)
    setWallSupport(false)
    setPlaceSupport(false)
    setRoutineSupport(false)
    setConnection('loading')
    setMembers(next ? [] : localMembers())
    setAll([])
    setSession(next)
    navigate('home')
    setSeen(Number(localStorage.getItem('seen-' + (next?.roomId || 'local')) || 0))
  }
  useEffect(() => {
    if (session && startInvite !== undefined) notify('你已连接一个空间，当前配对未改变')
  }, [])
  useEffect(() => {
    function handleInvite() {
      const invite = readEntry()
      if (invite === undefined) return
      if (session) {
        notify('你已连接一个空间，当前配对未改变')
        return
      }
      setStack([{ panel: 'pair', invite }])
    }
    window.addEventListener('hashchange', handleInvite)
    return () => window.removeEventListener('hashchange', handleInvite)
  }, [session?.token])
  function ticket(invite: { invite: string; expiresAt: number }) {
    if (!session || active.current !== session.token || !isCurrent(session)) return
    const updated = { ...session, ...invite }
    localStorage.setItem('session', JSON.stringify(updated))
    setSession(updated)
  }
  useEffect(() => {
    function checkIdentity() {
      if (active.current !== session?.token) return
      if (!isCurrent(session)) {
        window.location.reload()
        return
      }
      setToday(iso())
    }
    function changed(event: StorageEvent) {
      if (event.key === 'session' || event.key === null) checkIdentity()
      if (!session && event.key === 'myGender') setMembers(localMembers())
      if (event.key === consentKey) cycleChanged()
    }
    window.addEventListener('storage', changed)
    document.addEventListener('visibilitychange', checkIdentity)
    window.addEventListener('pageshow', checkIdentity)
    const timer = window.setInterval(checkIdentity, 30000)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('storage', changed)
      document.removeEventListener('visibilitychange', checkIdentity)
      window.removeEventListener('pageshow', checkIdentity)
    }
  }, [session?.token])
  useEffect(() => {
    let stop = false,
      busy = false,
      cursor = 0
    if (!session) {
      loadLocal()
        .then((rows) => {
          if (!stop) {
            setAll(rows)
            setReady(true)
          }
        })
        .catch(() => notify('无法读写本机储存，请允许网站储存数据'))
      return () => {
        stop = true
      }
    }
    async function refresh() {
      if (stop || busy || document.hidden) return
      busy = true
      try {
        while (!stop) {
          const requested = Date.now()
          const endpoint = 'sync?after=' + cursor + (sharing.controller.secure ? '&location=status' : '')
          const changes = await request<Changes>(endpoint, undefined, session)
          if (stop || !isCurrent(session)) return
          sharing.controller.receive(changes.location, requested)
          cursor = changes.cursor
          setWindowSupport(changes.windowViews === true)
          setDecorSupport(changes.decor === true)
          setWallSupport(changes.memoryWall === true)
          setPlaceSupport(changes.photoPlaces === true)
          setRoutineSupport(changes.routines === true)
          setPersonalSupport(changes.personalization === true)
          if (changes.records.length) {
            // A sync can acknowledge a message even if the POST response was lost.
            const pending = outgoing.current
            if (
              pending &&
              changes.records.some(
                (r) =>
                  r.kind === 'message' &&
                  r.id === pending.id &&
                  r.memberId === session?.memberId &&
                  r.data.text === pending.text,
              )
            ) {
              if (!pending.busy) notify('已同步，消息已发送')
              setChatDraft('')
            }
            removeObsoleteDrafts(changes.records)
            setAll((old) => merge(old, changes.records))
          }
          setMembers((ms) =>
            JSON.stringify(ms) === JSON.stringify(changes.members) ? ms : changes.members,
          )
          setConnection('connected')
          synced(Date.now())
          if (changes.members.length === 2 && session?.invite) {
            setSession((prev) => {
              if (!prev?.invite || prev.token !== session.token || !isCurrent(session)) return prev
              const { invite, expiresAt, ...paired } = prev
              localStorage.setItem('session', JSON.stringify(paired))
              return paired
            })
          }
          if (!changes.hasMore) {
            setReady(true)
            break
          }
        }
      } catch (e) {
        if (stop || !isCurrent(session)) return
        if (e instanceof RequestError && e.code === 'UNAUTHORIZED') {
          auth(null)
          notify('双人空间已解散或登录已失效，已回到本机空间')
        } else {
          // Keep previously synced data, but don't present a cold start as an empty room.
          setConnection('offline')
        }
      } finally {
        busy = false
      }
    }
    refreshNow.current = refresh
    const offline = () => setConnection('offline')
    window.addEventListener('online', refresh)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('offline', offline)
    void refresh()
    const clock = window.setInterval(refresh, 2200)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stop = true
      refreshNow.current = async () => {}
      window.removeEventListener('online', refresh)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('offline', offline)
      clearInterval(clock)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [session?.token])
  const rows = useMemo(
    () =>
      all
        .filter((v) => !v.deleted && !['habit', 'pin'].includes(v.kind))
        .sort((a, b) => stamp(b) - stamp(a)),
    [all],
  )
  const byKind = <K extends Kind>(kind: K) =>
    rows.filter((e): e is Extract<Entry, { kind: K }> => e.kind === kind)
  const life = useMemo(() => projectLife(rows), [rows])
  const photos = life.photos
  const moods = byKind('mood')
  const dates = byKind('date')
    .map((row) => ({ ...row, left: until(row.data, today) }))
    .sort((a, b) => (a.left < 0 ? 1e8 - a.left : a.left) - (b.left < 0 ? 1e8 - b.left : b.left))
  const wishes = byKind('wish').sort((a, b) => Number(a.data.done) - Number(b.data.done))
  const start = byKind('couple')[0]?.data.date
  const messages = byKind('message')
  // Paired devices may disagree about the time. Keep both histories in server order.
  if (session) messages.sort((a, b) => b.seq - a.seq)
  const unread = messages.filter((x) => x.memberId !== myId && x.updatedAt > seen).length
  function markChatRead() {
    if (document.hidden || stack.length || !unread) return
    const latest = messages.reduce(
      (value, item) => (item.memberId === myId ? value : Math.max(item.updatedAt, value)),
      seen,
    )
    localStorage.setItem('seen-' + (session?.roomId || 'local'), String(latest))
    setSeen(latest)
  }
  function setChatDraft(value: string) {
    if (outgoing.current && outgoing.current.text !== value.trim()) {
      outgoing.current = null
      setSending(false)
    }
    updateDraft(value)
  }
  async function sendMessage() {
    const text = chatDraft.trim()
    if (!text || outgoing.current?.busy) return
    if (session && connection === 'offline') {
      notify('尚未发送，恢复网络后可再次发送')
      return
    }
    // Retry the same intent with its original ID. Editing the draft starts a new intent.
    const attempt = outgoing.current ?? { id: uid(), text, createdAt: Date.now(), busy: false }
    outgoing.current = attempt
    attempt.busy = true
    setSending(true)
    try {
      await save('message', { text }, attempt.id, { createdAt: attempt.createdAt })
      if (outgoing.current === attempt) setChatDraft('')
    } catch (e) {
      if (outgoing.current !== attempt) return
      attempt.busy = false
      setSending(false)
      notify(e instanceof RequestError ? e.message : '发送未确认，已保留文字，可再次发送')
    }
  }
  async function write(row: Entry, options: WriteOptions = {}) {
    if (!ready || active.current !== session?.token || !isCurrent(session))
      throw new Error('请等空间加载完成')
    if (session && row.kind === 'cycleStatus' && !row.deleted && localStorage.getItem(consentKey) !== 'yes')
      throw Error('尚未授权分享')
    const original = rows.find((v) => v.id === row.id)
    if (!shared.has(row.kind) && (row.memberId !== myId || (original && original.memberId !== myId)))
      throw Error('只能修改自己的内容')
    if (personal.has(row.kind) && row.id !== row.kind + '_' + myId) throw Error('只能修改自己的设置')
    if (session) {
      const { kind, id, data, deleted } = row
      const { ifSeq, createOnly } = options
      try {
        row = await request<Entry>(
          'record',
          { id, kind, ...(deleted ? { deleted } : { data }), ifSeq, createOnly },
          session,
        )
      } catch (error) {
        if (session.token === active.current) void refreshNow.current()
        throw error
      }
    } else {
      const changes = await writeLocal([row], options)
      if (!active.current) setAll((old) => merge(old, changes))
      return
    }
    if (session?.token === active.current) setAll((old) => merge(old, [row]))
  }
  async function save<K extends Kind>(kind: K, data: Data[K], id = uid(), options: WriteOptions = {}) {
    const existing = rows.find((v) => v.id === id)
    const now = Date.now()
    await write(
      {
        kind,
        id,
        memberId: kind === 'photo' && existing ? existing.memberId : myId,
        updatedAt: now,
        seq: session ? 0 : Math.max(now, (existing?.seq ?? 0) + 1),
        data: { ...data, createdAt: options.createdAt ?? (existing ? stamp(existing) : now) },
      } as Entry,
      options,
    )
    return id
  }
  async function setRoutine(memberId: string, plan: Routine, version: number) {
    if (!members.some((m) => m.id === memberId) || memberId !== myId) throw Error('只能修改自己的角色作息')
    if (session && !routineSupport) throw Error('请连接新版双人服务后再保存作息')
    const id = routineId(memberId)
    const existing = rows.find((row) => row.id === id)
    if (existing && (existing.kind !== 'routine' || existing.memberId !== memberId))
      throw Error('这项作息暂时无法保存')
    const now = Date.now()
    const clear = [...plan.weekday, ...plan.weekend].every((v) => v === 'auto')
    if (clear && version === 0) return
    await write(
      {
        kind: 'routine',
        memberId,
        id,
        data: { ...plan, createdAt: existing ? stamp(existing) : now },
        seq: session ? 0 : Math.max(now, version + 1),
        updatedAt: now,
        deleted: clear,
      },
      { ifSeq: version },
    )
  }
  async function remove(item: Entry) {
    await write({ ...item, deleted: true }, { ifSeq: item.seq })
    removeObsoleteDrafts([{ ...item, deleted: true }])
  }
  async function clearSamples() {
    if (session) return
    const changes = await writeLocal('clear-samples')
    removeObsoleteDrafts(changes)
    const remaining = await loadLocal()
    if (!active.current) setAll(remaining)
  }
  const me: Member = members.find((m) => m.id === myId) || { id: myId, name: '我' }
  const other: Member = members.find((m) => m.id !== myId) || { id: '', name: '另一半' }
  const owned = <K extends 'avatar' | 'look' | 'cover' | 'cycleStatus'>(kind: K, id = myId) =>
    rows.find((r) => r.kind === kind && r.memberId === id) as Entry<K> | undefined
  async function setPersonal<K extends 'avatar' | 'look' | 'cover' | 'cycleStatus'>(
    kind: K,
    data: Data[K],
  ) {
    if (!canPersonalize) throw Error('请更新双人服务后重试')
    await save(kind, data, kind + '_' + myId, { ifSeq: owned(kind)?.seq ?? 0 })
  }

  const fallbackStyle = session
    ? avatarSets[0].key
    : avatarSet(Number(localStorage.getItem('avatars') ?? avatarSets[0].key)).key
  const portrait = owned('avatar')?.data
  const avatarPair = portrait?.style ?? fallbackStyle
  const avatarImage = portrait?.image ?? ''
  function avatar(id: string) {
    const side = members.findIndex((m) => m.id === id) === 0 ? 0 : 1
    const prefs = owned('avatar', id)?.data
    return prefs?.image || avatarSet(prefs?.style ?? fallbackStyle).src[side]
  }
  const cover = owned('cover')
  async function setCover(image: string) {
    if (image) await setPersonal('cover', { image })
    else if (cover) await remove(cover)
  }
  const looks = useMemo(() => {
    const legacy: Look[] = session
      ? defaultLooks
      : JSON.parse(localStorage.getItem('looks') || 'null') || defaultLooks
    return defaultLooks.map((base, i) => {
      const id = members[i]?.id
      return (id && owned('look', id)?.data) || legacy[i] || base
    })
  }, [rows, members, session])
  async function dress(look: Look) {
    await setPersonal('look', { hair: look.hair, outfit: look.outfit })
  }

  const cycleStatus = owned('cycleStatus')
  const cycleEnabled = me.gender === 'female' && !!cycleStatus
  // A restored server backup must not grant access to a private diary.
  const cyclePaused = cycleEnabled && !!session && localStorage.getItem(consentKey) !== 'yes'
  async function setCycleEnabled(enable: boolean) {
    if (!enable) {
      if (session) {
        localStorage.removeItem(consentKey)
        cycleChanged()
      }
      try {
        if (cycleStatus) await remove(cycleStatus)
      } catch (e) {
        if (!session) throw e
        throw Error('已暂停更新，服务器尚未确认撤回，请联网重试')
      }
      return
    }
    if (me.gender !== 'female') throw Error('请先确认个人资料')
    const records: Period[] = (await (await privateDB()).get('private', diary)) ?? []
    if (!isCurrent(session)) throw Error('当前空间已切换')
    if (session) localStorage.setItem(consentKey, 'yes')
    try {
      await setPersonal('cycleStatus', { day: today, phase: todayPhase(records, today) })
    } catch (e) {
      if (session) localStorage.removeItem(consentKey)
      cycleChanged()
      throw e
    }
  }
  // Only refresh an existing opt-in. A concurrent revocation changes its
  // version, so a late update cannot recreate a deleted status.
  useEffect(() => {
    let cancelled = false
    setCycleSyncFailed(false)
    if (!ready || !cycleEnabled || cyclePaused || !cycleStatus) return
    async function refreshPhase() {
      const records: Period[] = (await (await privateDB()).get('private', diary)) ?? []
      if (cancelled) return
      const phase = todayPhase(records, today)
      if (cycleStatus?.data.day === today && cycleStatus.data.phase === phase) return
      if (session && connection !== 'connected') throw Error('尚未同步')
      await setPersonal('cycleStatus', { day: today, phase })
    }
    void refreshPhase().catch(() => {
      if (!cancelled) setCycleSyncFailed(true)
    })
    return () => {
      cancelled = true
    }
  }, [ready, cycleEnabled, cyclePaused, cycleStatus?.seq, cycleRevision, today, connection, diary])
  async function profile(name: string, gender: Gender, style: number, image: string) {
    if (!ready || active.current !== session?.token || !isCurrent(session)) throw Error('请等空间加载完成')
    const detailsChanged = name !== me.name || gender !== (me.gender ?? 'unspecified')
    if (detailsChanged) {
      if (session) {
        await request('profile', canPersonalize ? { name, gender } : { name }, session)
        if (active.current !== session.token) return
        if (gender !== 'female') {
          localStorage.removeItem(consentKey)
          if (cycleStatus) void refreshNow.current()
        }
      } else {
        if (cycleStatus && gender !== 'female') await remove(cycleStatus)
        localStorage.setItem('myName', name)
        localStorage.setItem('myGender', gender)
      }
      setMembers((old) => old.map((m) => (m.id === myId ? { ...m, name, gender } : m)))
    }
    if (image !== avatarImage || style !== avatarPair) {
      try {
        await setPersonal('avatar', { style, image })
      } catch (e) {
        if (detailsChanged) throw Error('昵称和性别已保存，头像尚未确认，请重试')
        throw e
      }
    }
  }
  return {
    session,
    sharing,
    auth,
    connection,
    lastSync,
    refresh: () => refreshNow.current(),
    chatDraft,
    setChatDraft,
    sendMessage,
    sending,
    markChatRead,
    ready,
    members,
    me,
    other,
    profile,
    ticket,
    avatar,
    avatarPair,
    avatarImage,
    coverImage: cover?.data.image || '',
    setCover,
    canPersonalize,
    cycleEnabled,
    cyclePaused,
    setCycleEnabled,
    cycleSyncFailed,
    cycleChanged,
    diary,
    cycleStatus,
    partnerStatus: owned('cycleStatus', other.id),
    setRoutine,
    decorSupport: !session || decorSupport,
    canShareWindow: !session || windowSupport,
    canSaveRoutine: !session || routineSupport,
    looks,
    dress,
    life,
    save,
    remove,
    clearSamples,
    today,
    photos,
    dates,
    wishes,
    moods,
    start,
    messages,
    unread,
    rows,
    tab,
    navigate,
    stack,
    open,
    pop,
    dismiss,
    returnWithPhoto,
    roomId,
    canChooseSouvenir: !session || wallSupport,
    canAddPlace: session ? placeSupport && sharing.controller.secure : native || window.isSecureContext,
    viewVersion,
    toast,
    notify,
  }
}
export type Store = ReturnType<typeof useStore>
const Context = createContext<Store | null>(null)
export function Provider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useStore()}>{children}</Context.Provider>
}
export function useApp() {
  return useContext(Context)!
}
export function useTask() {
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const { notify } = useApp()
  async function run(task: () => Promise<unknown>) {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      await task()
    } catch (e) {
      notify(e instanceof Error ? e.message : '操作失败，请重试')
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, run }
}
