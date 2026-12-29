import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Images, RotateCcw, Trash2 } from 'lucide-react'
import { actions, stamp, uid, type Souvenir, type Action, type Entry } from './lib/model'
import { artFor, souvenirs, souvenirFor } from './lib/memory'
import { RequestError, useApp, type Screen } from './lib/store'
import { matchPhoto, type PhotoMatch } from './vision'
import { compressPhoto, formatSize } from './lib/uploadImage'
import { PhotoPlaceEditor } from './PhotoPlaceEditor'
import {
  currentSession,
  forgetDraft,
  keepDraft,
  readDraft,
  savedPlace,
  scopeFor,
  submission,
  type DraftScope,
  type UploadDraft,
} from './lib/uploadDraft'
import './upload.css'

function initial(item: Entry<'photo'> | undefined, today: string, suggested?: Souvenir): UploadDraft {
  return {
    id: item?.id ?? (typeof globalThis.crypto?.getRandomValues === 'function' ? uid() : ''),
    createdAt: item ? stamp(item) : Date.now(),
    ifSeq: item?.seq,
    souvenir: item ? item.data.souvenir : suggested,
    place: item?.data.place,
    image: item?.data.image || '',
    text: item?.data.text || '',
    date: item?.data.date || today,
    manual: item && (item.sample || item.data.label === '手动选择') ? item.data.action : '',
  }
}

export function Upload(screen: Screen) {
  const { session, me, photos } = useApp()
  if (screen.id && photos.some((p) => p.id === screen.id && p.memberId !== me.id))
    return <small>只能修改自己上传的照片</small>
  const scope = scopeFor(session, me.id, screen.id)
  return <Editor key={JSON.stringify(scope)} scope={scope} {...screen} />
}

