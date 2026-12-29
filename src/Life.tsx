import { useState, useEffect } from 'react'
import { hairColor, outfitColor } from './room/palette'
import { ArrowRight, Check, ChevronRight, Pin, Plus, Heart, Sparkles, Undo2 } from 'lucide-react'
import { useApp, useTask, type Screen } from './lib/store'
import { actions, relative, type Gift, type Action, type Spot } from './lib/model'
import {
  actionKeys,
  giftKeys,
  gifts,
  objects,
  spots,
  places,
  pinId,
  samePins,
  habitId,
  type Photo,
  type Look,
} from './lib/life'

export function Mini({ item }: { item: Gift | Action }) {
  return <img alt="" className="miniature" src={'/art/' + item + '.webp'} />
}
const title = (photo: Photo) => photo.data.text || photo.data.label || photo.data.date
function useName() {
  const { members, me } = useApp()
  return (id: string) => (id === me.id ? '我' : members.find((m) => m.id === id)?.name || '另一半')
}
export function Parallel() {
  const { life, me, open, navigate, session } = useApp()
  const name = useName()
  const [viewing, setViewing] = useState('')
  const focus = life.recent.find((p) => p.id === viewing)
  const duet = focus && focus !== life.latest ? undefined : life.duet(me.id)
  const photo = duet?.target || focus || life.latest
  const echo = photo && life.echoes.get(photo.id)
  const pair = duet?.mine || life.companion(echo)
  const mine = photo?.memberId === me.id
  function detail() {
    if (!photo) return open('upload')
    if (duet || (!echo && !mine)) return open('echo', { id: photo.id, companion: duet?.mine.id })
    open('detail', { id: photo.id })
  }
  return (
    <section className="card parallel">
      <div className="head">
        <h2>平行生活</h2>
        <button className="more" onClick={() => navigate('room', photo?.id)}>
          进入小屋
          <ChevronRight />
        </button>
      </div>
      <button className="postcard" onClick={detail}>
        <span className="prints">
          {photo ? <img src={photo.data.image} alt="" /> : <Mini item="photo" />}
          {pair ? (
            <img src={pair.data.image} alt="" />
          ) : photo ? (
            <Mini item={photo.data.action} />
          ) : (
            <Mini item="hug" />
          )}
          <Heart fill="currentColor" />
        </span>
        <span className="grow">
          <small>
            {photo?.sample ? '示例 · ' : ''}
            {duet
              ? relative(duet.target.data.date) + ' · 两个视角'
              : echo
                ? name(echo.memberId) + ' · ' + gifts[echo.data.gift]
                : photo
                  ? name(photo.memberId) + '的' + objects[photo.data.action][0]
                  : '两个人，两种视角'}
          </small>
          <b>
            {duet
              ? '这一天，我们各拍了一张'
              : echo?.data.text || (photo ? title(photo) : '把今天的一刻，留给彼此')}
          </b>
          <em>
            {duet
              ? '试着拼在一起'
              : echo
                ? pair
                  ? '翻看两张照片'
                  : '查看回应'
                : photo
                  ? mine
                    ? '查看我的照片'
                    : '送个回应'
                  : '拍下第一刻'}
            <ArrowRight />
          </em>
        </span>
      </button>
      {session && life.recent.length > 1 && (
        <div className="recent-views" aria-label="最近的平行生活" role="group">
          {life.recent.map((p, i) => (
            <button
              key={p.id}
              aria-label={(i === 0 ? '最新 · ' : '') + name(p.memberId) + ' · ' + title(p)}
              aria-pressed={focus ? focus === p : i === 0}
              onClick={() => setViewing(i === 0 ? '' : p.id)}
            >
              <img alt="" loading="lazy" src={p.data.image} />
              {life.echoes.has(p.id) && <Heart fill="currentColor" />}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
export function PhotoLife({ photo }: { photo: Photo }) {
  const { life, open, me } = useApp()
  const name = useName()
  const echo = life.echoes.get(photo.id)
  const pair = life.companion(echo)
  const spot = life.pinned.get(photo.id)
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
      <button className="line" data-testid="place-open" onClick={() => open('place', { id: photo.id })}>
        <Mini item={photo.data.action} />
        <span className="grow">
          <b>{objects[photo.data.action][0]}</b>
          <small>{spot ? '已固定在' + places[spot] + ' · 更换位置' : '为这段回忆选个位置'}</small>
        </span>
        <Pin />
      </button>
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
  const [gift, setGift] = useState<Gift>(
    echo?.data.gift || (target && life.active(target.data.action)) || 'tea',
  )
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
function Place({ id = '' }: Screen) {
  const { life, pop, save, notify, refresh } = useApp()
  const [snapshot, setSnapshot] = useState(life.pinVersions)
  const changed = !samePins(snapshot, life.pinVersions)
  const { run, busy } = useTask()
  const p = life.images.get(id)
  if (!p) return <small>原照片已删除</small>
  const current = life.pinned.get(id)
  function commit(spot: Spot, release = false) {
    void run(async () => {
      if (changed) throw Error('请先核对新的摆放位置')
      try {
        await save('pin', { spot, photoId: release ? '' : id }, pinId(spot), { expectedPins: snapshot })
      } catch (e) {
        await refresh()
        throw e
      }
      pop()
      notify(release ? '已恢复自动陈列' : '已固定在' + places[spot])
    })
  }
  return (
    <div className="flow">
      <div className="line">
        <Mini item={p.data.action} />
        <span className="grow">
          <small>
            {objects[p.data.action][0]} · {relative(p.data.date)}
          </small>
          <b>{title(p)}</b>
        </span>
      </div>
      <small>
        两个人都能布置。固定会替换这个位置的物件，原回忆仍在回忆架里。
        {current ? '点其他位置即可移动。' : ''}
      </small>
      {changed && (
        <button data-testid="layout-refresh" className="soft" onClick={() => setSnapshot(life.pinVersions)}>
          摆放有更新，确认下方新布局
        </button>
      )}
      {spots.map((spot) => {
        const existing = life.display[spot]
        return (
          <button
            key={spot}
            className="line slot-choice"
            disabled={busy || changed || current === spot}
            data-testid={'spot-' + spot}
            onClick={() => commit(spot)}
          >
            {existing ? <img alt="" src={existing.data.image} /> : <Plus />}
            <span className="grow">
              <b>{places[spot]}</b>
              <small>{existing ? title(existing) : '待布置'}</small>
            </span>
            {current === spot ? <Check /> : <Pin />}
          </button>
        )
      })}
      {current && (
        <button
          className="soft"
          disabled={busy || changed}
          data-testid="spot-auto"
          onClick={() => commit(current, true)}
        >
          取消固定，自动陈列
        </button>
      )}
    </div>
  )
}
function Keepsakes() {
  const { life, photos, open } = useApp()
  return (
    <div className="flow">
      <h3>小屋里的三处回忆</h3>
      <div className="life-grid">
        {spots.map((spot) => {
          const p = life.display[spot]
          const fixed = !!p && life.pinned.has(p.id)
          return (
            <button
              data-testid={'pin-' + spot}
              key={spot}
              data-pinned={String(fixed)}
              data-photo-id={p?.id || ''}
              onClick={() => (p ? open('detail', { id: p.id }) : open('upload'))}
            >
              {p ? <Mini item={p.data.action} /> : <Plus />}
              {places[spot]}
              <small>{p ? (fixed ? '已固定' : '自动') : '放入照片'}</small>
            </button>
          )
        })}
      </div>
      <small>点物件回到照片。固定的位置会保留，空位按照片日期自动布置。</small>
      <h3>全部回忆 · {photos.length}</h3>
      <div className="collection">
        {photos.map((p) => (
          <button key={p.id} className="line" onClick={() => open('detail', { id: p.id })}>
            <Mini item={p.data.action} />
            <span className="grow">
              <b>{title(p)}</b>
              <small>
                {objects[p.data.action][0]} · {relative(p.data.date)}
                {life.echoes.has(p.id) ? ' · 有回应' : ''}
              </small>
            </span>
            <img alt="" loading="lazy" src={p.data.image} />
            <ChevronRight />
          </button>
        ))}
      </div>
    </div>
  )
}
function Habits({ action: preferred }: Screen) {
  const { life, me, other, session, save, notify, open, navigate } = useApp()
  const { run, busy } = useTask()
  const waiting = actionKeys.find(
    (a) => life.memberVote(other.id, a)?.state === 'yes' && !life.memberVote(me.id, a),
  )
  const initial = preferred || waiting || life.pending || actionKeys.find(life.active) || 'picnic'
  const [action, changeAction] = useState<Action>(initial)
  const pick = (a: Action) =>
    life.memberVote(me.id, a)?.gift ||
    life.memberVote(other.id, a)?.gift ||
    life.suggestion(a)?.gift ||
    'tea'
  const [gift, changeGift] = useState<Gift>(pick(action))
  const mine = life.memberVote(me.id, action)
  const theirs = life.memberVote(other.id, action)
  const learned = life.active(action)
  const proof = life.evidence(action, gift)
  const status = (choice: typeof mine) =>
    choice?.state === 'no' ? '已停用' : choice ? gifts[choice.gift] : '未选择'
  function decide(yes: boolean) {
    void run(async () => {
      await save(
        'habit',
        { action, state: yes ? 'yes' : 'no', gift: yes ? gift : mine?.gift || gift },
        habitId(me.id, action),
      )
      notify(
        !yes
          ? '已停用这个场景的习惯'
          : theirs?.state === 'yes' && theirs.gift === gift
            ? '小屋学会了新习惯'
            : '已保存我的选择',
      )
    })
  }
  return (
    <div className="flow">
      <div className="actions habit-tabs">
        {actionKeys.map((a) => (
          <button
            key={a}
            data-testid={'habit-' + a}
            className={a === action ? 'selected' : ''}
            onClick={() => {
              changeAction(a)
              changeGift(pick(a))
            }}
          >
            {actions[a]}
            {life.active(a) ? (
              <Check />
            ) : life.memberVote(other.id, a)?.state === 'yes' && !life.memberVote(me.id, a) ? (
              <Heart />
            ) : life.suggestion(a) && !life.memberVote(me.id, a) && !life.memberVote(other.id, a) ? (
              <Sparkles />
            ) : null}
          </button>
        ))}
      </div>
      <div className="habit-note">
        <b>{proof.length >= 2 ? '我们好像有个小习惯' : '一起教小屋一个习惯'}</b>
        <small>
          {proof[0]?.sample ? '示例 · ' : ''}
          {proof.length
            ? '有 ' + proof.length + ' 张「' + actions[action] + '」照片收到过「' + gifts[gift] + '」。'
            : '两张同类照片收到相同礼物后，这里会出现建议。也可以直接选择。'}
        </small>
        {proof.length > 0 && (
          <div className="evidence">
            {proof.slice(0, 4).map((p) => (
              <button key={p.id} onClick={() => open('detail', { id: p.id })}>
                <img src={p.data.image} alt={title(p)} />
              </button>
            ))}
          </div>
        )}
      </div>
      <h3>遇到「{actions[action]}」照片时…</h3>
      <GiftChoice value={gift} change={changeGift} />
      <div className="habit-status" data-testid={learned ? 'habit-active' : 'habit-inactive'}>
        <b>
          {learned
            ? '已学会 · ' + gifts[learned]
            : mine?.state === 'no' || theirs?.state === 'no'
              ? '这个习惯已停用'
              : mine && theirs
                ? '选择不同，暂未生效'
                : session
                  ? '等两个人都选好'
                  : '配对后，两个人分别确认'}
        </b>
        <small>
          我 · {status(mine)}　{other.name} · {status(theirs)}
        </small>
      </div>
      {learned && (
        <button data-testid="habit-preview" className="soft" onClick={() => navigate('room', '', action)}>
          在小屋预演「{gifts[learned]}」<ArrowRight />
        </button>
      )}
      <button
        className="primary"
        data-testid="habit-yes"
        disabled={busy || (mine?.state === 'yes' && mine.gift === gift)}
        onClick={() => decide(true)}
      >
        {mine?.state === 'yes' && mine.gift === gift
          ? '我已确认'
          : session
            ? '我同意教会小屋「' + gifts[gift] + '」'
            : '本机保存我的选择'}
      </button>
      <button
        className="soft"
        data-testid="habit-no"
        disabled={busy || mine?.state === 'no'}
        onClick={() => decide(false)}
      >
        停用这个习惯
      </button>
      <small>
        {!session && '本机选择不会带入双人空间。'}
        只根据照片动作和送出的礼物提议。双方选择相同后，没有真人回应的同类照片会播放小屋动画。动画不会代发消息。任一方都能停用。
      </small>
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
    case 'place':
      return <Place {...screen} />
    case 'habits':
      return <Habits {...screen} />
    case 'keepsakes':
      return <Keepsakes />
    case 'look':
      return <LookPanel />
  }
}
