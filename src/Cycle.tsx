import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Droplet,
  LockKeyhole,
  PencilLine,
  Plus,
  Trash2,
} from 'lucide-react'
import { diff, shift, uid } from './lib/model'
import { trial } from './lib/entry'
import { privateDB, useApp, useTask } from './lib/store'
import './cycle.css'

import { todayPhase, phaseCopy, type Period } from './lib/cycle'

const monthOf = (day: string) => day.slice(0, 7) + '-01'
const order = (rows: Period[]) => [...rows].sort((a, b) => b.start.localeCompare(a.start))
const valid = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  day >= '0001-01-01' &&
  Number.isFinite(Date.parse(day)) &&
  shift(day, 0) === day

function validate(record: Period, rows: Period[], today: string) {
  if (!valid(record.start) || (record.end && !valid(record.end))) return '请选择有效日期'
  if (record.start > today || record.end > today) return '只能记录今天或之前的日期'
  if (record.end && record.end < record.start) return '结束日期不能早于开始日期'
  if (
    rows.some(
      (r) => r.id !== record.id && r.start <= (record.end || today) && (r.end || today) >= record.start,
    )
  ) {
    return '这段日期和已有记录重叠，请调整起止日期'
  }
}

function Method() {
  return (
    <details className="cycle-method">
      <summary>周期阶段是怎样估算的？</summary>
      <p>
        月经来潮第一天是新周期的开始。卵泡期从这一天延续至排卵，排卵之后才进入黄体期。记录有出血的日期优先显示为经期。
      </p>
      <p>
        我们需要最近 4 次月经开始日。仅当 3 个周期间隔都在 24～38 天、长短相差不超过 7
        天时，才按这些间隔估计下次月经的大致范围。这是应用的保守规则，不是健康标准。
      </p>
      <p>
        排卵时间会变化。距预计下次月经可能还有 10～16
        天、已到可能来潮的日期，或资料不足时，暂不判断阶段。连续 8
        天后仍未记录结束日期，也会暂停推算，请核对记录。
      </p>
      <p>
        日历不能确认排卵。怀孕、哺乳或使用激素避孕方式时推算可能不适用。请勿用来避孕、判断受孕机会或诊断疾病。如有不适或疑虑，请咨询医生。
      </p>
      <p>
        参考资料　
        <a
          href="https://www.nhs.uk/conditions/periods/fertility-in-the-menstrual-cycle/"
          target="_blank"
          rel="noopener noreferrer"
        >
          英国 NHS
        </a>{' '}
        ·{' '}
        <a
          href="https://my.clevelandclinic.org/health/body/24417-luteal-phase"
          target="_blank"
          rel="noopener noreferrer"
        >
          克利夫兰诊所
        </a>{' '}
        ·{' '}
        <a
          href="https://womenshealth.gov/menstrual-cycle/your-menstrual-cycle"
          target="_blank"
          rel="noopener noreferrer"
        >
          美国女性健康办公室
        </a>
      </p>
    </details>
  )
}

export default function Cycle() {
  const { me, cycleEnabled, session, diary, setCycleEnabled, canPersonalize } = useApp()
  const { run, busy } = useTask()
  if (me.gender !== 'female' || !canPersonalize) return <p>请先确认个人资料。</p>
  if (!cycleEnabled)
    return (
      <div className="cycle-panel flow">
        <div className="care-note">
          <Droplet size={20} />
          <span>
            <b>按自己的节奏记录</b>记下经期和感受，获取每日照顾提示。
          </span>
        </div>
        <p>起止日期、流量、备注和历史只保存在本机，未加密。共用设备时请注意隐私。</p>
        <p>
          {session
            ? '开启后，每天打开应用时会将当天日期和阶段（包括推算结果）同步给本空间的伴侣和服务器。对方可能据此推测经期。重新开启会沿用此空间的本机记录，可随时关闭并撤回。'
            : '这里是本机空间。开启后仅自己可见。配对后需单独开启，现有记录不会带入双人空间。'}
        </p>
        {session && trial && <small role="alert">体验空间使用 HTTP 明文传输，请只用虚构的测试记录。</small>}
        <small>阶段仅供参考，不能用来避孕或诊断。</small>
        <button className="primary" disabled={busy} onClick={() => run(() => setCycleEnabled(true))}>
          {session ? '开启并分享今日阶段' : '开启经期记录'}
        </button>
        <Method />
      </div>
    )
  return <Diary key={diary} />
}

