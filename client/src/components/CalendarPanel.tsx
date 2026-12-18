import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import PersianDatePicker from './PersianDatePicker'
import { addIsoDays, formatPersianDate, fullPersianDate, persianMonthInfo, persianToIso, PERSIAN_MONTHS, shiftPersianMonth, todayInIran, toPersianParts } from '../lib/persianDates'
import { completeCalendarEntry, createCalendarEntry, deleteCalendarEntry, getCalendar, updateCalendarEntry } from '../lib/planningApi'
import type { CalendarData, CalendarEntry } from '../lib/planningApi'
import './Planning.css'

const number = new Intl.NumberFormat('fa-IR')
const days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
const kinds = ['یادداشت / کار', 'درآمد برنامه‌ریزی‌شده', 'هزینه برنامه‌ریزی‌شده']
const reminders = [{ value: '', title: 'بدون یادآوری' }, { value: '0', title: 'در زمان رویداد' }, { value: '15', title: '۱۵ دقیقه قبل' }, { value: '60', title: 'یک ساعت قبل' }, { value: '1440', title: 'یک روز قبل' }, { value: '10080', title: 'یک هفته قبل' }]
function blank(date: string) { return { title: '', note: '', kind: 0 as 0 | 1 | 2, amount: '', date, time: '09:00', reminder: '', autoPost: false } }
function digits(value: string) { return value.replace(/[۰-۹]/g, x => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(x))).replace(/[٠-٩]/g, x => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))) }