function Editor({ scope, id, returnToEcho, souvenir }: Screen & { scope: DraftScope }) {
  const {
    save,
    session,
    photos,
    today,
    navigate,
    notify,
    returnWithPhoto,
    canChooseSouvenir,
    canAddPlace,
  } = useApp()
  const item = photos.find((p) => p.id === id)
  const [draft, setDraft] = useState(() => initial(item, today, canChooseSouvenir ? souvenir : undefined))
  const [ready, setReady] = useState(false)
  const [cache, setCache] = useState<'none' | 'saving' | 'saved' | 'failed'>('none')
  const [stage, setStage] = useState<'reading' | 'sending' | 'discarding' | ''>('')
  const [findingPlace, setFindingPlace] = useState(false)
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [match, setMatch] = useState<PhotoMatch>()
  const fileInput = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  const pending = useRef<UploadDraft | undefined>(undefined)
  const timer = useRef(0)
  const revision = useRef(0)
  const submitting = useRef(false)
  const { image, text, date, manual, attempt } = draft
  const dateError = !date
    ? '请选择拍摄日期'
    : date.length !== 10 || date < '1900-01-01' || date > today
      ? '拍摄日期应在 1900 年 1 月 1 日至今天之间'
      : ''
  const action = attempt?.action || manual || match?.action
  const automatic = souvenirFor({
    text,
    action: action || 'photo',
    label: attempt?.label || (!manual && match?.label) || '',
  })
  const selected = (canChooseSouvenir && draft.souvenir) || automatic
  const busy = !!stage || findingPlace
  const blockedPlace = !!draft.place && !canAddPlace
  const savedEarlier = !id && !attempt && photos.some((p) => p.id === draft.id)
  const missing = !!id && !item
  const stale = !!id && (missing || draft.ifSeq !== item?.seq)
  const editSaved =
    stale &&
    item &&
    attempt &&
    item.data.image === image &&
    item.data.text === text.trim() &&
    item.data.action === attempt.action &&
    item.data.label === attempt.label &&
    item.data.souvenir === draft.souvenir &&
    JSON.stringify(item.data.place && savedPlace(item.data.place)) ===
      JSON.stringify(draft.place && savedPlace(draft.place)) &&
    item.data.date === date

  function cancelPending() {
    window.clearTimeout(timer.current)
    pending.current = undefined
    revision.current++
  }

  async function persist(next: UploadDraft) {
    const version = ++revision.current
    setCache('saving')
    try {
      await keepDraft(scope, next, session?.token)
      if (alive.current && version === revision.current) setCache('saved')
      return true
    } catch {
      if (alive.current && version === revision.current) setCache('failed')
      return false
    }
  }

  function flush() {
    const next = pending.current
    if (!next) return
    cancelPending()
    if (alive.current) void persist(next)
    else void keepDraft(scope, next, session?.token).catch(() => {})
  }

  useEffect(() => {
    alive.current = true
    readDraft(scope)
      .then((stored) => {
        if (!alive.current || !stored) return
        setDraft(stored)
        setCache('saved')
        setHint('已恢复上次的本机草稿')
      })
      .catch(() => setCache('failed'))
      .finally(() => setReady(true))
    const onHidden = () => {
      if (document.hidden) flush()
    }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', flush)
    return () => {
      alive.current = false
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  useEffect(() => {
    if (missing) cancelPending()
  }, [missing])

  useEffect(() => {
    const input = fileInput.current
    if (!input) return
    const cancel = () => setHint('未选取照片。若无法打开相机或相册，请在系统设置中检查权限。')
    input.addEventListener('cancel', cancel)
    return () => input.removeEventListener('cancel', cancel)
  }, [ready])

  useEffect(() => {
    if (!ready || !image || manual || attempt) return
    let current = true
    const timeout = window.setTimeout(async () => {
      const result = await matchPhoto(image, text)
      if (current) setMatch(result)
    }, 280)
    return () => {
      current = false
      window.clearTimeout(timeout)
    }
  }, [ready, image, text, manual, attempt])

  function update(patch: Partial<UploadDraft>, debounce = false) {
    const next = { ...draft, ...patch, attempt: undefined }
    cancelPending()
    if (next.image !== image || next.text !== text || next.manual !== manual) setMatch(undefined)
    setDraft(next)
    setError('')
    setHint('')
    setConfirm(false)
    if (!debounce) void persist(next)
    else {
      setCache('saving')
      pending.current = next
      timer.current = window.setTimeout(() => {
        pending.current = undefined
        void persist(next)
      }, 260)
    }
  }

  function choose(camera: boolean) {
    const input = fileInput.current
    if (!input) return
    setError('')
    setHint(
      camera
        ? 'capture' in input
          ? '若无法打开相机，请检查权限或先拍照再从相册选取。'
          : '当前浏览器可能只打开相册，也可以先拍照再选择。'
        : '',
    )
    try {
      if (camera) input.setAttribute('capture', 'environment')
      else input.removeAttribute('capture')
      input.click()
    } catch {
      setError('无法打开' + (camera ? '相机' : '相册') + '，请在系统设置中检查权限，或试用样片。')
    }
  }

  async function readPhoto(file?: File) {
    setStage('reading')
    setError('')
    setHint('')
    try {
      if (!file) {
        const sample = await fetch(new URL('art/photo1.webp', document.baseURI)).catch(() => {
          throw Error('暂时无法读取样片，请检查网络后重试')
        })
        if (!sample.ok) throw Error('样片暂时无法读取，请重试')
        file = new File([await sample.blob()], 'sample.webp', { type: 'image/webp' })
      }
      const result = await compressPhoto(file)
      // A location is a deliberate choice about a single picture.
      if (alive.current) {
        update({ image: result, manual: '', place: undefined })
        if (draft.place) setHint('更换照片后已移除原打卡地点，可为新照片重新选择。')
      }
    } catch (e) {
      const reason =
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : '照片无法读取，请检查权限或换一张较小的照片。'
      setError(image ? '没有更换原照片。' + reason : reason)
    } finally {
      setStage('')
    }
  }

  async function discard() {
    if (!confirm) return setConfirm(true)
    cancelPending()
    setStage('discarding')
    try {
      await forgetDraft(scope, draft.id)
      const original = initial(item, today, canChooseSouvenir ? souvenir : undefined)
      setDraft(original)
      if (original.image !== image || original.text !== text || original.manual !== manual)
        setMatch(undefined)
      setCache('none')
      setHint('已放弃草稿')
      setError('')
    } catch {
      setError('本机草稿未能清除，请检查存储权限后再试。')
    } finally {
      setStage('')
      setConfirm(false)
    }
  }

  async function submit(room: boolean) {
    if (!image || !action || dateError || busy || stale || blockedPlace || submitting.current) return
    submitting.current = true
    cancelPending()
    setStage('sending')
    setError('')
    setHint('')
    setConfirm(false)
    const label = attempt?.label || (manual ? '手动选择' : match?.source + ' · ' + match?.label)
    const next = {
      ...draft,
      souvenir: canChooseSouvenir ? draft.souvenir : undefined,
      ...(savedEarlier ? { id: uid(), createdAt: Date.now() } : {}),
      attempt: { action, label, room, marker: uid() },
    }
    setDraft(next)
    try {
      const cached = await persist(next)
      if (!alive.current) return
      if (!currentSession(scope, session?.token)) {
        setError('登录状态已变化，照片尚未发出。请重新打开应用。')
        return
      }
      if (!cached && !attempt) {
        setError('无法在本机暂存，照片尚未发出。重试将直接保存，关闭页面可能丢失修改。')
        return
      }
      if (session && navigator.onLine === false) {
        setError('设备离线，照片尚未发出。联网后请手动重试。')
        return
      }
      const payload = submission(next)
      const photoId = await save('photo', payload.data, payload.id, payload.options)
      const cleared = await forgetDraft(scope, next.id, next.attempt.marker).then(
        () => true,
        () => false,
      )
      if (!alive.current) return
      if (returnToEcho) returnWithPhoto(photoId)
      else navigate(room ? 'room' : 'album', photoId)
      notify(
        cleared
          ? '已存入相册 · 物品墙收录了' + souvenirs[souvenirFor(payload.data)]
          : '已存入相册，但本机草稿未能清除',
      )
    } catch (e) {
      const reason = e instanceof Error ? e.message : '请稍后再试'
      setError((session && !(e instanceof RequestError) ? '暂未确认送达。' : '保存未完成。') + reason)
    } finally {
      submitting.current = false
      setStage('')
    }
  }

  if (!ready) return <small>正在检查本机草稿…</small>
  if (!draft.id) return <p role="alert">浏览器无法生成安全的照片编号，请使用系统浏览器或 HTTPS 打开。</p>
  const disabled = !image || !!dateError || !action || busy || stale || blockedPlace
  const retry = attempt && !busy && !stale
  const size = image.startsWith('data:') ? formatSize((image.length - image.indexOf(',') - 1) * 0.75) : ''
  return (
    <div className="flow upload" aria-busy={busy}>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        disabled={busy}
        aria-label="选择照片"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) void readPhoto(file)
        }}
      />
      {image && (
        <div className="upload-frame">
          <img src={image} alt="预览" />
          {size && <small>压缩后 {size}</small>}
        </div>
      )}
      <div className="upload-source">
        <button disabled={busy || missing} onClick={() => choose(false)}>
          <ImagePlus />
          {image ? '更换照片' : '从相册选'}
        </button>
        <button disabled={busy || missing} onClick={() => choose(true)}>
          <Camera />
          拍照
        </button>
        <button disabled={busy || missing} onClick={() => readPhoto()}>
          <Images />
          试用样片
        </button>
      </div>
      {stage === 'reading' && <small role="status">在本机读取并压缩照片…</small>}
      {!window.isSecureContext && session && (
        <small className="upload-caution">当前页面未使用 HTTPS，建议只用样片测试。</small>
      )}
      {hint && <small role="status">{hint}</small>}
      <textarea
        rows={2}
        maxLength={500}
        readOnly={missing}
        disabled={busy}
        placeholder="写下照片里的故事…"
        value={text}
        onBlur={flush}
        onChange={(e) => update({ text: e.target.value }, true)}
      />
      <div className="upload-options">
        <label>
          拍摄日期
          <input
            type="date"
            min="1900-01-01"
            max={today}
            value={date}
            aria-invalid={!!dateError}
            aria-describedby={dateError ? 'upload-date-error' : undefined}
            disabled={busy || missing}
            onChange={(e) => update({ date: e.target.value })}
          />
        </label>
        <label>
          小屋动作
          <select
            value={manual}
            disabled={busy || missing}
            onChange={(e) => update({ manual: e.target.value as Action | '' })}
          >
            <option value="">自动匹配{image ? (action ? ' · ' + actions[action] : '中…') : ''}</option>
            {Object.entries(actions).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {image && (
        <PhotoPlaceEditor
          place={draft.place}
          disabled={!!stage || stale}
          onBusy={setFindingPlace}
          onChange={(place, debounce) => update({ place }, debounce)}
          onBlur={flush}
        />
      )}
      {image && (
        <label className="souvenir-choice">
          <img src={artFor(selected)} alt="" />
          <span>物品墙</span>
          {canChooseSouvenir ? (
            <select
              value={draft.souvenir || ''}
              aria-label="纪念物"
              disabled={busy || missing}
              onChange={(e) => update({ souvenir: (e.target.value || undefined) as Souvenir | undefined })}
            >
              <option value="">自动 · {souvenirs[automatic]}</option>
              {Object.entries(souvenirs).map(([key, name]) => (
                <option value={key} key={key}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <small>自动 · {souvenirs[automatic]}</small>
          )}
        </label>
      )}
      {dateError && (
        <small id="upload-date-error" className="upload-caution" role="alert">
          {dateError}
        </small>
      )}
      <small>
        {!manual && (attempt || match)
          ? (attempt?.label || match?.source + ' · ' + match?.label) + '。'
          : ''}
        在本机匹配动作。{session ? '保存后照片与另一半共享。' : '照片只存到本机。'}
      </small>
      {cache !== 'none' && (
        <div className="upload-cache">
          {confirm ? (
            <>
              <b>要放弃这份草稿吗？</b>
              <button onClick={() => setConfirm(false)}>取消</button>
              <button className="discard" disabled={busy} onClick={discard}>
                确认放弃
              </button>
            </>
          ) : (
            <>
              <small role="status" data-testid="upload-cache" data-cache={cache}>
                {cache === 'failed'
                  ? '无法暂存，关闭后可能丢失草稿'
                  : cache === 'saving'
                    ? '暂存中…'
                    : '本机草稿 · 不会自动发送'}
              </small>
              <button disabled={busy} onClick={discard}>
                <Trash2 />
                放弃草稿
              </button>
            </>
          )}
        </div>
      )}
      {(stale || error || retry) && !busy && !editSaved && (
        <p className="upload-caution" role="alert">
          {stale
            ? missing
              ? '原照片已删除，不能再保存。'
              : '原照片已更新，请先复制所需文字，再放弃旧草稿并重新打开。'
            : error || '上次保存尚未确认，请检查相册或手动重试。'}
        </p>
      )}
      {stage === 'sending' && <small role="status">{session ? '正在发送，请稍候…' : '正在保存…'}</small>}
      {savedEarlier && (
        <small role="status" className="upload-caution">
          上一张已存入相册。继续保存会新增一张照片，原照片会保留。
        </small>
      )}
      {editSaved && !busy ? (
        <button
          className="primary"
          onClick={async () => {
            await forgetDraft(scope, draft.id, attempt.marker).catch(() => notify('本机草稿未能清除'))
            if (alive.current) navigate('album', draft.id)
          }}
        >
          修改已同步，返回相册
        </button>
      ) : retry ? (
        <button className="primary" disabled={disabled} onClick={() => submit(attempt.room)}>
          <RotateCcw />
          重试保存
        </button>
      ) : (
        <div className="row split upload-submit">
          {!returnToEcho && (
            <button className="soft" disabled={disabled} onClick={() => submit(false)}>
              存入相册
            </button>
          )}
          <button className="primary" disabled={disabled} onClick={() => submit(true)}>
            {returnToEcho ? '存入相册并带回回应' : '保存并去小屋'}
          </button>
        </div>
      )}
    </div>
  )
}
