import { createClassifier } from './model'

let classifier: ReturnType<typeof createClassifier> | undefined

self.onmessage = async ({ data }: MessageEvent<{ url: string; pixels: Uint8ClampedArray }>) => {
  try {
    classifier ??= createClassifier(data.url)
    self.postMessage((await classifier)(data.pixels))
  } catch {
    // The caller falls back to color cues, including when the model is missing offline.
    self.postMessage(null)
  }
}
