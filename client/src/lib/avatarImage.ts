export async function prepareAvatar(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('عکس را با فرمت JPG، PNG یا WebP انتخاب کن.')
  if (file.size > 5 * 1024 * 1024)
    throw new Error('حجم عکس حداکثر ۵ مگابایت باشد.')

  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file) }
  catch { throw new Error('عکس قابل خواندن نیست؛ فایل دیگری را انتخاب کن.') }

  try {
    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('آماده‌سازی عکس انجام نشد.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('آماده‌سازی عکس انجام نشد.')), 'image/png')
    })
    if (blob.size > 512 * 1024) throw new Error('عکس آماده‌شده بزرگ است؛ عکس دیگری را انتخاب کن.')
    return blob
  } finally { bitmap.close() }
}
