import { useState, useEffect } from 'react'
import { hairColor, outfitColor } from './room/palette'
import { Check, ChevronRight, Plus, Heart, Undo2, Images } from 'lucide-react'
import { useApp, useTask, type Screen } from './lib/store'
import { relative, type Gift } from './lib/model'
import { giftKeys, gifts, type Photo, type Look } from './lib/life'
import { artFor, souvenirs, souvenirFor } from './lib/memory'
export function Mini({ item }: { item: Gift }) {
  return <img alt="" className="miniature" src={'/art/' + item + '.webp'} />
}
const title = (photo: Photo) => photo.data.text || photo.data.label || photo.data.date
function useName() {
  const { members, me } = useApp()
  return (id: string) => (id === me.id ? '我' : members.find((m) => m.id === id)?.name || '另一半')
}
export function PhotoLife({ photo }: { photo: Photo }) {
  const { life, open, me, stack, navigate } = useApp()
  const name = useName()
  const echo = life.echoes.get(photo.id)
  const pair = life.companion(echo)
  const key = souvenirFor(photo.data)
  const fromWall = stack.some((s) => s.panel === 'keepsakes' || s.panel === 'collection')
  const origins = Array.from(life.echoes.values()).filter((r) => r.data.companionId === photo.id)
  const linked = photo.memberId !== me.id
  return (
    <div className="life-detail">
      {echo && (
        <div className="reply">
          <div className="row">
            <Mini item={echo.data.gift} />
            <div className="grow">
              <small>
                {echo.sample ? '示例 · ' : ''}
                {name(echo.memberId)}的回应 · {gifts[echo.data.gift]}
              </small>
              <b data-testid="echo-text">{echo.data.text || gifts[echo.data.gift]}</b>
            </div>
          </div>
          {pair && (
            <button
              className="line"
              data-testid="echo-companion"
              onClick={() => open('detail', { id: pair.id })}
            >
              <img alt="" src={pair.data.image} />
              <span className="grow">
                <small>另一边的生活 · {relative(pair.data.date)}</small>
                <b>{title(pair)}</b>
              </span>
              <ChevronRight />
            </button>
          )}
        </div>
      )}
      {linked && (
        <button className="soft" data-testid="echo-open" onClick={() => open('echo', { id: photo.id })}>
          <Heart />
          {echo ? '编辑回应' : '送个回应'}
        </button>
      )}
      {origins.map((r) => {
        const source = life.images.get(r.data.photoId)!
        return (
          <button
            key={r.id}
            className="line reverse-link"
            onClick={() => open('detail', { id: source.id })}
          >
            <img src={source.data.image} alt="" />
            <span className="grow">
              <small>这张照片也回应了</small>
              <b>{title(source)}</b>
            </span>
            <ChevronRight />
          </button>
        )
      })}
      {fromWall ? (
        <button className="soft" onClick={() => navigate('album', photo.id)}>
          <Images />
          在相册中定位
        </button>
      ) : (
        <button className="line" onClick={() => open('keepsakes', { souvenir: key })}>
          <img src={artFor(key)} alt="" />
          <span className="grow">
            <small>物品墙</small>
            <b>
              {souvenirs[key]} · {life.wall.get(key)?.length} 张
            </b>
          </span>
          <ChevronRight />
        </button>
      )}
    </div>
  )
}
function GiftChoice({
  value,
  change,
  disabled,
}: {
  value: Gift
  change: (g: Gift) => void
  disabled?: boolean
}) {
  return (
    <div className="life-grid">
      {giftKeys.map((k) => (
        <button
          key={k}
          disabled={disabled}
          data-testid={'gift-' + k}
          aria-pressed={k === value}
          onClick={() => change(k)}
        >
          <Mini item={k} />
          {gifts[k]}
        </button>
      ))}
    </div>
  )
}
function Echo({ id = '', companion }: Screen) {
  const { life, me, photos, open, save, remove, pop, notify } = useApp()
  const target = life.images.get(id)
  const current = life.echoes.get(id)
  const [echo] = useState(current)
  const changed = current?.id !== echo?.id || current?.seq !== echo?.seq
  const [gift, setGift] = useState<Gift>(echo?.data.gift || 'tea')
  const [text, setText] = useState(echo?.data.text || '')
  const [pair, select] = useState(echo?.data.companionId || '')
  useEffect(() => {
    if (companion) select(companion)
  }, [companion])
  const mine = photos.filter((p) => p.memberId === me.id)
  const missing = !!pair && !mine.some((p) => p.id === pair)
  const { run, busy } = useTask()
  if (!target || target.memberId === me.id) return <small>这张照片已无法回应</small>
  return (
    <div className="flow">
      <div className="line compact-post">
        <img alt="" src={target.data.image} />
        <div className="grow">
          <small>回应这段生活 · {relative(target.data.date)}</small>
          <b>{title(target)}</b>
        </div>
      </div>
      <GiftChoice value={gift} change={setGift} disabled={busy || changed} />
      <textarea
        data-testid="echo-input"
        readOnly={busy || changed}
        rows={2}
        maxLength={160}
        placeholder="此刻，我这边也有一件小事…（选填）"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div>
        <b>拼上我的另一半画面</b>
        <small className="explain">可选。点选一张自己的照片，再点一次取消。</small>
      </div>
      <div className="reel">
        {mine.map((p, i) => (
          <button
            data-testid={'companion-' + i}
            key={p.id}
            className={p.id === pair ? 'chosen' : ''}
            disabled={busy || changed}
            aria-pressed={p.id === pair}
            onClick={() => select(pair === p.id ? '' : p.id)}
          >
            <img loading="lazy" alt={title(p)} src={p.data.image} />
          </button>
        ))}
        <button
          disabled={busy || changed}
          aria-label="添加自己的照片"
          onClick={() => open('upload', { returnToEcho: true })}
        >
          <Plus />
        </button>
      </div>
      {changed ? (
        <small role="alert">回应已更新或撤回，请先复制需要保留的文字，再返回照片核对。</small>
      ) : missing ? (
        <button className="soft" onClick={() => select('')}>
          所选照片已删除，取消拼图
        </button>
      ) : null}
      <button
        className="primary"
        disabled={busy || changed || missing}
        data-testid="echo-save"
        onClick={() =>
          run(async () => {
            await save('echo', { photoId: id, companionId: pair, gift, text: text.trim() }, echo?.id, {
              ifSeq: echo?.seq ?? 0,
            })
            pop()
            notify('回应已放进小屋')
          })
        }
      >
        {echo ? '保存回应' : '送出回应'}
      </button>
      {echo && (
        <button
          className="remove"
          data-testid="echo-remove"
          disabled={busy || changed}
          onClick={() =>
            run(async () => {
              await remove(echo)
              pop()
              notify('已撤回，原照片仍在相册')
            })
          }
        >
          <Undo2 />
          撤回回应
        </button>
      )}
    </div>
  )
}
const colors = {
  brown: ['栗棕', hairColor.brown],
  black: ['墨黑', hairColor.black],
  honey: ['蜂蜜', hairColor.honey],
  rose: ['莓粉', outfitColor.rose],
  mint: ['薄荷', outfitColor.mint],
  sky: ['天蓝', outfitColor.sky],
  lilac: ['丁香', outfitColor.lilac],
  orange: ['蜜橘', outfitColor.orange],
}
function LookPanel() {
  const { looks, dress, members, me, avatar, session, canPersonalize } = useApp()
  const { busy, run } = useTask()
  const [owner, select] = useState(me.id)
  const look = looks[members.findIndex((m) => m.id === owner)]
  const mine = owner === me.id
  const editable = mine && canPersonalize
  function swatches<K extends keyof Look>(attr: K, options: Look[K][]) {
    if (!editable) {
      const [label, background] = colors[look[attr]]
      return (
        <div className="look-color">
          <span style={{ background }} />
          {label}
        </div>
      )
    }
    return (
      <div className="swatches">
        {options.map((c) => (
          <button
            key={c}
            aria-pressed={look[attr] === c}
            disabled={busy}
            onClick={() => {
              if (look[attr] !== c) void run(() => dress({ ...look, [attr]: c }))
            }}
          >
            <span style={{ background: colors[c][1] }}>{look[attr] === c && <Check />}</span>
            {colors[c][0]}
          </button>
        ))}
      </div>
    )
  }
  return (
    <div className="flow">
      <div className="planner-people" role="group" aria-label="查看角色装扮">
        {members.map((member) => (
          <button key={member.id} aria-pressed={owner === member.id} onClick={() => select(member.id)}>
            <img alt="" className="role-icon" src={avatar(member.id)} />
            <span>{member.name}</span>
            {owner === member.id && <Check />}
          </button>
        ))}
      </div>
      <small role="status">
        {!mine
          ? '只有对方可以更换自己的装扮。'
          : !canPersonalize
            ? '请连接新版双人服务后再换装。'
            : busy
              ? '正在保存装扮…'
              : session
                ? '点选配色后自动保存，对方也能看到你的新装扮。'
                : '点选配色后自动保存在本机。'}
      </small>
      <h3>头发</h3>
      {swatches('hair', ['brown', 'black', 'honey'])}
      <h3>衣服</h3>
      {swatches('outfit', ['rose', 'mint', 'sky', 'lilac', 'orange'])}
    </div>
  )
}
export function LifePanel(screen: Screen) {
  switch (screen.panel) {
    case 'echo':
      return <Echo {...screen} />
    case 'look':
      return <LookPanel />
  }
}
