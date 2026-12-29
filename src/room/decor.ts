import type { Data, Entry } from '../lib/model'
export type Decor = Data['decor']
export const treats = {
  bunny: '抱心兔',
  cactus: '仙人掌',
  star: '星星灯',
  balloons: '气球束',
  none: '留空',
}
export const colors: Record<Decor['color'], [string, string]> = {
  peach: ['蜜桃', '#ed9582'],
  mint: ['薄荷', '#75baaa'],
  lemon: ['柠檬', '#f1c25d'],
  lilac: ['丁香', '#b499d5'],
}
export function ownedDecor(rows: Entry[], id: string) {
  return rows.find(
    (r): r is Entry<'decor'> =>
      r.kind === 'decor' && r.memberId === id && r.id === 'decor_' + id && !r.deleted,
  )
}
