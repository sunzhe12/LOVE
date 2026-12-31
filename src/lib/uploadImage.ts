const MiB = 1024 * 1024
export const maxPhotoBytes = Math.floor(1.8 * MiB) // Base64 plus the caption must fit the 3 MiB API body.
export const maxFileBytes = 40 * MiB

export function photoSize(width: number, height: number, edge = 1680) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
    throw Error('无法读取照片尺寸，请换一张照片')
  if (width * height > 100_000_000 || Math.max(width, height) > 32_768)
    throw Error('照片像素过高，请先裁剪或导出较小的版本')
  const scale = Math.min(1, edge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export function formatSize(bytes: number) {
  return bytes < MiB ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / MiB).toFixed(1) + ' MB'
}

function jpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob && blob.size ? resolve(blob) : reject(Error('压缩失败，请换一张较小的照片'))),
      'image/jpeg',
      quality,
    ),
  )
}

function asDataURL(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('无法读取压缩结果，请重试'))
    reader.readAsDataURL(blob)
  })
}

// Draw from the already oriented and resized image. The picker can show the
// whole strip without decoding up to nine large JPEGs again on the phone.
function thumbnail(canvas: HTMLCanvasElement) {
  const thumb = document.createElement('canvas')
  thumb.width = thumb.height = 120
  try {
    const ctx = thumb.getContext('2d')
    if (!ctx) return
    const square = Math.min(canvas.width, canvas.height)
    ctx.drawImage(
      canvas,
      (canvas.width - square) / 2,
      (canvas.height - square) / 2,
      square,
      square,
      0,
      0,
      120,
      120,
    )
    const url = thumb.toDataURL('image/jpeg', 0.78)
    return url.startsWith('data:image/') ? url : undefined
  } catch {
    // Keep the compressed photo when a WebView cannot allocate a preview.
    return undefined
  } finally {
    thumb.width = thumb.height = 0
  }
}

export async function compressPhoto(
  file: File,
  crop?: { width: number; height: number },
  onThumbnail?: (url?: string) => void,
) {
  if (!file.size) throw Error('没有读取到照片，请检查相册权限后重选')
  if (file.size > maxFileBytes) throw Error('照片超过 40 MB，请先导出较小的版本')
  if (
    (file.type && !file.type.startsWith('image/')) ||
    /svg/i.test(file.type) ||
    /\.svgz?$/i.test(file.name)
  )
    throw Error('请选择 JPG、PNG 或 WebP 照片')
  const url = URL.createObjectURL(file)
  const image = new Image()
  const canvas = document.createElement('canvas')
  let bitmap: ImageBitmap | undefined
  try {
    // Wait for intrinsic dimensions, including the browser's EXIF rotation, before allocating a canvas.
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () =>
        reject(
          Error(
            /hei[cf]/i.test(file.type + file.name)
              ? '这里无法读取 HEIC 照片，请在相册中导出为 JPG 后重试'
              : '无法读取照片，请检查相册权限或换一张 JPG、PNG 或 WebP 照片',
          ),
        )
      image.src = url
    })
    const full = photoSize(image.naturalWidth, image.naturalHeight)
    const { width, height } = crop ?? full
    if (image.naturalWidth > full.width && typeof createImageBitmap === 'function') {
      // Decode directly to the target size where supported. Other WebViews can draw the image below.
      try {
        bitmap = await createImageBitmap(file, {
          imageOrientation: 'from-image',
          resizeWidth: full.width,
          resizeHeight: full.height,
          resizeQuality: 'high',
        })
      } catch {
        // Older WebViews may throw synchronously for unsupported resize options.
      }
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('暂时无法处理照片，请释放一些内存再试')
    const source = bitmap ?? image
    for (const [factor, quality] of [
      [1, 0.87],
      [1, 0.75],
      [0.83, 0.72],
      [0.64, 0.7],
    ]) {
      canvas.width = Math.max(1, Math.round(width * factor))
      canvas.height = Math.max(1, Math.round(height * factor))
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      if (crop) {
        // Crop the same centre region on resized bitmaps and on the WebView fallback.
        const w = bitmap?.width ?? image.naturalWidth
        const h = bitmap?.height ?? image.naturalHeight
        const scale = Math.min(w / width, h / height)
        const sw = width * scale,
          sh = height * scale
        ctx.drawImage(source, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height)
      } else {
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
      }
      const result = await jpeg(canvas, quality)
      if (result.size <= maxPhotoBytes) {
        onThumbnail?.(thumbnail(canvas))
        return await asDataURL(result)
      }
    }
    throw Error('压缩后照片仍偏大，请裁剪后重试')
  } finally {
    bitmap?.close()
    canvas.width = canvas.height = 0
    URL.revokeObjectURL(url)
  }
}
