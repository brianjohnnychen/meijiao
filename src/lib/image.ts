export async function fileToBitmap(file: Blob, maxSide = 2400): Promise<ImageBitmap> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  if (s === 1) return bmp
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return createImageBitmap(c)
}

export function thumbOf(src: CanvasImageSource & { width: number; height: number }, size = 320): string {
  const s = Math.min(1, size / Math.max(src.width, src.height))
  const c = document.createElement('canvas')
  c.width = Math.round(src.width * s); c.height = Math.round(src.height * s)
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.7)
}

export async function canvasToBlob(c: HTMLCanvasElement, type = 'image/jpeg', q = 0.92): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('toBlob failed')), type, q))
}

export async function downloadOrShare(blob: Blob, name: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return true } catch { return false }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  return true
}

export function pickFiles(multiple = false): Promise<File[]> {
  return new Promise(res => {
    const i = document.createElement('input')
    i.type = 'file'; i.accept = 'image/*'; i.multiple = multiple
    i.onchange = () => res(Array.from(i.files ?? []))
    i.click()
  })
}
