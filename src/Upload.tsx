import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Images, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { actions, stamp, uid, type Souvenir, type Action, type Entry } from './lib/model'
import { artFor, souvenirs, souvenirFor } from './lib/memory'
import { RequestError, useApp, type Screen } from './lib/store'
import { matchPhoto, type PhotoMatch } from './vision'
import { compressPhoto, formatSize } from './lib/uploadImage'
import { dateWarning, maxSelection, preparePhoto, saveSelection, type Prepared } from './lib/photoBatch'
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
  // A reply accepts one photo and must not consume the album's current selection.
  const scope = scopeFor(session, me.id, screen.returnToEcho ? '@echo' : screen.id)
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
  const suggested = canChooseSouvenir ? souvenir : undefined
  const [drafts, setDrafts] = useState<UploadDraft[]>(() => [initial(item, today, suggested)])
  const [index, select] = useState(0)
  const [progress, setProgress] = useState('')
  const batchAllowed = !id && !returnToEcho
  const batch = drafts.length > 1
  const draft = drafts[index]
  const adding = useRef(false)
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = strip.current
    const target = row?.children[index]
    if (!row || !target) return
    const bounds = row.getBoundingClientRect()
    const thumb = target.getBoundingClientRect()
    if (thumb.left < bounds.left) row.scrollLeft += thumb.left - bounds.left
    if (thumb.right > bounds.right) row.scrollLeft += thumb.right - bounds.right
  }, [index, batch])
  const [ready, setReady] = useState(false)
  const [cache, setCache] = useState<'none' | 'saving' | 'saved' | 'failed'>('none')
  const [stage, setStage] = useState<'reading' | 'sending' | 'discarding' | ''>('')
  const [findingPlace, setFindingPlace] = useState(false)
  const [error, setError] = useState('')
  const [fileError, setFileError] = useState('')
  const [hint, setHint] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [match, setMatch] = useState<PhotoMatch>()
  const fileInput = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  const pending = useRef<UploadDraft[] | undefined>(undefined)
  const timer = useRef(0)
  const revision = useRef(0)
  const submitting = useRef(false)
  const { image, text, date, manual, attempt } = draft
  const dateError = dateWarning(date, today)
  const invalid = drafts.findIndex((d) => dateWarning(d.date, today) || (d.place && !canAddPlace))
  const action = attempt?.action || manual || match?.action
  const automatic = souvenirFor({
    text,
    action: action || 'photo',
    label: attempt?.label || (!manual && match?.label) || '',
  })
  const selected = (canChooseSouvenir && draft.souvenir) || automatic
  const busy = !!stage || findingPlace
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

  async function persist(next: UploadDraft[]) {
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
        setDrafts(stored)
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
    const cancel = () => {
      adding.current = false
      setHint('未选取照片。若无法打开相机或相册，请在系统设置中检查权限。')
    }
    input.addEventListener('cancel', cancel)
    return () => input.removeEventListener('cancel', cancel)
  }, [ready])

  useEffect(() => {
    if (!ready || !image || manual || attempt || stage) return
    let current = true
    const timeout = window.setTimeout(async () => {
      const result = await matchPhoto(image, text)
      if (current) setMatch(result)
    }, 280)
    return () => {
      current = false
      window.clearTimeout(timeout)
    }
  }, [ready, draft.id, image, text, manual, attempt, stage])

  function update(patch: Partial<UploadDraft>, debounce = false) {
    const next = drafts.slice()
    next[index] = { ...draft, ...patch, attempt: undefined }
    changeSelection(next, index, debounce)
  }

  function focusPhoto(position: number) {
    if (index !== position) setMatch(undefined)
    select(position)
    setConfirm(false)
  }

  function changeSelection(next: UploadDraft[], position: number, debounce = false) {
    const active = next[position]
    cancelPending()
    if (
      active.id !== draft.id ||
      active.image !== image ||
      active.text !== text ||
      active.manual !== manual
    )
      setMatch(undefined)
    setDrafts(next)
    select(position)
    setError('')
    setFileError('')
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

  function choose(camera: boolean, append = false) {
    const input = fileInput.current
    if (!input) return
    setError('')
    setFileError('')
    setHint(
      camera
        ? 'capture' in input
          ? '若无法打开相机，请检查权限或先拍照再从相册选取。'
          : '当前浏览器可能只打开相册，也可以先拍照再选择。'
        : '',
    )
    try {
      adding.current = append
      input.multiple = batchAllowed && !camera && (append || !image)
      if (camera) input.setAttribute('capture', 'environment')
      else input.removeAttribute('capture')
      input.click()
    } catch {
      setFileError('无法打开' + (camera ? '相机' : '相册') + '，请在系统设置中检查权限，或试用样片。')
    }
  }

  async function readPhotos(files: File[] = [], append = false) {
    const retained = append ? drafts.length : drafts.length - 1
    if (files.length + retained > maxSelection) {
      setFileError('一次最多选择 ' + maxSelection + ' 张照片，请减少数量后再选。')
      return
    }
    if (!batchAllowed && files.length > 1) {
      setFileError('这里一次只能选一张照片。')
      return
    }
    setProgress('')
    setStage('reading')
    setError('')
    setFileError('')
    setHint('')
    try {
      if (!files.length) {
        const sample = await fetch(new URL('art/photo1.webp', document.baseURI)).catch(() => {
          throw Error('暂时无法读取样片，请检查网络后重试')
        })
        if (!sample.ok) throw Error('样片暂时无法读取，请重试')
        files = [new File([await sample.blob()], 'sample.webp', { type: 'image/webp' })]
      }
      const added: UploadDraft[] = []
      const skipped: number[] = []
      let reason = ''
      for (const [i, file] of files.entries()) {
        if (!alive.current) return
        if (files.length > 1) setProgress('正在处理第 ' + (i + 1) + ' / ' + files.length + ' 张…')
        try {
          let thumbnail: string | undefined
          const image = await compressPhoto(
            file,
            undefined,
            batchAllowed
              ? (url) => {
                  thumbnail = url
                }
              : undefined,
          )
          // Never copy a check-in or an inferred action to a different image.
          const base = !append && !added.length ? draft : initial(undefined, today, suggested)
          added.push({ ...base, image, thumbnail, manual: '', place: undefined, attempt: undefined })
        } catch (e) {
          skipped.push(i + 1)
          reason ||=
            e instanceof Error && !(e instanceof DOMException)
              ? e.message
              : '照片无法读取，请检查权限或换一张较小的照片。'
        }
      }
      if (!alive.current) return
      if (!added.length) throw Error(reason)
      const position = append ? drafts.length : index
      const next = drafts.slice()
      next.splice(position, append ? 0 : 1, ...added)
      changeSelection(next, position)
      if (!append && draft.place) setHint('更换照片后已移除原打卡地点，可为新照片重新选择。')
      if (skipped.length) setFileError('已跳过第 ' + skipped.join('、') + ' 张。' + reason)
    } catch (e) {
      const reason = e instanceof Error ? e.message : '照片无法读取，请重试。'
      setFileError(image && !append ? '没有更换原照片。' + reason : reason)
    } finally {
      setStage('')
      setProgress('')
    }
  }

  async function discard() {
    if (!confirm) return setConfirm(true)
    cancelPending()
    setStage('discarding')
    try {
      await forgetDraft(
        scope,
        drafts.map((d) => d.id),
      )
      const original = initial(item, today, suggested)
      setDrafts([original])
      select(0)
      if (original.image !== image || original.text !== text || original.manual !== manual)
        setMatch(undefined)
      setCache('none')
      setHint('已放弃草稿')
      setFileError('')
      setError('')
    } catch {
      setError('本机草稿未能清除，请检查存储权限后再试。')
    } finally {
      setStage('')
      setConfirm(false)
    }
  }

  const disabled = !image || invalid >= 0 || (!batch && !action) || busy || stale
  const retry = drafts.every((d) => d.attempt) && !busy && !stale
  async function submit(room: boolean) {
    if (disabled || submitting.current) return
    submitting.current = true
    // Recognition may outlive the sheet. Preserve the last typed caption first.
    flush()
    setStage('sending')
    setError('')
    setFileError('')
    setHint('')
    setConfirm(false)
    const current = () => {
      if (!alive.current) return false
      if (currentSession(scope, session?.token)) return true
      setError('登录状态已变化，已停止保存。请重新打开应用。')
      return false
    }
    try {
      const marker = uid()
      const prepared: Prepared[] = []
      for (const [i, photo] of drafts.entries()) {
        if (!current()) return
        if (batch) setProgress('正在匹配小屋动作 ' + (i + 1) + ' / ' + drafts.length + '…')
        const next = {
          ...photo,
          souvenir: canChooseSouvenir ? photo.souvenir : undefined,
          ...(!id && !photo.attempt && photos.some((p) => p.id === photo.id)
            ? { id: uid(), createdAt: Date.now() }
            : {}),
        }
        prepared.push(await preparePhoto(next, room, marker, index === i ? match : undefined))
      }
      if (!current()) return
      setDrafts(prepared)
      const cached = await persist(prepared)
      if (!current()) return
      if (!cached && !retry) {
        setError('无法在本机暂存，照片尚未发出。重试将直接保存，关闭页面可能丢失修改。')
        return
      }
      if (session && navigator.onLine === false) {
        setError('设备离线，照片尚未发出。联网后请手动重试。')
        return
      }
      const updateProgress = (done: number, failed: number) =>
        setProgress(
          '已保存 ' + done + ' / ' + prepared.length + ' 张' + (failed ? ' · ' + failed + ' 张未确认' : ''),
        )
      if (batch) updateProgress(0, 0)
      const { saved, remaining, firstError } = await saveSelection(
        prepared,
        async (photo) => {
          const payload = submission(photo)
          await save('photo', payload.data, payload.id, payload.options)
        },
        current,
        updateProgress,
      )
      const cleared =
        !saved.size ||
        (await forgetDraft(scope, [...saved], marker).then(
          () => true,
          () => false,
        ))
      if (!current()) return
      if (remaining.length) {
        setDrafts(remaining)
        focusPhoto(0)
        if (!cleared) setCache('failed')
        const summary = batch
          ? '已保存 ' + saved.size + ' 张，剩余 ' + remaining.length + ' 张可重试。'
          : ''
        const reason = firstError instanceof Error ? firstError.message : '请稍后再试'
        setError(
          summary +
            (session && !(firstError instanceof RequestError) ? '暂未确认送达。' : '保存未完成。') +
            reason,
        )
        return
      }
      const photoId = prepared[0].id
      if (returnToEcho) returnWithPhoto(photoId)
      else navigate(room ? 'room' : 'album', photoId)
      notify(
        !cleared
          ? '已存入相册，但本机草稿未能清除'
          : batch
            ? '已将 ' + prepared.length + ' 张照片存入相册'
            : '已存入相册 · 物品墙收录了' + souvenirs[souvenirFor(submission(prepared[0]).data)],
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存未完成，请稍后再试')
    } finally {
      submitting.current = false
      setStage('')
      setProgress('')
    }
  }

  if (!ready) return <small>正在检查本机草稿…</small>
  if (!draft.id) return <p role="alert">浏览器无法生成安全的照片编号，请使用系统浏览器或 HTTPS 打开。</p>
  const size = image.startsWith('data:') ? formatSize((image.length - image.indexOf(',') - 1) * 0.75) : ''
  return (
    <div className="flow upload" aria-busy={busy}>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple={batchAllowed}
        hidden
        disabled={busy}
        aria-label="选择照片"
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? [])
          const append = adding.current
          adding.current = false
          e.currentTarget.value = ''
          if (files.length) void readPhotos(files, append)
        }}
      />
      {image && (
        <div className="upload-frame">
          <img src={image} alt="预览" />
          {size && <small>压缩后 {size}</small>}
          {batch && (
            <button
              className="upload-remove"
              aria-label={'移除第 ' + (index + 1) + ' 张'}
              disabled={busy}
              onClick={() => {
                const next = drafts.filter((_, i) => i !== index)
                changeSelection(next, Math.min(index, next.length - 1))
              }}
            >
              <X />
            </button>
          )}
        </div>
      )}
      {batchAllowed && image && (
        <div className="upload-strip">
          {batch && (
            <div ref={strip} role="group" aria-label="待保存的照片">
              {drafts.map((p, i) => (
                <button
                  key={p.id}
                  aria-label={'选择第 ' + (i + 1) + ' 张'}
                  disabled={busy}
                  aria-pressed={i === index}
                  onClick={() => focusPhoto(i)}
                >
                  <img alt="" src={p.thumbnail ?? p.image} decoding="async" />
                  <span>{i + 1}</span>
                </button>
              ))}
            </div>
          )}
          <div className="upload-count">
            <small>
              {batch
                ? '第 ' + (index + 1) + ' / ' + drafts.length + ' 张 · 分别编辑'
                : '一次可选 ' + maxSelection + ' 张'}
            </small>
            {drafts.length < maxSelection && (
              <button disabled={busy} onClick={() => choose(false, true)}>
                <Plus />
                继续添加
              </button>
            )}
          </div>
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
        <button disabled={busy || missing} onClick={() => readPhotos()}>
          <Images />
          试用样片
        </button>
      </div>
      {batchAllowed && !image && !stage && <small>从相册一次可选 1 至 {maxSelection} 张照片</small>}
      {stage === 'reading' && <small role="status">{progress || '在本机读取并压缩照片…'}</small>}
      {!window.isSecureContext && session && (
        <small className="upload-caution">当前页面未使用 HTTPS，建议只用样片测试。</small>
      )}
      {fileError ? (
        <small role="alert" className="upload-caution">
          {fileError}
        </small>
      ) : (
        hint && <small role="status">{hint}</small>
      )}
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
          key={draft.id}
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
      {invalid >= 0 && invalid !== index && (
        <button className="upload-caution" disabled={busy} onClick={() => focusPhoto(invalid)}>
          请检查第 {invalid + 1} 张的拍摄日期或地点
        </button>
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
              <b>{batch ? '放弃全部 ' + drafts.length + ' 张草稿？' : '要放弃这份草稿吗？'}</b>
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
      {stage === 'sending' && (
        <small role="status" data-testid="batch-progress">
          {progress || (session ? '正在发送，请稍候…' : '正在保存…')}
        </small>
      )}
      {savedEarlier && (
        <small role="status" className="upload-caution">
          上一张已存入相册。继续保存会新增一张照片，原照片会保留。
        </small>
      )}
      {editSaved && !busy ? (
        <button
          className="primary"
          onClick={async () => {
            await forgetDraft(scope, [draft.id], attempt.marker).catch(() => notify('本机草稿未能清除'))
            if (alive.current) navigate('album', draft.id)
          }}
        >
          修改已同步，返回相册
        </button>
      ) : retry ? (
        <button className="primary" disabled={disabled} onClick={() => submit(!batch && !!attempt?.room)}>
          <RotateCcw />
          重试保存
        </button>
      ) : batch ? (
        <button className="primary" disabled={disabled} onClick={() => submit(false)}>
          存入相册（{drafts.length} 张）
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