export default function CalendarPanel({ active, refreshKey, onChanged }: { active: boolean; refreshKey: number; onChanged: () => void }) {
  const [selected, setSelected] = useState(todayInIran)
  const [month, setMonth] = useState(() => toPersianParts(todayInIran())!)
  const [data, setData] = useState<CalendarData | null>(null)
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<CalendarEntry | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(() => blank(todayInIran()))
  const requestId = useRef('')
  const formHeading = useRef<HTMLHeadingElement>(null)
  const busyRef = useRef(false)
  const info = useMemo(() => persianMonthInfo(month.year, month.month), [month.year, month.month])
  const start = addIsoDays(persianToIso(month.year, month.month, 1), -info.firstWeekday)
  const end = addIsoDays(start, 41)

  useEffect(() => {
    if (!active) return
    let alive = true, running = false
    const controller = new AbortController()
    setLoading(true)
    async function load() {
      if (running) return
      running = true
      try { const result = await getCalendar(start, end, controller.signal); if (alive) { setData(result); setError('') } }
      catch (reason) { if (alive) setError(reason instanceof Error ? reason.message : 'دریافت تقویم انجام نشد.') }
      finally { running = false; if (alive) setLoading(false) }
    }
    void load()
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 30000)
    return () => { alive = false; controller.abort(); window.clearInterval(timer) }
  }, [start, end, active, refreshKey, reload])

  function selectDay(iso: string) {
    setSelected(iso)
  }
  function moveMonth(delta: number) {
    const next = shiftPersianMonth(month.year, month.month, delta)
    if (!next || next.year < 1300 || next.year > 1600) return
    setMonth({ ...next, day: 1 }); setSelected(persianToIso(next.year, next.month, 1))
  }
  function openForm(entry?: CalendarEntry) {
    if (formOpen && form.title && !window.confirm('فرم فعلی بسته شود و این مورد باز شود؟')) return
    setEditing(entry ?? null)
    setForm(entry ? { title: entry.title, note: entry.note ?? '', kind: entry.kind, amount: String(entry.amount ?? ''), date: entry.date, time: entry.time, reminder: entry.reminderMinutes == null ? '' : String(entry.reminderMinutes), autoPost: entry.autoPost } : blank(selected))
    requestId.current = crypto.randomUUID()
    setFormOpen(true); setMessage('')
    window.requestAnimationFrame(() => formHeading.current?.focus())
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current) return
    const amount = Number(digits(form.amount).replace(/[,٬\s]/g, ''))
    if (!form.title.trim() || !form.date) { setMessage('عنوان و تاریخ را وارد کن.'); return }
    if (form.kind !== 0 && (!Number.isSafeInteger(amount) || amount <= 0)) { setMessage('مبلغ باید عدد صحیح مثبت و بدون اعشار باشد.'); return }
    busyRef.current = true; setBusy(true); setMessage('')
    try {
      const body = { title: form.title.trim(), note: form.note.trim() || null, kind: form.kind, amount: form.kind === 0 ? null : amount,
        date: form.date, time: form.time, reminderMinutes: form.reminder === '' ? null : Number(form.reminder), autoPost: form.kind !== 0 && form.autoPost,
        rowVersion: editing?.rowVersion, requestId: requestId.current }
      const result = editing ? await updateCalendarEntry(editing.id, body) : await createCalendarEntry(body)
      const parts = toPersianParts(result.date)!
      setSelected(result.date); setMonth(parts); setFormOpen(false); setEditing(null)
      setMessage('در تقویم ذخیره شد.'); setReload(x => x + 1)
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'ذخیره انجام نشد.') }
    finally { busyRef.current = false; setBusy(false) }
  }
  async function mutate(entry: CalendarEntry, action: 'done' | 'delete') {
    if (busyRef.current) return
    if (action === 'delete' && !window.confirm(`«${entry.title}» از تقویم حذف شود؟ ثبت خودکار و یادآوری آینده آن لغو می‌شوند.`)) return
    busyRef.current = true; setBusy(true); setMessage('')
    try {
      if (action === 'done') await completeCalendarEntry(entry)
      else await deleteCalendarEntry(entry)
      setMessage(action === 'done' ? 'کار انجام‌شده ثبت شد.' : 'مورد تقویم حذف شد.')
      setReload(x => x + 1); onChanged()
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'تغییر انجام نشد.') }
    finally { busyRef.current = false; setBusy(false) }
  }
  const entries = data?.entries.filter(x => x.date === selected) ?? []
  const daily = data?.daily.find(x => x.date === selected)
  const installments = data?.installments.find(x => x.date === selected)
  const today = todayInIran()
  return <section className="hm-calendar-panel">
    <div className="hm-planning-heading"><div><h2>تقویم و کارهای من</h2><p>روی روز کلیک کن؛ یادداشت و یادآوری یا ثبت مالی خودکار بساز.</p></div><button type="button" onClick={() => openForm()} disabled={busy}>＋ افزودن برای روز انتخاب‌شده</button></div>
    <div className="hm-calendar-toolbar">
      <button type="button" aria-label="ماه قبل" onClick={() => moveMonth(-1)} disabled={month.year === 1300 && month.month === 1}>→</button>
      <label className="hm-sr-only" htmlFor="calendar-month">ماه تقویم</label><select id="calendar-month" value={month.month} onChange={event => { const m = Number(event.target.value); setMonth({ ...month, month: m }); setSelected(persianToIso(month.year, m, 1)) }}>{PERSIAN_MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</select>
      <label className="hm-sr-only" htmlFor="calendar-year">سال تقویم</label><select id="calendar-year" value={month.year} onChange={event => { const y = Number(event.target.value); setMonth({ ...month, year: y }); setSelected(persianToIso(y, month.month, 1)) }}>{Array.from({ length: 301 }, (_, i) => 1300 + i).map(y => <option key={y} value={y}>{number.format(y)}</option>)}</select>
      <button type="button" aria-label="ماه بعد" onClick={() => moveMonth(1)} disabled={month.year === 1600 && month.month === 12}>←</button>
      <button type="button" onClick={() => { setSelected(today); setMonth(toPersianParts(today)!) }}>امروز</button><button type="button" onClick={() => setReload(x => x + 1)}>تازه‌سازی</button>
    </div>
    {error && <p role="alert">{error}</p>}{loading && <p role="status">در حال دریافت تقویم…</p>}{data?.truncated && <p role="alert">این بازه بیش از ۱۰۰۰ مورد دارد؛ همه یادداشت‌ها نمایش داده نشده‌اند.</p>}
    <div className="hm-calendar-week" aria-hidden="true">{days.map(day => <span key={day}>{day}</span>)}</div>
    <div className="hm-calendar-grid" aria-label={`${PERSIAN_MONTHS[month.month - 1]} ${number.format(month.year)}`}>
      {Array.from({ length: 42 }, (_, i) => {
        const iso = addIsoDays(start, i), parts = toPersianParts(iso)!
        const rows = data?.entries.filter(x => x.date === iso) ?? []
        const totals = data?.daily.find(x => x.date === iso)
        const due = data?.installments.find(x => x.date === iso)
        const indicators = [rows.length ? `${number.format(rows.length)} کار یا یادداشت` : '', totals?.income ? 'درآمد ثبت‌شده' : '', totals?.expense ? 'هزینه ثبت‌شده' : '', due ? 'قسط پرداخت‌نشده' : ''].filter(Boolean)
        return <button key={iso} type="button" className={`hm-calendar-day${parts.month !== month.month ? ' is-outside' : ''}${iso === selected ? ' is-selected' : ''}${i % 7 === 6 ? ' is-friday' : ''}`} aria-pressed={iso === selected} aria-current={iso === today ? 'date' : undefined}
          aria-label={`${fullPersianDate(iso)}${indicators.length ? '؛ ' + indicators.join('، ') : ''}`} onClick={() => selectDay(iso)}>
          <span>{number.format(parts.day)}{iso === today && <small>امروز</small>}</span>
          <div className="hm-calendar-dots" aria-hidden="true">{rows.length > 0 && <i className="note" />}{!!totals?.income && <i className="income" />}{!!totals?.expense && <i className="expense" />}{due && <i className="due" />}</div>
          <small className="hm-calendar-preview">{rows[0]?.title ?? (due ? 'سررسید قسط' : '')}</small>
        </button>
      })}
    </div>
    <div className="hm-calendar-key"><span><i className="note" />یادداشت و کار</span><span><i className="income" />درآمد ثبت‌شده</span><span><i className="expense" />هزینه ثبت‌شده</span><span><i className="due" />قسط پرداخت‌نشده</span></div>
    <div className="hm-calendar-selected"><div className="hm-planning-heading"><h3>{fullPersianDate(selected)}</h3><button type="button" onClick={() => openForm()} disabled={busy}>＋ افزودن</button></div>
      <div className="hm-day-totals"><span>درآمد: {number.format(daily?.income ?? 0)} تومان</span><span>هزینه: {number.format(daily?.expense ?? 0)} تومان</span>{installments && <span>اقساط پرداخت‌نشده: {number.format(installments.amount)} تومان ({number.format(installments.count)} مورد)</span>}</div>
      {!entries.length && <p>برای این روز یادداشت یا برنامه‌ای ثبت نشده است.</p>}
      <ul className="hm-calendar-entries">{entries.map(entry => <li key={entry.id} className={entry.isDone ? 'is-done' : ''}>
        <div><span className={`hm-kind hm-kind-${entry.kind}`}>{kinds[entry.kind]}</span><strong>{entry.title}</strong><small>{entry.time} به وقت تهران{entry.amount != null ? ` · ${number.format(entry.amount)} تومان` : ''}</small>
          {entry.note && <p>{entry.note}</p>}<small>{entry.postedTransactionId ? `در تراکنش‌ها ثبت شد · شماره ${number.format(entry.postedTransactionId)}` : entry.isDone ? 'انجام‌شده' : entry.autoPost ? 'ثبت مالی خودکار در زمان تعیین‌شده' : 'بدون ثبت مالی خودکار'}{entry.reminderMinutes != null ? ' · یادآوری فعال' : ''}</small></div>
        {!entry.postedTransactionId && <div className="hm-entry-actions"><button type="button" onClick={() => openForm(entry)} disabled={busy}>{entry.isDone ? 'ویرایش و بازگشایی' : 'ویرایش'}</button>{!entry.isDone && !entry.autoPost && <button type="button" onClick={() => void mutate(entry, 'done')} disabled={busy}>انجام شد</button>}<button type="button" onClick={() => void mutate(entry, 'delete')} disabled={busy}>حذف</button></div>}
      </li>)}</ul>
    </div>
    {formOpen && <form className="hm-calendar-form" onSubmit={submit}>
      <h3 ref={formHeading} tabIndex={-1}>{editing ? 'ویرایش مورد تقویم' : `افزودن برای ${formatPersianDate(form.date)}`}</h3>
      <div className="hm-form-grid"><label>عنوان<input required maxLength={150} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} disabled={busy} /></label>
        <label>نوع<select value={form.kind} onChange={e => setForm({ ...form, kind: Number(e.target.value) as 0 | 1 | 2, autoPost: false })} disabled={busy}>{kinds.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
        <PersianDatePicker id="calendar-entry-date" label="تاریخ شمسی" value={form.date} onChange={date => setForm({ ...form, date })} required disabled={busy} />
        <label>ساعت به وقت تهران<input type="time" required value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} disabled={busy} /></label>
        {form.kind !== 0 && <label>مبلغ (تومان)<input inputMode="numeric" required value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} disabled={busy} /></label>}
        <label>یادآوری<select value={form.reminder} onChange={e => setForm({ ...form, reminder: e.target.value })} disabled={busy}>{reminders.map(x => <option key={x.value} value={x.value}>{x.title}</option>)}</select></label>
      </div>
      <label>یادداشت<textarea maxLength={2000} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} disabled={busy} /></label>
      {form.kind !== 0 && <label className="hm-checkbox"><input type="checkbox" checked={form.autoPost} onChange={e => setForm({ ...form, autoPost: e.target.checked })} disabled={busy} />در تاریخ و ساعت تعیین‌شده، این مبلغ خودکار در درآمد و هزینه ثبت شود.</label>}
      <p className="hm-caption">یادداشت و برنامه مالی تا قبل از ثبت خودکار روی موجودی اثر ندارند. ارسال ایمیل را از بخش «اعلان‌ها» فعال کن. برنامه‌های این نسخه یک‌باره هستند.</p>
      <div className="hm-entry-actions"><button type="submit" disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیره در تقویم'}</button><button type="button" disabled={busy} onClick={() => { setFormOpen(false); setEditing(null) }}>بستن فرم</button></div>
    </form>}
    {message && <p role="status" style={{ whiteSpace: 'pre-line' }}>{message}</p>}
  </section>
}
