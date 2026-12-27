// Keep stored pair IDs stable when replacing the artwork.
export const avatarSets = [
  { key: 4, title: '海边肖像', src: ['/art/shore-left.webp', '/art/shore-right.webp'] },
  { key: 0, title: '甜蜜日常', src: ['/art/ink-left.webp', '/art/ink-right.webp'] },
  { key: 2, title: '猫猫和狗狗', src: ['/art/pet-cat.webp', '/art/pet-dog.webp'] },
] as const

export function avatarSet(key: number) {
  return avatarSets.find((option) => option.key === key) ?? avatarSets[0]
}
