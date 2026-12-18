export type PersianParts = { year: number; month: number; day: number }
export const PERSIAN_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
export const MIN_PERSIAN_YEAR = 1
export const MAX_PERSIAN_YEAR = 9377
const DAY = 86400000

const numericPersian = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC',
})
const displayPersian = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
})
const fullPersian = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  dateStyle: 'full', timeZone: 'UTC',
})
const iranToday = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Tehran',
})
const monthStarts = new Map<string, number>()

export function dateFromIso(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [year, month, day] = iso.split('-').map(Number)
  if (year < 1 || year > 9999) return null
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(0, 0, 0, 0)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date
}

function rawPersian(date: Date): PersianParts {
  const parts = numericPersian.formatToParts(date)
  const value = (name: string) => Number(parts.find(part => part.type === name)?.value)
  return { year: value('year'), month: value('month'), day: value('day') }
}

export function toPersianParts(iso: string): PersianParts | null {
  const date = dateFromIso(iso)
  if (!date) return null
  const parts = rawPersian(date)
  return parts.year >= MIN_PERSIAN_YEAR && parts.year <= MAX_PERSIAN_YEAR ? parts : null
}

export function formatPersianDate(iso: string): string {
  const date = dateFromIso(iso)
  return date ? displayPersian.format(date) : ''
}

export function fullPersianDate(iso: string): string {
  const date = dateFromIso(iso)
  return date ? fullPersian.format(date) : ''
}

export function todayInIran(now: Date = new Date()): string {
  const parts = iranToday.formatToParts(now)
  const value = (name: string) => parts.find(part => part.type === name)!.value
  return `${value('year').padStart(4, '0')}-${value('month')}-${value('day')}`
}

function startDay(year: number, month: number): number {
  const key = `${year}-${month}`
  const cached = monthStarts.get(key)
  if (cached !== undefined) return cached
  // Find the first day using the same Persian calendar as the displayed dates.
  let low = Math.floor(Date.UTC(year + 621, 0, 1) / DAY)
  let high = Math.floor(Date.UTC(year + 623, 0, 1) / DAY)
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    const parts = rawPersian(new Date(middle * DAY))
    if (parts.year < year || (parts.year === year && parts.month < month)) low = middle + 1
    else high = middle
  }
  const found = rawPersian(new Date(low * DAY))
  if (found.year !== year || found.month !== month || found.day !== 1) throw new RangeError('Unsupported Persian date')
  monthStarts.set(key, low)
  return low
}

export function shiftPersianMonth(year: number, month: number, delta: number) {
  const serial = (year - 1) * 12 + month - 1 + delta
  const nextYear = Math.floor(serial / 12) + 1
  if (nextYear < MIN_PERSIAN_YEAR || nextYear > MAX_PERSIAN_YEAR) return null
  return { year: nextYear, month: ((serial % 12) + 12) % 12 + 1 }
}

export function persianMonthInfo(year: number, month: number) {
  if (!Number.isInteger(year) || year < MIN_PERSIAN_YEAR || year > MAX_PERSIAN_YEAR || !Number.isInteger(month) || month < 1 || month > 12)
    throw new RangeError('Invalid Persian month')
  const start = startDay(year, month)
  const next = month === 12 ? startDay(year + 1, 1) : startDay(year, month + 1)
  return { start, days: next - start, firstWeekday: (new Date(start * DAY).getUTCDay() + 1) % 7 }
}

export function persianToIso(year: number, month: number, day: number): string {
  const info = persianMonthInfo(year, month)
  if (!Number.isInteger(day) || day < 1 || day > info.days) throw new RangeError('Invalid Persian day')
  return new Date((info.start + day - 1) * DAY).toISOString().slice(0, 10)
}

export function addIsoDays(iso: string, delta: number): string {
  const date = dateFromIso(iso)
  if (!date) throw new RangeError('Invalid ISO date')
  return new Date(date.getTime() + delta * DAY).toISOString().slice(0, 10)
}
