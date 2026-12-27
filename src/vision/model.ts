import '@tensorflow/tfjs-backend-cpu'
import { loadGraphModel } from '@tensorflow/tfjs-converter'
import { ready, softmax, tensor4d, tidy, type Tensor } from '@tensorflow/tfjs-core'

// All inference takes place inside the worker. This is the only module importing TF.js.
export async function createClassifier(url: Parameters<typeof loadGraphModel>[0]) {
  await ready()
  const graph = await loadGraphModel(url)

  return (rgba: Uint8ClampedArray) => {
    // The bundled graph converts [0, 1] to [-1, 1] internally.
    const rgb = new Float32Array(224 * 224 * 3)
    for (let i = 0, j = 0; i < rgba.length; i += 4) {
      rgb[j++] = rgba[i] / 255
      rgb[j++] = rgba[i + 1] / 255
      rgb[j++] = rgba[i + 2] / 255
    }
    return tidy(() => {
      const input = tensor4d(rgb, [1, 224, 224, 3])
      const logits = graph.predict(input) as Tensor
      return softmax(logits).dataSync() as Float32Array
    })
  }
}
