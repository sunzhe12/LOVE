import { useState, useEffect, useRef } from 'react'
import { Check, Shuffle } from 'lucide-react'
import { useApp, useTask, type Screen } from '../lib/store'
import { colors, treats, ownedDecor, type Decor } from './decor'
import { Ornament } from './Ornament'

function Miniature(props: Decor) {
  return (
    <svg viewBox="-48 -120 96 132" aria-hidden="true">
      <Ornament {...props} />
    </svg>
  )
}
const items = Object.keys(treats) as Decor['item'][]
const palette = Object.keys(colors) as Decor['color'][]
const empty: Decor = { item: 'none', color: 'peach' }
export function DecorPanel({ visit }: Screen) {
  const { members, rows, me, save, decorSupport, pop, session } = useApp()
  const { busy, run } = useTask()
  const current = ownedDecor(rows, me.id)
  const [seq, setSeq] = useState(current?.seq ?? 0)
  const [draft, choose] = useState<Decor>(current?.data ?? { item: 'bunny', color: 'peach' })
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const changed = seq !== (current?.seq ?? 0)
  const saved = current?.data ?? empty
  function shuffle() {
    const candidates = items.filter((item) => item !== draft.item && item !== 'none')
    choose({
      item: candidates[Math.floor(Math.random() * candidates.length)],
      color: palette[Math.floor(Math.random() * palette.length)],
    })
  }
  return (
    <div className="flow decor-editor">
      <div className="decor-preview">
        {members.map((member, i) => {
          const mine = member.id === me.id
          const decor = mine ? draft : (ownedDecor(rows, member.id)?.data ?? empty)
          return (
            <div key={member.id} data-testid={'decor-preview-' + i}>
              {decor.item === 'none' ? <em>留空</em> : <Miniature {...decor} />}
              <b>{mine ? '我' : member.name}</b>
              <small>
                {decor.item === 'none' ? '还没摆放' : colors[decor.color][0] + ' · ' + treats[decor.item]}
              </small>
            </div>
          )
        })}
      </div>
      <div className="decor-choice">
        <b>我的摆件</b>
        <button className="soft" onClick={shuffle} disabled={busy}>
          <Shuffle size={16} />
          随心搭配
        </button>
      </div>
      <div className="decor-options" role="group" aria-label="摆件">
        {items.map((item) => (
          <button
            key={item}
            aria-pressed={draft.item === item}
            disabled={busy}
            onClick={() => choose({ ...draft, item })}
          >
            {item === 'none' ? (
              <span aria-hidden="true">×</span>
            ) : (
              <Miniature item={item} color={draft.color} />
            )}
            {treats[item]}
          </button>
        ))}
      </div>
      {draft.item !== 'none' && (
        <div className="decor-options tones" role="group" aria-label="配色">
          {palette.map((color) => (
            <button
              key={color}
              disabled={busy}
              aria-pressed={draft.color === color}
              onClick={() => choose({ ...draft, color })}
            >
              <i style={{ background: colors[color][1] }}>{draft.color === color && <Check size={16} />}</i>
              {colors[color][0]}
            </button>
          ))}
        </div>
      )}
      <small>
        {!decorSupport
          ? '请升级双人服务后再保存。'
          : changed
            ? '另一页面刚调整了你的摆件，请重新载入。'
            : session
              ? '家里一人一个位置。保存后，对方也能看到你的摆件。'
              : '先试着布置自己的角落，摆件会保存在本机。'}
      </small>
      {changed ? (
        <button
          className="soft"
          onClick={() => {
            setSeq(current?.seq ?? 0)
            choose(saved)
          }}
        >
          载入最新摆件
        </button>
      ) : (
        <button
          className="primary"
          disabled={
            busy ||
            !decorSupport ||
            (saved.item === draft.item && (draft.item === 'none' || saved.color === draft.color))
          }
          onClick={() =>
            run(async () => {
              await save('decor', { item: draft.item, color: draft.color }, 'decor_' + me.id, {
                ifSeq: seq,
              })
              if (mounted.current) {
                pop()
                visit?.('home')
              }
            })
          }
        >
          {busy ? '正在保存…' : draft.item === 'none' ? '收起我的摆件' : '摆回家里'}
        </button>
      )}
    </div>
  )
}