function Diary() {
  const {
    today,
    notify,
    session,
    diary,
    cyclePaused,
    cycleChanged,
    cycleSyncFailed,
    setCycleEnabled,
    pop,
  } = useApp()
  const { busy, run } = useTask()
  const [month, setMonth] = useState(() => monthOf(today))
  const [rows, setRows] = useState<Period[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [draft, setDraft] = useState<Period | null>(null)
  const [deleting, setDeleting] = useState('')
  const [conflict, setConflict] = useState(false)
  const previousEnd = useRef('')
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (cyclePaused) return
    let active = true
    privateDB()
      .then((db) => db.get('private', diary))
      .then((data) => {
        if (!active) return
        setRows(order(data ?? []))
        setState('ready')
      })
      .catch(() => {
        if (active) setState('error')
      })
    return () => {
      active = false
    }
  }, [diary, cyclePaused])

  useEffect(() => {
    form.current?.scrollIntoView({ block: 'nearest' })
  }, [draft?.id])

  const disable = (
    <button
      className="cycle-link"
      disabled={busy}
      onClick={() =>
        run(async () => {
          await setCycleEnabled(false)
          pop()
          notify(session ? '已撤回分享，本机记录保留' : '已关闭，本机记录保留')
        })
      }
    >
      {session ? '关闭并撤回分享' : '关闭经期记录'}
    </button>
  )
  if (cyclePaused || state !== 'ready')
    return (
      <div className="cycle-panel">
        <p className="cycle-hint" role="status">
          {cyclePaused
            ? '本机已停止更新，服务器上可能仍有旧提醒。请联网撤回分享。'
            : state === 'loading'
              ? '正在读取本机记录…'
              : '无法读取本机记录，请检查存储权限后重新打开。'}
        </p>
        {disable}
      </div>
    )

  const reminder = phaseCopy[todayPhase(rows, today)]
  const ongoing = rows.find((r) => !r.end)
  const editing = draft && (conflict || rows.some((r) => r.id === draft.id))
  const error =
    draft &&
    (conflict
      ? '这条记录已在另一页面更新。请复制想保留的备注，取消后重新选择。'
      : validate(draft, rows, today))
  const next = monthOf(shift(month, 31))
  const offset = (new Date(month).getUTCDay() + 6) % 7
  const count = diff(next, month)
  const recordAt = (day: string) => rows.find((r) => r.start <= day && day <= (r.end || today))
  const duration = (r: Period) => diff(r.end || today, r.start) + 1

  function edit(r: Period) {
    setConflict(false)
    previousEnd.current = ''
    setDeleting('')
    setDraft(r)
    setMonth(monthOf(r.start))
  }

  function choose(day: string) {
    if (draft) {
      if (!valid(draft.start) || day < draft.start) setDraft({ ...draft, start: day })
      else setDraft({ ...draft, end: day })
      return
    }
    edit(recordAt(day) ?? { id: uid(), start: day, end: day === today ? '' : day, flow: '', note: '' })
  }

  function toggleOngoing() {
    if (!draft) return
    if (draft.end) previousEnd.current = draft.end
    const end = draft.end
      ? ''
      : previousEnd.current >= draft.start && previousEnd.current <= today
        ? previousEnd.current
        : today
    setDraft({ ...draft, end })
  }

  function save(record: Period, remove = false) {
    void run(async () => {
      try {
        // Keep all period data in the private object store, including in paired mode.
        const tx = (await privateDB()).transaction('private', 'readwrite')
        const current: Period[] = order((await tx.store.get(diary)) ?? [])
        // Preserve unrelated changes from another tab; never overwrite its edit to this row.
        const match = (r: Period) => r.id === record.id
        if (JSON.stringify(current.find(match)) !== JSON.stringify(rows.find(match))) {
          setRows(current)
          setDeleting('')
          if (draft) setConflict(true)
          else notify('记录已在另一页面更新，请重新选择')
          return
        }
        const invalid = !remove && validate(record, current, today)
        if (invalid) {
          setRows(current)
          notify(invalid)
          return
        }
        const remaining = current.filter((r) => r.id !== record.id)
        const updated = remove ? remaining : order([...remaining, { ...record, note: record.note.trim() }])
        await tx.store.put(updated, diary)
        await tx.done
        setRows(updated)
        cycleChanged()
        setDraft(null)
        setDeleting('')
        setMonth(monthOf(record.end || record.start))
        notify(remove ? '已删除这条记录' : '已保存到本机')
      } catch {
        notify('保存失败，请检查本机存储空间和权限')
      }
    })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (draft && !error) save(draft)
  }

  return (
    <div className="cycle-panel">
      <div className="care-note">
        <Droplet size={18} />
        <span>
          <b>{reminder.label}</b>
          {reminder.self}
        </span>
      </div>
      <div className="cycle-privacy">
        <LockKeyhole size={16} aria-hidden />
        <div>
          {session ? '仅分享当天日期和阶段，明细只在本机。' : '仅保存在本机。'}
          <small>阶段仅供参考，不能用于避孕或诊断。</small>
          {cycleSyncFailed && (
            <small role="alert">
              今日阶段尚未同步。对方可能仍看到旧提醒。
              <button className="cycle-link" onClick={cycleChanged}>
                重试
              </button>
            </small>
          )}
          {disable}
        </div>
      </div>
      <Method />
      {ongoing && duration(ongoing) > 8 && (
        <p className="cycle-hint">请核对上一次经期是否已结束。若有持续出血或不适，请咨询医生。</p>
      )}
      <div className="cycle-bar">
        <button
          className="icon"
          aria-label="上个月"
          disabled={busy || month <= '0001-01-01'}
          onClick={() => setMonth(monthOf(shift(month, -1)))}
        >
          <ChevronLeft size={19} />
        </button>
        <strong aria-live="polite">
          {month.slice(0, 4)} 年 {Number(month.slice(5, 7))} 月
        </strong>
        {month !== monthOf(today) && (
          <button className="cycle-link" onClick={() => setMonth(monthOf(today))}>
            本月
          </button>
        )}
        <button
          className="icon"
          aria-label="下个月"
          disabled={busy || next > today}
          onClick={() => setMonth(next)}
        >
          <ChevronRight size={19} />
        </button>
      </div>
      <div className="cycle-calendar" role="group" aria-label="经期日历">
        {Array.from('一二三四五六日', (weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const day = shift(month, i)
          const saved = recordAt(day)
          const selected = draft?.start && day >= draft.start && day <= (draft.end || today)
          const mark = selected ? draft : saved?.id !== draft?.id ? saved : null
          return (
            <button
              key={day}
              type="button"
              disabled={day > today || busy}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              className="cycle-day"
              aria-label={day + (mark ? ' 经期' : '')}
              aria-current={day === today ? 'date' : undefined}
              data-mark={mark ? (selected ? 'draft' : 'saved') : undefined}
              data-start={mark?.start === day || undefined}
              data-end={(mark && (mark.end || today) === day) || undefined}
              onClick={() => choose(day)}
            >
              <span>{i + 1}</span>
            </button>
          )
        })}
      </div>

      {draft ? (
        <form className="cycle-form" onSubmit={submit} ref={form}>
          <div className="cycle-bar">
            <strong>{editing ? '编辑记录' : '新增记录'}</strong>
            <button type="button" className="cycle-link" disabled={busy} onClick={() => setDraft(null)}>
              取消
            </button>
          </div>
          <div className="cycle-dates">
            <label>
              开始日期
              <input
                type="date"
                required
                max={today}
                value={draft.start}
                onChange={(e) => {
                  const start = e.target.value
                  setDraft({ ...draft, start })
                  if (valid(start) && start <= today) setMonth(monthOf(start))
                }}
              />
            </label>
            <label>
              结束日期
              <input
                type="date"
                min={draft.start}
                max={today}
                value={draft.end}
                onChange={(e) => {
                  const end = e.target.value
                  setDraft({ ...draft, end })
                  if (valid(end) && end <= today) setMonth(monthOf(end))
                }}
              />
            </label>
          </div>
          <div className="cycle-options">
            <button type="button" aria-pressed={!draft.end} onClick={toggleOngoing}>
              {!draft.end && <Check size={13} />}进行中
            </button>
            <small>结束日期留空即为进行中</small>
          </div>
          <div className="cycle-options" role="group" aria-label="流量">
            <span>流量</span>
            {['较少', '适中', '较多'].map((flow) => (
              <button
                type="button"
                key={flow}
                aria-pressed={draft.flow === flow}
                onClick={() => setDraft({ ...draft, flow: draft.flow === flow ? '' : flow })}
              >
                {flow}
              </button>
            ))}
          </div>
          <textarea
            aria-label="备注"
            rows={2}
            maxLength={200}
            placeholder="备注（选填）"
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          />
          {error && <small role="alert">{error}</small>}
          <button className="primary" type="submit" disabled={busy || !!error}>
            {editing ? '保存修改' : '保存记录'}
          </button>
        </form>
      ) : (
        <>
          <p className="cycle-hint">
            <Droplet size={13} fill="currentColor" aria-hidden />
            粉色为已记录日期，点选日期可补记或修改
          </p>
          {ongoing ? (
            <div className="cycle-live">
              <strong>进行中 · 第 {duration(ongoing)} 天</strong>
              <button className="soft" disabled={busy} onClick={() => save({ ...ongoing, end: today })}>
                今天结束
              </button>
            </div>
          ) : (
            <button className="primary" disabled={busy} onClick={() => choose(today)}>
              {recordAt(today) ? (
                <>
                  <PencilLine size={17} />
                  修改今天的记录
                </>
              ) : (
                <>
                  <Plus size={18} />
                  记录生理期
                </>
              )}
            </button>
          )}

          <strong className="cycle-history">
            历史记录 <small>{rows.length} 次</small>
          </strong>
          {rows.length === 0 && <p className="cycle-hint">还没有记录，选一天开始吧。</p>}
          {rows.map((r) => (
            <div key={r.id} className="cycle-row">
              <div>
                <strong>
                  {r.start.replaceAll('-', '.')} –{' '}
                  {!r.end
                    ? '进行中'
                    : r.end.slice(0, 4) === r.start.slice(0, 4)
                      ? r.end.slice(5).replace('-', '.')
                      : r.end.replaceAll('-', '.')}
                </strong>
                <small>
                  {duration(r)} 天{r.flow && ' · 流量' + r.flow}
                </small>
                {r.note && <p>{r.note}</p>}
              </div>
              <button
                className="icon"
                aria-label={'编辑 ' + r.start}
                disabled={busy}
                onClick={() => edit(r)}
              >
                <PencilLine size={16} />
              </button>
              <button
                className="icon"
                aria-label={'删除 ' + r.start}
                disabled={busy}
                onClick={() => setDeleting(r.id)}
              >
                <Trash2 size={16} />
              </button>
              {deleting === r.id && (
                <div className="cycle-confirm" role="group" aria-label="确认删除记录">
                  <span>删除这条记录？</span>
                  <button className="cycle-link" disabled={busy} onClick={() => setDeleting('')}>
                    取消
                  </button>
                  <button className="cycle-link" disabled={busy} onClick={() => save(r, true)}>
                    确认删除
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
