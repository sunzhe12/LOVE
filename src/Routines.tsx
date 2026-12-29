import { useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Coffee,
  Headphones,
  Laptop,
  Moon,
  CircleCheck,
  ChevronDown,
  RefreshCw,
  Play,
} from 'lucide-react'
import { useApp, useTask, type Screen } from './lib/store'
import { Avatar } from './Home'
import { type Member, two } from './lib/model'
import {
  activities,
  activityKeys,
  atHome,
  daySlot,
  emptyRoutine,
  fallback,
  periods,
  scheduleOf,
  suggestions,
  type Activity,
  type Choice,
  type Daily,
  type DayType,
  type Routine,
} from './lib/routines'

const icons = { work: Laptop, read: BookOpen, tea: Coffee, music: Headphones, nap: Moon }
export function ActivityIcon({ kind }: { kind: Activity }) {
  const Icon = icons[kind]
  return <Icon aria-hidden="true" />
}
export function DailyCaption({
  pair,
  focus,
  setFocus,
}: {
  pair: Daily
  focus?: 0 | 1
  setFocus: (i?: 0 | 1) => void
}) {
  const { members } = useApp()
  return (
    <div className="daily-caption" data-testid="daily-caption">
      {([0, 1] as const).map((i) => {
        const name = members[i]?.name || (i ? '另一半' : '我')
        return (
          <button
            key={i}
            type="button"
            data-activity={pair[i]}
            aria-pressed={focus === i}
            aria-label={focus === i ? '还原全景' : '近看' + name}
            onClick={() => setFocus(focus === i ? undefined : i)}
          >
            <ActivityIcon kind={pair[i]} />
            <strong>{name}</strong>
            <span>{activities[pair[i]]}</span>
          </button>
        )
      })}
    </div>
  )
}
function DayPicker({ value, change }: { value: DayType; change: (day: DayType) => void }) {
  return (
    <div className="day-picker">
      {(['weekday', 'weekend'] as const).map((key) => (
        <button key={key} onClick={() => change(key)} aria-pressed={value === key}>
          {key === 'weekday' ? '周一至周五' : '周末'}
        </button>
      ))}
    </div>
  )
}
function TryPair({ pair, change }: { pair: Daily; change: (pair: Daily) => void }) {
  const { members } = useApp()
  return (
    <>
      {([0, 1] as const).map((index) => {
        const name = members[index]?.name || (index ? '另一半' : '我')
        return (
          <div key={index} className="try-person" role="group" aria-label={name + '的活动'}>
            <h3>
              {members[index] && <Avatar id={members[index].id} />}
              {name}
            </h3>
            <div className="activity-list">
              {activityKeys.map((key) => (
                <button
                  key={key}
                  data-testid={'try-' + index + '-' + key}
                  aria-pressed={pair[index] === key}
                  onClick={() => change(index === 0 ? [key, pair[1]] : [pair[0], key])}
                >
                  <ActivityIcon kind={key} />
                  {activities[key]}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}

export function RoutineEditor({ daily, showDaily }: Screen) {
  const { me, session, rows, members, photos, canSaveRoutine, notify, pop, setRoutine } = useApp()
  const { busy, run } = useTask()
  const editor = useRef<HTMLDivElement>(null)
  const [now] = useState(() => new Date())
  const current = daySlot(now)
  const [type, setType] = useState<DayType>(current.type)
  const [owner, select] = useState(me.id)
  const [tryMode, showTry] = useState(!canSaveRoutine)
  const [pair, changePair] = useState<Daily>(() => daily ?? atHome(rows, members, now))
  // Keep watching synced schedules until the first edit. Switching members is
  // already guarded while a draft exists, so only one draft can be active.
  const [edits, setEdits] = useState<{ initial: Routine; seq: number; plan: Routine }>()
  const member: Member = members.find((m) => m.id === owner) ?? me
  const side = members[1]?.id === owner ? 1 : 0
  const editable = canSaveRoutine && me.id === owner
  const saved = scheduleOf(rows, owner)
  const seq = saved?.seq ?? 0
  const initial = edits?.initial ?? saved?.data ?? emptyRoutine()
  const draft = edits?.plan ?? initial
  const stale = !!edits && edits.seq !== seq
  const canReset = [...draft.weekday, ...draft.weekend].some((v) => v !== 'auto')
  const ideas = useMemo(
    () => (editable ? suggestions(photos, owner, type, now) : []),
    [editable, photos, owner, type, now],
  )
  function adjust(plan: Routine) {
    if (!editable || busy || stale) return
    const dirty = (['weekday', 'weekend'] as const).some((day) =>
      plan[day].some((v, i) => v !== initial[day][i]),
    )
    setEdits(dirty ? { initial, seq, plan } : undefined)
  }
  function choose(index: number, value: Choice) {
    const changes = [...draft[type]]
    changes[index] = value
    adjust({ ...draft, [type]: changes })
  }
  function finish(next?: Daily) {
    showDaily?.(next)
    pop()
  }
  function guard(next: () => void) {
    if (edits) notify(stale ? '作息已更新，请先查看最新安排' : '先保存或撤销本次调整')
    else next()
  }
  return (
    <div className="flow routines" ref={editor}>
      <div className="segments">
        <button
          className={!tryMode ? 'selected' : ''}
          aria-pressed={!tryMode}
          onClick={() => showTry(false)}
        >
          每周安排
        </button>
        <button
          className={tryMode ? 'selected' : ''}
          aria-pressed={tryMode}
          onClick={() => guard(() => showTry(true))}
        >
          自由试演
        </button>
      </div>
      {tryMode ? (
        <>
          <TryPair pair={pair} change={changePair} />
          <small>试演只在当前画面播放，不会修改任何人的作息或同步给对方。</small>
          <button className="primary" onClick={() => finish(pair)}>
            <Play />
            看看这一幕
          </button>
        </>
      ) : (
        <>
          <div className="planner-people">
            {members.map((m) => (
              <button
                key={m.id}
                disabled={busy}
                aria-pressed={owner === m.id}
                onClick={() => owner !== m.id && guard(() => select(m.id))}
              >
                <Avatar id={m.id} />
                <span>{m.name}</span>
                {owner === m.id && <CircleCheck />}
              </button>
            ))}
          </div>
          {!editable && (
            <small>
              {!canSaveRoutine
                ? '当前服务未启用作息同步，可先自由试演。'
                : '这是' + member.name + '的安排，只有对方可以修改。'}
            </small>
          )}
          <DayPicker value={type} change={setType} />
          <div className="time-list">
            {periods.map(({ label, from, to }, i) => {
              const setting = draft[type][i]
              const auto = fallback(type, i, side)
              const idea = ideas[i]
              return (
                <div key={i}>
                  <label
                    className="time-choice"
                    data-current={type === current.type && current.index === i}
                  >
                    <span>
                      {label}
                      <small>
                        {two(from)} – {two(to)}
                      </small>
                    </span>
                    <b>
                      <ActivityIcon kind={setting === 'auto' ? auto : setting} />
                      {setting === 'auto' ? '默认 · ' + activities[auto] : activities[setting]}
                      {editable && <ChevronDown />}
                    </b>
                    <select
                      aria-label={label + '活动'}
                      value={setting}
                      disabled={!editable || busy || stale}
                      onChange={(e) => choose(i, e.currentTarget.value as Choice)}
                    >
                      <option value="auto">默认 · {activities[auto]}</option>
                      {activityKeys.map((k) => (
                        <option key={k} value={k}>
                          {activities[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {idea && setting === 'auto' && (
                    <div className="routine-idea" data-testid={'suggestion-' + i}>
                      <small>
                        有 {idea.dates.length} 天在这个时段提到{activities[idea.activity]}相关的事。
                      </small>
                      <button disabled={busy || stale} onClick={() => choose(i, idea.activity)}>
                        采用{activities[idea.activity]}
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <small>
            {session ? '作息在两人间共享。' : '仅保存在本机。'}按手机当地时间播放，和真人在线状态无关。
          </small>
          {editable && (
            <>
              <details>
                <summary>作息建议从哪里来？</summary>
                <small>
                  只在本机查看这个角色近 8
                  周、当天记录的照片配文。相同类型的日子和时段里，至少两个不同日期提到同一种活动，才会出现建议。不使用聊天、心情、经期或示例记录。采用并保存后生效，改回默认即可取消。
                </small>
              </details>
              {stale ? (
                <button className="soft" disabled={busy} onClick={() => setEdits(undefined)}>
                  作息已更新，放弃调整并查看最新安排
                </button>
              ) : (
                <>
                  <button
                    className="primary"
                    data-testid="routine-save"
                    disabled={busy || !edits}
                    onClick={() =>
                      run(async () => {
                        await setRoutine(owner, draft, seq)
                        // A late save must not interrupt whatever the user opened next.
                        if (!editor.current) return
                        finish()
                        notify(session ? '已保存并分享作息' : '已保存' + member.name + '的作息')
                      })
                    }
                  >
                    {session ? '保存并分享作息' : '保存作息'}
                  </button>
                  <div className="row between routine-reset">
                    {edits && (
                      <button disabled={busy} onClick={() => setEdits(undefined)}>
                        撤销调整
                      </button>
                    )}
                    <button disabled={busy || !canReset} onClick={() => adjust(emptyRoutine())}>
                      <RefreshCw />
                      全部恢复默认
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
