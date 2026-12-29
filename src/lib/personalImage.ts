import { compressPhoto } from './uploadImage'

const sizes = {
  avatar: { width: 512, height: 512 },
  cover: { width: 1260, height: 600 },
}

export function personalImage(file: File, target: keyof typeof sizes) {
  return compressPhoto(file, sizes[target])
}
