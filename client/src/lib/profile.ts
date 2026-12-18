export type AccountProfile = {
  id: string
  email: string
  displayName: string
  avatarUrl: string | null
}

export type PasswordChange = {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    if (response.status === 401) throw new Error('نشست حساب تمام شده؛ دوباره وارد شو.')
    if (response.status === 413) throw new Error('حجم عکس بیش از حد مجاز است.')
    if (response.status === 429) throw new Error('تعداد درخواست‌ها زیاد شده؛ یک دقیقه بعد دوباره تلاش کن.')
    const data = await response.json().catch(() => null)
    const errors = data?.errors as Record<string, string[]> | undefined
    throw new Error(errors ? Object.values(errors).flat().join('\n') : data?.message ?? 'درخواست انجام نشد؛ دوباره تلاش کن.')
  }
  return response.json() as Promise<T>
}

async function write<T>(path: string, method: string, body?: unknown): Promise<T> {
  const csrf = await readResponse<{ token: string }>(await fetch('/api/auth/csrf', {
    credentials: 'same-origin', cache: 'no-store',
  }))
  const multipart = body instanceof FormData
  return readResponse(await fetch(path, {
    method, credentials: 'same-origin',
    headers: multipart
      ? { 'X-CSRF-TOKEN': csrf.token }
      : { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf.token },
    body: multipart ? body : body === undefined ? undefined : JSON.stringify(body),
  }))
}

export async function getProfile(): Promise<AccountProfile> {
  return readResponse(await fetch('/api/profile', { credentials: 'same-origin', cache: 'no-store' }))
}
export function updateProfile(displayName: string): Promise<AccountProfile> {
  return write('/api/profile', 'PUT', { displayName })
}
export function changePassword(request: PasswordChange): Promise<{ message: string }> {
  return write('/api/profile/password', 'POST', request)
}
export function uploadAvatar(image: Blob): Promise<AccountProfile> {
  const form = new FormData()
  form.append('file', image, 'avatar.png')
  return write('/api/profile/avatar', 'POST', form)
}
export function deleteAvatar(): Promise<AccountProfile> {
  return write('/api/profile/avatar', 'DELETE')
}
