export type DashboardData = {
  year: number; month: number; income: number; expense: number
  paidInstallments: number; unpaidInstallments: number; installmentCount: number
}
export type CalendarEntry = {
  id: number; title: string; note: string | null; kind: 0 | 1 | 2; amount: number | null
  date: string; time: string; reminderMinutes: number | null; autoPost: boolean
  isDone: boolean; postedTransactionId: number | null; rowVersion: string
}
export type CalendarInput = Omit<CalendarEntry, 'id' | 'isDone' | 'postedTransactionId' | 'rowVersion'> & {
  rowVersion?: string; requestId?: string
}
export type CalendarData = {
  entries: CalendarEntry[]
  daily: { date: string; income: number; expense: number }[]
  installments: { date: string; amount: number; count: number }[]
  truncated: boolean
}
export type NotificationPreferences = {
  emailEnabled: boolean; calendarEmails: boolean; installmentEmails: boolean; financialEmails: boolean
}
export type NotificationSettings = NotificationPreferences & {
  email: string; verified: boolean; smtpConfigured: boolean
}
export type AppNotification = {
  id: number; title: string; body: string; kind: string; createdAtUtc: string
  readAtUtc: string | null; emailState: number; sentAtUtc: string | null; attempts: number
}
export type NotificationsPage = { items: AppNotification[]; unread: number; count: number; page: number }
export const EMAIL_STATES = ['ایمیل غیرفعال بود', 'در صف ارسال', 'در حال ارسال', 'تحویل سرویس ایمیل شد', 'ارسال ناموفق', 'ارسال لغو شد']

async function responseData<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401) throw new Error('نشست حساب تمام شده؛ دوباره وارد شو.')
    const errors = data?.errors as Record<string, string[]> | undefined
    throw new Error(errors ? Object.values(errors).flat().join('\n') : data?.message
      ?? (response.status === 429 ? 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کن.' : 'درخواست انجام نشد؛ اتصال به بک‌اند را بررسی کن.'))
  }
  return data as T
}
function get<T>(path: string, signal?: AbortSignal) {
  return fetch(path, { credentials: 'same-origin', cache: 'no-store', signal }).then(responseData<T>)
}
async function write<T>(path: string, method: string, body?: unknown): Promise<T> {
  const csrf = await get<{ token: string }>('/api/auth/csrf')
  return responseData(await fetch(path, { method, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf.token },
    body: body === undefined ? undefined : JSON.stringify(body) }))
}
export const getDashboard = (signal?: AbortSignal) => get<DashboardData>('/api/dashboard', signal)
export const getCalendar = (from: string, to: string, signal?: AbortSignal) => get<CalendarData>(`/api/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, signal)
export const createCalendarEntry = (body: CalendarInput) => write<CalendarEntry>('/api/calendar', 'POST', body)
export const updateCalendarEntry = (id: number, body: CalendarInput) => write<CalendarEntry>(`/api/calendar/${id}`, 'PUT', body)
export const completeCalendarEntry = (entry: CalendarEntry) => write<CalendarEntry>(`/api/calendar/${entry.id}/done`, 'POST', { rowVersion: entry.rowVersion })
export const deleteCalendarEntry = (entry: CalendarEntry) => write<void>(`/api/calendar/${entry.id}`, 'DELETE', { rowVersion: entry.rowVersion })
export const getNotifications = (page = 1, signal?: AbortSignal) => get<NotificationsPage>(`/api/notifications?page=${page}`, signal)
export const getNotificationSettings = (signal?: AbortSignal) => get<NotificationSettings>('/api/notifications/settings', signal)
export const saveNotificationSettings = (body: NotificationPreferences) => write<NotificationSettings>('/api/notifications/settings', 'PUT', body)
export const readNotifications = () => write<{ message: string }>('/api/notifications/read', 'POST')
export const sendEmailCode = () => write<{ message: string }>('/api/notifications/email-code', 'POST')
export const verifyEmailCode = (code: string) => write<NotificationSettings>('/api/notifications/verify-email', 'POST', { code })
export const testEmail = () => write<{ message: string }>('/api/notifications/test-email', 'POST')
export const retryEmail = (id: number) => write<{ message: string }>(`/api/notifications/${id}/retry`, 'POST')
